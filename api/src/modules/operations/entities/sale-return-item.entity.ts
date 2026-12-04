import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { ReturnDisposition } from '../domain/operations.enums.js';

@Entity('sale_return_items')
export class SaleReturnItem extends BaseEntity {
  @Column('uuid', { name: 'return_id' }) returnId: string;
  @Column('uuid', { name: 'sale_item_id' }) saleItemId: string;
  @Column('numeric', { precision: 16, scale: 3 }) quantity: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'refund_amount' }) refundAmount: string;
  @Column({ type: 'enum', enum: ReturnDisposition }) disposition: ReturnDisposition;
}

