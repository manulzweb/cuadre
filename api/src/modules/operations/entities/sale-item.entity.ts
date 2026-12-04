import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Sale } from './sale.entity.js';

@Entity('sale_items')
export class SaleItem extends BaseEntity {
  @Column('uuid', { name: 'sale_id' }) saleId: string;
  @ManyToOne(() => Sale, (sale) => sale.items, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'sale_id' }) sale: Sale;
  @Column('uuid', { name: 'product_id' }) productId: string;
  @Column({ length: 180, name: 'product_name' }) productName: string;
  @Column('numeric', { precision: 16, scale: 3 }) quantity: string;
  @Column('numeric', { precision: 16, scale: 3, name: 'returned_quantity', default: '0' }) returnedQuantity: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'unit_price' }) unitPrice: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'unit_cost' }) unitCost: string;
  @Column('numeric', { precision: 7, scale: 4, name: 'tax_rate' }) taxRate: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'discount_total', default: '0' }) discountTotal: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'line_total' }) lineTotal: string;
}

