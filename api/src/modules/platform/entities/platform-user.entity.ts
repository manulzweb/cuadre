import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { PlatformUserStatus } from './platform.enums.js';

@Entity({ schema: 'platform', name: 'users' })
export class PlatformUser extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 320 })
  email: string;

  @Column({ name: 'display_name', type: 'varchar', length: 160 })
  displayName: string;

  @Index({ unique: true })
  @Column({ name: 'identity_id', type: 'varchar', length: 160 })
  identityId: string;

  @Column({
    type: 'enum',
    enum: PlatformUserStatus,
    default: PlatformUserStatus.Active,
  })
  status: PlatformUserStatus;

  @Column({ name: 'token_version', type: 'integer', default: 0 })
  tokenVersion: number;
}
