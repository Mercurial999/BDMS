import { apiRequest } from "../lib/api";
import type { Supplier, SupplierInput, SupplierStatus, SupplierUpdateInput } from "../types/supplier.types";

interface SuppliersResponse {
  success: boolean;
  data: Supplier[];
}

interface SupplierResponse {
  success: boolean;
  data: Supplier;
}

export async function getSuppliers(status?: SupplierStatus): Promise<Supplier[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const response = await apiRequest<SuppliersResponse>(`/suppliers${query}`);
  return response.data;
}

export async function createSupplier(input: SupplierInput): Promise<Supplier> {
  const response = await apiRequest<SupplierResponse>("/suppliers", {
    method: "POST",
    body: input,
  });
  return response.data;
}

export async function updateSupplier(
  id: number,
  input: SupplierUpdateInput,
): Promise<Supplier> {
  const response = await apiRequest<SupplierResponse>(`/suppliers/${id}`, {
    method: "PUT",
    body: input,
  });
  return response.data;
}

export async function deactivateSupplier(id: number): Promise<void> {
  await apiRequest(`/suppliers/${id}`, { method: "DELETE" });
}
