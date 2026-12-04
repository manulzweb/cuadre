import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CashController } from './controllers/cash.controller.js';
import { CustomerController } from './controllers/customer.controller.js';
import { ExpenseController } from './controllers/expense.controller.js';
import { SalesController } from './controllers/sales.controller.js';
import { CashMovement } from './entities/cash-movement.entity.js';
import { CashShift } from './entities/cash-shift.entity.js';
import { CustomerPayment } from './entities/customer-payment.entity.js';
import { Customer } from './entities/customer.entity.js';
import { Expense } from './entities/expense.entity.js';
import { SaleItem } from './entities/sale-item.entity.js';
import { SalePayment } from './entities/sale-payment.entity.js';
import { SaleReturnItem } from './entities/sale-return-item.entity.js';
import { SaleReturn } from './entities/sale-return.entity.js';
import { Sale } from './entities/sale.entity.js';
import { TenantUnitOfWork } from './infrastructure/tenant-unit-of-work.js';
import { CashService } from './services/cash.service.js';
import { CustomerService } from './services/customer.service.js';
import { ExpenseService } from './services/expense.service.js';
import { SalesService } from './services/sales.service.js';

export const OPERATION_ENTITIES = [Customer, CustomerPayment, CashShift, CashMovement, Sale, SaleItem, SalePayment, SaleReturn, SaleReturnItem, Expense];

@Module({
  imports: [TypeOrmModule.forFeature(OPERATION_ENTITIES)],
  controllers: [CustomerController, CashController, SalesController, ExpenseController],
  providers: [TenantUnitOfWork, CustomerService, CashService, SalesService, ExpenseService],
  exports: [TenantUnitOfWork, CustomerService, CashService, SalesService, ExpenseService],
})
export class OperationsModule {}
