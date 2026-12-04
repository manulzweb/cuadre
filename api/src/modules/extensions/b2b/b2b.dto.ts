import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateQuoteDto {
  @IsString() @Length(1, 40) quoteNumber: string;
  @IsUUID() customerId: string;
  @IsDateString() expiresAt: string;
  @IsOptional() @IsString() @Length(3, 3) currency = 'COP';
  @IsOptional() @IsString() @Length(1, 2000) notes?: string;
}

export class AddQuoteItemDto {
  @IsUUID() productId: string;
  @IsString() @Length(1, 180) productName: string;
  @IsOptional() @IsString() @Length(1, 80) sku?: string;
  @IsNumberString({ no_symbols: true }) quantity: string;
  @IsNumberString() unitPrice: string;
  @IsOptional() @IsNumberString() discountAmount = '0.00';
  @IsOptional() @IsNumberString() taxRate = '0.0000';
}

export class ChangeQuoteStatusDto {
  @IsIn(['SENT', 'ACCEPTED', 'CANCELLED']) status:
    'SENT' | 'ACCEPTED' | 'CANCELLED';
}

export class RequestQuoteConversionDto {
  @IsOptional() @IsUUID() shiftId?: string;
}

export class CompleteQuoteConversionDto {
  @IsUUID() saleId: string;
}

export class DeliveryItemDto {
  @IsUUID() productId: string;
  @IsString() @Length(1, 180) name: string;
  @IsNumberString({ no_symbols: true }) quantity: string;
  @IsString() @Length(1, 24) unit: string;
}

export class CreateDeliveryNoteDto {
  @IsString() @Length(1, 40) noteNumber: string;
  @IsUUID() customerId: string;
  @IsIn(['QUOTE', 'SALE']) sourceType: 'QUOTE' | 'SALE';
  @IsUUID() sourceId: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => DeliveryItemDto)
  items: DeliveryItemDto[];
  @IsString() @Length(1, 1000) deliveryAddress: string;
}

export class DeliverNoteDto {
  @IsString() @Length(1, 160) receivedBy: string;
}

export class UpsertCreditProfileDto {
  @IsNumberString() creditLimit: string;
  @IsOptional() @IsBoolean() blocked = false;
  @IsInt() @Min(0) @Max(3650) paymentTermDays = 0;
}

export class CreditEligibilityDto {
  @IsNumberString() amount: string;
}
