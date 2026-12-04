import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { CATALOG_ENTITIES } from './entities/catalog.entities.js';

@Module({
  imports: [TypeOrmModule.forFeature([...CATALOG_ENTITIES])],
  controllers: [CatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
