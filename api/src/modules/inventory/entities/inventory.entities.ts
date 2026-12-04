import { Check, Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { decimalStringTransformer } from '../../../common/database/decimal.transformer.js';
import { Product } from '../../catalog/entities/catalog.entities.js';

@Entity('suppliers')
@Index('uq_suppliers_tax_id', ['taxId'], { unique: true, where: 'tax_id IS NOT NULL' })
export class Supplier extends BaseEntity {
  @Column({ length: 180 }) name: string;
  @Column({ name: 'tax_id', type: 'varchar', length: 40, nullable: true }) taxId: string | null;
  @Column({ type: 'varchar', length: 180, nullable: true }) email: string | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) phone: string | null;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
}

export enum PurchaseStatus { DRAFT = 'DRAFT', RECEIVED = 'RECEIVED', VOIDED = 'VOIDED' }

@Entity('purchases')
@Unique('uq_purchase_supplier_invoice', ['supplierId', 'invoiceNumber'])
export class Purchase extends BaseEntity {
  @Column({ name: 'supplier_id', type: 'uuid', nullable: true }) supplierId: string | null;
  @ManyToOne(() => Supplier, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supplier_id' }) supplier: Supplier | null;
  @Column({ name: 'invoice_number', type: 'varchar', length: 80, nullable: true }) invoiceNumber: string | null;
  @Column({ type: 'enum', enum: PurchaseStatus, enumName: 'purchase_status', default: PurchaseStatus.DRAFT }) status: PurchaseStatus;
  @Column({ name: 'total_cost', type: 'numeric', precision: 18, scale: 2, transformer: decimalStringTransformer }) totalCost: string;
  @Column({ name: 'received_at', type: 'timestamptz', nullable: true }) receivedAt: Date | null;
  @Column({ name: 'received_by', type: 'uuid' }) receivedBy: string;
}

@Entity('purchase_items')
@Unique('uq_purchase_item_product', ['purchaseId', 'productId'])
@Check('chk_purchase_item_values', 'quantity > 0 AND unit_cost >= 0')
export class PurchaseItem extends BaseEntity {
  @Column({ name: 'purchase_id', type: 'uuid' }) purchaseId: string;
  @ManyToOne(() => Purchase, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'purchase_id' }) purchase: Purchase;
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;
  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ type: 'numeric', precision: 18, scale: 3, transformer: decimalStringTransformer }) quantity: string;
  @Column({ name: 'unit_cost', type: 'numeric', precision: 18, scale: 4, transformer: decimalStringTransformer }) unitCost: string;
  @Column({ name: 'line_total', type: 'numeric', precision: 18, scale: 2, transformer: decimalStringTransformer }) lineTotal: string;
}

export enum InventoryMovementType {
  PURCHASE = 'PURCHASE', SALE = 'SALE', RETURN = 'RETURN',
  ADJUSTMENT_IN = 'ADJUSTMENT_IN', ADJUSTMENT_OUT = 'ADJUSTMENT_OUT', DAMAGE = 'DAMAGE', VOID = 'VOID',
}

@Entity('inventory_movements')
@Index('idx_inventory_movements_product_created', ['productId', 'createdAt'])
@Check('chk_inventory_movement_quantity', 'quantity_delta <> 0')
export class InventoryMovement extends BaseEntity {
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;
  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ type: 'enum', enum: InventoryMovementType, enumName: 'inventory_movement_type' }) type: InventoryMovementType;
  @Column({ name: 'quantity_delta', type: 'numeric', precision: 18, scale: 3, transformer: decimalStringTransformer }) quantityDelta: string;
  @Column({ name: 'balance_after', type: 'numeric', precision: 18, scale: 3, transformer: decimalStringTransformer }) balanceAfter: string;
  @Column({ name: 'unit_cost', type: 'numeric', precision: 18, scale: 4, nullable: true, transformer: decimalStringTransformer }) unitCost: string | null;
  @Column({ name: 'reference_type', type: 'varchar', length: 40, nullable: true }) referenceType: string | null;
  @Column({ name: 'reference_id', type: 'uuid', nullable: true }) referenceId: string | null;
  @Column({ type: 'text' }) reason: string;
  @Column({ name: 'performed_by', type: 'uuid' }) performedBy: string;
}

export const INVENTORY_ENTITIES = [Supplier, Purchase, PurchaseItem, InventoryMovement] as const;
