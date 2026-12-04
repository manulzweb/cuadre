import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import type { AuthChannel } from '../../common/constants/cookie.constant.js';
import { RedisService } from '../../redis/redis.service.js';
import { RedisUnavailableError } from '../../redis/redis.errors.js';

const HOUR_MS = 3_600_000;
const POLICY = {
  pos: { absoluteMs: 24 * HOUR_MS, idleMs: 8 * HOUR_MS },
  platform: { absoluteMs: 12 * HOUR_MS, idleMs: 2 * HOUR_MS },
} as const;

// One session hash stores the current digest and all used digests until
// absolute expiry. The sid is also the identifier of the refresh family.
const CREATE = `
local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)
local expiry = now + tonumber(ARGV[3])
redis.call('HSET', KEYS[1], 'identity', ARGV[1], 'current', ARGV[2],
  'createdAt', now, 'lastActivityAt', now, 'expiresAt', expiry, 'userIndex', KEYS[2])
redis.call('PEXPIREAT', KEYS[1], expiry)
local latest = redis.call('ZREVRANGE', KEYS[2], 0, 0, 'WITHSCORES')
local score = #latest == 0 and now or math.max(now, tonumber(latest[2]) + 1)
redis.call('ZADD', KEYS[2], score, KEYS[1])
local sessions = redis.call('ZRANGE', KEYS[2], 0, -1)
for _, key in ipairs(sessions) do
  if redis.call('EXISTS', key) == 0 then redis.call('ZREM', KEYS[2], key) end
end
while redis.call('ZCARD', KEYS[2]) > 2 do
  local oldest = redis.call('ZRANGE', KEYS[2], 0, 0)[1]
  redis.call('DEL', oldest)
  redis.call('ZREM', KEYS[2], oldest)
end
redis.call('PEXPIRE', KEYS[2], ARGV[3])
return redis.call('EXISTS', KEYS[1])
`;

const ACCESS = `
local current = redis.call('HGET', KEYS[1], 'current')
if not current then return {'missing'} end
local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)
local expiry = tonumber(redis.call('HGET', KEYS[1], 'expiresAt'))
local activity = tonumber(redis.call('HGET', KEYS[1], 'lastActivityAt'))
if now >= expiry or now - activity >= tonumber(ARGV[4]) then
  local userIndex = redis.call('HGET', KEYS[1], 'userIndex')
  redis.call('DEL', KEYS[1])
  if userIndex then
    redis.call('ZREM', userIndex, KEYS[1])
    if redis.call('ZCARD', userIndex) == 0 then redis.call('DEL', userIndex) end
  end
  return {'expired'}
end
local identity = redis.call('HGET', KEYS[1], 'identity')
if ARGV[1] == 'read' or ARGV[1] == 'touch' then
  if ARGV[1] == 'touch' then redis.call('HSET', KEYS[1], 'lastActivityAt', now) end
  return {'ok', identity, expiry - now}
end
local used = tonumber(redis.call('HGET', KEYS[1], 'used:' .. ARGV[2]))
if current ~= ARGV[2] and not used then return {'invalid'} end
if ARGV[1] == 'validate' then
  if used or current ~= ARGV[2] then return {'invalid'} end
  return {'ok', identity, expiry - now}
end
if ARGV[1] == 'revoke' then
  local userIndex = redis.call('HGET', KEYS[1], 'userIndex')
  redis.call('DEL', KEYS[1])
  if userIndex then
    redis.call('ZREM', userIndex, KEYS[1])
    if redis.call('ZCARD', userIndex) == 0 then redis.call('DEL', userIndex) end
  end
  return {'ok'}
end
if used then
  if now < used + 3000 then return {'duplicate'} end
  redis.call('DEL', KEYS[1])
  return {'reused'}
end
redis.call('HSET', KEYS[1], 'used:' .. current, now, 'current', ARGV[3])
return {'ok', identity, expiry - now}
`;

const REVOKE_ALL = `
local sessions = redis.call('ZRANGE', KEYS[1], 0, -1)
for _, sessionKey in ipairs(sessions) do redis.call('DEL', sessionKey) end
redis.call('DEL', KEYS[1])
return #sessions
`;

export interface SessionIdentity {
  userId: string;
  tenantId?: string;
  tokenVersion: number;
  email: string;
  roles: string[];
  permissions: string[];
}

type SessionAction = 'rotate' | 'revoke' | 'read' | 'touch' | 'validate';
type SessionStatus = 'missing' | 'expired' | 'invalid' | 'duplicate' | 'reused';

export type SessionResult =
  | { status: SessionStatus }
  | { status: 'ok'; identity: SessionIdentity; remainingMs: number };

@Injectable()
export class SessionStore {
  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  async create(channel: AuthChannel, identity: SessionIdentity) {
    const sid = randomBytes(16).toString('hex');
    const refreshToken = this.newRefreshToken(sid);
    const prefix = this.prefix(channel);
    const userKey = createHash('sha256').update(identity.userId).digest('hex');
    const result = await this.eval(
      CREATE,
      [this.sessionKey(channel, sid), `${prefix}:user:${userKey}`],
      [JSON.stringify(identity), this.digest(refreshToken), POLICY[channel].absoluteMs],
    );
    if (result !== 1) throw new ServiceUnavailableException('No se pudo abrir la sesión');
    return { sid, refreshToken, remainingMs: POLICY[channel].absoluteMs };
  }

  async rotate(channel: AuthChannel, token: string) {
    const sid = this.tokenSessionId(token);
    if (!sid) return { status: 'invalid' } as const;
    const refreshToken = this.newRefreshToken(sid);
    const result = this.parse(await this.access(
      channel, sid, 'rotate', this.digest(token), this.digest(refreshToken),
    ));
    return result.status === 'ok' ? { ...result, sid, refreshToken } : result;
  }

  async revoke(channel: AuthChannel, token: string): Promise<void> {
    const sid = this.tokenSessionId(token);
    if (sid) await this.access(channel, sid, 'revoke', this.digest(token));
  }

  async revokeAll(channel: AuthChannel, userId: string): Promise<number> {
    const userKey = createHash('sha256').update(userId).digest('hex');
    const result = await this.eval(
      REVOKE_ALL,
      [`${this.prefix(channel)}:user:${userKey}`],
      [],
    );
    if (typeof result !== 'number') {
      throw new ServiceUnavailableException({
        code: 'REDIS_UNAVAILABLE',
        message: 'Respuesta de revocación inválida',
      });
    }
    return result;
  }

  async validateRefresh(channel: AuthChannel, token: string): Promise<SessionResult> {
    const sid = this.tokenSessionId(token);
    if (!sid) return { status: 'invalid' };
    return this.parse(
      await this.access(channel, sid, 'validate', this.digest(token)),
    );
  }

  async read(channel: AuthChannel, sid: string, touch = false): Promise<SessionResult> {
    if (!/^[a-f0-9]{32}$/.test(sid)) return { status: 'invalid' };
    return this.parse(await this.access(channel, sid, touch ? 'touch' : 'read'));
  }

  private access(channel: AuthChannel, sid: string, action: SessionAction, token = '', replacement = '') {
    return this.eval(ACCESS, [this.sessionKey(channel, sid)], [action, token, replacement, POLICY[channel].idleMs]);
  }

  private parse(result: unknown): SessionResult {
    if (Array.isArray(result)) {
      const [status, identity, remainingMs] = result;
      if (status === 'ok' && typeof identity === 'string' && typeof remainingMs === 'number') {
        return { status, identity: JSON.parse(identity) as SessionIdentity, remainingMs };
      }
      if (status === 'missing' || status === 'expired' || status === 'invalid' || status === 'duplicate' || status === 'reused') {
        return { status };
      }
    }
    throw new ServiceUnavailableException({ code: 'REDIS_UNAVAILABLE', message: 'Respuesta de sesión inválida' });
  }

  private async eval(script: string, keys: string[], args: (string | number)[]) {
    try {
      return await this.redis.eval(script, keys, args);
    } catch (error) {
      if (!(error instanceof RedisUnavailableError)) throw error;
      throw new ServiceUnavailableException({ code: 'REDIS_UNAVAILABLE', message: 'Redis no está disponible' });
    }
  }

  private tokenSessionId(token: string): string | undefined {
    return /^([a-f0-9]{32})\.[a-f0-9]{64}$/.exec(token)?.[1];
  }

  private newRefreshToken(sid: string) {
    return `${sid}.${randomBytes(32).toString('hex')}`;
  }

  private digest(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private prefix(channel: AuthChannel) {
    return `${this.config.get<string>('redis.keyPrefix', 'cuadre')}:auth:${channel}`;
  }

  private sessionKey(channel: AuthChannel, sid: string) {
    return `${this.prefix(channel)}:session:${sid}`;
  }
}
