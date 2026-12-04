import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { CashMovementType } from '../domain/operations.enums.js';

export class OpenShiftDto {
  @IsUUID() cashRegisterId: string;
  @Matches(/^\d+(\.\d{1,2})?$/) openingCash: string;
}

export class CashMovementDto {
  @IsEnum(CashMovementType) type: CashMovementType;
  @Matches(/^\d+(\.\d{1,2})?$/) amount: string;
  @IsString() @MaxLength(240) reason: string;
}

export class CloseShiftDto {
  @Matches(/^\d+(\.\d{1,2})?$/) countedCash: string;
  @IsOptional() @IsString() @MaxLength(240) differenceReason?: string;
}

