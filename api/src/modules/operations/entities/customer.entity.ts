import { Column, Entity, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { CustomerStatus } from '../domain/operations.enums.js';
import { CustomerPayment } from './customer-payment.entity.js';

@Entity('customers')
@Index(['documentType', 'documentNumber'], { unique: true })
export class Customer extends BaseEntity {
  @Column({ length: 20, name: 'document_type', default: 'CC' }) documentType: string;
  @Column({ length: 40, name: 'document_number' }) documentNumber: string;
  @Column({ length: 160 }) name: string;
  @Column({ length: 190, nullable: true }) email: string | null;
  @Column({ length: 30, nullable: true }) phone: string | null;
  @Column({ type: 'enum', enum: CustomerStatus, default: CustomerStatus.ACTIVE }) status: CustomerStatus;
  @Column('numeric', { precision: 16, scale: 2, name: 'credit_limit', default: '0' }) creditLimit: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'credit_balance', default: '0' }) creditBalance: string;
  @OneToMany(() => CustomerPayment, (payment) => payment.customer) payments: CustomerPayment[];
}

