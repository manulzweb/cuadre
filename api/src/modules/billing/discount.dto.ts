import { IsEnum, IsInt, IsISO8601, IsOptional, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

export enum DiscountType {
  Percent = 'PERCENT',
  Fixed = 'FIXED',
}

export enum DiscountDuration {
  FirstPeriod = 'FIRST_PERIOD',
  Recurring = 'RECURRING',
}

export class CreateSaasDiscountDto {
  @Matches(/^[A-Z0-9][A-Z0-9_-]{2,39}$/)
  code: string;

  @IsEnum(DiscountType)
  type: DiscountType;

  // Hundredths of a percentage point for PERCENT, currency minor units for FIXED.
  @Matches(/^[1-9][0-9]{0,11}$/)
  value: string;

  @IsEnum(DiscountDuration)
  duration: DiscountDuration;

  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-][0-9]{2}:[0-9]{2})$/)
  startsAt: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-][0-9]{2}:[0-9]{2})$/)
  endsAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  maxUses?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  maxUsesPerTenant?: number;

  @IsOptional()
  @IsUUID()
  assignedTenantId?: string;

  @Matches(/\S/)
  @MaxLength(240)
  reason: string;
}

export class DisableSaasDiscountDto {
  @Matches(/\S/)
  @MaxLength(240)
  reason: string;
}
