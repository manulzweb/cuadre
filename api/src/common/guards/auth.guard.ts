import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthChannel } from '../constants/cookie.constant.js';
import { IS_PUBLIC_KEY } from '../constants/public-key.constant.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';
import { AccessTokenService } from '../../modules/auth/access-token.service.js';
import { SessionStore } from '../../modules/auth/session-store.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly sessions: SessionStore,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractBearer(request);
    if (!token) throw this.unauthorized('AUTH_TOKEN_MISSING', 'Falta el access token');

    let claims;
    try {
      claims = await this.accessTokens.verify(token);
    } catch (error) {
      const expired = error instanceof Error && error.name === 'TokenExpiredError';
      throw this.unauthorized(
        expired ? 'AUTH_TOKEN_EXPIRED' : 'AUTH_TOKEN_INVALID',
        expired ? 'El access token venció' : 'El access token no es válido',
      );
    }

    if (
      claims.tokenType !== 'ACCESS' ||
      (claims.channel !== 'pos' && claims.channel !== 'platform') ||
      typeof claims.sub !== 'string' ||
      typeof claims.sid !== 'string' ||
      !Number.isInteger(claims.tokenVersion)
    ) {
      throw this.unauthorized('AUTH_TOKEN_INVALID', 'Claims de acceso inválidos');
    }

    const touch = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
    const session = await this.sessions.read(claims.channel, claims.sid, touch);
    if (session.status !== 'ok') {
      throw this.unauthorized(
        session.status === 'expired' ? 'SESSION_EXPIRED' : 'SESSION_REVOKED',
        'La sesión no existe, venció o fue revocada',
      );
    }
    const identity = session.identity;
    if (
      identity.userId !== claims.sub ||
      identity.tenantId !== claims.tid ||
      identity.tokenVersion !== claims.tokenVersion
    ) {
      throw this.unauthorized('SESSION_REVOKED', 'La sesión cambió o fue revocada');
    }

    const authenticated: AuthenticatedUser = {
      id: identity.userId,
      email: identity.email,
      tenantId: identity.tenantId,
      sessionId: claims.sid,
      channel: claims.channel as AuthChannel,
      tokenVersion: identity.tokenVersion,
      roles: identity.roles,
      permissions: identity.permissions,
    };
    (request as Request & { user: AuthenticatedUser }).user = authenticated;
    return true;
  }

  private extractBearer(request: Request): string | undefined {
    const authorization = request.headers.authorization;
    return authorization ? /^Bearer ([^\s]+)$/.exec(authorization)?.[1] : undefined;
  }

  private unauthorized(code: string, message: string): UnauthorizedException {
    return new UnauthorizedException({ code, message });
  }
}
