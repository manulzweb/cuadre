import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  TENANT_ENTITY_MANAGER,
  type TenantEntityManagerPort,
} from '../common/tenant-database.port.js';
import type {
  AddQuoteItemDto,
  ChangeQuoteStatusDto,
  CompleteQuoteConversionDto,
  CreateDeliveryNoteDto,
  CreateQuoteDto,
  CreditEligibilityDto,
  DeliverNoteDto,
  RequestQuoteConversionDto,
  UpsertCreditProfileDto,
} from './b2b.dto.js';
import {
  B2BQuote,
  B2BQuoteItem,
  CustomerCreditProfile,
  DeliveryNote,
  ExtensionIntegrationEvent,
} from './b2b.entity.js';
import type { CreateSaleFromSourceCommand } from './b2b.contracts.js';
import { calculateLine, formatScaled, parseScaled } from './money.js';

@Injectable()
export class B2BService {
  constructor(
    @Inject(TENANT_ENTITY_MANAGER)
    private readonly tenantDb: TenantEntityManagerPort,
  ) {}

  async createQuote(dto: CreateQuoteDto): Promise<B2BQuote> {
    const expiresAt = new Date(dto.expiresAt);
    if (expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({
        code: 'QUOTE_EXPIRY_IN_PAST',
        message: 'La cotización debe vencer en el futuro',
      });
    }
    const manager = this.tenantDb.getManager();
    return manager.save(
      manager.create(B2BQuote, {
        quoteNumber: dto.quoteNumber,
        customerId: dto.customerId,
        currency: dto.currency.toUpperCase(),
        expiresAt,
        status: 'DRAFT',
        subtotal: '0.00',
        taxTotal: '0.00',
        discountTotal: '0.00',
        grandTotal: '0.00',
        notes: dto.notes ?? null,
        convertedSaleId: null,
        acceptedAt: null,
      }),
    );
  }

  async getQuote(
    id: string,
  ): Promise<{ quote: B2BQuote; items: B2BQuoteItem[] }> {
    await this.expireIfNeeded(id);
    const manager = this.tenantDb.getManager();
    const quote = await manager.findOneBy(B2BQuote, { id });
    if (!quote)
      throw this.notFound('QUOTE_NOT_FOUND', 'Cotización no encontrada');
    const items = await manager.find(B2BQuoteItem, {
      where: { quoteId: id },
      order: { createdAt: 'ASC' },
    });
    return { quote, items };
  }

  async addQuoteItem(
    quoteId: string,
    dto: AddQuoteItemDto,
  ): Promise<B2BQuoteItem> {
    const manager = this.tenantDb.getManager();
    const quote = await this.lockQuote(quoteId);
    this.assertDraft(quote);
    const line = calculateLine(
      dto.quantity,
      dto.unitPrice,
      dto.discountAmount,
      dto.taxRate,
    );
    const item = await manager.save(
      manager.create(B2BQuoteItem, {
        quoteId,
        productId: dto.productId,
        productName: dto.productName,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        discountAmount: dto.discountAmount,
        taxRate: dto.taxRate,
        sku: dto.sku ?? null,
        lineTotal: formatScaled(line.total, 2),
      }),
    );
    await this.recalculate(quote);
    return item;
  }

  async changeQuoteStatus(
    id: string,
    dto: ChangeQuoteStatusDto,
  ): Promise<B2BQuote> {
    const quote = await this.lockQuote(id);
    const allowed: Record<string, string[]> = {
      DRAFT: ['SENT', 'CANCELLED'],
      SENT: ['ACCEPTED', 'CANCELLED'],
    };
    if (!(allowed[quote.status] ?? []).includes(dto.status)) {
      throw new ConflictException({
        code: 'INVALID_QUOTE_STATUS_TRANSITION',
        message: `No se puede pasar de ${quote.status} a ${dto.status}`,
      });
    }
    if (quote.expiresAt.getTime() <= Date.now()) {
      quote.status = 'EXPIRED';
      await this.tenantDb.getManager().save(quote);
      throw new ConflictException({
        code: 'QUOTE_EXPIRED',
        message: 'La cotización está vencida',
      });
    }
    quote.status = dto.status;
    if (dto.status === 'ACCEPTED') quote.acceptedAt = new Date();
    return this.tenantDb.getManager().save(quote);
  }

  async requestConversion(
    id: string,
    dto: RequestQuoteConversionDto,
  ): Promise<ExtensionIntegrationEvent> {
    const manager = this.tenantDb.getManager();
    const quote = await this.lockQuote(id);
    if (quote.status === 'CONVERSION_PENDING') {
      const existing = await manager.findOneBy(ExtensionIntegrationEvent, {
        idempotencyKey: `quote-conversion:${id}`,
      });
      if (existing) return existing;
    }
    if (quote.status !== 'ACCEPTED') {
      throw new ConflictException({
        code: 'QUOTE_NOT_ACCEPTED',
        message: 'Solo una cotización aceptada puede convertirse',
      });
    }
    if (quote.expiresAt.getTime() <= Date.now()) {
      quote.status = 'EXPIRED';
      await manager.save(quote);
      throw new ConflictException({
        code: 'QUOTE_EXPIRED',
        message: 'La cotización está vencida',
      });
    }
    const items = await manager.find(B2BQuoteItem, {
      where: { quoteId: id },
      order: { createdAt: 'ASC' },
    });
    if (items.length === 0)
      throw new ConflictException({
        code: 'QUOTE_EMPTY',
        message: 'No se puede convertir una cotización vacía',
      });
    const command: CreateSaleFromSourceCommand = {
      sourceType: 'B2B_QUOTE',
      sourceId: id,
      idempotencyKey: `quote-conversion:${id}`,
      shiftId: dto.shiftId,
      customerId: quote.customerId,
      items: items.map((item) => ({
        productId: item.productId,
        name: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountAmount: item.discountAmount,
        taxRate: item.taxRate,
      })),
    };
    const event = await manager.save(
      manager.create(ExtensionIntegrationEvent, {
        type: 'QUOTE_CONVERSION_REQUESTED',
        aggregateType: 'B2B_QUOTE',
        aggregateId: id,
        idempotencyKey: command.idempotencyKey,
        payload: command as unknown as Record<string, unknown>,
        status: 'PENDING',
        processedAt: null,
        lastError: null,
      }),
    );
    quote.status = 'CONVERSION_PENDING';
    await manager.save(quote);
    return event;
  }

  async completeConversion(
    id: string,
    dto: CompleteQuoteConversionDto,
  ): Promise<B2BQuote> {
    const manager = this.tenantDb.getManager();
    const quote = await this.lockQuote(id);
    if (quote.status === 'CONVERTED' && quote.convertedSaleId === dto.saleId)
      return quote;
    if (quote.status !== 'CONVERSION_PENDING') {
      throw new ConflictException({
        code: 'QUOTE_CONVERSION_NOT_PENDING',
        message: 'La conversión no está pendiente',
      });
    }
    quote.status = 'CONVERTED';
    quote.convertedSaleId = dto.saleId;
    const event = await manager.findOneBy(ExtensionIntegrationEvent, {
      idempotencyKey: `quote-conversion:${id}`,
    });
    if (event) {
      event.status = 'PROCESSED';
      event.processedAt = new Date();
      await manager.save(event);
    }
    return manager.save(quote);
  }

  async createDeliveryNote(dto: CreateDeliveryNoteDto): Promise<DeliveryNote> {
    const manager = this.tenantDb.getManager();
    return manager.save(
      manager.create(DeliveryNote, {
        noteNumber: dto.noteNumber,
        customerId: dto.customerId,
        sourceType: dto.sourceType,
        sourceId: dto.sourceId,
        items: dto.items,
        deliveryAddress: dto.deliveryAddress,
        status: 'DRAFT',
        deliveredAt: null,
        receivedBy: null,
      }),
    );
  }

  async dispatchDeliveryNote(id: string): Promise<DeliveryNote> {
    const note = await this.lockDeliveryNote(id);
    if (note.status !== 'DRAFT')
      throw new ConflictException({
        code: 'DELIVERY_NOTE_NOT_DRAFT',
        message: 'La remisión no está en borrador',
      });
    note.status = 'DISPATCHED';
    return this.tenantDb.getManager().save(note);
  }

  async deliverDeliveryNote(
    id: string,
    dto: DeliverNoteDto,
  ): Promise<DeliveryNote> {
    const note = await this.lockDeliveryNote(id);
    if (note.status !== 'DISPATCHED')
      throw new ConflictException({
        code: 'DELIVERY_NOTE_NOT_DISPATCHED',
        message: 'La remisión no está despachada',
      });
    note.status = 'DELIVERED';
    note.deliveredAt = new Date();
    note.receivedBy = dto.receivedBy;
    return this.tenantDb.getManager().save(note);
  }

  async upsertCredit(
    customerId: string,
    dto: UpsertCreditProfileDto,
  ): Promise<CustomerCreditProfile> {
    const manager = this.tenantDb.getManager();
    const existing = await manager.findOneBy(CustomerCreditProfile, {
      customerId,
    });
    const profile = existing ?? manager.create(CustomerCreditProfile);
    profile.customerId = customerId;
    profile.creditLimit = dto.creditLimit;
    profile.blocked = dto.blocked;
    profile.paymentTermDays = dto.paymentTermDays;
    profile.currentBalance = existing?.currentBalance ?? '0.00';
    return manager.save(profile);
  }

  async creditEligibility(customerId: string, dto: CreditEligibilityDto) {
    const profile = await this.tenantDb
      .getManager()
      .findOneBy(CustomerCreditProfile, { customerId });
    if (!profile)
      throw this.notFound(
        'CREDIT_PROFILE_NOT_FOUND',
        'Perfil de crédito no encontrado',
      );
    const requested = parseScaled(dto.amount, 2, 'amount');
    const available =
      parseScaled(profile.creditLimit, 2, 'creditLimit') -
      parseScaled(profile.currentBalance, 2, 'currentBalance');
    return {
      eligible: !profile.blocked && requested > 0n && requested <= available,
      available: formatScaled(available > 0n ? available : 0n, 2),
      blocked: profile.blocked,
    };
  }

  private async lockQuote(id: string): Promise<B2BQuote> {
    const quote = await this.tenantDb.getManager().findOne(B2BQuote, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!quote)
      throw this.notFound('QUOTE_NOT_FOUND', 'Cotización no encontrada');
    return quote;
  }

  private async lockDeliveryNote(id: string): Promise<DeliveryNote> {
    const note = await this.tenantDb.getManager().findOne(DeliveryNote, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!note)
      throw this.notFound('DELIVERY_NOTE_NOT_FOUND', 'Remisión no encontrada');
    return note;
  }

  private async recalculate(quote: B2BQuote): Promise<void> {
    const manager = this.tenantDb.getManager();
    const items = await manager.findBy(B2BQuoteItem, { quoteId: quote.id });
    let subtotal = 0n;
    let discount = 0n;
    let tax = 0n;
    let total = 0n;
    for (const item of items) {
      const line = calculateLine(
        item.quantity,
        item.unitPrice,
        item.discountAmount,
        item.taxRate,
      );
      subtotal += line.subtotal;
      discount += line.discount;
      tax += line.tax;
      total += line.total;
    }
    quote.subtotal = formatScaled(subtotal, 2);
    quote.discountTotal = formatScaled(discount, 2);
    quote.taxTotal = formatScaled(tax, 2);
    quote.grandTotal = formatScaled(total, 2);
    await manager.save(quote);
  }

  private async expireIfNeeded(id: string): Promise<void> {
    const manager = this.tenantDb.getManager();
    const quote = await manager.findOneBy(B2BQuote, { id });
    if (
      quote &&
      ['DRAFT', 'SENT', 'ACCEPTED'].includes(quote.status) &&
      quote.expiresAt.getTime() <= Date.now()
    ) {
      quote.status = 'EXPIRED';
      await manager.save(quote);
    }
  }

  private assertDraft(quote: B2BQuote): void {
    if (quote.status !== 'DRAFT')
      throw new ConflictException({
        code: 'QUOTE_NOT_DRAFT',
        message: 'La cotización ya no admite cambios',
      });
  }
  private notFound(code: string, message: string): NotFoundException {
    return new NotFoundException({ code, message });
  }
}
