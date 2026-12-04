import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { betterAuth, type Auth } from 'better-auth';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import { twoFactor } from 'better-auth/plugins';
import type { RequestHandler, Router } from 'express';
import { Pool } from 'pg';
import { RedisService } from '../../redis/redis.service.js';

const RATE_LIMIT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('TTL', KEYS[1])
if current > tonumber(ARGV[2]) then return {0, ttl} end
return {1, ttl}
`;

@Injectable()
export class BetterAuthService implements OnModuleDestroy {
  private readonly pool: Pool;
  readonly instance: Auth<any>;

  constructor(
    config: ConfigService,
    private readonly redis: RedisService,
  ) {
    this.pool = new Pool({
      host: config.getOrThrow<string>('platformDatabase.host'),
      port: config.get<number>('platformDatabase.port', 5432),
      user: config.getOrThrow<string>('platformDatabase.username'),
      password: config.getOrThrow<string>('platformDatabase.password'),
      database: config.getOrThrow<string>('platformDatabase.database'),
      ssl: config.get<boolean>('platformDatabase.ssl', false)
        ? { rejectUnauthorized: true }
        : undefined,
      options: '-c search_path=platform',
      max: config.get<number>('betterAuth.poolMax', 5),
    });

    const production = config.get<string>('environment') === 'production';
    this.instance = betterAuth({
      appName: 'Cuadre POS',
      baseURL: config.getOrThrow<string>('betterAuth.url'),
      basePath: '/api/auth/identity',
      secret: config.getOrThrow<string>('betterAuth.secret'),
      database: this.pool,
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 10,
        maxPasswordLength: 128,
      },
      user: {
        modelName: 'identity_users',
        additionalFields: {
          tokenVersion: {
            type: 'number',
            required: false,
            defaultValue: 0,
            input: false,
          },
          platformRole: {
            type: 'string',
            required: false,
            input: false,
          },
          status: {
            type: 'string',
            required: false,
            defaultValue: 'ACTIVE',
            input: false,
          },
        },
      },
      session: { modelName: 'identity_sessions' },
      account: { modelName: 'identity_accounts' },
      verification: { modelName: 'identity_verifications' },
      plugins: [twoFactor({ twoFactorTable: 'identity_two_factors' })],
      trustedOrigins: config.get<string[]>('cors.origins', []),
      rateLimit: {
        enabled: true,
        window: 60,
        max: 5,
        customStorage: {
          consume: async (key, rule) => {
            const prefix = config.get<string>('redis.keyPrefix', 'cuadre');
            const result = await this.redis.eval(
              RATE_LIMIT,
              [`${prefix}:better-auth:ratelimit:${key}`],
              [rule.window, rule.max],
            );
            if (!Array.isArray(result)) {
              throw new Error('Invalid Better Auth rate-limit response');
            }
            return {
              allowed: Number(result[0]) === 1,
              retryAfter: Math.max(0, Number(result[1])),
            };
          },
        },
      },
      advanced: {
        cookiePrefix: 'cuadre_identity',
        defaultCookieAttributes: {
          httpOnly: true,
          secure: production,
          sameSite: 'lax',
          path: '/',
        },
        database: { joins: true },
      },
    });
  }

  getSession(headers: Parameters<typeof fromNodeHeaders>[0]) {
    return this.instance.api.getSession({ headers: fromNodeHeaders(headers) });
  }

  query<Result extends Record<string, unknown>>(
    text: string,
    values: unknown[],
  ): Promise<Result[]> {
    return this.pool.query<Result>(text, values).then((result) => result.rows);
  }

  handler(): RequestHandler {
    return toNodeHandler(this.instance) as RequestHandler;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

/** Must be called before any JSON/urlencoded body parser is mounted. */
export function mountBetterAuthIdentity(
  express: Pick<Router, 'all'>,
  betterAuthService: BetterAuthService,
): void {
  express.all('/api/auth/identity/*splat', betterAuthService.handler());
}
