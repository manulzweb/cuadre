import { IsEnum } from 'class-validator';
import { TenantStatus } from '../entities/platform.enums.js';

export class UpdateTenantStatusDto {
  @IsEnum(TenantStatus)
  status: TenantStatus;
}
