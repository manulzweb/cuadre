import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { decimalStringTransformer } from '../common/decimal.transformer.js';

export type QuoteStatus =
  | 'DRAFT'
  | 'SENT'
  | 'ACCEPTED'
  | 'CONVERSION_PENDING'
  | 'CONVERTED'
  | 'EXPIRED'
  | 'CANCELLED';
export type DeliveryNoteStatus =
  'DRAFT' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';

@Entity({ name: 'b2b_quotes' })
@Index(['quoteNumber'], { unique: true })
@Index(['customerId', 'status'])
export class B2BQuote extends BaseEntity {
  @Column({ name: 'quote_number', type: 'varchar', length: 40 })
  quoteNumber: string;
  @Column({ name: 'customer_id', type: 'uuid' }) customerId: string;
  @Column({ type: 'varchar', length: 24, default: 'DRAFT' })
  status: QuoteStatus;
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt: Date;
  @Column({ type: 'char', length: 3, default: 'COP' }) currency: string;
  @Column({
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: decimalStringTransformer,
  })
  subtotal: string;
  @Column({
    name: 'tax_total',
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: decimalStringTransformer,
  })
  taxTotal: string;
  @Column({
    name: 'discount_total',
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: decimalStringTransformer,
  })
  discountTotal: string;
  @Column({
    name: 'grand_total',
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: decimalStringTransformer,
  })
  grandTotal: string;
  @Column({ type: 'text', nullable: true }) notes: string | null;
  @Column({ name: 'converted_sale_id', type: 'uuid', nullable: true })
  convertedSaleId: string | null;
  @Column({ name: 'accepted_at', type: 'timestamptz', nullable: true })
  acceptedAt: Date | null;
}

@Entity({ name: 'b2b_quote_items' })
@Index(['quoteId'])
export class B2BQuoteItem extends BaseEntity {
  @Column('uuid', { name: 'quote_id' }) quoteId: string;
  @Column('uuid', { name: 'product_id' }) productId: string;
  @Column({ name: 'product_name', type: 'varchar', length: 180 })
  productName: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) sku: string | null;
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 3,
    transformer: decimalStringTransformer,
  })
  quantity: string;
  @Column({
    name: 'unit_price',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalStringTransformer,
  })
  unitPrice: string;
  @Column({
    name: 'discount_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: decimalStringTransformer,
  })
  discountAmount: string;
  @Column({
    name: 'tax_rate',
    type: 'numeric',
    precision: 7,
    scale: 4,
    default: 0,
    transformer: decimalStringTransformer,
  })
  taxRate: string;
  @Column({
    name: 'line_total',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalStringTransformer,
  })
  lineTotal: string;
}

@Entity({ name: 'delivery_notes' })
@Index(['noteNumber'], { unique: true })
export class DeliveryNote extends BaseEntity {
  @Column({ name: 'note_number', type: 'varchar', length: 40 })
  noteNumber: string;
  @Column({ name: 'customer_id', type: 'uuid' }) customerId: string;
  @Column({ name: 'source_type', type: 'varchar', length: 24 }) sourceType:
    'QUOTE' | 'SALE';
  @Column({ name: 'source_id', type: 'uuid' }) sourceId: string;
  @Column({ type: 'varchar', length: 16, default: 'DRAFT' })
  status: DeliveryNoteStatus;
  @Column({ type: 'jsonb' }) items: Array<{
    productId: string;
    name: string;
    quantity: string;
    unit: string;
  }>;
  @Column({ name: 'delivery_address', type: 'text' }) deliveryAddress: string;
  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;
  @Column({ name: 'received_by', type: 'varchar', length: 160, nullable: true })
  receivedBy: string | null;
}

@Entity({ name: 'customer_credit_profiles' })
@Index(['customerId'], { unique: true })
export class CustomerCreditProfile extends BaseEntity {
  @Column({ name: 'customer_id', type: 'uuid' }) customerId: string;
  @Column({
    name: 'credit_limit',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalStringTransformer,
  })
  creditLimit: string;
  @Column({
    name: 'current_balance',
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: decimalStringTransformer,
  })
  currentBalance: string;
  @Column({ type: 'boolean', default: false }) blocked: boolean;
  @Column({ name: 'payment_term_days', type: 'smallint', default: 0 })
  paymentTermDays: number;
}

@Entity({ name: 'extension_integration_events' })
@Index(['status', 'createdAt'])
@Index(['idempotencyKey'], { unique: true })
export class ExtensionIntegrationEvent extends BaseEntity {
  @Column({ type: 'varchar', length: 80 }) type: string;
  @Column({ name: 'aggregate_type', type: 'varchar', length: 40 })
  aggregateType: string;
  @Column({ name: 'aggregate_id', type: 'uuid' }) aggregateId: string;
  @Column({ name: 'idempotency_key', type: 'varchar', length: 160 })
  idempotencyKey: string;
  @Column({ type: 'jsonb' }) payload: Record<string, unknown>;
  @Column({ type: 'varchar', length: 16, default: 'PENDING' }) status:
    'PENDING' | 'PROCESSED' | 'FAILED';
  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processedAt: Date | null;
  @Column({ name: 'last_error', type: 'text', nullable: true }) lastError:
    string | null;
}
