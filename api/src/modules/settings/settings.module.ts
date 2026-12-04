import {
  BadRequestException, Body, Controller, Get, Global, Inject, Injectable,
  Module, Patch, ServiceUnavailableException,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { TENANT_ENTITY_MANAGER, type TenantEntityManagerProvider } from '../../common/database/tenant-manager.js';
import { PlatformModule } from '../platform/platform.module.js';
import { UpdateSettingsDto } from './update-settings.dto.js';

const TENANT_INVENTORY_POLICY = Symbol.for('CUADRE_TENANT_INVENTORY_POLICY');

const settingsSelection = `ticket_header AS "ticketHeader", ticket_footer AS "ticketFooter",
  ticket_logo_url AS "ticketLogoUrl", payment_methods AS "paymentMethods",
  allow_negative_stock AS "allowNegativeStock", updated_at AS "updatedAt"`;

export interface TenantSettings {
  ticketHeader: string;
  ticketFooter: string;
  ticketLogoUrl: string | null;
  paymentMethods: string[];
  allowNegativeStock: boolean;
  updatedAt: Date;
}

@Injectable()
export class TenantSettingsService {
  constructor(@Inject(TENANT_ENTITY_MANAGER) private readonly db: TenantEntityManagerProvider) {}

  async read(lock = false): Promise<TenantSettings> {
    const [settings] = await this.db.getManager().query<TenantSettings[]>(
      `SELECT ${settingsSelection} FROM operation_settings WHERE singleton ${lock ? 'FOR UPDATE' : ''}`,
    );
    if (!settings) {
      throw new ServiceUnavailableException({ code: 'TENANT_SETTINGS_UNAVAILABLE', message: 'La configuración del negocio no está disponible' });
    }
    return settings;
  }

  async allowNegativeStock(): Promise<boolean> {
    return (await this.read()).allowNegativeStock;
  }

  async update(input: UpdateSettingsDto, actorId: string): Promise<TenantSettings> {
    if (Object.values(input).every((value) => value === undefined)) {
      throw new BadRequestException('Envía al menos un campo de configuración');
    }
    const previous = await this.read(true);
    const manager = this.db.getManager();
    const negativeStock = input.allowNegativeStock === undefined ? previous.allowNegativeStock
      : input.allowNegativeStock === true || input.allowNegativeStock === 'true';
    const [settings] = await manager.query<TenantSettings[]>(
      `WITH changed AS (
         UPDATE operation_settings SET ticket_header=$1, ticket_footer=$2, ticket_logo_url=$3,
           payment_methods=$4, allow_negative_stock=$5, updated_at=now() WHERE singleton RETURNING *
       ) SELECT ${settingsSelection} FROM changed`,
      [input.ticketHeader ?? previous.ticketHeader, input.ticketFooter ?? previous.ticketFooter,
        input.ticketLogoUrl === undefined ? previous.ticketLogoUrl : input.ticketLogoUrl,
        input.paymentMethods ?? previous.paymentMethods, negativeStock],
    );
    await manager.query(
      `INSERT INTO tenant_audit_logs (actor_id, action, old_value, new_value)
       VALUES ($1, 'TENANT_SETTINGS_UPDATED', $2, $3)`,
      [actorId, previous, settings],
    );
    return settings;
  }
}

@Controller('settings')
export class TenantSettingsController {
  constructor(private readonly settings: TenantSettingsService) {}

  @Get()
  @Roles('OWNER', 'ADMIN', 'SUPERVISOR', 'CASHIER', 'WAITER')
  read() {
    return this.settings.read();
  }

  @Patch()
  @Roles('OWNER', 'ADMIN')
  update(@Body() input: UpdateSettingsDto, @CurrentUser('id') actorId: string) {
    return this.settings.update(input, actorId);
  }
}

@Global()
@Module({
  imports: [PlatformModule],
  controllers: [TenantSettingsController],
  providers: [
    TenantSettingsService,
    { provide: TENANT_INVENTORY_POLICY, useExisting: TenantSettingsService },
  ],
  exports: [TENANT_INVENTORY_POLICY],
})
export class TenantSettingsModule {}
