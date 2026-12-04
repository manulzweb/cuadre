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
import { RetailQuickAccessItem } from './retail.entity.js';
import type {
  NormalizeWeightDto,
  UpsertQuickAccessItemDto,
  WeighedLineContract,
} from './retail.dto.js';

@Injectable()
export class RetailService {
  constructor(
    @Inject(TENANT_ENTITY_MANAGER)
    private readonly tenantDb: TenantEntityManagerPort,
  ) {}

  listQuickAccess(): Promise<RetailQuickAccessItem[]> {
    return this.tenantDb.getManager().find(RetailQuickAccessItem, {
      where: { enabled: true },
      order: { sortOrder: 'ASC', label: 'ASC' },
    });
  }

  async upsertQuickAccess(
    dto: UpsertQuickAccessItemDto,
  ): Promise<RetailQuickAccessItem> {
    const manager = this.tenantDb.getManager();
    const existing = await manager.findOneBy(RetailQuickAccessItem, {
      productId: dto.productId,
    });
    const item = existing ?? manager.create(RetailQuickAccessItem);
    item.productId = dto.productId;
    item.label = dto.label;
    item.color = dto.color ?? null;
    item.sortOrder = dto.sortOrder;
    item.enabled = dto.enabled;
    try {
      return await manager.save(item);
    } catch {
      throw new ConflictException({
        code: 'QUICK_ACCESS_CONFLICT',
        message: 'El producto ya está configurado en acceso rápido',
      });
    }
  }

  async removeQuickAccess(id: string): Promise<void> {
    const result = await this.tenantDb
      .getManager()
      .delete(RetailQuickAccessItem, id);
    if (!result.affected) {
      throw new NotFoundException({
        code: 'QUICK_ACCESS_NOT_FOUND',
        message: 'Acceso rápido no encontrado',
      });
    }
  }

  normalizeWeight(dto: NormalizeWeightDto): WeighedLineContract {
    const numeric = Number(dto.quantity);
    if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 999999.999) {
      throw new BadRequestException({
        code: 'INVALID_WEIGHT_QUANTITY',
        message:
          'La cantidad debe ser mayor que cero y admitir máximo tres decimales',
      });
    }
    const [whole, fraction = ''] = dto.quantity.split('.');
    if (fraction.length > 3) {
      throw new BadRequestException({
        code: 'INVALID_WEIGHT_SCALE',
        message: 'La venta por peso admite máximo tres decimales',
      });
    }
    return {
      productId: dto.productId,
      quantity: `${whole}.${fraction.padEnd(3, '0')}`,
      unit: dto.unit?.toUpperCase() ?? 'KG',
      scale: 3,
    };
  }
}
