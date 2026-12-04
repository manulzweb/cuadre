import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { CashShiftStatus } from '../domain/operations.enums.js';

@Entity('cash_shifts')
@Index(['cashRegisterId', 'status'])
export class CashShift extends BaseEntity {
  @Column('uuid', { name: 'cash_register_id' }) cashRegisterId: string;
  @Column('uuid', { name: 'opened_by' }) openedBy: string;
  @Column('uuid', { name: 'closed_by', nullable: true }) closedBy: string | null;
  @Column({ type: 'enum', enum: CashShiftStatus, default: CashShiftStatus.OPEN }) status: CashShiftStatus;
  @Column('numeric', { precision: 16, scale: 2, name: 'opening_cash' }) openingCash: string;
  @Column('numeric', { precision: 16, scale: 2, name: 'expected_cash', nullable: true }) expectedCash: string | null;
  @Column('numeric', { precision: 16, scale: 2, name: 'counted_cash', nullable: true }) countedCash: string | null;
  @Column('numeric', { precision: 16, scale: 2, name: 'cash_difference', nullable: true }) cashDifference: string | null;
  @Column({ length: 240, name: 'difference_reason', nullable: true }) differenceReason: string | null;
  @Column({ type: 'timestamptz', name: 'opened_at' }) openedAt: Date;
  @Column({ type: 'timestamptz', name: 'closed_at', nullable: true }) closedAt: Date | null;
}

