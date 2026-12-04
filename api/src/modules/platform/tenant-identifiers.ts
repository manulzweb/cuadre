import { BadRequestException } from '@nestjs/common';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface TenantIdentifiers {
  tenantId: string;
  schema: string;
  role: string;
}

/**
 * Converts an immutable UUID into database identifiers. This is the only place
 * where a tenant value may become part of SQL. Arbitrary slugs and headers are
 * intentionally rejected.
 */
export function tenantIdentifiers(tenantId: string): TenantIdentifiers {
  if (!UUID.test(tenantId)) {
    throw new BadRequestException({
      code: 'TENANT_ID_INVALID',
      message: 'El identificador del tenant no es válido',
    });
  }
  const compact = tenantId.replaceAll('-', '').toLowerCase();
  return {
    tenantId: tenantId.toLowerCase(),
    schema: `tenant_${compact}`,
    role: `role_tenant_${compact}`,
  };
}

/** Quotes a previously validated PostgreSQL identifier. */
export function quoteIdentifier(identifier: string): string {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(identifier)) {
    throw new Error('Unsafe PostgreSQL identifier');
  }
  return `"${identifier}"`;
}
