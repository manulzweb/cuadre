import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { CashMovementDto, CloseShiftDto, OpenShiftDto } from '../dto/cash.dto.js';
import { CashService } from '../services/cash.service.js';

@Controller('cash-shifts')
export class CashController {
  constructor(private readonly cash: CashService) {}
  @Post() @Roles('OWNER', 'SUPERVISOR', 'CASHIER') open(@Body() dto: OpenShiftDto, @CurrentUser() user: AuthenticatedUser) { return this.cash.open(dto, String(user.id)); }
  @Post(':id/movements') @Roles('OWNER', 'SUPERVISOR', 'CASHIER')
  movement(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CashMovementDto, @CurrentUser() user: AuthenticatedUser) { return this.cash.addMovement(id, dto, String(user.id)); }
  @Post(':id/close') @Roles('OWNER', 'SUPERVISOR', 'CASHIER')
  close(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseShiftDto, @CurrentUser() user: AuthenticatedUser) { return this.cash.close(id, dto, String(user.id)); }
}

