CREATE TABLE operation_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  ticket_header varchar(240) NOT NULL DEFAULT '',
  ticket_footer varchar(240) NOT NULL DEFAULT '',
  ticket_logo_url varchar(1024),
  payment_methods text[] NOT NULL DEFAULT ARRAY['CASH','CARD','TRANSFER','NEQUI','BREB'],
  allow_negative_stock boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO operation_settings (singleton) VALUES (true);

CREATE TABLE tenant_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  action varchar(100) NOT NULL,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
