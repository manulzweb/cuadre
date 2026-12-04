import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';

@Entity({ name: 'retail_quick_access_items' })
@Index(['productId'], { unique: true })
export class RetailQuickAccessItem extends BaseEntity {
  @Column('uuid', { name: 'product_id' })
  productId: string;

  @Column({ type: 'varchar', length: 80 })
  label: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  color: string | null;

  @Column({ name: 'sort_order', type: 'smallint', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;
}
