import {
  IsEnum,
  IsISO31661Alpha2,
  IsISO4217CurrencyCode,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { TenantOperatingModel } from '../entities/platform.enums.js';

export class CreateTenantDto {
  @IsString()
  @Length(2, 160)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  taxId?: string;

  @IsEnum(TenantOperatingModel)
  operatingModel: TenantOperatingModel;

  @IsOptional()
  @IsObject()
  featureFlags?: Record<string, boolean>;

  @IsOptional()
  @Matches(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/)
  subdomain?: string;

  @IsISO4217CurrencyCode()
  currency: string = 'COP';

  @IsISO31661Alpha2()
  country: string = 'CO';
}
