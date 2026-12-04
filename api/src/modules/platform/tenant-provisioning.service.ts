import { Inject, Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { TENANT_ADMIN_DATA_SOURCE } from './platform.constants.js';
import { quoteIdentifier, tenantIdentifiers } from './tenant-identifiers.js';

@Injectable()
export class TenantProvisioningService {
  constructor(
    @Inject(TENANT_ADMIN_DATA_SOURCE) private readonly admin: DataSource,
  ) {}

  async provision(
    tenantId: string,
    runtimeDatabaseRole: string,
  ): Promise<void> {
    const { schema, role } = tenantIdentifiers(tenantId);
    const tenantRole = quoteIdentifier(role);
    const schemaName = quoteIdentifier(schema);
    const runtimeRole = quoteIdentifier(runtimeDatabaseRole);
    const runner = this.admin.createQueryRunner();
    let primaryError: unknown;
    try {
      await runner.connect();
      await runner.startTransaction();
      await runner.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [tenantId],
      );
      const roles = await runner.query(
        'SELECT 1 FROM pg_roles WHERE rolname = $1',
        [role],
      );
      if (roles.length === 0)
        await runner.query(`CREATE ROLE ${tenantRole} NOLOGIN NOINHERIT`);
      await runner.query(`ALTER ROLE ${runtimeRole} NOINHERIT`);
      await runner.query(`CREATE SCHEMA IF NOT EXISTS ${schemaName}`);
      await runner.query(
        `CREATE TABLE IF NOT EXISTS ${schemaName}.schema_migrations (version varchar(120) PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`,
      );
      await runner.query(
        `GRANT ${tenantRole} TO ${runtimeRole} WITH SET TRUE, INHERIT FALSE`,
      );
      await runner.query(`REVOKE ALL ON SCHEMA ${schemaName} FROM PUBLIC`);
      await runner.query(
        `GRANT USAGE ON SCHEMA ${schemaName} TO ${tenantRole}`,
      );
      await runner.query(
        `REVOKE ALL ON ${schemaName}.schema_migrations FROM ${tenantRole}`,
      );
      await runner.commitTransaction();
    } catch (error) {
      primaryError = error;
      if (runner.isTransactionActive) {
        try {
          await runner.rollbackTransaction();
        } catch {
          // The caller receives the original provisioning failure.
        }
      }
      throw error;
    } finally {
      if (!runner.isReleased) {
        try {
          await runner.release();
        } catch (releaseError) {
          if (primaryError === undefined) throw releaseError;
        }
      }
    }
  }
}
