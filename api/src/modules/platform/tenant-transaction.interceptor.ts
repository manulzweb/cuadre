import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { defer, lastValueFrom, type Observable } from 'rxjs';
import { DataSource, Repository } from 'typeorm';
import { SAFE_HTTP_METHODS } from './platform.constants.js';
import { PLATFORM_DATA_SOURCE } from './platform.constants.js';
import { Membership } from './entities/membership.entity.js';
import { MembershipStatus, TenantStatus } from './entities/platform.enums.js';
import { Tenant } from './entities/tenant.entity.js';
import { TenantContextService } from './tenant-context.service.js';
import { quoteIdentifier, tenantIdentifiers } from './tenant-identifiers.js';

interface TenantPrincipal {
  id?: string;
  sub?: string;
  tenantId?: string;
  tid?: string;
}

@Injectable()
export class TenantTransactionInterceptor implements NestInterceptor {
  constructor(
    @InjectDataSource() private readonly runtime: DataSource,
    @InjectRepository(Tenant, PLATFORM_DATA_SOURCE)
    private readonly tenants: Repository<Tenant>,
    @InjectRepository(Membership, PLATFORM_DATA_SOURCE)
    private readonly memberships: Repository<Membership>,
    private readonly context: TenantContextService,
  ) {}

  intercept(
    execution: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    if (execution.getType() !== 'http') return next.handle();
    const request = execution.switchToHttp().getRequest<Request>();
    const principal = (request as Request & { user?: TenantPrincipal }).user;
    const tenantId = principal?.tid ?? principal?.tenantId;
    return tenantId
      ? defer(() => this.execute(request, principal!, tenantId, next))
      : next.handle();
  }

  private async execute(
    request: Request,
    principal: TenantPrincipal,
    tenantId: string,
    next: CallHandler,
  ): Promise<unknown> {
    const userId = principal.sub ?? principal.id;
    if (!userId)
      throw new ForbiddenException({
        code: 'TENANT_FORBIDDEN',
        message: 'Usuario sin contexto de tenant',
      });
    const [tenant, membership] = await Promise.all([
      this.tenants.findOneBy({ id: tenantId }),
      this.memberships.findOneBy({
        tenantId,
        userId,
        status: MembershipStatus.Active,
      }),
    ]);
    if (!tenant || !membership)
      throw new ForbiddenException({
        code: 'TENANT_FORBIDDEN',
        message: 'El usuario no pertenece al tenant solicitado',
      });
    const mutation = !SAFE_HTTP_METHODS.has(request.method.toUpperCase());
    if (
      mutation &&
      ![TenantStatus.Active, TenantStatus.Trial].includes(tenant.status)
    ) {
      throw new ServiceUnavailableException({
        code: [TenantStatus.Maintenance, TenantStatus.Restoring].includes(
          tenant.status,
        )
          ? 'TENANT_MAINTENANCE'
          : 'TENANT_READ_ONLY',
        message:
          tenant.status === TenantStatus.Restoring
            ? 'Tenant en restauración'
            : 'El tenant no permite operaciones de escritura',
      });
    }
    const identifiers = tenantIdentifiers(tenant.id);
    const runner = this.runtime.createQueryRunner();
    let primaryError: unknown;
    let discarded = false;
    try {
      await runner.connect();
      await runner.startTransaction();
      await runner.query(`SET LOCAL ROLE ${quoteIdentifier(identifiers.role)}`);
      await runner.query(
        `SET LOCAL search_path TO ${quoteIdentifier(identifiers.schema)}, platform, public`,
      );
      await runner.query(`SET LOCAL statement_timeout = '15s'`);
      await runner.query(`SET LOCAL lock_timeout = '3s'`);
      await runner.query(
        `SET LOCAL idle_in_transaction_session_timeout = '20s'`,
      );
      const result = await this.context.run(
        {
          ...identifiers,
          userId,
          membershipRole: membership.role,
          queryRunner: runner,
        },
        () => lastValueFrom(next.handle()),
      );
      await runner.commitTransaction();
      return result;
    } catch (error) {
      primaryError = error;
      if (runner.isTransactionActive) {
        try {
          await runner.rollbackTransaction();
        } catch (rollbackError) {
          discarded = await this.discardBrokenConnection(runner, rollbackError);
        }
      }
      throw error;
    } finally {
      if (!discarded && !runner.isReleased) {
        try {
          await runner.release();
        } catch (releaseError) {
          if (primaryError === undefined) throw releaseError;
        }
      }
    }
  }

  private async discardBrokenConnection(
    runner: ReturnType<DataSource['createQueryRunner']>,
    cause: unknown,
  ): Promise<boolean> {
    const postgresRunner = runner as unknown as {
      releasePostgresConnection?: (error: Error) => Promise<void>;
    };
    if (!postgresRunner.releasePostgresConnection) return false;
    const error = cause instanceof Error ? cause : new Error('Rollback failed');
    try {
      await postgresRunner.releasePostgresConnection(error);
    } catch {
      // Preserve the business/transaction error. The connection was already
      // marked unusable when releasePostgresConnection received the cause.
    }
    return true;
  }
}
