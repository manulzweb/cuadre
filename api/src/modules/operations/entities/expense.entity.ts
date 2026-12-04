import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { ExpenseStatus, PaymentMethod } from '../domain/operations.enums.js';

@Entity('expenses')
export class Expense extends BaseEntity {
  @Column({ length: 120 }) category: string;
  @Column({ length: 240 }) description: string;
  @Column('numeric', { precision: 16, scale: 2 }) amount: string;
  @Column({ type: 'enum', enum: PaymentMethod }) method: PaymentMethod;
  @Column({ type: 'enum', enum: ExpenseStatus, default: ExpenseStatus.ACTIVE }) status: ExpenseStatus;
  @Column({ type: 'date', name: 'incurred_on' }) incurredOn: string;
  @Column({ length: 120, nullable: true, name: 'document_reference' }) documentReference: string | null;
  @Column('uuid', { name: 'recorded_by' }) recordedBy: string;
  @Column({ length: 240, nullable: true, name: 'void_reason' }) voidReason: string | null;
}
