import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { CashMovementType } from '../domain/operations.enums.js';

@Entity('cash_movements')
export class CashMovement extends BaseEntity {
  @Column('uuid', { name: 'shift_id' }) shiftId: string;
  @Column({ type: 'enum', enum: CashMovementType }) type: CashMovementType;
  @Column('numeric', { precision: 16, scale: 2 }) amount: string;
  @Column({ length: 240 }) reason: string;
  @Column('uuid', { name: 'recorded_by' }) recordedBy: string;
  @Column({ length: 80, nullable: true, name: 'source_type' }) sourceType: string | null;
  @Column('uuid', { nullable: true, name: 'source_id' }) sourceId: string | null;
}

