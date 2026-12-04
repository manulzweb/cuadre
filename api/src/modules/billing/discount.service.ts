import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, type EntityManager } from 'typeorm';
import { v7 as uuid } from 'uuid';
import { CreateSaasDiscountDto, DiscountDuration, DiscountType } from './discount.dto.js';

const selection = `
  id, code, type, value::text AS value, duration,
  starts_at AS "startsAt", ends_at AS "endsAt", active,
  max_uses AS "maxUses", max_uses_per_tenant AS "maxUsesPerTenant",
  assigned_tenant_id AS "assignedTenantId", used_count AS "usedCount",
  created_by AS "createdBy", created_at AS "createdAt"
`;

export interface Discount {
  id: string;
  code: string;
  type: DiscountType;
  value: string;
  duration: DiscountDuration;
  startsAt: Date;
  endsAt: Date | null;
  active: boolean;
  maxUses: number | null;
  maxUsesPerTenant: number | null;
  assignedTenantId: string | null;
  usedCount: number;
  createdBy: string;
  createdAt: Date;
}

@Injectable()
export class DiscountService {
  constructor(@InjectDataSource('platform') private readonly platform: DataSource) {}

  async create(input: CreateSaasDiscountDto, actorId: string): Promise<Discount> {
    const startsAt = new Date(input.startsAt);
    const endsAt = input.endsAt ? new Date(input.endsAt) : null;
    if (!Number.isFinite(startsAt.getTime()) ||
        (endsAt && (!Number.isFinite(endsAt.getTime()) || endsAt <= startsAt))) {
      throw new BadRequestException('La fecha final debe ser posterior a la fecha inicial');
    }
    if (input.type === DiscountType.Percent && BigInt(input.value) > 10_000n) {
      throw new BadRequestException('El porcentaje no puede superar 100%');
    }

    try {
      return await this.platform.transaction(async (manager) => {
        if (input.assignedTenantId) {
          const [tenant] = await manager.query('SELECT id FROM platform.tenants WHERE id = $1', [input.assignedTenantId]);
          if (!tenant) throw new NotFoundException('Tenant no encontrado');
        }
        const [discount] = await manager.query<Discount[]>(
          `INSERT INTO platform.saas_discounts
            (id, code, type, value, duration, starts_at, ends_at, max_uses,
             max_uses_per_tenant, assigned_tenant_id, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           RETURNING ${selection}`,
          [uuid(), input.code, input.type, input.value, input.duration, startsAt,
            endsAt, input.maxUses ?? null, input.maxUsesPerTenant ?? null, input.assignedTenantId ?? null, actorId],
        );
        await this.audit(manager, actorId, 'SAAS_DISCOUNT_CREATED', input.reason, null, discount);
        return discount;
      });
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505') {
        throw new ConflictException({ code: 'SAAS_DISCOUNT_CODE_EXISTS', message: 'Ya existe un cupón con ese código' });
      }
      throw error;
    }
  }

  list(beforeId?: string): Promise<Discount[]> {
    return this.platform.query(
      `SELECT ${selection} FROM platform.saas_discounts
       WHERE ($1::uuid IS NULL OR id < $1) ORDER BY id DESC LIMIT 50`,
      [beforeId ?? null],
    );
  }

  async disable(id: string, reason: string, actorId: string): Promise<Discount> {
    return this.platform.transaction(async (manager) => {
      const [previous] = await manager.query<Discount[]>(
        `SELECT ${selection} FROM platform.saas_discounts WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!previous) throw new NotFoundException('Cupón no encontrado');
      if (!previous.active) return previous;
      // A data-modifying CTE keeps the driver result shaped as selected rows.
      const [discount] = await manager.query<Discount[]>(
        `WITH disabled AS (
           UPDATE platform.saas_discounts SET active = false WHERE id = $1 RETURNING *
         ) SELECT ${selection} FROM disabled`,
        [id],
      );
      await this.audit(manager, actorId, 'SAAS_DISCOUNT_DISABLED', reason, previous, discount);
      return discount;
    });
  }

  redemptions(discountId: string, beforeId?: string): Promise<unknown[]> {
    return this.platform.query(
      `SELECT id, tenant_id AS "tenantId", invoice_id AS "invoiceId",
              savings_minor::text AS "savingsMinor", currency,
              authorized_by AS "authorizedBy", reason, created_at AS "createdAt"
       FROM platform.discount_redemptions
       WHERE discount_id = $1 AND ($2::uuid IS NULL OR id < $2)
       ORDER BY id DESC LIMIT 50`,
      [discountId, beforeId ?? null],
    );
  }

  private async audit(
    manager: EntityManager,
    actorId: string,
    action: string,
    reason: string,
    previous: Discount | null,
    discount: Discount,
  ): Promise<void> {
    await manager.query(
      `INSERT INTO platform.audit_logs
        (id, tenant_id, actor_user_id, action, entity_type, entity_id,
         old_value, new_value, metadata)
       VALUES ($1,$2,$3,$4,'SAAS_DISCOUNT',$5,$6,$7,$8)`,
      [uuid(), discount.assignedTenantId, actorId, action, discount.id,
        previous, discount, { reason: reason.trim() }],
    );
  }
}
