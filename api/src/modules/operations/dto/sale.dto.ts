import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';
import { PaymentMethod, ReturnDisposition } from '../domain/operations.enums.js';

export class SaleItemDto {
  @IsUUID() productId: string;
  @Matches(/^\d+(\.\d{1,3})?$/) quantity: string;
  @IsOptional() @Matches(/^\d+(\.\d{1,2})?$/) discount?: string;
}

export class SalePaymentDto {
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @Matches(/^\d+(\.\d{1,2})?$/) amount: string;
  @IsOptional() @IsString() @MaxLength(120) referenceCode?: string;
}

export class CreateSaleDto {
  @IsString() @MaxLength(80) idempotencyKey: string;
  @IsUUID() shiftId: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => SaleItemDto) items: SaleItemDto[];
  @IsOptional() @Matches(/^\d+(\.\d{1,2})?$/) orderDiscount?: string;
}

export class CompleteSaleDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => SalePaymentDto) payments: SalePaymentDto[];
}

export class ReturnItemDto {
  @IsUUID() saleItemId: string;
  @Matches(/^\d+(\.\d{1,3})?$/) quantity: string;
  @IsEnum(ReturnDisposition) disposition: ReturnDisposition;
}

export class ReturnSaleDto {
  @IsUUID() shiftId: string;
  @IsEnum(PaymentMethod) refundMethod: PaymentMethod;
  @IsOptional() @IsString() @MaxLength(120) referenceCode?: string;
  @IsString() @MaxLength(240) reason: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ReturnItemDto) items: ReturnItemDto[];
}

export class VoidSaleDto {
  @IsString() @MaxLength(240) reason: string;
}

