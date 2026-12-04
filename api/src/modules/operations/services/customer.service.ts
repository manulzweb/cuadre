import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CustomerStatus, CashMovementType, PaymentMethod } from '../domain/operations.enums.js';
import { asCents, fromCents } from '../domain/money.js';
import { Customer } from '../entities/customer.entity.js';
import { CustomerPayment } from '../entities/customer-payment.entity.js';
import { CashMovement } from '../entities/cash-movement.entity.js';
import { CashShift } from '../entities/cash-shift.entity.js';
import { CashShiftStatus } from '../domain/operations.enums.js';
import { CreateCustomerDto, CustomerPaymentDto } from '../dto/customer.dto.js';
import { TenantUnitOfWork } from '../infrastructure/tenant-unit-of-work.js';

@Injectable()
export class CustomerService {
  constructor(private readonly uow: TenantUnitOfWork) {}

  create(dto: CreateCustomerDto): Promise<Customer> {
    return this.uow.execute(async (manager) => {
      const duplicate = await manager.getRepository(Customer).findOneBy({ documentType: dto.documentType, documentNumber: dto.documentNumber });
      if (duplicate) throw new ConflictException({ code: 'CUSTOMER_DOCUMENT_EXISTS', message: 'Ya existe un cliente con ese documento' });
      const customer = manager.create(Customer, {
        ...dto,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        creditLimit: fromCents(asCents(dto.creditLimit ?? '0', 'creditLimit')),
        creditBalance: '0.00',
        status: CustomerStatus.ACTIVE,
      });
      return manager.save(customer);
    });
  }

  list(): Promise<Customer[]> {
    return this.uow.execute((manager) => manager.getRepository(Customer).find({ order: { name: 'ASC' } }));
  }

  registerPayment(customerId: string, dto: CustomerPaymentDto, actorId: string): Promise<CustomerPayment> {
    return this.uow.execute(async (manager) => {
      const customer = await manager.getRepository(Customer).findOne({ where: { id: customerId }, lock: { mode: 'pessimistic_write' } });
      if (!customer) throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Cliente no encontrado' });
      const shift = await manager.getRepository(CashShift).findOne({ where: { id: dto.shiftId }, lock: { mode: 'pessimistic_write' } });
      if (!shift || shift.status !== CashShiftStatus.OPEN) throw new ConflictException({ code: 'SHIFT_NOT_OPEN', message: 'El turno no está abierto' });
      const amount = asCents(dto.amount);
      const balance = asCents(customer.creditBalance);
      if (amount <= 0 || amount > balance) throw new BadRequestException({ code: 'PAYMENT_EXCEEDS_BALANCE', message: 'El abono debe ser positivo y no superar la cartera' });
      if (dto.method !== PaymentMethod.CASH && !dto.referenceCode) throw new BadRequestException({ code: 'PAYMENT_REFERENCE_REQUIRED', message: 'El medio digital requiere referencia' });
      customer.creditBalance = fromCents(balance - amount);
      await manager.save(customer);
      const payment = await manager.save(manager.create(CustomerPayment, {
        customerId, shiftId: dto.shiftId, amount: fromCents(amount), method: dto.method,
        referenceCode: dto.referenceCode ?? null, recordedBy: actorId,
      }));
      if (dto.method === PaymentMethod.CASH) {
        await manager.save(manager.create(CashMovement, {
          shiftId: dto.shiftId, type: CashMovementType.CUSTOMER_PAYMENT, amount: fromCents(amount),
          reason: 'Abono de cartera', recordedBy: actorId, sourceType: 'CUSTOMER_PAYMENT', sourceId: payment.id,
        }));
      }
      return payment;
    });
  }
}

