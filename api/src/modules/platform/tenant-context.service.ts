import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { EntityManager, QueryRunner } from 'typeorm';
import type { TenantEntityManagerProvider } from '../../common/database/tenant-manager.js';
import type { MembershipRole } from './entities/platform.enums.js';
import type { TenantIdentifiers } from './tenant-identifiers.js';

export interface TenantRequestContext extends TenantIdentifiers {
  userId: string;
  membershipRole: MembershipRole;
  queryRunner: QueryRunner;
}

@Injectable()
export class TenantContextService {
  private readonly storage = new AsyncLocalStorage<TenantRequestContext>();

  run<T>(context: TenantRequestContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  current(): TenantRequestContext {
    const context = this.storage.getStore();
    if (!context) {
      throw new InternalServerErrorException({
        code: 'TENANT_CONTEXT_MISSING',
        message: 'No existe un contexto transaccional de tenant activo',
      });
    }
    return context;
  }
}

/**
 * Tenant DAOs must request their EntityManager here. Injecting a repository
 * from the global DataSource would bypass the request transaction and role.
 */
@Injectable()
export class TenantEntityManager implements TenantEntityManagerProvider {
  constructor(private readonly context: TenantContextService) {}

  get manager(): EntityManager {
    return this.context.current().queryRunner.manager;
  }

  getManager(): EntityManager {
    return this.manager;
  }

  get tenantId(): string {
    return this.context.current().tenantId;
  }

  repository<T extends object>(entity: new () => T) {
    return this.manager.getRepository(entity);
  }
}
