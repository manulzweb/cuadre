export const FEATURE_FLAG_RESOLVER = Symbol('FEATURE_FLAG_RESOLVER');

export const FEATURE_FLAG_KEY = 'cuadre:feature-flag';

export type FeatureFlagName =
  | 'bulk_weight_sales'
  | 'quick_access_grid'
  | 'table_management'
  | 'kitchen_orders'
  | 'product_modifiers'
  | 'split_bill'
  | 'quotes_and_credit'
  | 'volume_pricing'
  | 'delivery_notes'
  | 'customer_accounts';

export interface FeatureFlagActor {
  tenantId?: string;
  tid?: string;
  featureFlags?: Partial<Record<FeatureFlagName, boolean>>;
}

export interface FeatureFlagResolver {
  isEnabled(
    tenantId: string,
    flag: FeatureFlagName,
    actor: FeatureFlagActor,
  ): boolean | Promise<boolean>;
}
