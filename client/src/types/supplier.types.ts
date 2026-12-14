export type SupplierStatus = "ACTIVE" | "INACTIVE";

export interface Supplier {
  id: number;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  status: SupplierStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface SupplierInput {
  name: string;
  contactPerson?: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface SupplierUpdateInput extends Partial<SupplierInput> {
  status?: SupplierStatus;
}
