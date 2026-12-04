import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { decimalStringTransformer } from '../common/decimal.transformer.js';

export type DiningTableStatus = 'FREE' | 'OCCUPIED' | 'TO_COLLECT' | 'DISABLED';
export type RestaurantOrderStatus =
  'OPEN' | 'TO_COLLECT' | 'SETTLED' | 'CANCELLED';
export type KitchenCommandStatus =
  'PENDING' | 'PREPARING' | 'READY' | 'DELIVERED' | 'CANCELLED';

@Entity({ name: 'dining_tables' })
@Index(['code'], { unique: true })
export class DiningTable extends BaseEntity {
  @Column({ type: 'varchar', length: 24 })
  code: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'smallint', default: 4 })
  capacity: number;

  @Column({ type: 'varchar', length: 16, default: 'FREE' })
  status: DiningTableStatus;

  @Column({ name: 'sort_order', type: 'smallint', default: 0 })
  sortOrder: number;
}

@Entity({ name: 'restaurant_orders' })
@Index(['tableId', 'status'])
export class RestaurantOrder extends BaseEntity {
  @Column('uuid', { name: 'table_id' })
  tableId: string;

  @Column('uuid', { name: 'opened_by_user_id' })
  openedByUserId: string;

  @Column({ type: 'varchar', length: 16, default: 'OPEN' })
  status: RestaurantOrderStatus;

  @Column({ name: 'guest_count', type: 'smallint', default: 1 })
  guestCount: number;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'settled_sale_id', type: 'uuid', nullable: true })
  settledSaleId: string | null;
}

@Entity({ name: 'restaurant_order_items' })
@Index(['orderId'])
export class RestaurantOrderItem extends BaseEntity {
  @Column('uuid', { name: 'order_id' })
  orderId: string;

  @Column('uuid', { name: 'product_id' })
  productId: string;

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

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  modifiers: Array<{ id: string; name: string; priceDelta: string }>;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'sent_to_kitchen_at', type: 'timestamptz', nullable: true })
  sentToKitchenAt: Date | null;

  @Column({ name: 'voided_at', type: 'timestamptz', nullable: true })
  voidedAt: Date | null;
}

@Entity({ name: 'kitchen_commands' })
@Index(['orderId', 'createdAt'])
export class KitchenCommand extends BaseEntity {
  @Column('uuid', { name: 'order_id' })
  orderId: string;

  @Column('uuid', { name: 'table_id' })
  tableId: string;

  @Column({ type: 'varchar', length: 16, default: 'PENDING' })
  status: KitchenCommandStatus;

  @Column({ type: 'jsonb' })
  items: Array<{
    orderItemId: string;
    productId: string;
    quantity: string;
    modifiers: Array<{ id: string; name: string }>;
    notes: string | null;
  }>;

  @Column({ name: 'sent_by_user_id', type: 'uuid' })
  sentByUserId: string;
}

@Entity({ name: 'restaurant_bill_splits' })
@Index(['orderId', 'splitKey'], { unique: true })
export class RestaurantBillSplit extends BaseEntity {
  @Column('uuid', { name: 'order_id' })
  orderId: string;

  @Column({ name: 'split_key', type: 'varchar', length: 36 })
  splitKey: string;

  @Column({ type: 'jsonb' })
  allocations: Array<{ orderItemId: string; quantity: string }>;

  @Column({ name: 'sale_id', type: 'uuid', nullable: true })
  saleId: string | null;
}
