-- Template only. The provisioning runner must replace __TENANT_SCHEMA__ with a
-- strictly validated identifier and execute this script using the DDL role.
SET LOCAL search_path TO __TENANT_SCHEMA__, public;

DO $$ BEGIN CREATE TYPE product_type AS ENUM ('SIMPLE', 'BUNDLE', 'SERVICE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE purchase_status AS ENUM ('DRAFT', 'RECEIVED', 'VOIDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE inventory_movement_type AS ENUM ('PURCHASE','SALE','RETURN','ADJUSTMENT_IN','ADJUSTMENT_OUT','DAMAGE','VOID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY, name varchar(120) NOT NULL UNIQUE, description text,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
CREATE TABLE IF NOT EXISTS taxes (
  id uuid PRIMARY KEY, code varchar(40) NOT NULL UNIQUE, name varchar(120) NOT NULL,
  rate numeric(7,4) NOT NULL CHECK (rate BETWEEN 0 AND 100), is_included boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS units_of_measure (
  id uuid PRIMARY KEY, code varchar(20) NOT NULL UNIQUE, name varchar(80) NOT NULL,
  allows_decimals boolean NOT NULL DEFAULT false, decimal_places smallint NOT NULL DEFAULT 0 CHECK (decimal_places BETWEEN 0 AND 3),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY, name varchar(180) NOT NULL, sku varchar(80) NOT NULL, barcode varchar(80),
  type product_type NOT NULL DEFAULT 'SIMPLE', category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  tax_id uuid REFERENCES taxes(id) ON DELETE SET NULL, unit_id uuid NOT NULL REFERENCES units_of_measure(id) ON DELETE RESTRICT,
  sale_price numeric(18,2) NOT NULL CHECK (sale_price >= 0), average_cost numeric(18,4) NOT NULL DEFAULT 0 CHECK (average_cost >= 0),
  stock_quantity numeric(18,3) NOT NULL DEFAULT 0, minimum_stock numeric(18,3) NOT NULL DEFAULT 0,
  tracks_inventory boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_products_sku_active ON products(sku) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_products_barcode_active ON products(barcode) WHERE barcode IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);

CREATE TABLE IF NOT EXISTS product_presentations (
  id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE, name varchar(100) NOT NULL,
  barcode varchar(80), conversion_factor numeric(18,3) NOT NULL CHECK (conversion_factor > 0), sale_price numeric(18,2),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_presentations_product_name UNIQUE(product_id,name)
);
CREATE TABLE IF NOT EXISTS product_bundle_components (
  id uuid PRIMARY KEY, bundle_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  component_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT, quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_bundle_component UNIQUE(bundle_id,component_id), CONSTRAINT chk_bundle_not_self CHECK (bundle_id <> component_id)
);
CREATE TABLE IF NOT EXISTS volume_prices (
  id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  minimum_quantity numeric(18,3) NOT NULL CHECK (minimum_quantity > 0), unit_price numeric(18,2) NOT NULL CHECK (unit_price >= 0),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_volume_price_threshold UNIQUE(product_id,minimum_quantity)
);
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY, name varchar(180) NOT NULL, tax_id varchar(40), email varchar(180), phone varchar(40),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_tax_id ON suppliers(tax_id) WHERE tax_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY, supplier_id uuid REFERENCES suppliers(id) ON DELETE RESTRICT, invoice_number varchar(80),
  status purchase_status NOT NULL DEFAULT 'DRAFT', total_cost numeric(18,2) NOT NULL CHECK (total_cost >= 0),
  received_at timestamptz, received_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_purchase_supplier_invoice UNIQUE(supplier_id,invoice_number)
);
CREATE TABLE IF NOT EXISTS purchase_items (
  id uuid PRIMARY KEY, purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT, quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  unit_cost numeric(18,4) NOT NULL CHECK (unit_cost >= 0), line_total numeric(18,2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_purchase_item_product UNIQUE(purchase_id,product_id)
);
CREATE TABLE IF NOT EXISTS inventory_movements (
  id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  type inventory_movement_type NOT NULL, quantity_delta numeric(18,3) NOT NULL CHECK (quantity_delta <> 0),
  balance_after numeric(18,3) NOT NULL, unit_cost numeric(18,4), reference_type varchar(40), reference_id uuid,
  reason text NOT NULL, performed_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_created ON inventory_movements(product_id,created_at DESC);
