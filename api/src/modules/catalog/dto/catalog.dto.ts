import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductType } from '../entities/catalog.entities.js';

export const MONEY_PATTERN = /^\d{1,16}(\.\d{1,2})?$/;
export const COST_PATTERN = /^\d{1,14}(\.\d{1,4})?$/;
export const QUANTITY_PATTERN = /^\d{1,15}(\.\d{1,3})?$/;

export class CreateCategoryDto {
  @IsString() @Length(1, 120) name: string;
  @IsOptional() @IsString() @Length(0, 1000) description?: string;
}

export class CreateTaxDto {
  @IsString() @Length(1, 40) code: string;
  @IsString() @Length(1, 120) name: string;
  @Matches(/^\d{1,3}(\.\d{1,4})?$/) rate: string;
  @IsOptional() @IsBoolean() isIncluded?: boolean;
}

export class CreateUnitDto {
  @IsString() @Length(1, 20) code: string;
  @IsString() @Length(1, 80) name: string;
  @IsOptional() @IsBoolean() allowsDecimals?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(3) decimalPlaces?: number;
}

export class CreatePresentationDto {
  @IsString() @Length(1, 100) name: string;
  @IsOptional() @IsString() @Length(1, 80) barcode?: string;
  @Matches(QUANTITY_PATTERN) conversionFactor: string;
  @IsOptional() @Matches(MONEY_PATTERN) salePrice?: string;
}

export class BundleComponentDto {
  @IsUUID() componentId: string;
  @Matches(QUANTITY_PATTERN) quantity: string;
}

export class VolumePriceDto {
  @Matches(QUANTITY_PATTERN) minimumQuantity: string;
  @Matches(MONEY_PATTERN) unitPrice: string;
}

export class CreateProductDto {
  @IsString() @Length(1, 180) name: string;
  @IsString() @Length(1, 80) sku: string;
  @IsOptional() @IsString() @Length(1, 80) barcode?: string;
  @IsOptional() @IsEnum(ProductType) type?: ProductType;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() taxId?: string;
  @IsUUID() unitId: string;
  @Matches(MONEY_PATTERN) salePrice: string;
  @IsOptional() @Matches(QUANTITY_PATTERN) minimumStock?: string;
  @IsOptional() @IsBoolean() tracksInventory?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => CreatePresentationDto)
  presentations?: CreatePresentationDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => BundleComponentDto)
  components?: BundleComponentDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => VolumePriceDto)
  volumePrices?: VolumePriceDto[];
}

export class UpdateProductDto {
  @IsOptional() @IsString() @Length(1, 180) name?: string;
  @IsOptional() @IsString() @Length(1, 80) barcode?: string | null;
  @IsOptional() @IsUUID() categoryId?: string | null;
  @IsOptional() @IsUUID() taxId?: string | null;
  @IsOptional() @Matches(MONEY_PATTERN) salePrice?: string;
  @IsOptional() @Matches(QUANTITY_PATTERN) minimumStock?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ProductQueryDto {
  @IsOptional() @IsString() @Length(1, 120) search?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @Transform(({ value }) => value === 'true') @IsBoolean() lowStock?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 30;
}

export class ImportCatalogDto {
  @IsString() @Length(1, 2_000_000) csv: string;
}
