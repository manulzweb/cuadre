# Catalog and Inventory Implementation Plan

## Components

- CatalogModule, CatalogController, CatalogService
- InventoryModule, InventoryController, InventoryService
- Category, Tax, UnitOfMeasure, Product and ProductPresentation entities
- ProductBundleComponent and VolumePrice entities
- Supplier, Purchase, PurchaseItem and InventoryMovement entities
- TenantManagerAccessor port
- Decimal string transformer and fixed-point helpers
- Tenant schema SQL template

## Implementation Steps

1. Bind the request QueryRunner manager to `TENANT_ENTITY_MANAGER` through ALS.
2. Provision the tenant schema with the catalog/inventory SQL template.
3. Seed base units and Colombian tax definitions during tenant provisioning.
4. Import CatalogModule and InventoryModule in AppModule.
5. Enable the JWT/session and role guards before exposing the routes.
6. Verify DDL enum/table compatibility with the platform migration runner.
7. Exercise catalog CRUD, CSV limits, purchases, adjustments and concurrent stock changes.
8. Add sales integration through `InventoryService.applyStockMutations` in the same transaction.
9. Verify all acceptance criteria.

## Security Constraints

- Never accept a schema name or tenant identifier from request DTOs.
- Never use a global TypeORM repository for tenant entities.
- Never interpolate CSV values or identifiers in SQL.
- Never update stock without a row lock and Kardex movement.
- Never expose product cost to roles lacking the financial permission in the response policy layer.
