import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CashMovementDto, CloseShiftDto, OpenShiftDto } from '../dto/cash.dto.js';
import { CashMovement } from '../entities/cash-movement.entity.js';
import { CashShift } from '../entities/cash-shift.entity.js';
import { CashMovementType, CashShiftStatus, PaymentMethod, SaleStatus } from '../domain/operations.enums.js';
import { asCents, fromCents } from '../domain/money.js';
import { TenantUnitOfWork } from '../infrastructure/tenant-unit-of-work.js';

export interface ZReport {
  shiftId: string; openedAt: Date; closedAt: Date | null; salesTotal: string;
  paymentTotals: Record<string, string>; expectedCash: string; countedCash: string; difference: string;
}

@Injectable()
export class CashService {
  constructor(private readonly uow: TenantUnitOfWork) {}

  open(dto: OpenShiftDto, actorId: string): Promise<CashShift> {
    return this.uow.execute(async (manager) => {
      const open = await manager.getRepository(CashShift).findOneBy({ cashRegisterId: dto.cashRegisterId, status: CashShiftStatus.OPEN });
      if (open) throw new ConflictException({ code: 'REGISTER_ALREADY_OPEN', message: 'La caja ya tiene un turno abierto' });
      const opening = asCents(dto.openingCash, 'openingCash');
      if (opening < 0) throw new BadRequestException({ code: 'INVALID_OPENING_CASH', message: 'El fondo base no puede ser negativo' });
      return manager.save(manager.create(CashShift, {
        cashRegisterId: dto.cashRegisterId, openedBy: actorId, closedBy: null, status: CashShiftStatus.OPEN,
        openingCash: fromCents(opening), expectedCash: null, countedCash: null, cashDifference: null,
        differenceReason: null, openedAt: new Date(), closedAt: null,
      }));
    });
  }

  addMovement(shiftId: string, dto: CashMovementDto, actorId: string): Promise<CashMovement> {
    return this.uow.execute(async (manager) => {
      const shift = await manager.getRepository(CashShift).findOne({ where: { id: shiftId }, lock: { mode: 'pessimistic_write' } });
      if (!shift || shift.status !== CashShiftStatus.OPEN) throw new ConflictException({ code: 'SHIFT_NOT_OPEN', message: 'El turno no está abierto' });
      if (dto.type === CashMovementType.CUSTOMER_PAYMENT) throw new BadRequestException({ code: 'MOVEMENT_TYPE_RESERVED', message: 'Este tipo solo se genera desde abonos' });
      const amount = asCents(dto.amount);
      if (amount <= 0) throw new BadRequestException({ code: 'INVALID_AMOUNT', message: 'El monto debe ser positivo' });
      return manager.save(manager.create(CashMovement, {
        shiftId, type: dto.type, amount: fromCents(amount), reason: dto.reason, recordedBy: actorId,
        sourceType: null, sourceId: null,
      }));
    });
  }

  close(shiftId: string, dto: CloseShiftDto, actorId: string): Promise<ZReport> {
    return this.uow.execute(async (manager) => {
      const shift = await manager.getRepository(CashShift).findOne({ where: { id: shiftId }, lock: { mode: 'pessimistic_write' } });
      if (!shift) throw new NotFoundException({ code: 'SHIFT_NOT_FOUND', message: 'Turno no encontrado' });
      if (shift.status !== CashShiftStatus.OPEN) throw new ConflictException({ code: 'SHIFT_ALREADY_CLOSED', message: 'El turno ya fue cerrado' });
      const paymentRows = await manager.query<Array<{ method: string; total: string }>>(
        `SELECT sp.method, COALESCE(SUM(sp.amount),0)::text AS total FROM sale_payments sp
         JOIN sales s ON s.id=sp.sale_id WHERE s.shift_id=$1 AND s.status IN ($2,$3,$4) GROUP BY sp.method`,
        [shiftId, SaleStatus.COMPLETED, SaleStatus.PARTIALLY_REFUNDED, SaleStatus.REFUNDED],
      );
      const movementRows = await manager.query<Array<{ type: string; total: string }>>(
        `SELECT type, COALESCE(SUM(amount),0)::text AS total FROM cash_movements WHERE shift_id=$1 GROUP BY type`, [shiftId],
      );
      const payments = Object.fromEntries(paymentRows.map((row) => [row.method, row.total]));
      const movements = Object.fromEntries(movementRows.map((row) => [row.type, row.total]));
      const changeRows = await manager.query<Array<{ total: string }>>(
        `SELECT COALESCE(SUM(change_due),0)::text AS total FROM sales WHERE shift_id=$1 AND status IN ($2,$3,$4)`,
        [shiftId, SaleStatus.COMPLETED, SaleStatus.PARTIALLY_REFUNDED, SaleStatus.REFUNDED],
      );
      const expected = asCents(shift.openingCash)
        + asCents(payments[PaymentMethod.CASH] ?? '0')
        - asCents(changeRows[0]?.total ?? '0')
        + asCents(movements[CashMovementType.CASH_IN] ?? '0')
        + asCents(movements[CashMovementType.CUSTOMER_PAYMENT] ?? '0')
        - asCents(movements[CashMovementType.CASH_OUT] ?? '0');
      const counted = asCents(dto.countedCash, 'countedCash');
      const difference = counted - expected;
      if (difference !== 0 && !dto.differenceReason) throw new BadRequestException({ code: 'CASH_DIFFERENCE_REASON_REQUIRED', message: 'Debe indicar el motivo del sobrante o faltante' });
      const salesRow = await manager.query<Array<{ total: string }>>(
        `SELECT COALESCE(SUM(grand_total),0)::text AS total FROM sales WHERE shift_id=$1 AND status IN ($2,$3,$4)`,
        [shiftId, SaleStatus.COMPLETED, SaleStatus.PARTIALLY_REFUNDED, SaleStatus.REFUNDED],
      );
      shift.status = CashShiftStatus.CLOSED; shift.closedBy = actorId; shift.closedAt = new Date();
      shift.expectedCash = fromCents(expected); shift.countedCash = fromCents(counted);
      shift.cashDifference = fromCents(difference); shift.differenceReason = dto.differenceReason ?? null;
      await manager.save(shift);
      return { shiftId, openedAt: shift.openedAt, closedAt: shift.closedAt, salesTotal: salesRow[0]?.total ?? '0.00', paymentTotals: payments, expectedCash: shift.expectedCash, countedCash: shift.countedCash, difference: shift.cashDifference };
    });
  }
}
