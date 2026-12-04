import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  FEATURE_FLAG_KEY,
  FEATURE_FLAG_RESOLVER,
  type FeatureFlagActor,
  type FeatureFlagName,
  type FeatureFlagResolver,
} from './feature-flag.types.js';

type AuthenticatedRequest = Request & { user?: FeatureFlagActor };

@Injectable()
export class FeatureFlagGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(FEATURE_FLAG_RESOLVER)
    private readonly resolver: FeatureFlagResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const flags = this.reflector.getAllAndMerge<FeatureFlagName[]>(
      FEATURE_FLAG_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!flags?.length) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const actor = request.user;
    const tenantId = actor?.tenantId ?? actor?.tid;
    if (!actor || !tenantId) {
      throw new ForbiddenException({
        code: 'TENANT_CONTEXT_REQUIRED',
        message: 'La operación requiere un tenant autenticado',
      });
    }
    for (const flag of new Set(flags)) {
      if (!(await this.resolver.isEnabled(tenantId, flag, actor))) {
        throw new ForbiddenException({
          code: 'FEATURE_DISABLED',
          message: `El módulo ${flag} no está habilitado para este tenant`,
          details: { feature: flag },
        });
      }
    }
    return true;
  }
}

@Injectable()
export class ClaimFeatureFlagResolver implements FeatureFlagResolver {
  isEnabled(
    _tenantId: string,
    flag: FeatureFlagName,
    actor: FeatureFlagActor,
  ): boolean {
    return actor.featureFlags?.[flag] === true;
  }
}
