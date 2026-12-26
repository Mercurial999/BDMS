import { apiRequest } from "../lib/api";
import type { Order } from "../types/order.types";

interface CollectionResponse<T> {
  success: boolean;
  data: T[];
}

export async function getOrders(): Promise<Order[]> {
  const response = await apiRequest<CollectionResponse<Order>>("/orders");
  return response.data;
}

export async function createOrder(input: {
  customerId: number;
  notes?: string;
  discountPercent?: number;
  items: { productId: number; quantity: number }[];
}): Promise<Order> {
  const response = await apiRequest<{ data: Order }>("/orders", {
    method: "POST",
    body: input,
  });
  return response.data;
}

export async function updateOrder(
  id: number,
  input: { customerId?: number; notes?: string; discountPercent?: number },
): Promise<Order> {
  const response = await apiRequest<{ data: Order }>(`/orders/${id}`, {
    method: "PATCH",
    body: input,
  });
  return response.data;
}

export async function addOrderItem(
  id: number,
  input: { productId: number; quantity: number },
): Promise<Order["items"][number]> {
  const response = await apiRequest<{ data: Order["items"][number] }>(`/orders/${id}/items`, {
    method: "POST",
    body: input,
  });
  return response.data;
}

export async function updateOrderItem(
  orderId: number,
  itemId: number,
  input: { quantity: number },
): Promise<Order["items"][number]> {
  const response = await apiRequest<{ data: Order["items"][number] }>(`/orders/${orderId}/items/${itemId}`, {
    method: "PATCH",
    body: input,
  });
  return response.data;
}

export async function deleteOrderItem(orderId: number, itemId: number): Promise<void> {
  await apiRequest(`/orders/${orderId}/items/${itemId}`, { method: "DELETE" });
}

export async function confirmOrder(id: number): Promise<Order> {
  const response = await apiRequest<{ data: Order }>(`/orders/${id}/confirm`, {
    method: "PATCH",
  });
  return response.data;
}

export async function cancelOrder(id: number): Promise<Order> {
  const response = await apiRequest<{ data: Order }>(`/orders/${id}/cancel`, {
    method: "PATCH",
  });
  return response.data;
}
