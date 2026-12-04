import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsHexColor,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

export class UpsertQuickAccessItemDto {
  @IsUUID()
  productId: string;

  @IsString()
  @Length(1, 80)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  label: string;

  @IsOptional()
  @IsHexColor()
  color?: string;

  @IsInt()
  @Min(0)
  @Max(32767)
  sortOrder = 0;

  @IsBoolean()
  enabled = true;
}

export class NormalizeWeightDto {
  @IsUUID()
  productId: string;

  @IsNumberString({ no_symbols: true })
  quantity: string;

  @IsOptional()
  @IsString()
  @Length(1, 12)
  unit?: string;
}

export interface WeighedLineContract {
  productId: string;
  quantity: string;
  unit: string;
  scale: 3;
}
