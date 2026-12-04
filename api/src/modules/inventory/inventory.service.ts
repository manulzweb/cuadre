import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { formatFixed, parseFixed } from '../../common/database/decimal.transformer.js';
import { Inject } from '@nestjs/common';
import { TENANT_ENTITY_MANAGER, type TenantEntityManagerProvider } from '../../common/database/tenant-manager.js';
import { Product } from '../catalog/entities/catalog.entities.js';
import type { AdjustInventoryDto, CreateSupplierDto, ReceivePurchaseDto } from './dto/inventory.dto.js';
import { InventoryMovement, InventoryMovementType, Purchase, PurchaseItem, PurchaseStatus, Supplier } from './entities/inventory.entities.js';
import { InventoryPolicyAccessor } from './inventory-policy.js';

export interface StockMutation {
  productId: string;
  quantityDelta: string;
  type: InventoryMovementType;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  unitCost?: string;
}

@Injectable()
export class InventoryService {
  constructor(
    @Inject(TENANT_ENTITY_MANAGER) private readonly tenantManager: TenantEntityManagerProvider,
    private readonly inventoryPolicy: InventoryPolicyAccessor,
  ) {}

  private manager(): EntityManager {
    const manager = this.tenantManager.getManager();
    if (!manager.queryRunner?.isTransactionActive) {
      throw new ServiceUnavailableException({ code: 'TENANT_TRANSACTION_REQUIRED', message: 'La operación requiere una transacción tenant activa' });
    }
    return manager;
  }

  listSuppliers(): Promise<Supplier[]> {
    return this.manager().find(Supplier, { where: { isActive: true }, order: { name: 'ASC' } });
  }

  async createSupplier(dto: CreateSupplierDto): Promise<Supplier> {
    const manager = this.manager();
    if (dto.taxId && await manager.findOneBy(Supplier, { taxId: dto.taxId })) {
      throw new ConflictException({ code: 'SUPPLIER_TAX_ID_EXISTS', message: 'Ya existe un proveedor con esta identificación' });
    }
    return manager.save(Supplier, manager.create(Supplier, {
      name: dto.name.trim(), taxId: dto.taxId?.trim() ?? null,
      email: dto.email?.trim().toLowerCase() ?? null, phone: dto.phone?.trim() ?? null,
    }));
  }

  async receivePurchase(dto: ReceivePurchaseDto, actorId: string): Promise<Purchase> {
    const manager = this.manager();
    if (new Set(dto.items.map((item) => item.productId)).size !== dto.items.length) {
      throw new BadRequestException({ code: 'PURCHASE_PRODUCT_DUPLICATED', message: 'Consolide las líneas repetidas del mismo producto' });
    }
    if (dto.supplierId && !await manager.findOneBy(Supplier, { id: dto.supplierId, isActive: true })) {
      throw new BadRequestException({ code: 'SUPPLIER_NOT_FOUND', message: 'Proveedor inválido' });
    }

    const sortedItems = [...dto.items].sort((a, b) => a.productId.localeCompare(b.productId));
    const products: Product[] = [];
    for (const item of sortedItems) {
      const product = await manager.findOne(Product, { where: { id: item.productId }, lock: { mode: 'pessimistic_write' } });
      if (!product) throw new BadRequestException({ code: 'PRODUCT_NOT_FOUND', message: `Producto no encontrado: ${item.productId}` });
      if (!product.tracksInventory) throw new BadRequestException({ code: 'PRODUCT_NOT_STOCKED', message: `El producto ${product.name} no controla inventario` });
      products.push(product);
    }

    let totalCents = 0n;
    const lineTotals = sortedItems.map((item) => {
      const raw = parseFixed(item.quantity, 3) * parseFixed(item.unitCost, 4);
      const cents = divideRounded(raw, 100_000n);
      totalCents += cents;
      return formatFixed(cents, 2);
    });
    const purchase = await manager.save(Purchase, manager.create(Purchase, {
      supplierId: dto.supplierId ?? null, invoiceNumber: dto.invoiceNumber?.trim() ?? null,
      status: PurchaseStatus.RECEIVED, totalCost: formatFixed(totalCents, 2), receivedAt: new Date(), receivedBy: actorId,
    }));
    await manager.save(PurchaseItem, sortedItems.map((item, index) => manager.create(PurchaseItem, {
      purchaseId: purchase.id, productId: item.productId, quantity: item.quantity,
      unitCost: item.unitCost, lineTotal: lineTotals[index],
    })));

    for (let index = 0; index < products.length; index += 1) {
      const product = products[index];
      const item = sortedItems[index];
      const previousQuantity = parseFixed(product.stockQuantity, 3);
      const incomingQuantity = parseFixed(item.quantity, 3);
      const nextQuantity = previousQuantity + incomingQuantity;
      const previousCost = parseFixed(product.averageCost, 4);
      const incomingCost = parseFixed(item.unitCost, 4);
      product.stockQuantity = formatFixed(nextQuantity, 3);
      product.averageCost = formatFixed(divideRounded(previousQuantity * previousCost + incomingQuantity * incomingCost, nextQuantity), 4);
      await manager.save(Product, product);
      await manager.save(InventoryMovement, manager.create(InventoryMovement, {
        productId: product.id, type: InventoryMovementType.PURCHASE, quantityDelta: item.quantity,
        balanceAfter: product.stockQuantity, unitCost: item.unitCost, referenceType: 'PURCHASE',
        referenceId: purchase.id, reason: 'Entrada de mercancía', performedBy: actorId,
      }));
    }
    return purchase;
  }

  async adjust(dto: AdjustInventoryDto, actorId: string): Promise<InventoryMovement> {
    const allowed = new Set([InventoryMovementType.ADJUSTMENT_IN, InventoryMovementType.ADJUSTMENT_OUT, InventoryMovementType.DAMAGE]);
    if (!allowed.has(dto.type)) throw new BadRequestException({ code: 'ADJUSTMENT_TYPE_INVALID', message: 'Tipo de ajuste inválido' });
    const delta = parseFixed(dto.quantityDelta, 3);
    if (delta === 0n) throw new BadRequestException({ code: 'ADJUSTMENT_ZERO', message: 'El ajuste no puede ser cero' });
    if (dto.type === InventoryMovementType.ADJUSTMENT_IN && delta < 0n) throw new BadRequestException({ code: 'ADJUSTMENT_SIGN_INVALID', message: 'Una entrada debe ser positiva' });
    if (dto.type !== InventoryMovementType.ADJUSTMENT_IN && delta > 0n) throw new BadRequestException({ code: 'ADJUSTMENT_SIGN_INVALID', message: 'Una salida debe ser negativa' });
    const [movement] = await this.applyStockMutations([{
      productId: dto.productId, quantityDelta: dto.quantityDelta, type: dto.type, reason: dto.reason,
    }], actorId);
    return movement;
  }

  async applyStockMutations(mutations: StockMutation[], actorId: string): Promise<InventoryMovement[]> {
    const manager = this.manager();
    const ordered = [...mutations].sort((a, b) => a.productId.localeCompare(b.productId));
    const results: InventoryMovement[] = [];
    for (const mutation of ordered) {
      const product = await manager.findOne(Product, { where: { id: mutation.productId }, lock: { mode: 'pessimistic_write' } });
      if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Producto no encontrado' });
      if (!product.tracksInventory) continue;
      const next = parseFixed(product.stockQuantity, 3) + parseFixed(mutation.quantityDelta, 3);
      if (next < 0n && !await this.inventoryPolicy.allowNegativeStock()) {
        throw new ConflictException({ code: 'INSUFFICIENT_STOCK', message: `Stock insuficiente para ${product.name}`, details: { productId: product.id, available: product.stockQuantity } });
      }
      product.stockQuantity = formatFixed(next, 3);
      await manager.save(Product, product);
      results.push(await manager.save(InventoryMovement, manager.create(InventoryMovement, {
        productId: product.id, type: mutation.type, quantityDelta: mutation.quantityDelta,
        balanceAfter: product.stockQuantity, unitCost: mutation.unitCost ?? product.averageCost,
        referenceType: mutation.referenceType ?? null, referenceId: mutation.referenceId ?? null,
        reason: mutation.reason, performedBy: actorId,
      })));
    }
    return results;
  }

  async kardex(productId: string, limit = 100): Promise<InventoryMovement[]> {
    if (!await this.manager().findOneBy(Product, { id: productId })) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Producto no encontrado' });
    return this.manager().find(InventoryMovement, {
      where: { productId }, order: { createdAt: 'DESC' }, take: Math.min(Math.max(limit, 1), 500),
    });
  }
}

function divideRounded(value: bigint, divisor: bigint): bigint {
  return (value + divisor / 2n) / divisor;
}
