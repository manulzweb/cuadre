import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthChannel } from '../../common/constants/cookie.constant.js';
import type { SessionIdentity } from './session-store.js';

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  tid?: string;
  channel: AuthChannel;
  tokenVersion: number;
  tokenType: 'ACCESS';
  email: string;
  roles: string[];
  permissions: string[];
  iat?: number;
  exp?: number;
}

@Injectable()
export class AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async issue(
    channel: AuthChannel,
    sid: string,
    identity: SessionIdentity,
    remainingMs: number,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const expiresIn = Math.min(900, Math.floor(remainingMs / 1000));
    if (expiresIn < 1) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'La sesión venció',
      });
    }
    const secret = this.config.getOrThrow<string>('JWT_SECRET');
    const accessToken = await this.jwt.signAsync(
      {
        sub: identity.userId,
        tid: identity.tenantId,
        sid,
        tokenVersion: identity.tokenVersion,
        channel,
        tokenType: 'ACCESS',
        email: identity.email,
        roles: identity.roles,
        permissions: identity.permissions,
      } satisfies AccessTokenClaims,
      { secret, algorithm: 'HS256', expiresIn },
    );
    return { accessToken, expiresIn };
  }

  verify(token: string): Promise<AccessTokenClaims> {
    return this.jwt.verifyAsync<AccessTokenClaims>(token, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }
}
