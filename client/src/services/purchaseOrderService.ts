import { apiRequest } from "../lib/api";
import type { PurchaseOrder, PurchaseOrderInput, PurchaseOrderStatus } from "../types/purchase-order.types";

interface DataResponse<T> { success: boolean; data: T; }

export async function getPurchaseOrders(filters: { status?: PurchaseOrderStatus; supplierId?: number } = {}): Promise<PurchaseOrder[]> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.supplierId) params.set("supplierId", String(filters.supplierId));
  const query = params.toString();
  const response = await apiRequest<DataResponse<PurchaseOrder[]>>("/purchase-orders" + (query ? "?" + query : ""));
  return response.data;
}

export async function getPurchaseOrder(id: number): Promise<PurchaseOrder> {
  const response = await apiRequest<DataResponse<PurchaseOrder>>("/purchase-orders/" + id);
  return response.data;
}

export async function createPurchaseOrder(input: PurchaseOrderInput): Promise<PurchaseOrder> {
  const response = await apiRequest<DataResponse<PurchaseOrder>>("/purchase-orders", { method: "POST", body: input });
  return response.data;
}

export async function updatePurchaseOrder(id: number, input: Partial<PurchaseOrderInput>): Promise<PurchaseOrder> {
  const response = await apiRequest<DataResponse<PurchaseOrder>>("/purchase-orders/" + id, { method: "PUT", body: input });
  return response.data;
}

export async function confirmPurchaseOrder(id: number): Promise<PurchaseOrder> {
  const response = await apiRequest<DataResponse<PurchaseOrder>>("/purchase-orders/" + id + "/confirm", { method: "PATCH" });
  return response.data;
}

export async function cancelPurchaseOrder(id: number): Promise<PurchaseOrder> {
  const response = await apiRequest<DataResponse<PurchaseOrder>>("/purchase-orders/" + id + "/cancel", { method: "PATCH" });
  return response.data;
}

export async function receivePurchaseOrder(id: number, input: {
  receivedAt?: string;
  reference?: string;
  notes?: string;
  items: { purchaseOrderItemId: number; quantity: number }[];
}): Promise<unknown> {
  const response = await apiRequest<DataResponse<unknown>>("/purchase-orders/" + id + "/receipts", { method: "POST", body: input });
  return response.data;
}
