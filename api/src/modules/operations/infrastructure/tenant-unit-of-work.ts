import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { EntityManager } from 'typeorm';

/**
 * Bridge between the tenant request interceptor and operation services.
 * It deliberately has no DataSource fallback: financial writes must run on the
 * same QueryRunner where SET LOCAL ROLE/search_path was applied.
 */
@Injectable()
export class TenantUnitOfWork {
  private readonly storage = new AsyncLocalStorage<EntityManager>();

  bind<T>(manager: EntityManager, work: () => Promise<T>): Promise<T> {
    return this.storage.run(manager, work);
  }

  execute<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    const manager = this.storage.getStore();
    if (!manager) {
      throw new ServiceUnavailableException({
        code: 'TENANT_TRANSACTION_REQUIRED',
        message: 'La operación requiere el contexto transaccional del tenant',
      });
    }
    return work(manager);
  }
}

