import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { CreateExpenseDto, VoidExpenseDto } from '../dto/expense.dto.js';
import { ExpenseService } from '../services/expense.service.js';

@Controller('expenses')
export class ExpenseController {
  constructor(private readonly expenses: ExpenseService) {}
  @Get() @Roles('OWNER', 'SUPERVISOR') list() { return this.expenses.list(); }
  @Post() @Roles('OWNER', 'SUPERVISOR') create(@Body() dto: CreateExpenseDto, @CurrentUser() user: AuthenticatedUser) { return this.expenses.create(dto, String(user.id)); }
  @Post(':id/void') @Roles('OWNER', 'SUPERVISOR') void(@Param('id', ParseUUIDPipe) id: string, @Body() dto: VoidExpenseDto) { return this.expenses.void(id, dto); }
}

