import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsString, IsUrl, MaxLength, ValidateIf } from 'class-validator';

export const TENANT_PAYMENT_METHODS = ['CASH', 'CARD', 'TRANSFER', 'NEQUI', 'BREB', 'CREDIT'] as const;
type TenantPaymentMethod = (typeof TENANT_PAYMENT_METHODS)[number];

export class UpdateSettingsDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(240)
  ticketHeader?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(240)
  ticketFooter?: string;

  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsUrl({ protocols: ['https'], require_protocol: true, require_valid_protocol: true, disallow_auth: true })
  @MaxLength(1024)
  ticketLogoUrl?: string | null;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(TENANT_PAYMENT_METHODS.length)
  @ArrayUnique()
  @IsIn(TENANT_PAYMENT_METHODS, { each: true })
  paymentMethods?: TenantPaymentMethod[];

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsIn([true, false, 'true', 'false'])
  allowNegativeStock?: boolean | 'true' | 'false';
}
