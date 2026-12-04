import { DynamicModule, Module, type Provider } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { B2BController } from './b2b/b2b.controller.js';
import {
  B2BQuote,
  B2BQuoteItem,
  CustomerCreditProfile,
  DeliveryNote,
  ExtensionIntegrationEvent,
} from './b2b/b2b.entity.js';
import { B2BService } from './b2b/b2b.service.js';
import {
  ClaimFeatureFlagResolver,
  FeatureFlagGuard,
} from './common/feature-flag.guard.js';
import { FEATURE_FLAG_RESOLVER } from './common/feature-flag.types.js';
import { TENANT_ENTITY_MANAGER } from './common/tenant-database.port.js';
import { GastronomyController } from './gastronomy/gastronomy.controller.js';
import {
  DiningTable,
  KitchenCommand,
  RestaurantBillSplit,
  RestaurantOrder,
  RestaurantOrderItem,
} from './gastronomy/gastronomy.entity.js';
import { GastronomyService } from './gastronomy/gastronomy.service.js';
import { RetailController } from './retail/retail.controller.js';
import { RetailQuickAccessItem } from './retail/retail.entity.js';
import { RetailService } from './retail/retail.service.js';

export const EXTENSION_ENTITIES = [
  RetailQuickAccessItem,
  DiningTable,
  RestaurantOrder,
  RestaurantOrderItem,
  KitchenCommand,
  RestaurantBillSplit,
  B2BQuote,
  B2BQuoteItem,
  DeliveryNote,
  CustomerCreditProfile,
  ExtensionIntegrationEvent,
] as const;

export interface ExtensionsModuleOptions {
  /** Provider for the request-scoped ALS/QueryRunner tenant manager. */
  tenantEntityManagerProvider: Provider;
  /** Omit only when JWT claims are the authoritative feature flag snapshot. */
  featureFlagResolverProvider?: Provider;
}

@Module({})
export class ExtensionsModule {
  static register(options: ExtensionsModuleOptions): DynamicModule {
    return {
      module: ExtensionsModule,
      imports: [TypeOrmModule.forFeature([...EXTENSION_ENTITIES])],
      controllers: [RetailController, GastronomyController, B2BController],
      providers: [
        options.tenantEntityManagerProvider,
        options.featureFlagResolverProvider ?? {
          provide: FEATURE_FLAG_RESOLVER,
          useClass: ClaimFeatureFlagResolver,
        },
        FeatureFlagGuard,
        RetailService,
        GastronomyService,
        B2BService,
      ],
      exports: [
        TENANT_ENTITY_MANAGER,
        FEATURE_FLAG_RESOLVER,
        RetailService,
        GastronomyService,
        B2BService,
      ],
    };
  }
}

export * from './b2b/b2b.contracts.js';
export * from './common/feature-flag.decorator.js';
export * from './common/feature-flag.types.js';
export * from './common/tenant-database.port.js';
