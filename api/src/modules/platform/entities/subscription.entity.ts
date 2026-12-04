import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Tenant } from './tenant.entity.js';
import { Plan } from './plan.entity.js';
import { BillingPeriod, SubscriptionStatus } from './platform.enums.js';

@Entity({ schema: 'platform', name: 'subscriptions' })
@Index('uq_subscriptions_active_tenant', ['tenantId'], {
  unique: true,
  where: `status IN ('TRIAL', 'ACTIVE', 'PAST_DUE')`,
})
export class Subscription extends BaseEntity {
  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'plan_id', type: 'uuid' })
  planId: string;

  @ManyToOne(() => Tenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @ManyToOne(() => Plan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan: Plan;

  @Column({ type: 'enum', enum: SubscriptionStatus })
  status: SubscriptionStatus;

  @Column({ name: 'billing_period', type: 'enum', enum: BillingPeriod })
  billingPeriod: BillingPeriod;

  @Column({
    name: 'provider_customer_id',
    type: 'varchar',
    length: 180,
    nullable: true,
  })
  providerCustomerId?: string | null;

  @Column({
    name: 'provider_subscription_id',
    type: 'varchar',
    length: 180,
    nullable: true,
  })
  providerSubscriptionId?: string | null;

  @Column({ name: 'current_period_end', type: 'timestamptz' })
  currentPeriodEnd: Date;

  @Column({ name: 'grace_until', type: 'timestamptz', nullable: true })
  graceUntil?: Date | null;
}
