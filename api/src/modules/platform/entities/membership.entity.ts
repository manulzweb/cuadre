import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Tenant } from './tenant.entity.js';
import { PlatformUser } from './platform-user.entity.js';
import { MembershipRole, MembershipStatus } from './platform.enums.js';

@Entity({ schema: 'platform', name: 'memberships' })
@Index('uq_memberships_tenant_user', ['tenantId', 'userId'], { unique: true })
export class Membership extends BaseEntity {
  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => Tenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @ManyToOne(() => PlatformUser, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: PlatformUser;

  @Column({ type: 'enum', enum: MembershipRole })
  role: MembershipRole;

  @Column({
    type: 'enum',
    enum: MembershipStatus,
    default: MembershipStatus.Active,
  })
  status: MembershipStatus;

  @Column({ name: 'branch_scope', type: 'jsonb', nullable: true })
  branchScope?: string[] | null;
}
