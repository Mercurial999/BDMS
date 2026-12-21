import type { Product } from "./product.types";
import type { Supplier } from "./supplier.types";

export type PurchaseOrderStatus = "DRAFT" | "ORDERED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";

export interface PurchaseOrderItem {
  id: number;
  productId: number;
  quantity: number;
  receivedQuantity: number;
  unitCost: number | string;
  product: Product;
}

export interface PurchaseReceiptItem {
  id: number;
  productId: number;
  quantity: number;
  unitCost: number | string;
  product: Product;
}

export interface PurchaseReceipt {
  id: number;
  receiptNumber: string;
  receivedAt: string;
  reference: string | null;
  notes: string | null;
  items: PurchaseReceiptItem[];
}

export interface PurchaseOrder {
  id: number;
  poNumber: string;
  supplierId: number;
  supplier: Supplier;
  orderDate: string;
  expectedDate: string | null;
  status: PurchaseOrderStatus;
  notes: string | null;
  items: PurchaseOrderItem[];
  receipts?: PurchaseReceipt[];
}

export interface PurchaseOrderLineInput {
  productId: number;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrderInput {
  supplierId: number;
  expectedDate?: string;
  notes?: string;
  items: PurchaseOrderLineInput[];
}
