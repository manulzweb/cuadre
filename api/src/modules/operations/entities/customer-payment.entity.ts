import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { PaymentMethod } from '../domain/operations.enums.js';
import { Customer } from './customer.entity.js';

@Entity('customer_payments')
export class CustomerPayment extends BaseEntity {
  @Column('uuid', { name: 'customer_id' }) customerId: string;
  @ManyToOne(() => Customer, (customer) => customer.payments, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' }) customer: Customer;
  @Column('uuid', { name: 'shift_id' }) shiftId: string;
  @Column('numeric', { precision: 16, scale: 2 }) amount: string;
  @Column({ type: 'enum', enum: PaymentMethod }) method: PaymentMethod;
  @Column({ length: 120, nullable: true, name: 'reference_code' }) referenceCode: string | null;
  @Column('uuid', { name: 'recorded_by' }) recordedBy: string;
}

