import { DynamicModule, Module, type Provider } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { TENANT_ENTITY_MANAGER } from '../../common/database/tenant-manager.js';
import {
  Membership,
  Plan,
  PlatformAuditLog,
  PlatformUser,
  Subscription,
  Tenant,
} from './entities/index.js';
import {
  PLATFORM_DATA_SOURCE,
  TENANT_ADMIN_DATA_SOURCE,
} from './platform.constants.js';
import { PlatformService } from './platform.service.js';
import {
  TenantContextService,
  TenantEntityManager,
} from './tenant-context.service.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';
import { TenantMigrationRunner } from './tenant-migration-runner.service.js';
import { TenantTransactionInterceptor } from './tenant-transaction.interceptor.js';

const ENTITIES = [
  Tenant,
  PlatformUser,
  Membership,
  Plan,
  Subscription,
  PlatformAuditLog,
];
const RUNTIME_PROVIDERS = [
  PlatformService,
  TenantContextService,
  TenantEntityManager,
  TenantTransactionInterceptor,
];

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      name: PLATFORM_DATA_SOURCE,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const username = config.get<string>('platformDatabase.username');
        const password = config.get<string>('platformDatabase.password');
        if (!username || !password)
          throw new Error(
            'PLATFORM_DB_USERNAME y PLATFORM_DB_PASSWORD son obligatorios',
          );
        return {
          type: 'postgres' as const,
          host: config.get<string>('database.host', 'localhost'),
          port: config.get<number>('database.port', 5432),
          database: config.get<string>('database.database', 'postgres'),
          username,
          password,
          ssl: config.get<boolean>('database.ssl', false),
          schema: 'platform',
          entities: ENTITIES,
          synchronize: false,
        };
      },
    }),
    TypeOrmModule.forFeature(ENTITIES, PLATFORM_DATA_SOURCE),
  ],
  providers: [
    ...RUNTIME_PROVIDERS,
    { provide: TENANT_ENTITY_MANAGER, useExisting: TenantEntityManager },
  ],
  exports: [
    TypeOrmModule,
    PlatformService,
    TenantContextService,
    TenantEntityManager,
    TENANT_ENTITY_MANAGER,
    TenantTransactionInterceptor,
  ],
})
export class PlatformModule {
  static withProvisioning(adminDataSource: DataSource): DynamicModule {
    const adminProvider: Provider = {
      provide: TENANT_ADMIN_DATA_SOURCE,
      useValue: adminDataSource,
    };
    return {
      module: PlatformModule,
      providers: [
        adminProvider,
        TenantProvisioningService,
        TenantMigrationRunner,
      ],
      exports: [TenantProvisioningService, TenantMigrationRunner],
    };
  }
}
