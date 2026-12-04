import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsEnum, IsOptional, IsString, IsUUID, Length, Matches, ValidateNested } from 'class-validator';
import { COST_PATTERN, QUANTITY_PATTERN } from '../../catalog/dto/catalog.dto.js';
import { InventoryMovementType } from '../entities/inventory.entities.js';

export class CreateSupplierDto {
  @IsString() @Length(1, 180) name: string;
  @IsOptional() @IsString() @Length(1, 40) taxId?: string;
  @IsOptional() @IsEmail() @Length(1, 180) email?: string;
  @IsOptional() @IsString() @Length(1, 40) phone?: string;
}

export class PurchaseItemDto {
  @IsUUID() productId: string;
  @Matches(QUANTITY_PATTERN) quantity: string;
  @Matches(COST_PATTERN) unitCost: string;
}

export class ReceivePurchaseDto {
  @IsOptional() @IsUUID() supplierId?: string;
  @IsOptional() @IsString() @Length(1, 80) invoiceNumber?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => PurchaseItemDto)
  items: PurchaseItemDto[];
}

export class AdjustInventoryDto {
  @IsUUID() productId: string;
  @Matches(/^-?\d{1,15}(\.\d{1,3})?$/) quantityDelta: string;
  @IsEnum(InventoryMovementType) type: InventoryMovementType;
  @IsString() @Length(3, 500) reason: string;
}
