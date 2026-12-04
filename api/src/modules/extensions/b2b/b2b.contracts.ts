export interface SaleSourceItem {
  productId: string;
  name: string;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  taxRate: string;
}

/** Stable contract consumed by Sales without importing extension entities. */
export interface CreateSaleFromSourceCommand {
  sourceType: 'B2B_QUOTE' | 'RESTAURANT_ORDER';
  sourceId: string;
  idempotencyKey: string;
  shiftId?: string;
  customerId?: string;
  items: SaleSourceItem[];
}

export interface VolumePriceQuery {
  productId: string;
  quantity: string;
  customerId?: string;
  at: string;
}

export interface VolumePriceResult {
  unitPrice: string;
  tierId: string | null;
}

export const VOLUME_PRICE_PORT = Symbol.for('CUADRE_VOLUME_PRICE_PORT');
export interface VolumePricePort {
  resolve(query: VolumePriceQuery): Promise<VolumePriceResult>;
}
