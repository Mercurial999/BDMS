import { apiRequest } from "../lib/api";
import type { DeliveryBalance, PaymentRecord, PaymentMethod } from "../types/payment.types";

interface CollectionResponse<T> { success: boolean; data: T[]; }

export async function getDeliveryBalances(): Promise<DeliveryBalance[]> {
  const response = await apiRequest<CollectionResponse<DeliveryBalance>>("/payments/delivery-balances");
  return response.data;
}

export async function getPayments(): Promise<PaymentRecord[]> {
  const response = await apiRequest<CollectionResponse<PaymentRecord>>("/payments");
  return response.data;
}

export async function createPayment(input: {
  paymentDate?: string; method: PaymentMethod; amount: number; chequeNumber?: string;
  chequeDate?: string; referenceNumber?: string; notes?: string;
  allocations: { deliveryId: number; amount: number }[];
}): Promise<PaymentRecord> {
  const response = await apiRequest<{ data: PaymentRecord }>("/payments", { method: "POST", body: input });
  return response.data;
}
