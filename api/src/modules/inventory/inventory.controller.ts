import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { AdjustInventoryDto, CreateSupplierDto, ReceivePurchaseDto } from './dto/inventory.dto.js';
import { InventoryService } from './inventory.service.js';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('suppliers') @Roles('OWNER', 'ADMIN', 'SUPERVISOR')
  listSuppliers() { return this.inventory.listSuppliers(); }

  @Post('suppliers') @Roles('OWNER', 'ADMIN', 'SUPERVISOR')
  createSupplier(@Body() dto: CreateSupplierDto) { return this.inventory.createSupplier(dto); }

  @Post('purchases/receive') @Roles('OWNER', 'ADMIN', 'SUPERVISOR')
  receivePurchase(@Body() dto: ReceivePurchaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.inventory.receivePurchase(dto, actorId(user));
  }

  @Post('adjustments') @Roles('OWNER', 'ADMIN', 'SUPERVISOR')
  adjust(@Body() dto: AdjustInventoryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.inventory.adjust(dto, actorId(user));
  }

  @Get('products/:productId/kardex') @Roles('OWNER', 'ADMIN', 'SUPERVISOR')
  kardex(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) { return this.inventory.kardex(productId, limit); }
}

function actorId(user: AuthenticatedUser): string {
  const value = user?.id;
  if (!value) throw new Error('Authenticated actor missing');
  return String(value);
}
