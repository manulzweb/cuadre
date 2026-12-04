import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { PaymentMethod, PaymentStatus } from '../domain/operations.enums.js';
import { Sale } from './sale.entity.js';

@Entity('sale_payments')
export class SalePayment extends BaseEntity {
  @Column('uuid', { name: 'sale_id' }) saleId: string;
  @ManyToOne(() => Sale, (sale) => sale.payments, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'sale_id' }) sale: Sale;
  @Column({ type: 'enum', enum: PaymentMethod }) method: PaymentMethod;
  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.RECORDED }) status: PaymentStatus;
  @Column('numeric', { precision: 16, scale: 2 }) amount: string;
  @Column({ length: 120, nullable: true, name: 'reference_code' }) referenceCode: string | null;
}

