import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import {
  MembershipRole,
  MembershipStatus,
} from '../entities/platform.enums.js';

export class CreateMembershipDto {
  @IsUUID()
  tenantId: string;

  @IsUUID()
  userId: string;

  @IsEnum(MembershipRole)
  role: MembershipRole;

  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;
}
