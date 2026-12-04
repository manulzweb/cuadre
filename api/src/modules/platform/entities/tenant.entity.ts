import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { TenantOperatingModel, TenantStatus } from './platform.enums.js';

@Entity({ schema: 'platform', name: 'tenants' })
export class Tenant extends BaseEntity {
  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Index({ unique: true })
  @Column({ name: 'tax_id', type: 'varchar', length: 48, nullable: true })
  taxId?: string | null;

  @Column({ name: 'operating_model', type: 'enum', enum: TenantOperatingModel })
  operatingModel: TenantOperatingModel;

  @Column({
    name: 'feature_flags',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  featureFlags: Record<string, boolean>;

  @Column({ type: 'enum', enum: TenantStatus, default: TenantStatus.Trial })
  status: TenantStatus;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 63, nullable: true })
  subdomain?: string | null;

  @Column({ type: 'char', length: 3, default: 'COP' })
  currency: string;

  @Column({ type: 'varchar', length: 2, default: 'CO' })
  country: string;
}
