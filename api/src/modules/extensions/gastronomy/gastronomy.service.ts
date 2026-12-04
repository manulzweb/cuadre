import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { In } from 'typeorm';
import {
  TENANT_ENTITY_MANAGER,
  type TenantEntityManagerPort,
} from '../common/tenant-database.port.js';
import type {
  AddRestaurantItemDto,
  CreateDiningTableDto,
  OpenRestaurantOrderDto,
  PlanBillSplitDto,
  SendKitchenCommandDto,
  UpdateKitchenCommandDto,
} from './gastronomy.dto.js';
import {
  DiningTable,
  KitchenCommand,
  RestaurantBillSplit,
  RestaurantOrder,
  RestaurantOrderItem,
  type KitchenCommandStatus,
} from './gastronomy.entity.js';

const kitchenTransitions: Record<KitchenCommandStatus, KitchenCommandStatus[]> =
  {
    PENDING: ['PREPARING', 'CANCELLED'],
    PREPARING: ['READY', 'CANCELLED'],
    READY: ['DELIVERED'],
    DELIVERED: [],
    CANCELLED: [],
  };

const toMillis = (quantity: string): number => {
  const [whole, fraction = ''] = quantity.split('.');
  if (fraction.length > 3) return Number.NaN;
  return Number(whole) * 1000 + Number(fraction.padEnd(3, '0'));
};

@Injectable()
export class GastronomyService {
  constructor(
    @Inject(TENANT_ENTITY_MANAGER)
    private readonly tenantDb: TenantEntityManagerPort,
  ) {}

  listTables(): Promise<DiningTable[]> {
    return this.tenantDb.getManager().find(DiningTable, {
      order: { sortOrder: 'ASC', code: 'ASC' },
    });
  }

  createTable(dto: CreateDiningTableDto): Promise<DiningTable> {
    const manager = this.tenantDb.getManager();
    return manager.save(
      manager.create(DiningTable, {
        code: dto.code,
        name: dto.name,
        capacity: dto.capacity,
        sortOrder: dto.sortOrder,
        status: 'FREE',
      }),
    );
  }

  async openOrder(dto: OpenRestaurantOrderDto): Promise<RestaurantOrder> {
    const manager = this.tenantDb.getManager();
    const table = await manager.findOne(DiningTable, {
      where: { id: dto.tableId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!table)
      throw this.notFound('DINING_TABLE_NOT_FOUND', 'Mesa no encontrada');
    if (table.status !== 'FREE') {
      throw new ConflictException({
        code: 'DINING_TABLE_OCCUPIED',
        message: 'La mesa no está libre',
      });
    }
    const active = await manager.findOne(RestaurantOrder, {
      where: { tableId: table.id, status: In(['OPEN', 'TO_COLLECT']) },
      lock: { mode: 'pessimistic_write' },
    });
    if (active) {
      throw new ConflictException({
        code: 'TABLE_HAS_ACTIVE_ORDER',
        message: 'La mesa ya tiene una cuenta activa',
      });
    }
    const order = await manager.save(
      manager.create(RestaurantOrder, {
        tableId: dto.tableId,
        openedByUserId: dto.openedByUserId,
        guestCount: dto.guestCount,
        customerId: dto.customerId ?? null,
        notes: dto.notes ?? null,
        status: 'OPEN',
        settledSaleId: null,
      }),
    );
    table.status = 'OCCUPIED';
    await manager.save(table);
    return order;
  }

  async getOrder(
    id: string,
  ): Promise<{ order: RestaurantOrder; items: RestaurantOrderItem[] }> {
    const manager = this.tenantDb.getManager();
    const order = await manager.findOneBy(RestaurantOrder, { id });
    if (!order)
      throw this.notFound('RESTAURANT_ORDER_NOT_FOUND', 'Cuenta no encontrada');
    const items = await manager.find(RestaurantOrderItem, {
      where: { orderId: id },
      order: { createdAt: 'ASC' },
    });
    return { order, items };
  }

  async addItem(
    orderId: string,
    dto: AddRestaurantItemDto,
  ): Promise<RestaurantOrderItem> {
    const manager = this.tenantDb.getManager();
    const order = await manager.findOne(RestaurantOrder, {
      where: { id: orderId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!order)
      throw this.notFound('RESTAURANT_ORDER_NOT_FOUND', 'Cuenta no encontrada');
    if (order.status !== 'OPEN') throw this.orderClosed();
    const quantityMillis = toMillis(dto.quantity);
    if (!Number.isSafeInteger(quantityMillis) || quantityMillis <= 0) {
      throw new BadRequestException({
        code: 'INVALID_QUANTITY',
        message: 'Cantidad inválida; máximo tres decimales',
      });
    }
    return manager.save(
      manager.create(RestaurantOrderItem, {
        orderId,
        productId: dto.productId,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        modifiers: dto.modifiers ?? [],
        notes: dto.notes ?? null,
        sentToKitchenAt: null,
        voidedAt: null,
      }),
    );
  }

  async sendKitchenCommand(
    orderId: string,
    dto: SendKitchenCommandDto,
  ): Promise<KitchenCommand> {
    const manager = this.tenantDb.getManager();
    const order = await manager.findOne(RestaurantOrder, {
      where: { id: orderId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!order)
      throw this.notFound('RESTAURANT_ORDER_NOT_FOUND', 'Cuenta no encontrada');
    if (order.status !== 'OPEN') throw this.orderClosed();
    const unsent = (
      await manager.findBy(RestaurantOrderItem, { orderId })
    ).filter((item) => !item.sentToKitchenAt && !item.voidedAt);
    if (unsent.length === 0) {
      throw new ConflictException({
        code: 'NO_PENDING_KITCHEN_ITEMS',
        message: 'No hay ítems nuevos para enviar',
      });
    }
    const command = await manager.save(
      manager.create(KitchenCommand, {
        orderId,
        tableId: order.tableId,
        sentByUserId: dto.sentByUserId,
        status: 'PENDING',
        items: unsent.map((item) => ({
          orderItemId: item.id,
          productId: item.productId,
          quantity: item.quantity,
          modifiers: item.modifiers.map(({ id, name }) => ({ id, name })),
          notes: item.notes,
        })),
      }),
    );
    const sentAt = new Date();
    unsent.forEach((item) => {
      item.sentToKitchenAt = sentAt;
    });
    await manager.save(unsent);
    return command;
  }

  async updateKitchenCommand(
    id: string,
    dto: UpdateKitchenCommandDto,
  ): Promise<KitchenCommand> {
    const manager = this.tenantDb.getManager();
    const command = await manager.findOne(KitchenCommand, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!command)
      throw this.notFound('KITCHEN_COMMAND_NOT_FOUND', 'Comanda no encontrada');
    if (!kitchenTransitions[command.status].includes(dto.status)) {
      throw new ConflictException({
        code: 'INVALID_KITCHEN_STATUS_TRANSITION',
        message: `No se puede pasar de ${command.status} a ${dto.status}`,
      });
    }
    command.status = dto.status;
    return manager.save(command);
  }

  async planSplit(
    orderId: string,
    dto: PlanBillSplitDto,
  ): Promise<RestaurantBillSplit[]> {
    const manager = this.tenantDb.getManager();
    const order = await manager.findOne(RestaurantOrder, {
      where: { id: orderId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!order)
      throw this.notFound('RESTAURANT_ORDER_NOT_FOUND', 'Cuenta no encontrada');
    if (!['OPEN', 'TO_COLLECT'].includes(order.status))
      throw this.orderClosed();
    const items = (
      await manager.findBy(RestaurantOrderItem, { orderId })
    ).filter((item) => !item.voidedAt);
    const expected = new Map(
      items.map((item) => [item.id, toMillis(item.quantity)]),
    );
    const allocated = new Map<string, number>();
    for (const row of dto.allocations) {
      const amount = toMillis(row.quantity);
      if (
        !expected.has(row.orderItemId) ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        throw new BadRequestException({
          code: 'INVALID_SPLIT_ALLOCATION',
          message: 'La distribución contiene un ítem o cantidad inválida',
        });
      }
      allocated.set(
        row.orderItemId,
        (allocated.get(row.orderItemId) ?? 0) + amount,
      );
    }
    for (const [itemId, quantity] of expected) {
      if (allocated.get(itemId) !== quantity) {
        throw new BadRequestException({
          code: 'INCOMPLETE_BILL_SPLIT',
          message:
            'La distribución debe asignar exactamente toda la cantidad de cada ítem',
          details: { orderItemId: itemId },
        });
      }
    }
    await manager.delete(RestaurantBillSplit, { orderId, saleId: null });
    const grouped = new Map<string, typeof dto.allocations>();
    for (const allocation of dto.allocations) {
      const rows = grouped.get(allocation.splitKey) ?? [];
      rows.push(allocation);
      grouped.set(allocation.splitKey, rows);
    }
    const splits = [...grouped].map(([splitKey, allocations]) =>
      manager.create(RestaurantBillSplit, {
        orderId,
        splitKey,
        allocations,
        saleId: null,
      }),
    );
    return manager.save(splits);
  }

  private notFound(code: string, message: string): NotFoundException {
    return new NotFoundException({ code, message });
  }

  private orderClosed(): ConflictException {
    return new ConflictException({
      code: 'RESTAURANT_ORDER_NOT_OPEN',
      message: 'La cuenta ya no admite cambios',
    });
  }
}
