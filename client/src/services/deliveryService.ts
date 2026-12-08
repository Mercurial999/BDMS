import { apiRequest } from "../lib/api";
import type { Delivery } from "../types/delivery.types";

interface CollectionResponse<T> {
  success: boolean;
  data: T[];
}

export async function getDeliveries(): Promise<Delivery[]> {
  const response = await apiRequest<CollectionResponse<Delivery>>("/deliveries");
  return response.data;
}

export async function createDelivery(input: {
  orderId: number;
  deliveryDate: string;
  notes?: string;
}): Promise<Delivery> {
  const response = await apiRequest<{ data: Delivery }>("/deliveries", {
    method: "POST",
    body: input,
  });
  return response.data;
}

export async function completeDelivery(id: number): Promise<Delivery> {
  const response = await apiRequest<{ data: Delivery }>(`/deliveries/${id}/complete`, {
    method: "PATCH",
  });
  return response.data;
}

export async function cancelDelivery(id: number): Promise<Delivery> {
  const response = await apiRequest<{ data: Delivery }>(`/deliveries/${id}/cancel`, {
    method: "PATCH",
  });
  return response.data;
}
