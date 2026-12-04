CREATE TABLE platform.saas_discounts (
  id uuid PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
  type varchar(8) NOT NULL CHECK (type IN ('PERCENT', 'FIXED')),
  value bigint NOT NULL CHECK (value > 0 AND (type <> 'PERCENT' OR value <= 10000)),
  duration varchar(16) NOT NULL CHECK (duration IN ('FIRST_PERIOD', 'RECURRING')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz CHECK (ends_at > starts_at),
  active boolean NOT NULL DEFAULT true,
  max_uses integer CHECK (max_uses > 0),
  max_uses_per_tenant integer CHECK (max_uses_per_tenant > 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  assigned_tenant_id uuid REFERENCES platform.tenants(id),
  created_by uuid NOT NULL REFERENCES platform.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform.discount_redemptions (
  id uuid PRIMARY KEY,
  discount_id uuid NOT NULL REFERENCES platform.saas_discounts(id),
  tenant_id uuid NOT NULL REFERENCES platform.tenants(id),
  invoice_id varchar(180) NOT NULL UNIQUE,
  savings_minor bigint NOT NULL CHECK (savings_minor > 0),
  currency char(3) NOT NULL,
  authorized_by uuid NOT NULL REFERENCES platform.users(id),
  reason varchar(240) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX discount_redemptions_discount_id ON platform.discount_redemptions (discount_id, id DESC);
CREATE INDEX discount_redemptions_discount_tenant ON platform.discount_redemptions (discount_id, tenant_id);
