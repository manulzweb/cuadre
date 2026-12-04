# Multi-Tenancy Implementation Plan

## Components

- `PlatformModule` and named `platform` DataSource
- Platform entities and migration
- `TenantContextService` (AsyncLocalStorage)
- `TenantEntityManager` adapter
- `TenantTransactionInterceptor`
- `TenantProvisioningService` with administrative DataSource

## Implementation Steps

1. Apply the `platform` migration with the migration role.
2. Configure `PLATFORM_DB_USERNAME` and `PLATFORM_DB_PASSWORD` as a non-DDL platform account.
3. Import `PlatformModule` and register `TenantTransactionInterceptor` after authentication.
4. Configure the runtime database account as `NOINHERIT` and grant tenant roles with `SET TRUE, INHERIT FALSE` on PostgreSQL 16+.
5. Inject the administrative DataSource only in the provisioning worker/control plane.
6. Implement each tenant DAO through `TENANT_ENTITY_MANAGER`.
7. Exercise cross-tenant denial and rollback manually against PostgreSQL.
