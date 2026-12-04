import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { CompleteSaleDto, CreateSaleDto, ReturnSaleDto, VoidSaleDto } from '../dto/sale.dto.js';
import { ReceiptDto } from '../dto/receipt.dto.js';
import { CashMovementType, CashShiftStatus, CustomerStatus, PaymentMethod, PaymentStatus, ReturnDisposition, SaleStatus } from '../domain/operations.enums.js';
import { asCents, fromCents } from '../domain/money.js';
import { CashMovement } from '../entities/cash-movement.entity.js';
import { CashShift } from '../entities/cash-shift.entity.js';
import { Customer } from '../entities/customer.entity.js';
import { SaleItem } from '../entities/sale-item.entity.js';
import { SalePayment } from '../entities/sale-payment.entity.js';
import { SaleReturnItem } from '../entities/sale-return-item.entity.js';
import { SaleReturn } from '../entities/sale-return.entity.js';
import { Sale } from '../entities/sale.entity.js';
import { TenantUnitOfWork } from '../infrastructure/tenant-unit-of-work.js';

type ProductRow = {
  id: string; name: string; type: string; sale_price: string; average_cost: string; tax_rate: string;
  tax_included: boolean; stock_quantity: string; tracks_inventory: boolean; is_active: boolean;
};
type OperationSettings = { allow_negative_stock: boolean; payment_methods: string[] };
export type PublicSale = Omit<Sale, 'items' | 'payments'> & {
  items: Array<{
    id: string; saleId: string; productId: string; productName: string; quantity: string;
    returnedQuantity: string; unitPrice: string; taxRate: string; discountTotal: string;
    lineTotal: string; createdAt: Date; updatedAt: Date;
  }>;
  payments: SalePayment[];
};

@Injectable()
export class SalesService {
  constructor(private readonly uow: TenantUnitOfWork) {}

  park(dto: CreateSaleDto, actorId: string): Promise<PublicSale> {
    return this.uow.execute(async (manager) => {
      const requestHash = createHash('sha256').update(JSON.stringify(dto)).digest('hex');
      const existing = await manager.getRepository(Sale).findOne({ where: { idempotencyKey: dto.idempotencyKey }, relations: { items: true, payments: true } });
      if (existing) {
        if (existing.requestHash !== requestHash) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'La clave de idempotencia ya fue usada con otra solicitud' });
        return this.toPublic(existing);
      }
      const shift = await manager.getRepository(CashShift).findOne({ where: { id: dto.shiftId }, lock: { mode: 'pessimistic_read' } });
      if (!shift || shift.status !== CashShiftStatus.OPEN) throw new ConflictException({ code: 'SHIFT_NOT_OPEN', message: 'Debe abrir un turno antes de vender' });
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`parked:${actorId}`]);
      const parked = await manager.getRepository(Sale).countBy({ createdBy: actorId, status: SaleStatus.PARKED });
      if (parked >= 10) throw new ConflictException({ code: 'PARKED_SALE_LIMIT', message: 'Solo se permiten 10 ventas en espera por usuario' });
      const items: SaleItem[] = [];
      let subtotal = 0, taxTotal = 0, lineDiscounts = 0;
      for (const requested of dto.items) {
        const rows = await manager.query<ProductRow[]>(
          `SELECT p.id,p.name,p.type,p.sale_price,p.average_cost,COALESCE(t.rate,0)::text AS tax_rate,
           COALESCE(t.is_included,false) AS tax_included,p.stock_quantity,p.tracks_inventory,p.is_active
           FROM products p LEFT JOIN taxes t ON t.id=p.tax_id WHERE p.id=$1 AND p.deleted_at IS NULL`, [requested.productId],
        );
        const product = rows[0];
        if (!product?.is_active) throw new BadRequestException({ code: 'PRODUCT_UNAVAILABLE', message: `Producto ${requested.productId} no disponible` });
        const quantity = Number(requested.quantity);
        const volumeRows = await manager.query<Array<{ unit_price: string }>>(
          `SELECT unit_price FROM volume_prices WHERE product_id=$1 AND minimum_quantity<=$2 ORDER BY minimum_quantity DESC LIMIT 1`,
          [requested.productId, requested.quantity],
        );
        const effectivePrice = volumeRows[0]?.unit_price ?? product.sale_price;
        const base = Math.round(asCents(effectivePrice, 'salePrice') * quantity);
        const discount = asCents(requested.discount ?? '0', 'discount');
        if (quantity <= 0 || !Number.isFinite(quantity) || discount < 0 || discount > base) throw new BadRequestException({ code: 'INVALID_SALE_ITEM', message: 'Cantidad o descuento inválido' });
        const net = base - discount;
        const rate = Number(product.tax_rate);
        if (!Number.isFinite(rate) || rate < 0) throw new BadRequestException({ code: 'INVALID_TAX_RATE', message: 'Impuesto de producto inválido' });
        const tax = product.tax_included ? net - Math.round(net / (1 + rate / 100)) : Math.round(net * rate / 100);
        subtotal += product.tax_included ? net - tax : net; taxTotal += tax; lineDiscounts += discount;
        items.push(manager.create(SaleItem, {
          productId: product.id, productName: product.name, quantity: requested.quantity, returnedQuantity: '0.000',
          unitPrice: fromCents(asCents(effectivePrice)), unitCost: fromCents(asCents(product.average_cost)), taxRate: product.tax_rate,
          discountTotal: fromCents(discount), lineTotal: fromCents(product.tax_included ? net : net + tax),
        }));
      }
      const orderDiscount = asCents(dto.orderDiscount ?? '0', 'orderDiscount');
      if (orderDiscount < 0 || orderDiscount > subtotal) throw new BadRequestException({ code: 'INVALID_ORDER_DISCOUNT', message: 'Descuento total inválido' });
      // Tax is based on item discounts. Order discount is recorded separately; a fiscal adapter may apportion it before DIAN issuance.
      const total = subtotal + taxTotal - orderDiscount;
      const sequence = await manager.query<Array<{ value: string }>>(`SELECT nextval('invoice_number_seq')::text AS value`);
      const sale = manager.create(Sale, {
        idempotencyKey: dto.idempotencyKey, requestHash, invoiceNumber: `POS-${sequence[0]!.value.padStart(10, '0')}`,
        shiftId: dto.shiftId, customerId: dto.customerId ?? null, status: SaleStatus.PARKED,
        subtotal: fromCents(subtotal), taxTotal: fromCents(taxTotal), discountTotal: fromCents(lineDiscounts + orderDiscount),
        grandTotal: fromCents(total), changeDue: '0.00', voidReason: null, voidAuthorizedBy: null,
        createdBy: actorId, completedAt: null, items, payments: [],
      });
      return this.toPublic(await manager.save(sale));
    });
  }

  complete(saleId: string, dto: CompleteSaleDto, actorId: string): Promise<PublicSale> {
    return this.uow.execute(async (manager) => {
      const sale = await manager.getRepository(Sale).findOne({ where: { id: saleId }, lock: { mode: 'pessimistic_write' } });
      if (!sale) throw new NotFoundException({ code: 'SALE_NOT_FOUND', message: 'Venta no encontrada' });
      sale.items = await manager.getRepository(SaleItem).findBy({ saleId });
      sale.payments = await manager.getRepository(SalePayment).findBy({ saleId });
      if (sale.status !== SaleStatus.PARKED) throw new ConflictException({ code: 'SALE_NOT_PARKED', message: 'La venta ya fue procesada' });
      const shift = await manager.getRepository(CashShift).findOne({ where: { id: sale.shiftId }, lock: { mode: 'pessimistic_read' } });
      if (!shift || shift.status !== CashShiftStatus.OPEN) throw new ConflictException({ code: 'SHIFT_NOT_OPEN', message: 'El turno ya no está abierto' });
      const settings = await this.getOperationSettings(manager);
      const total = asCents(sale.grandTotal); let tendered = 0, cash = 0, credit = 0;
      for (const payment of dto.payments) {
        if (!settings.payment_methods.includes(payment.method)) throw new BadRequestException({ code: 'PAYMENT_METHOD_DISABLED', message: `El medio ${payment.method} no está habilitado` });
        const amount = asCents(payment.amount);
        if (amount <= 0) throw new BadRequestException({ code: 'INVALID_PAYMENT_AMOUNT', message: 'Los pagos deben ser positivos' });
        if (![PaymentMethod.CASH, PaymentMethod.CREDIT].includes(payment.method) && !payment.referenceCode) throw new BadRequestException({ code: 'PAYMENT_REFERENCE_REQUIRED', message: 'El pago digital requiere referencia' });
        tendered += amount; if (payment.method === PaymentMethod.CASH) cash += amount; if (payment.method === PaymentMethod.CREDIT) credit += amount;
      }
      const nonCash = tendered - cash;
      if (tendered < total || nonCash > total || tendered - total > cash) throw new BadRequestException({ code: 'PAYMENT_TOTAL_MISMATCH', message: 'La suma de pagos es inválida o el cambio supera el efectivo entregado' });
      if (credit > 0) await this.applyCredit(manager, sale, credit);
      for (const item of sale.items) await this.applySaleStock(manager, item, sale.id, actorId, settings.allow_negative_stock);
      sale.payments = dto.payments.map((payment) => manager.create(SalePayment, {
        method: payment.method, status: payment.method === PaymentMethod.CASH || payment.method === PaymentMethod.CREDIT ? PaymentStatus.RECORDED : PaymentStatus.PENDING,
        amount: fromCents(asCents(payment.amount)), referenceCode: payment.referenceCode ?? null,
      }));
      sale.changeDue = fromCents(tendered - total); sale.status = SaleStatus.COMPLETED; sale.completedAt = new Date();
      return this.toPublic(await manager.save(sale));
    });
  }

  returnItems(saleId: string, dto: ReturnSaleDto, actorId: string): Promise<SaleReturn> {
    return this.uow.execute(async (manager) => {
      const sale = await manager.getRepository(Sale).findOne({ where: { id: saleId }, lock: { mode: 'pessimistic_write' } });
      if (!sale || ![SaleStatus.COMPLETED, SaleStatus.PARTIALLY_REFUNDED].includes(sale.status)) throw new ConflictException({ code: 'SALE_NOT_RETURNABLE', message: 'La venta no admite devolución' });
      sale.items = await manager.getRepository(SaleItem).findBy({ saleId });
      if (dto.shiftId !== sale.shiftId) throw new BadRequestException({ code: 'RETURN_SHIFT_MISMATCH', message: 'La devolución debe registrarse en el turno original' });
      const shift = await manager.getRepository(CashShift).findOne({ where: { id: dto.shiftId, status: CashShiftStatus.OPEN }, lock: { mode: 'pessimistic_write' } });
      if (!shift) throw new ConflictException({ code: 'SHIFT_NOT_OPEN', message: 'El turno original no está abierto' });
      if (dto.refundMethod !== PaymentMethod.CASH && !dto.referenceCode) throw new BadRequestException({ code: 'PAYMENT_REFERENCE_REQUIRED', message: 'El reembolso digital requiere referencia' });
      let refund = 0; const returnItems: SaleReturnItem[] = [];
      for (const requested of dto.items) {
        const item = sale.items.find((candidate) => candidate.id === requested.saleItemId);
        if (!item) throw new BadRequestException({ code: 'SALE_ITEM_NOT_FOUND', message: 'Ítem de venta no encontrado' });
        const quantity = Number(requested.quantity); const available = Number(item.quantity) - Number(item.returnedQuantity);
        if (quantity <= 0 || quantity > available) throw new BadRequestException({ code: 'INVALID_RETURN_QUANTITY', message: 'Cantidad de devolución inválida' });
        const itemRefund = Math.round(asCents(item.lineTotal) * quantity / Number(item.quantity)); refund += itemRefund;
        item.returnedQuantity = (Number(item.returnedQuantity) + quantity).toFixed(3); await manager.save(item);
        const entity = manager.create(SaleReturnItem, { saleItemId: item.id, quantity: requested.quantity, refundAmount: fromCents(itemRefund), disposition: requested.disposition });
        returnItems.push(entity);
        if (requested.disposition === ReturnDisposition.RESTOCK) await this.restoreSaleStock(manager, item, quantity, sale.id, actorId, 'RETURN');
      }
      const returned = manager.create(SaleReturn, {
        saleId: sale.id, refundTotal: fromCents(refund), reason: dto.reason, authorizedBy: actorId,
        createdBy: actorId, shiftId: dto.shiftId, refundMethod: dto.refundMethod, referenceCode: dto.referenceCode ?? null,
      });
      await manager.save(returned);
      for (const item of returnItems) { item.returnId = returned.id; await manager.save(item); }
      if (dto.refundMethod === PaymentMethod.CASH) await manager.save(manager.create(CashMovement, {
        shiftId: dto.shiftId, type: CashMovementType.CASH_OUT, amount: fromCents(refund), reason: `Devolución ${sale.invoiceNumber}`,
        recordedBy: actorId, sourceType: 'SALE_RETURN', sourceId: returned.id,
      }));
      sale.status = sale.items.every((item) => Number(item.returnedQuantity) >= Number(item.quantity)) ? SaleStatus.REFUNDED : SaleStatus.PARTIALLY_REFUNDED;
      await manager.save(sale); return returned;
    });
  }

  void(saleId: string, dto: VoidSaleDto, actorId: string): Promise<PublicSale> {
    return this.uow.execute(async (manager) => {
      const sale = await manager.getRepository(Sale).findOne({ where: { id: saleId }, lock: { mode: 'pessimistic_write' } });
      if (!sale || sale.status !== SaleStatus.COMPLETED) throw new ConflictException({ code: 'SALE_NOT_VOIDABLE', message: 'Solo una venta completada sin devoluciones puede anularse' });
      sale.items = await manager.getRepository(SaleItem).findBy({ saleId });
      sale.payments = await manager.getRepository(SalePayment).findBy({ saleId });
      const shift = await manager.getRepository(CashShift).findOne({ where: { id: sale.shiftId, status: CashShiftStatus.OPEN }, lock: { mode: 'pessimistic_write' } });
      if (!shift) throw new ConflictException({ code: 'SHIFT_NOT_OPEN', message: 'La anulación requiere el turno original abierto' });
      for (const item of sale.items) await this.restoreSaleStock(manager, item, Number(item.quantity), sale.id, actorId, 'VOID');
      const credit = sale.payments.filter((p) => p.method === PaymentMethod.CREDIT).reduce((sum, p) => sum + asCents(p.amount), 0);
      if (credit && sale.customerId) {
        const customer = await manager.getRepository(Customer).findOne({ where: { id: sale.customerId }, lock: { mode: 'pessimistic_write' } });
        if (customer) { customer.creditBalance = fromCents(Math.max(0, asCents(customer.creditBalance) - credit)); await manager.save(customer); }
      }
      for (const payment of sale.payments) { payment.status = PaymentStatus.REFUNDED; await manager.save(payment); }
      sale.status = SaleStatus.VOIDED; sale.voidReason = dto.reason; sale.voidAuthorizedBy = actorId;
      return this.toPublic(await manager.save(sale));
    });
  }

  receipt(saleId: string): Promise<ReceiptDto> {
    return this.uow.execute(async (manager) => {
      const sale = await manager.getRepository(Sale).findOne({ where: { id: saleId }, relations: { items: true, payments: true } });
      if (!sale) throw new NotFoundException({ code: 'SALE_NOT_FOUND', message: 'Venta no encontrada' });
      return { invoiceNumber: sale.invoiceNumber, status: sale.status, issuedAt: sale.completedAt,
        totals: { subtotal: sale.subtotal, taxes: sale.taxTotal, discounts: sale.discountTotal, grandTotal: sale.grandTotal, change: sale.changeDue },
        payments: sale.payments.map((p) => ({ method: p.method, amount: p.amount, referenceCode: p.referenceCode })),
        items: sale.items.map((i) => ({ name: i.productName, quantity: i.quantity, unitPrice: i.unitPrice, total: i.lineTotal })),
      };
    });
  }

  private async applyCredit(manager: EntityManager, sale: Sale, amount: number): Promise<void> {
    if (!sale.customerId) throw new BadRequestException({ code: 'CUSTOMER_REQUIRED_FOR_CREDIT', message: 'La venta a crédito requiere cliente' });
    const customer = await manager.getRepository(Customer).findOne({ where: { id: sale.customerId }, lock: { mode: 'pessimistic_write' } });
    if (!customer || customer.status !== CustomerStatus.ACTIVE) throw new BadRequestException({ code: 'CUSTOMER_CREDIT_BLOCKED', message: 'Cliente no habilitado para crédito' });
    const next = asCents(customer.creditBalance) + amount;
    if (next > asCents(customer.creditLimit)) throw new BadRequestException({ code: 'CREDIT_LIMIT_EXCEEDED', message: 'La venta supera el cupo de crédito' });
    customer.creditBalance = fromCents(next); await manager.save(customer);
  }

  private async getOperationSettings(manager: EntityManager): Promise<OperationSettings> {
    const rows = await manager.query<OperationSettings[]>('SELECT allow_negative_stock,payment_methods FROM operation_settings WHERE singleton=true');
    if (rows.length !== 1) throw new ConflictException({ code: 'OPERATION_SETTINGS_REQUIRED', message: 'Debe configurar inventario y medios de pago antes de vender' });
    return rows[0]!;
  }

  private async applySaleStock(manager: EntityManager, item: SaleItem, saleId: string, actorId: string, allowNegativeStock: boolean): Promise<void> {
    for (const mutation of await this.stockMutations(manager, item.productId, Number(item.quantity))) {
      await this.mutateStock(manager, mutation.productId, -mutation.quantity, saleId, actorId, 'SALE', asCents(item.unitCost), allowNegativeStock);
    }
  }

  private async restoreSaleStock(manager: EntityManager, item: SaleItem, quantity: number, saleId: string, actorId: string, type: 'RETURN' | 'VOID'): Promise<void> {
    for (const mutation of await this.stockMutations(manager, item.productId, quantity)) {
      await this.mutateStock(manager, mutation.productId, mutation.quantity, saleId, actorId, type, asCents(item.unitCost), true);
    }
  }

  private async stockMutations(manager: EntityManager, productId: string, quantity: number): Promise<Array<{ productId: string; quantity: number }>> {
    const product = await manager.query<Array<{ id: string; type: string; tracks_inventory: boolean }>>(
      'SELECT id,type,tracks_inventory FROM products WHERE id=$1 AND deleted_at IS NULL', [productId],
    );
    if (!product[0]) throw new BadRequestException({ code: 'PRODUCT_UNAVAILABLE', message: 'Producto no encontrado' });
    if (!product[0].tracks_inventory) return [];
    if (product[0].type !== 'BUNDLE') return [{ productId, quantity }];
    const components = await manager.query<Array<{ component_id: string; quantity: string }>>(
      'SELECT component_id,quantity FROM product_bundle_components WHERE bundle_id=$1 ORDER BY component_id', [productId],
    );
    if (!components.length) throw new ConflictException({ code: 'EMPTY_BUNDLE', message: 'El combo no tiene componentes' });
    return components.map((component) => ({ productId: component.component_id, quantity: Number(component.quantity) * quantity }));
  }

  private async mutateStock(manager: EntityManager, productId: string, delta: number, referenceId: string, actorId: string, type: 'SALE' | 'RETURN' | 'VOID', snapshotCostCents: number, allowNegativeStock: boolean): Promise<void> {
    const rows = await manager.query<Array<{ id: string; name: string; stock_quantity: string; average_cost: string }>>(
      'SELECT id,name,stock_quantity,average_cost FROM products WHERE id=$1 FOR UPDATE', [productId],
    );
    const product = rows[0]; if (!product) throw new BadRequestException({ code: 'PRODUCT_UNAVAILABLE', message: 'Producto no encontrado' });
    const next = Number(product.stock_quantity) + delta;
    if (next < 0 && !allowNegativeStock) throw new ConflictException({ code: 'INSUFFICIENT_STOCK', message: `Stock insuficiente para ${product.name}` });
    await manager.query('UPDATE products SET stock_quantity=$1,updated_at=now() WHERE id=$2', [next.toFixed(3), productId]);
    const movementType = type === 'VOID' ? 'VOID' : type;
    await manager.query(`INSERT INTO inventory_movements(id,product_id,type,quantity_delta,balance_after,unit_cost,reference_type,reference_id,reason,performed_by,created_at,updated_at)
      VALUES(gen_random_uuid(),$1,$2,$3,$4,$5,'SALE',$6,$7,$8,now(),now())`,
      [productId, movementType, delta.toFixed(3), next.toFixed(3), product.average_cost ?? fromCents(snapshotCostCents), referenceId, type, actorId]);
  }

  private toPublic(sale: Sale): PublicSale {
    return {
      ...sale,
      items: (sale.items ?? []).map(({ unitCost: _unitCost, sale: _sale, ...item }) => item),
      payments: sale.payments ?? [],
    };
  }
}
