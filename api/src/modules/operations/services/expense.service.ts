import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateExpenseDto, VoidExpenseDto } from '../dto/expense.dto.js';
import { ExpenseStatus } from '../domain/operations.enums.js';
import { asCents, fromCents } from '../domain/money.js';
import { Expense } from '../entities/expense.entity.js';
import { TenantUnitOfWork } from '../infrastructure/tenant-unit-of-work.js';

@Injectable()
export class ExpenseService {
  constructor(private readonly uow: TenantUnitOfWork) {}

  create(dto: CreateExpenseDto, actorId: string): Promise<Expense> {
    return this.uow.execute((manager) => manager.save(manager.create(Expense, {
      ...dto, amount: fromCents(asCents(dto.amount)), documentReference: dto.documentReference ?? null,
      recordedBy: actorId, status: ExpenseStatus.ACTIVE, voidReason: null,
    })));
  }

  list(): Promise<Expense[]> {
    return this.uow.execute((manager) => manager.getRepository(Expense).find({ order: { incurredOn: 'DESC', createdAt: 'DESC' } }));
  }

  void(id: string, dto: VoidExpenseDto): Promise<Expense> {
    return this.uow.execute(async (manager) => {
      const expense = await manager.getRepository(Expense).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!expense) throw new NotFoundException({ code: 'EXPENSE_NOT_FOUND', message: 'Gasto no encontrado' });
      if (expense.status !== ExpenseStatus.ACTIVE) throw new ConflictException({ code: 'EXPENSE_ALREADY_VOIDED', message: 'El gasto ya fue anulado' });
      expense.status = ExpenseStatus.VOIDED; expense.voidReason = dto.reason;
      return manager.save(expense);
    });
  }
}

