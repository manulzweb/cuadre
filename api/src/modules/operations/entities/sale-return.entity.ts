import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { PaymentMethod } from '../domain/operations.enums.js';

@Entity('sale_returns')
export class SaleReturn extends BaseEntity {
  @Column('uuid', { name: 'sale_id' }) saleId: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'refund_total' }) refundTotal: string;
  @Column({ length: 240 }) reason: string;
  @Column('uuid', { name: 'authorized_by' }) authorizedBy: string;
  @Column('uuid', { name: 'created_by' }) createdBy: string;
  @Column('uuid', { name: 'shift_id' }) shiftId: string;
  @Column({ type: 'enum', enum: PaymentMethod, name: 'refund_method' }) refundMethod: PaymentMethod;
  @Column({ length: 120, nullable: true, name: 'reference_code' }) referenceCode: string | null;
}

