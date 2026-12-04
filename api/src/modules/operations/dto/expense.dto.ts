import { IsDateString, IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaymentMethod } from '../domain/operations.enums.js';

export class CreateExpenseDto {
  @IsString() @MaxLength(120) category: string;
  @IsString() @MaxLength(240) description: string;
  @Matches(/^\d+(\.\d{1,2})?$/) amount: string;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsDateString() incurredOn: string;
  @IsOptional() @IsString() @MaxLength(120) documentReference?: string;
}

export class VoidExpenseDto {
  @IsString() @MaxLength(240) reason: string;
}

