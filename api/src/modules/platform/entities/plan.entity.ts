import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';

@Entity({ schema: 'platform', name: 'plans' })
export class Plan extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 80 })
  code: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ name: 'price_cents', type: 'bigint' })
  priceCents: string;

  @Column({ type: 'char', length: 3, default: 'COP' })
  currency: string;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  limits: Record<string, number | boolean>;

  @Column({
    name: 'feature_flags',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  featureFlags: Record<string, boolean>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
