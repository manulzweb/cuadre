import { Inject, Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { TENANT_ADMIN_DATA_SOURCE } from './platform.constants.js';
import { quoteIdentifier, tenantIdentifiers } from './tenant-identifiers.js';

export interface TenantMigration {
  /** Immutable, monotonically ordered identifier such as 0001_core. */
  version: string;
  /** SQL written against the active search_path; never include a tenant schema. */
  sql: string;
}

@Injectable()
export class TenantMigrationRunner {
  constructor(
    @Inject(TENANT_ADMIN_DATA_SOURCE) private readonly admin: DataSource,
  ) {}

  async migrate(
    tenantId: string,
    migrations: readonly TenantMigration[],
  ): Promise<string[]> {
    const { schema, role } = tenantIdentifiers(tenantId);
    const runner = this.admin.createQueryRunner();
    const applied: string[] = [];
    await runner.connect();
    try {
      for (const migration of [...migrations].sort((a, b) =>
        a.version.localeCompare(b.version),
      )) {
        if (!/^[0-9]{4}_[a-z0-9_]+$/.test(migration.version))
          throw new Error(
            `Invalid tenant migration version: ${migration.version}`,
          );
        await runner.startTransaction();
        try {
          await runner.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [tenantId]);
          await runner.query(
            `SET LOCAL search_path TO ${quoteIdentifier(schema)}, public`,
          );
          await runner.query(`SET LOCAL lock_timeout = '3s'`);
          const existing = await runner.query(
            'SELECT 1 FROM schema_migrations WHERE version = $1',
            [migration.version],
          );
          if (existing.length === 0) {
            await runner.query(migration.sql);
            await runner.query(
              'INSERT INTO schema_migrations(version) VALUES ($1)',
              [migration.version],
            );
            await runner.query(
              `GRANT USAGE ON SCHEMA ${quoteIdentifier(schema)} TO ${quoteIdentifier(role)}`,
            );
            await runner.query(
              `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${quoteIdentifier(schema)} TO ${quoteIdentifier(role)}`,
            );
            await runner.query(
              `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA ${quoteIdentifier(schema)} TO ${quoteIdentifier(role)}`,
            );
            await runner.query(
              `REVOKE ALL ON ${quoteIdentifier(schema)}.schema_migrations FROM ${quoteIdentifier(role)}`,
            );
            await runner.query(
              `REVOKE UPDATE, DELETE ON ${quoteIdentifier(schema)}.tenant_audit_logs FROM ${quoteIdentifier(role)}`,
            );
            applied.push(migration.version);
          }
          await runner.commitTransaction();
        } catch (error) {
          if (runner.isTransactionActive) await runner.rollbackTransaction();
          throw error;
        }
      }
      return applied;
    } finally {
      if (!runner.isReleased) await runner.release();
    }
  }
}
