-- Run only with the migration/DDL role. Runtime roles must not own these objects.
CREATE SCHEMA IF NOT EXISTS platform;

DO $$ BEGIN CREATE TYPE platform.tenant_operating_model AS ENUM ('RETAIL','GASTRO','B2B'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE platform.tenant_status AS ENUM ('TRIAL','ACTIVE','PAST_DUE','SUSPENDED','MAINTENANCE','RESTORING'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE platform.user_status AS ENUM ('ACTIVE','DISABLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE platform.membership_role AS ENUM ('OWNER','ADMIN','SUPERVISOR','CASHIER','WAITER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE platform.membership_status AS ENUM ('ACTIVE','INVITED','SUSPENDED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE platform.subscription_status AS ENUM ('TRIAL','ACTIVE','PAST_DUE','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE platform.billing_period AS ENUM ('MONTHLY','ANNUAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS platform.tenants (
  id uuid PRIMARY KEY, name varchar(160) NOT NULL, tax_id varchar(48) UNIQUE,
  operating_model platform.tenant_operating_model NOT NULL,
  feature_flags jsonb NOT NULL DEFAULT '{}', status platform.tenant_status NOT NULL DEFAULT 'TRIAL',
  subdomain varchar(63) UNIQUE, currency char(3) NOT NULL DEFAULT 'COP', country varchar(2) NOT NULL DEFAULT 'CO',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS platform.users (
  id uuid PRIMARY KEY, email varchar(320) NOT NULL UNIQUE, display_name varchar(160) NOT NULL,
  identity_id varchar(160) NOT NULL UNIQUE, status platform.user_status NOT NULL DEFAULT 'ACTIVE', token_version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS platform.memberships (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE, role platform.membership_role NOT NULL,
  status platform.membership_status NOT NULL DEFAULT 'ACTIVE', branch_scope jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,user_id)
);
CREATE TABLE IF NOT EXISTS platform.plans (
  id uuid PRIMARY KEY, code varchar(80) NOT NULL UNIQUE, name varchar(120) NOT NULL, price_cents bigint NOT NULL,
  currency char(3) NOT NULL DEFAULT 'COP', limits jsonb NOT NULL DEFAULT '{}', feature_flags jsonb NOT NULL DEFAULT '{}', is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS platform.subscriptions (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES platform.plans(id), status platform.subscription_status NOT NULL,
  billing_period platform.billing_period NOT NULL, provider_customer_id varchar(180), provider_subscription_id varchar(180),
  current_period_end timestamptz NOT NULL, grace_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_subscriptions_active_tenant ON platform.subscriptions(tenant_id) WHERE status IN ('TRIAL','ACTIVE','PAST_DUE');
CREATE TABLE IF NOT EXISTS platform.audit_logs (
  id uuid PRIMARY KEY, tenant_id uuid, actor_user_id uuid, action varchar(100) NOT NULL, entity_type varchar(100) NOT NULL,
  entity_id varchar(160), old_value jsonb, new_value jsonb, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

