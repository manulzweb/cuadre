import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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

export class CreateDiningTableDto {
  @IsString()
  @Length(1, 24)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  code: string;
  @IsString() @Length(1, 80) name: string;
  @IsInt() @Min(1) @Max(100) capacity = 4;
  @IsInt() @Min(0) @Max(32767) sortOrder = 0;
}

export class OpenRestaurantOrderDto {
  @IsUUID() tableId: string;
  @IsUUID() openedByUserId: string;
  @IsInt() @Min(1) @Max(100) guestCount = 1;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @Length(1, 1000) notes?: string;
}

export class ModifierDto {
  @IsString() @Length(1, 80) id: string;
  @IsString() @Length(1, 120) name: string;
  @IsNumberString() priceDelta: string;
}

export class AddRestaurantItemDto {
  @IsUUID() productId: string;
  @IsNumberString({ no_symbols: true }) quantity: string;
  @IsNumberString() unitPrice: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ModifierDto)
  modifiers: ModifierDto[] = [];
  @IsOptional() @IsString() @Length(1, 500) notes?: string;
}

export class SendKitchenCommandDto {
  @IsUUID() sentByUserId: string;
}

export class UpdateKitchenCommandDto {
  @IsIn(['PENDING', 'PREPARING', 'READY', 'DELIVERED', 'CANCELLED'])
  status: 'PENDING' | 'PREPARING' | 'READY' | 'DELIVERED' | 'CANCELLED';
}

export class BillAllocationDto {
  @IsString() @Length(1, 36) splitKey: string;
  @IsUUID() orderItemId: string;
  @IsNumberString({ no_symbols: true }) quantity: string;
}

export class PlanBillSplitDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BillAllocationDto)
  allocations: BillAllocationDto[];
}
