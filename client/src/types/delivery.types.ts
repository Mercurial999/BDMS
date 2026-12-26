export type DeliveryStatus = "DRAFT" | "COMPLETED" | "CANCELLED";

export interface DeliveryItem {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number | string;
  subtotal: number | string;
  product?: { name: string; unit: string };
}

export interface Delivery {
  id: number;
  orderId: number;
  customerId: number;
  deliveryDate: string;
  status: DeliveryStatus;
  grossSubtotal: number | string;
  discountPercent: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  notes?: string | null;
  customer?: { name: string };
  items: DeliveryItem[];
}
