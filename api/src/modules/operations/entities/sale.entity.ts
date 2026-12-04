import { Column, Entity, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { SaleStatus } from '../domain/operations.enums.js';
import { SaleItem } from './sale-item.entity.js';
import { SalePayment } from './sale-payment.entity.js';

@Entity('sales')
@Index(['idempotencyKey'], { unique: true })
@Index(['invoiceNumber'], { unique: true })
export class Sale extends BaseEntity {
  @Column({ length: 80, name: 'idempotency_key' }) idempotencyKey: string;
  @Column({ length: 64, name: 'request_hash' }) requestHash: string;
  @Column({ length: 60, name: 'invoice_number' }) invoiceNumber: string;
  @Column('uuid', { name: 'shift_id' }) shiftId: string;
  @Column('uuid', { name: 'customer_id', nullable: true }) customerId: string | null;
  @Column({ type: 'enum', enum: SaleStatus, default: SaleStatus.PARKED }) status: SaleStatus;
  @Column('numeric', { precision: 16, scale: 2 }) subtotal: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'tax_total' }) taxTotal: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'discount_total' }) discountTotal: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'grand_total' }) grandTotal: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'change_due', default: '0' }) changeDue: string;
  @Column({ length: 240, nullable: true, name: 'void_reason' }) voidReason: string | null;
  @Column('uuid', { nullable: true, name: 'void_authorized_by' }) voidAuthorizedBy: string | null;
  @Column('uuid', { name: 'created_by' }) createdBy: string;
  @Column({ type: 'timestamptz', name: 'completed_at', nullable: true }) completedAt: Date | null;
  @OneToMany(() => SaleItem, (item) => item.sale, { cascade: ['insert'] }) items: SaleItem[];
  @OneToMany(() => SalePayment, (payment) => payment.sale, { cascade: ['insert'] }) payments: SalePayment[];
}

