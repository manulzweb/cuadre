import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { IncomingHttpHeaders } from 'node:http';
import { DataSource } from 'typeorm';
import type { AuthChannel } from '../../common/constants/cookie.constant.js';
import { BetterAuthService } from './better-auth.service.js';

export interface VerifiedIdentity {
  userId: string;
  email: string;
  tenantId?: string;
  tokenVersion: number;
  roles: string[];
  permissions: string[];
}

interface MembershipRow {
  tenant_id: string;
  role: string;
  permissions: unknown;
}

interface BetterAuthUser {
  id: string;
  email: string;
  tokenVersion?: number;
  platformRole?: string | null;
  status?: string;
}

/**
 * Better Auth is the only identity source. This service never falls back to
 * password verification in NestJS or the platform database.
 */
@Injectable()
export class BetterAuthIdentityProvider {
  constructor(
    private readonly betterAuth: BetterAuthService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async fromSession(
    headers: IncomingHttpHeaders,
    channel: AuthChannel,
  ): Promise<VerifiedIdentity | null> {
    const session = await this.betterAuth.getSession(headers);
    if (!session) return null;
    const user = session.user as BetterAuthUser;
    if (user.status && user.status !== 'ACTIVE') return null;

    if (channel === 'platform') {
      if (user.platformRole !== 'SUPERADMIN') return null;
      return {
        userId: user.id,
        email: user.email,
        tokenVersion: Number(user.tokenVersion ?? 0),
        roles: ['SUPERADMIN'],
        permissions: [],
      };
    }

    let rows: MembershipRow[];
    try {
      rows = await this.dataSource.query<MembershipRow[]>(
        `SELECT tenant_id::text, role, COALESCE(permissions, '[]'::jsonb) AS permissions
           FROM platform.memberships
          WHERE user_id = $1 AND status = 'ACTIVE'
          ORDER BY created_at ASC
          LIMIT 1`,
        [user.id],
      );
    } catch (error) {
      throw new ServiceUnavailableException(
        {
          code: 'IDENTITY_PROVIDER_UNAVAILABLE',
          message: 'No se pudo validar la membresía del usuario',
        },
        { cause: error },
      );
    }
    const membership = rows[0];
    if (!membership) return null;
    return {
      userId: user.id,
      email: user.email,
      tenantId: membership.tenant_id,
      tokenVersion: Number(user.tokenVersion ?? 0),
      roles: [membership.role],
      permissions: this.permissions(membership.permissions),
    };
  }

  private permissions(value: unknown): string[] {
    return Array.isArray(value)
      ? value.filter((entry): entry is string => typeof entry === 'string')
      : [];
  }
}
