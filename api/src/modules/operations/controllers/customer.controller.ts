import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, type AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { CreateCustomerDto, CustomerPaymentDto } from '../dto/customer.dto.js';
import { CustomerService } from '../services/customer.service.js';

@Controller('customers')
export class CustomerController {
  constructor(private readonly customers: CustomerService) {}
  @Get() @Roles('OWNER', 'SUPERVISOR', 'CASHIER') list() { return this.customers.list(); }
  @Post() @Roles('OWNER', 'SUPERVISOR', 'CASHIER') create(@Body() dto: CreateCustomerDto) { return this.customers.create(dto); }
  @Post(':id/payments') @Roles('OWNER', 'SUPERVISOR', 'CASHIER')
  payment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CustomerPaymentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.customers.registerPayment(id, dto, String(user.id));
  }
}

