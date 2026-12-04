import type { EntityManager } from 'typeorm';

/** Canonical token implemented by PlatformModule. Symbol.for survives package boundaries. */
export const TENANT_ENTITY_MANAGER = Symbol.for('CUADRE_TENANT_ENTITY_MANAGER');

/**
 * Implemented by the multi-tenant infrastructure. The returned manager MUST be
 * bound to the current request QueryRunner after SET LOCAL ROLE/search_path.
 */
export interface TenantEntityManagerPort {
  getManager(): EntityManager;
}
