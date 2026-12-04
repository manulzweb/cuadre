# Multi-Tenancy Specification

## Requirements

- Global control data lives in `platform`; operational data lives in one immutable `tenant_<uuid>` schema per tenant.
- The runtime connection starts with `NOINHERIT` and enters a tenant only with `SET LOCAL ROLE role_tenant_<uuid>` inside an explicit transaction.
- A request may select a tenant only from the signed `tid` claim. Membership must still be active in `platform.memberships`.
- Tenant DAOs obtain their TypeORM manager from `TENANT_ENTITY_MANAGER`; global repositories are forbidden for operational tables.
- `PAST_DUE` and `SUSPENDED` are read-only. `MAINTENANCE` and `RESTORING` reject mutations with `503`.
- Tenant schemas have no direct foreign keys to `platform`, preserving isolated restore.

## Acceptance Criteria

- Qualifying `tenant_B.table` while operating as `role_tenant_A` fails in PostgreSQL.
- Commit happens only after the full controller stream completes; exceptions rollback and always release the QueryRunner.
- Invalid/non-UUID tenant identifiers never reach interpolated SQL.
- Platform credentials and runtime credentials use different pools and `DB_SYNCHRONIZE` is never used for tenant DDL.
- Provisioning is available only through a separately injected administrative DataSource.
