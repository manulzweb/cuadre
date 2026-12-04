-- Executed by the tenant migration runner only after SET LOCAL ROLE and
-- SET LOCAL search_path to the target tenant schema. Never run on platform.

CREATE TABLE IF NOT EXISTS retail_quick_access_items (
  id uuid PRIMARY KEY, product_id uuid NOT NULL UNIQUE, label varchar(80) NOT NULL,
  color varchar(16), sort_order smallint NOT NULL DEFAULT 0, enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sort_order >= 0)
);

CREATE TABLE IF NOT EXISTS dining_tables (
  id uuid PRIMARY KEY, code varchar(24) NOT NULL UNIQUE, name varchar(80) NOT NULL,
  capacity smallint NOT NULL DEFAULT 4, status varchar(16) NOT NULL DEFAULT 'FREE',
  sort_order smallint NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (capacity > 0), CHECK (status IN ('FREE','OCCUPIED','TO_COLLECT','DISABLED'))
);
CREATE TABLE IF NOT EXISTS restaurant_orders (
  id uuid PRIMARY KEY, table_id uuid NOT NULL REFERENCES dining_tables(id), opened_by_user_id uuid NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'OPEN', guest_count smallint NOT NULL DEFAULT 1,
  customer_id uuid, notes text, settled_sale_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), CHECK (guest_count > 0),
  CHECK (status IN ('OPEN','TO_COLLECT','SETTLED','CANCELLED'))
);
CREATE INDEX IF NOT EXISTS idx_restaurant_orders_table_status ON restaurant_orders(table_id,status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_restaurant_active_table ON restaurant_orders(table_id)
  WHERE status IN ('OPEN','TO_COLLECT');
CREATE TABLE IF NOT EXISTS restaurant_order_items (
  id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES restaurant_orders(id), product_id uuid NOT NULL,
  quantity numeric(14,3) NOT NULL, unit_price numeric(18,2) NOT NULL, modifiers jsonb NOT NULL DEFAULT '[]',
  notes text, sent_to_kitchen_at timestamptz, voided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity > 0), CHECK (unit_price >= 0)
);
CREATE INDEX IF NOT EXISTS idx_restaurant_items_order ON restaurant_order_items(order_id);
CREATE TABLE IF NOT EXISTS kitchen_commands (
  id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES restaurant_orders(id),
  table_id uuid NOT NULL REFERENCES dining_tables(id), status varchar(16) NOT NULL DEFAULT 'PENDING',
  items jsonb NOT NULL, sent_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status IN ('PENDING','PREPARING','READY','DELIVERED','CANCELLED'))
);
CREATE INDEX IF NOT EXISTS idx_kitchen_commands_order_created ON kitchen_commands(order_id,created_at);
CREATE TABLE IF NOT EXISTS restaurant_bill_splits (
  id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES restaurant_orders(id), split_key varchar(36) NOT NULL,
  allocations jsonb NOT NULL, sale_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(order_id,split_key)
);

CREATE TABLE IF NOT EXISTS b2b_quotes (
  id uuid PRIMARY KEY, quote_number varchar(40) NOT NULL UNIQUE, customer_id uuid NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'DRAFT', expires_at timestamptz NOT NULL,
  currency char(3) NOT NULL DEFAULT 'COP', subtotal numeric(18,2) NOT NULL DEFAULT 0,
  tax_total numeric(18,2) NOT NULL DEFAULT 0, discount_total numeric(18,2) NOT NULL DEFAULT 0,
  grand_total numeric(18,2) NOT NULL DEFAULT 0, notes text, converted_sale_id uuid,
  accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status IN ('DRAFT','SENT','ACCEPTED','CONVERSION_PENDING','CONVERTED','EXPIRED','CANCELLED'))
);
CREATE INDEX IF NOT EXISTS idx_b2b_quotes_customer_status ON b2b_quotes(customer_id,status);
CREATE TABLE IF NOT EXISTS b2b_quote_items (
  id uuid PRIMARY KEY, quote_id uuid NOT NULL REFERENCES b2b_quotes(id), product_id uuid NOT NULL,
  product_name varchar(180) NOT NULL, sku varchar(80), quantity numeric(14,3) NOT NULL,
  unit_price numeric(18,2) NOT NULL, discount_amount numeric(18,2) NOT NULL DEFAULT 0,
  tax_rate numeric(7,4) NOT NULL DEFAULT 0, line_total numeric(18,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity > 0), CHECK (unit_price >= 0), CHECK (discount_amount >= 0), CHECK (tax_rate >= 0)
);
CREATE INDEX IF NOT EXISTS idx_b2b_quote_items_quote ON b2b_quote_items(quote_id);
CREATE TABLE IF NOT EXISTS delivery_notes (
  id uuid PRIMARY KEY, note_number varchar(40) NOT NULL UNIQUE, customer_id uuid NOT NULL,
  source_type varchar(24) NOT NULL, source_id uuid NOT NULL, status varchar(16) NOT NULL DEFAULT 'DRAFT',
  items jsonb NOT NULL, delivery_address text NOT NULL, delivered_at timestamptz, received_by varchar(160),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_type IN ('QUOTE','SALE')), CHECK (status IN ('DRAFT','DISPATCHED','DELIVERED','CANCELLED'))
);
CREATE TABLE IF NOT EXISTS customer_credit_profiles (
  id uuid PRIMARY KEY, customer_id uuid NOT NULL UNIQUE, credit_limit numeric(18,2) NOT NULL,
  current_balance numeric(18,2) NOT NULL DEFAULT 0, blocked boolean NOT NULL DEFAULT false,
  payment_term_days smallint NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), CHECK (credit_limit >= 0),
  CHECK (current_balance >= 0), CHECK (payment_term_days >= 0)
);
CREATE TABLE IF NOT EXISTS extension_integration_events (
  id uuid PRIMARY KEY, type varchar(80) NOT NULL, aggregate_type varchar(40) NOT NULL,
  aggregate_id uuid NOT NULL, idempotency_key varchar(160) NOT NULL UNIQUE, payload jsonb NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'PENDING', processed_at timestamptz, last_error text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status IN ('PENDING','PROCESSED','FAILED'))
);
CREATE INDEX IF NOT EXISTS idx_extension_events_status_created ON extension_integration_events(status,created_at);

