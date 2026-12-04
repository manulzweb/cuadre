import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  Unique,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { decimalStringTransformer } from '../../../common/database/decimal.transformer.js';

export enum ProductType {
  SIMPLE = 'SIMPLE',
  BUNDLE = 'BUNDLE',
  SERVICE = 'SERVICE',
}

@Entity('categories')
@Unique('uq_categories_name', ['name'])
export class Category extends BaseEntity {
  @Column({ length: 120 }) name: string;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true }) deletedAt: Date | null;
}

@Entity('taxes')
@Unique('uq_taxes_code', ['code'])
@Check('chk_taxes_rate', 'rate >= 0 AND rate <= 100')
export class Tax extends BaseEntity {
  @Column({ length: 40 }) code: string;
  @Column({ length: 120 }) name: string;
  @Column({ type: 'numeric', precision: 7, scale: 4, transformer: decimalStringTransformer }) rate: string;
  @Column({ name: 'is_included', default: true }) isIncluded: boolean;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
}

@Entity('units_of_measure')
@Unique('uq_units_code', ['code'])
export class UnitOfMeasure extends BaseEntity {
  @Column({ length: 20 }) code: string;
  @Column({ length: 80 }) name: string;
  @Column({ name: 'allows_decimals', default: false }) allowsDecimals: boolean;
  @Column({ name: 'decimal_places', type: 'smallint', default: 0 }) decimalPlaces: number;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
}

@Entity('products')
@Index('uq_products_sku_active', ['sku'], { unique: true, where: 'deleted_at IS NULL' })
@Index('uq_products_barcode_active', ['barcode'], { unique: true, where: 'barcode IS NOT NULL AND deleted_at IS NULL' })
@Check('chk_products_prices', 'sale_price >= 0 AND average_cost >= 0')
export class Product extends BaseEntity {
  @Column({ length: 180 }) name: string;
  @Column({ length: 80 }) sku: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) barcode: string | null;
  @Column({ type: 'enum', enum: ProductType, enumName: 'product_type', default: ProductType.SIMPLE }) type: ProductType;
  @Column({ name: 'category_id', type: 'uuid', nullable: true }) categoryId: string | null;
  @ManyToOne(() => Category, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'category_id' }) category: Category | null;
  @Column({ name: 'tax_id', type: 'uuid', nullable: true }) taxId: string | null;
  @ManyToOne(() => Tax, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'tax_id' }) tax: Tax | null;
  @Column({ name: 'unit_id', type: 'uuid' }) unitId: string;
  @ManyToOne(() => UnitOfMeasure, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' }) unit: UnitOfMeasure;
  @Column({ name: 'sale_price', type: 'numeric', precision: 18, scale: 2, transformer: decimalStringTransformer }) salePrice: string;
  @Column({ name: 'average_cost', type: 'numeric', precision: 18, scale: 4, default: '0', transformer: decimalStringTransformer }) averageCost: string;
  @Column({ name: 'stock_quantity', type: 'numeric', precision: 18, scale: 3, default: '0', transformer: decimalStringTransformer }) stockQuantity: string;
  @Column({ name: 'minimum_stock', type: 'numeric', precision: 18, scale: 3, default: '0', transformer: decimalStringTransformer }) minimumStock: string;
  @Column({ name: 'tracks_inventory', default: true }) tracksInventory: boolean;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true }) deletedAt: Date | null;
  @OneToMany(() => ProductPresentation, (presentation) => presentation.product) presentations: ProductPresentation[];
}

@Entity('product_presentations')
@Unique('uq_presentations_product_name', ['productId', 'name'])
@Check('chk_presentations_factor', 'conversion_factor > 0')
export class ProductPresentation extends BaseEntity {
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;
  @ManyToOne(() => Product, (product) => product.presentations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ length: 100 }) name: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) barcode: string | null;
  @Column({ name: 'conversion_factor', type: 'numeric', precision: 18, scale: 3, transformer: decimalStringTransformer }) conversionFactor: string;
  @Column({ name: 'sale_price', type: 'numeric', precision: 18, scale: 2, nullable: true, transformer: decimalStringTransformer }) salePrice: string | null;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
}

@Entity('product_bundle_components')
@Unique('uq_bundle_component', ['bundleId', 'componentId'])
@Check('chk_bundle_component_quantity', 'quantity > 0')
export class ProductBundleComponent extends BaseEntity {
  @Column({ name: 'bundle_id', type: 'uuid' }) bundleId: string;
  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'bundle_id' }) bundle: Product;
  @Column({ name: 'component_id', type: 'uuid' }) componentId: string;
  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'component_id' }) component: Product;
  @Column({ type: 'numeric', precision: 18, scale: 3, transformer: decimalStringTransformer }) quantity: string;
}

@Entity('volume_prices')
@Unique('uq_volume_price_threshold', ['productId', 'minimumQuantity'])
@Check('chk_volume_price_values', 'minimum_quantity > 0 AND unit_price >= 0')
export class VolumePrice extends BaseEntity {
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;
  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ name: 'minimum_quantity', type: 'numeric', precision: 18, scale: 3, transformer: decimalStringTransformer }) minimumQuantity: string;
  @Column({ name: 'unit_price', type: 'numeric', precision: 18, scale: 2, transformer: decimalStringTransformer }) unitPrice: string;
  @Column({ name: 'is_active', default: true }) isActive: boolean;
}

export const CATALOG_ENTITIES = [
  Category,
  Tax,
  UnitOfMeasure,
  Product,
  ProductPresentation,
  ProductBundleComponent,
  VolumePrice,
] as const;
