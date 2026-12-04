import { PaymentMethod, SaleStatus } from '../domain/operations.enums.js';

export interface ReceiptDto {
  invoiceNumber: string;
  status: SaleStatus;
  issuedAt: Date | null;
  totals: { subtotal: string; taxes: string; discounts: string; grandTotal: string; change: string };
  payments: Array<{ method: PaymentMethod; amount: string; referenceCode: string | null }>;
  items: Array<{ name: string; quantity: string; unitPrice: string; total: string }>;
}
