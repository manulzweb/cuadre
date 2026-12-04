import { IsEmail, IsEnum, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import { PaymentMethod } from '../domain/operations.enums.js';

export class CreateCustomerDto {
  @IsString() @MaxLength(20) documentType: string;
  @IsString() @MaxLength(40) documentNumber: string;
  @IsString() @MaxLength(160) name: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @Matches(/^\d+(\.\d{1,2})?$/) creditLimit?: string;
}

export class CustomerPaymentDto {
  @IsUUID() shiftId: string;
  @Matches(/^\d+(\.\d{1,2})?$/) amount: string;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @IsString() @Length(1, 120) referenceCode?: string;
}

