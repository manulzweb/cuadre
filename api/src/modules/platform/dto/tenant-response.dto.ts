import {
  TenantOperatingModel,
  TenantStatus,
} from '../entities/platform.enums.js';

export class TenantResponseDto {
  id: string;
  name: string;
  taxId?: string | null;
  operatingModel: TenantOperatingModel;
  featureFlags: Record<string, boolean>;
  status: TenantStatus;
  subdomain?: string | null;
  currency: string;
  country: string;
  createdAt: Date;
  updatedAt: Date;
}
