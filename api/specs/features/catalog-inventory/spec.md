# Catalog and Inventory Specification

## Requirements

- All data lives in the active `tenant_<id>` schema; these tables never contain `tenant_id`.
- Every service resolves its `EntityManager` from the request-scoped tenant transaction. A global repository or a new connection is forbidden.
- Products support category, Colombian tax, unit of measure, presentations, bundle components, volume prices, minimum stock and decimal quantities.
- PostgreSQL `NUMERIC` values cross the API as strings. Monetary or quantity calculations must not use JavaScript floating point.
- A received purchase locks every affected product in deterministic UUID order, adds stock, recalculates weighted average cost and writes one immutable Kardex movement per item.
- Manual adjustments require a type, signed quantity, actor and reason. Insufficient stock is rejected unless the tenant setting `allow_negative_stock` permits it.
- Product deletion is logical. Purchases and inventory movements are never physically deleted.
- CSV import accepts at most 2,000 data rows and reports errors per row. It never accepts a schema, tenant or cost balance supplied by the caller.

## API behavior

- Catalog reads are available to authenticated tenant roles. Catalog mutations require `OWNER`, `ADMIN` or `SUPERVISOR` as marked by each route.
- Purchase receipt and inventory adjustment are atomic with the request transaction.
- Concurrent stock mutations use `pessimistic_write`; product IDs are sorted before locking to reduce deadlocks.
- Duplicate SKU/barcode, category names, supplier tax IDs and repeated bundle/purchase components return a conflict or validation error.
- Low-stock filtering means `tracks_inventory = true AND stock_quantity <= minimum_stock`.

## Acceptance Criteria

- A request without an active tenant transaction fails closed with `TENANT_CONTEXT_UNAVAILABLE` or `TENANT_TRANSACTION_REQUIRED`.
- A purchase of an existing product changes stock, persists the weighted cost and creates a `PURCHASE` movement in one transaction.
- A failing line rolls back the purchase, all product changes and all movements.
- A stock-out racing another stock-out cannot oversell when `allow_negative_stock=false`.
- A bundle cannot reference itself or a missing product.
- NUMERIC columns are returned as exact strings.
