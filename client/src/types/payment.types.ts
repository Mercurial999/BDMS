export type PaymentMethod = "CASH" | "CHEQUE";
export type PaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";

export interface DeliveryBalance {
  id: number;
  deliveryDate: string;
  status: "DRAFT" | "COMPLETED";
  customer: { name: string };
  grossSubtotal: number | string;
  discountPercent: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  paidAmount: number | string;
  balance: number | string;
  paymentStatus: PaymentStatus;
}

export interface PaymentRecord {
  id: number;
  paymentDate: string;
  method: PaymentMethod;
  amount: number | string;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
  allocations: { id: number; deliveryId: number; amount: number | string; delivery: { id: number; customer: { name: string } } }[];
}
