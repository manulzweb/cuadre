import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { CompleteSaleDto, CreateSaleDto, ReturnSaleDto, VoidSaleDto } from '../dto/sale.dto.js';
import { SalesService } from '../services/sales.service.js';

@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}
  @Post('park') @Roles('OWNER', 'SUPERVISOR', 'CASHIER', 'WAITER') park(@Body() dto: CreateSaleDto, @CurrentUser() user: AuthenticatedUser) { return this.sales.park(dto, String(user.id)); }
  @Post(':id/complete') @Roles('OWNER', 'SUPERVISOR', 'CASHIER') complete(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteSaleDto, @CurrentUser() user: AuthenticatedUser) { return this.sales.complete(id, dto, String(user.id)); }
  @Post(':id/returns') @Roles('OWNER', 'SUPERVISOR') returns(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReturnSaleDto, @CurrentUser() user: AuthenticatedUser) { return this.sales.returnItems(id, dto, String(user.id)); }
  @Post(':id/void') @Roles('OWNER', 'SUPERVISOR') void(@Param('id', ParseUUIDPipe) id: string, @Body() dto: VoidSaleDto, @CurrentUser() user: AuthenticatedUser) { return this.sales.void(id, dto, String(user.id)); }
  @Get(':id/receipt') @Roles('OWNER', 'SUPERVISOR', 'CASHIER', 'WAITER') receipt(@Param('id', ParseUUIDPipe) id: string) { return this.sales.receipt(id); }
}

