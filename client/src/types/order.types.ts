export type OrderStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export interface OrderItem {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number | string;
  subtotal: number | string;
  product?: { name: string; unit: string };
}

export interface Order {
  id: number;
  customerId: number;
  status: OrderStatus;
  orderDate: string;
  notes?: string | null;
  discountPercent: number | string;
  customer?: { name: string };
  items: OrderItem[];
  delivery?: { id: number; status: "DRAFT" | "COMPLETED" | "CANCELLED" } | null;
}
