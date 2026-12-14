import { useCallback, useEffect, useState, type FormEvent } from "react";

import PageHeader from "../../components/common/PageHeader";
import StatusBadge from "../../components/common/StatusBadge";
import { useAuth } from "../../context/useAuth";
import {
  createSupplier,
  deactivateSupplier,
  getSuppliers,
  updateSupplier,
} from "../../services/supplierService";
import type { Supplier, SupplierInput, SupplierStatus } from "../../types/supplier.types";

type SupplierForm = SupplierInput & {
  status: SupplierStatus;
};

const emptyForm: SupplierForm = {
  name: "",
  contactPerson: "",
  phone: "",
  address: "",
  notes: "",
  status: "ACTIVE",
};

function SuppliersPage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission("suppliers.read");
  const canCreate = hasPermission("suppliers.create");
  const canUpdate = hasPermission("suppliers.update");
  const canDeactivate = hasPermission("suppliers.delete");

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [form, setForm] = useState<SupplierForm>(emptyForm);
  const [filter, setFilter] = useState<"ALL" | SupplierStatus>("ALL");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(
    () => getSuppliers(filter === "ALL" ? undefined : filter),
    [filter],
  );

  useEffect(() => {
    if (!canRead) return;

    let isCurrent = true;

    async function fetchSuppliers(): Promise<void> {
      try {
        const nextSuppliers = await load();
        if (isCurrent) {
          setSuppliers(nextSuppliers);
          setError(null);
        }
      } catch (requestError) {
        if (isCurrent) {
          setError(requestError instanceof Error ? requestError.message : "Unable to load suppliers.");
        }
      } finally {
        if (isCurrent) {
          setIsLoading(false);
        }
      }
    }

    void fetchSuppliers();

    return () => {
      isCurrent = false;
    };
  }, [canRead, load]);

  function startEdit(supplier: Supplier): void {
    setEditingId(supplier.id);
    setForm({
      name: supplier.name,
      contactPerson: supplier.contactPerson ?? "",
      phone: supplier.phone ?? "",
      address: supplier.address ?? "",
      notes: supplier.notes ?? "",
      status: supplier.status,
    });
    setError(null);
  }

  function cancelEdit(): void {
    setEditingId(null);
    setForm(emptyForm);
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setIsSaving(true);
    setError(null);

    const input: SupplierInput = {
      name: form.name.trim(),
      contactPerson: form.contactPerson?.trim() || undefined,
      phone: form.phone?.trim() || undefined,
      address: form.address?.trim() || undefined,
      notes: form.notes?.trim() || undefined,
    };

    try {
      if (editingId !== null) {
        await updateSupplier(editingId, { ...input, status: form.status });
      } else {
        await createSupplier(input);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save supplier.");
      setIsSaving(false);
      return;
    }

    cancelEdit();
    setIsLoading(true);
    try {
      setSuppliers(await load());
      setError(null);
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? `Supplier saved, but the list could not be refreshed: ${refreshError.message}`
          : "Supplier saved, but the list could not be refreshed.",
      );
    } finally {
      setIsLoading(false);
      setIsSaving(false);
    }
  }

  async function handleDeactivate(supplier: Supplier): Promise<void> {
    const confirmed = window.confirm(`Deactivate supplier "${supplier.name}"? This will keep its existing records.`);
    if (!confirmed) return;

    try {
      await deactivateSupplier(supplier.id);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to deactivate supplier.");
      return;
    }

    setIsLoading(true);
    try {
      setSuppliers(await load());
      setError(null);
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? `Supplier deactivated, but the list could not be refreshed: ${refreshError.message}`
          : "Supplier deactivated, but the list could not be refreshed.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  const showForm = editingId !== null ? canUpdate : canCreate;

  if (!canRead) {
    return (
      <section className="space-y-6">
        <PageHeader
          eyebrow="Partners"
          title="Suppliers"
          description="Maintain supplier contact details and active status."
        />
        <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          You do not have permission to view suppliers.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow="Partners"
        title="Suppliers"
        description="Maintain supplier contact details and active status."
      />

      {error && (
        <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className={showForm ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]" : "space-y-4"}>
        <div className="surface overflow-x-auto p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-stone-800">Supplier directory</h3>
            <label className="flex items-center gap-2 text-sm text-stone-600">
              Status
              <select
                className="rounded border border-stone-300 bg-white px-3 py-2"
                value={filter}
                onChange={(event) => {
                  setIsLoading(true);
                  setFilter(event.target.value as "ALL" | SupplierStatus);
                }}
              >
                <option value="ALL">All</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </label>
          </div>

          {isLoading ? (
            <p className="p-4 text-sm text-stone-500">Loading suppliers...</p>
          ) : suppliers.length === 0 ? (
            <p className="p-4 text-sm text-stone-500">No suppliers found for this status.</p>
          ) : (
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="p-3">Supplier</th>
                  <th className="p-3">Contact person</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">Status</th>
                  {(canUpdate || canDeactivate) && <th className="p-3">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => (
                  <tr className="border-b border-stone-100" key={supplier.id}>
                    <td className="p-3">
                      <p className="font-medium text-stone-800">{supplier.name}</p>
                      {supplier.address && <p className="mt-1 max-w-xs text-xs text-stone-500">{supplier.address}</p>}
                    </td>
                    <td className="p-3">{supplier.contactPerson || "—"}</td>
                    <td className="p-3">{supplier.phone || "—"}</td>
                    <td className="p-3"><StatusBadge value={supplier.status} /></td>
                    {(canUpdate || canDeactivate) && (
                      <td className="space-x-3 p-3">
                        {canUpdate && (
                          <button type="button" className="text-amber-700 underline" onClick={() => startEdit(supplier)}>
                            Edit
                          </button>
                        )}
                        {canDeactivate && supplier.status === "ACTIVE" && (
                          <button type="button" className="text-red-700 underline" onClick={() => void handleDeactivate(supplier)}>
                            Deactivate
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {showForm && (
          <form className="surface space-y-4 p-5" onSubmit={submit}>
            <h3 className="text-lg font-semibold text-stone-800">
              {editingId !== null ? "Edit supplier" : "Add supplier"}
            </h3>

            <label className="block space-y-1 text-sm font-medium text-stone-700">
              Supplier name *
              <input
                className="w-full rounded border border-stone-300 px-3 py-2"
                required
                maxLength={120}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
            <label className="block space-y-1 text-sm font-medium text-stone-700">
              Contact person
              <input
                className="w-full rounded border border-stone-300 px-3 py-2"
                value={form.contactPerson ?? ""}
                onChange={(event) => setForm({ ...form, contactPerson: event.target.value })}
              />
            </label>
            <label className="block space-y-1 text-sm font-medium text-stone-700">
              Phone
              <input
                className="w-full rounded border border-stone-300 px-3 py-2"
                value={form.phone ?? ""}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </label>
            <label className="block space-y-1 text-sm font-medium text-stone-700">
              Address
              <textarea
                className="w-full rounded border border-stone-300 px-3 py-2"
                rows={2}
                value={form.address ?? ""}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </label>
            <label className="block space-y-1 text-sm font-medium text-stone-700">
              Notes
              <textarea
                className="w-full rounded border border-stone-300 px-3 py-2"
                rows={3}
                value={form.notes ?? ""}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
              />
            </label>
            {editingId !== null && (
              <label className="block space-y-1 text-sm font-medium text-stone-700">
                Supplier status
                <select
                  className="w-full rounded border border-stone-300 bg-white px-3 py-2"
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value as SupplierStatus })}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className="rounded bg-amber-700 px-4 py-2 font-semibold text-white disabled:opacity-60"
              >
                {isSaving ? "Saving..." : editingId !== null ? "Update supplier" : "Save supplier"}
              </button>
              {editingId !== null && (
                <button type="button" className="rounded border border-stone-300 px-4 py-2" onClick={cancelEdit}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

export default SuppliersPage;
