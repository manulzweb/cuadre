import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CATALOG_ENTITIES } from '../catalog/entities/catalog.entities.js';
import { INVENTORY_ENTITIES } from './entities/inventory.entities.js';
import { InventoryController } from './inventory.controller.js';
import { InventoryService } from './inventory.service.js';
import { InventoryPolicyAccessor } from './inventory-policy.js';

@Module({
  imports: [TypeOrmModule.forFeature([...CATALOG_ENTITIES, ...INVENTORY_ENTITIES])],
  controllers: [InventoryController],
  providers: [InventoryService, InventoryPolicyAccessor],
  exports: [InventoryService],
})
export class InventoryModule {}
