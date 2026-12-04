import type { EntityManager } from 'typeorm';

export const TENANT_ENTITY_MANAGER = Symbol.for('CUADRE_TENANT_ENTITY_MANAGER');

export interface TenantEntityManagerProvider {
  getManager(): EntityManager;
}

export type TenantManagerAccessor = TenantEntityManagerProvider;
