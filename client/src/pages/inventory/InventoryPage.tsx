import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createInventory, getInventory, updateInventory } from "../../services/inventoryService";
import type { InventoryItem } from "../../types/inventory.types";
import { getProducts } from "../../services/productService";
import type { Product } from "../../types/product.types";
import PageHeader from "../../components/common/PageHeader";
import StatusBadge from "../../components/common/StatusBadge";
import { createStockMovement, getStockMovements } from "../../services/stockMovementService";
import type { StockMovement, StockMovementReason, StockMovementType } from "../../types/stock-movement.types";

type InventoryTab = "inventory" | "stock-in" | "adjustment" | "history";
type StockStatusFilter = "ALL" | InventoryItem["stockStatus"];

const inputClass = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 outline-none transition focus:border-amber-600 focus:ring-2 focus:ring-amber-100";
const labelClass = "grid gap-1.5 text-sm font-medium text-stone-700";
const primaryButtonClass = "rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50";

function toLocalDate(value: string): string {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [activeTab, setActiveTab] = useState<InventoryTab>("inventory");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>("ALL");
  const [movementSearch, setMovementSearch] = useState("");
  const [movementType, setMovementType] = useState<"ALL" | StockMovementType>("ALL");
  const [movementReason, setMovementReason] = useState<"ALL" | StockMovementReason>("ALL");
  const [movementDate, setMovementDate] = useState("");
  const [stockForm, setStockForm] = useState({ inventoryId: "", quantity: "", reference: "", notes: "" });
  const [adjustmentForm, setAdjustmentForm] = useState({ inventoryId: "", quantity: "", reference: "", notes: "" });
  const [isSaving, setIsSaving] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [minimumStock, setMinimumStock] = useState("0");
  const [editingMinimumId, setEditingMinimumId] = useState<number | null>(null);
  const [minimumStockDraft, setMinimumStockDraft] = useState("");
  const [isUpdatingMinimum, setIsUpdatingMinimum] = useState(false);

  async function load(): Promise<void> {
    try {
      const [inventory, stockMovements, productList] = await Promise.all([getInventory(), getStockMovements(), getProducts()]);
      setItems(inventory);
      setMovements(stockMovements);
      setProducts(productList);
      setError(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load inventory.");
    }
  }

  const inventoryProductIds = new Set(items.map((item) => item.productId));
  const productsWithoutInventory = products.filter((product) => product.status === "ACTIVE" && !inventoryProductIds.has(product.id));
  const lowStockCount = items.filter((item) => item.stockStatus === "LOW_STOCK").length;
  const outOfStockCount = items.filter((item) => item.stockStatus === "OUT_OF_STOCK").length;
  const productsWithStock = items.filter((item) => Number(item.quantity) > 0).length;

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSearch = !query || item.productName.toLowerCase().includes(query);
      return matchesSearch && (statusFilter === "ALL" || item.stockStatus === statusFilter);
    });
  }, [items, search, statusFilter]);

  const filteredMovements = useMemo(() => {
    const query = movementSearch.trim().toLowerCase();
    return movements.filter((movement) => {
      const productName = movement.inventory?.product?.name ?? "";
      const matchesSearch = !query || [productName, movement.reference ?? "", movement.notes ?? ""].some((value) => value.toLowerCase().includes(query));
      const matchesDate = !movementDate || toLocalDate(movement.createdAt) === movementDate;
      return matchesSearch && matchesDate && (movementType === "ALL" || movement.type === movementType) && (movementReason === "ALL" || movement.reason === movementReason);
    });
  }, [movements, movementSearch, movementDate, movementType, movementReason]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function initializeInventory(productId: number): Promise<void> {
    const stockThreshold = Number(minimumStock);
    if (!Number.isInteger(stockThreshold) || stockThreshold < 0 || stockThreshold > 2_147_483_647) {
      setError("Minimum stock must be a whole number from 0 to 2,147,483,647.");
      return;
    }
    setIsInitializing(true);
    setError(null);
    try {
      await createInventory({ productId, minimumStock: stockThreshold });
      setMinimumStock("0");
      setSuccess("Inventory record created with an opening quantity of zero.");
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to set up inventory.");
    } finally {
      setIsInitializing(false);
    }
  }

  function startMinimumEdit(item: InventoryItem): void {
    setEditingMinimumId(item.id);
    setMinimumStockDraft(String(Number(item.minimumStock)));
    setError(null);
    setSuccess(null);
  }

  function cancelMinimumEdit(): void {
    setEditingMinimumId(null);
    setMinimumStockDraft("");
  }

  async function saveMinimum(id: number): Promise<void> {
    const nextMinimum = Number(minimumStockDraft);
    if (minimumStockDraft.trim() === "" || !Number.isInteger(nextMinimum) || nextMinimum < 0 || nextMinimum > 2_147_483_647) {
      setError("Minimum stock must be a whole number from 0 to 2,147,483,647.");
      return;
    }
    setIsUpdatingMinimum(true);
    setError(null);
    setSuccess(null);
    try {
      await updateInventory(id, { minimumStock: nextMinimum });
      setEditingMinimumId(null);
      setMinimumStockDraft("");
      setSuccess("Minimum stock threshold updated.");
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update inventory.");
    } finally {
      setIsUpdatingMinimum(false);
    }
  }

  async function submitMovement(event: FormEvent<HTMLFormElement>, mode: "stock-in" | "adjustment"): Promise<void> {
    event.preventDefault();
    const form = mode === "stock-in" ? stockForm : adjustmentForm;
    const quantity = Number(form.quantity);
    const inventoryId = Number(form.inventoryId);
    if (!Number.isInteger(quantity) || quantity < (mode === "stock-in" ? 1 : 0) || quantity > 2_147_483_647 || !Number.isInteger(inventoryId)) {
      setError(mode === "stock-in"
        ? "Enter a whole-number quantity greater than zero and select a product."
        : "Enter a whole-number counted balance of zero or more and select a product.");
      return;
    }
    if (mode === "adjustment" && !form.reference.trim() && !form.notes.trim()) {
      setError("A stock adjustment needs a reference or explanation.");
      return;
    }

    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await createStockMovement(mode === "stock-in"
        ? { inventoryId, type: "IN", reason: "PURCHASE", quantity, reference: form.reference.trim() || undefined, notes: form.notes.trim() || undefined }
        : { inventoryId, type: "ADJUSTMENT", reason: "MANUAL_ADJUSTMENT", quantity, reference: form.reference.trim() || undefined, notes: form.notes.trim() || undefined });
      if (mode === "stock-in") {
        setStockForm({ inventoryId: "", quantity: "", reference: "", notes: "" });
        setSuccess("Stock received and purchase movement recorded.");
      } else {
        setAdjustmentForm({ inventoryId: "", quantity: "", reference: "", notes: "" });
        setSuccess("Counted stock balance saved and adjustment movement recorded.");
      }
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : mode === "stock-in" ? "Unable to receive stock." : "Unable to adjust stock.");
    } finally {
      setIsSaving(false);
    }
  }

  const tabs: { id: InventoryTab; label: string }[] = [
    { id: "inventory", label: "Inventory" },
    { id: "stock-in", label: "Stock-in" },
    { id: "adjustment", label: "Stock adjustment" },
    { id: "history", label: "Movement history" },
  ];

  return <section className="space-y-6">
    <PageHeader eyebrow="Operations" title="Inventory" description="Monitor stock levels, receive purchases, reconcile counted balances, and review the stock movement ledger." />

    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {success && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{success}</div>}

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="surface p-4"><p className="text-sm text-stone-500">Inventory products</p><p className="mt-1 text-2xl font-bold text-stone-900">{items.length}</p></div>
      <div className="surface p-4"><p className="text-sm text-stone-500">Products with stock</p><p className="mt-1 text-2xl font-bold text-stone-900">{productsWithStock.toLocaleString()}</p></div>
      <div className="surface p-4"><p className="text-sm text-stone-500">Low stock</p><p className="mt-1 text-2xl font-bold text-amber-700">{lowStockCount}</p></div>
      <div className="surface p-4"><p className="text-sm text-stone-500">Out of stock</p><p className="mt-1 text-2xl font-bold text-red-700">{outOfStockCount}</p></div>
    </div>

    <nav aria-label="Inventory sections" className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
      {tabs.map((tab) => <button key={tab.id} type="button" onClick={() => { setActiveTab(tab.id); setError(null); setSuccess(null); }} aria-current={activeTab === tab.id ? "page" : undefined} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${activeTab === tab.id ? "bg-emerald-900 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}>{tab.label}</button>)}
    </nav>

    {activeTab === "inventory" && <div className="space-y-5">
      {productsWithoutInventory.length > 0 && <div className="surface border-amber-200 bg-amber-50 p-5">
        <h3 className="text-lg font-semibold text-stone-800">Products awaiting inventory setup</h3>
        <p className="mt-1 text-sm text-stone-600">Active catalog products without inventory records. New records always start at zero; receive stock separately.</p>
        <div className="mt-4 flex flex-wrap items-end gap-3"><label className={labelClass}>Default minimum stock<input className={inputClass} type="number" min="0" max="2147483647" step="1" value={minimumStock} onChange={(event) => setMinimumStock(event.target.value)} /></label></div>
        <div className="mt-3 divide-y divide-amber-200">{productsWithoutInventory.map((product) => <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={product.id}><div><strong className="text-stone-800">{product.name}</strong><span className="ml-2 text-sm text-stone-500">({product.unit})</span></div><button className={primaryButtonClass} disabled={isInitializing} onClick={() => void initializeInventory(product.id)} type="button">{isInitializing ? "Setting up..." : "Set up inventory"}</button></div>)}</div>
      </div>}

      <div className="surface space-y-4 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className={`${labelClass} min-w-56 flex-1`}>Search products<input className={inputClass} placeholder="Search by product name" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label className={labelClass}>Stock status<select className={inputClass} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StockStatusFilter)}><option value="ALL">All statuses</option><option value="NORMAL">Normal</option><option value="LOW_STOCK">Low stock</option><option value="OUT_OF_STOCK">Out of stock</option></select></label>
          <p className="pb-2 text-sm text-stone-500">{filteredItems.length} of {items.length} products</p>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500"><tr><th className="p-3">Product</th><th className="p-3">Quantity on hand</th><th className="p-3">Minimum stock</th><th className="p-3">Status</th></tr></thead><tbody>{filteredItems.map((item) => <tr className="border-b border-stone-100 last:border-0" key={item.id}><td className="p-3 font-semibold text-stone-800">{item.productName}</td><td className="p-3 font-semibold tabular-nums">{Number(item.quantity).toLocaleString()}</td><td className="p-3">
              {editingMinimumId === item.id ? <div className="flex items-center gap-2">
                <input aria-label={`Minimum stock for ${item.productName}`} className="w-24 rounded-lg border border-stone-300 px-2 py-1.5" type="number" min="0" max="2147483647" step="1" value={minimumStockDraft} disabled={isUpdatingMinimum} onChange={(event) => setMinimumStockDraft(event.target.value)} />
                <button type="button" className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50" disabled={isUpdatingMinimum} onClick={() => void saveMinimum(item.id)}>{isUpdatingMinimum ? "Saving..." : "Save"}</button>
                <button type="button" className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50" disabled={isUpdatingMinimum} onClick={cancelMinimumEdit}>Cancel</button>
              </div> : <div className="flex items-center gap-3">
                <span className="tabular-nums">{Number(item.minimumStock).toLocaleString()}</span>
                <button type="button" className="font-semibold text-emerald-800 hover:underline" onClick={() => startMinimumEdit(item)}>Edit</button>
              </div>}
            </td><td className="p-3"><StatusBadge value={item.stockStatus} /></td></tr>)}</tbody></table></div>
        {filteredItems.length === 0 && <p className="p-6 text-center text-sm text-stone-500">No inventory products match these filters.</p>}
      </div>
    </div>}

    {activeTab === "stock-in" && <div className="surface max-w-2xl space-y-4 p-5">
      <div><h3 className="text-lg font-semibold text-stone-800">Receive stock</h3><p className="mt-1 text-sm text-stone-500">Record stock received outside a purchase order. This increases on-hand quantity and creates an IN / PURCHASE ledger entry. For purchase orders, use the Purchase Orders workflow.</p></div>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void submitMovement(event, "stock-in")}>
        <label className={labelClass}>Product<select className={inputClass} required value={stockForm.inventoryId} onChange={(event) => setStockForm({ ...stockForm, inventoryId: event.target.value })}><option value="">Select inventory</option>{items.map((item) => <option key={item.id} value={item.id}>{item.productName} (on hand: {Number(item.quantity)})</option>)}</select></label>
        <label className={labelClass}>Quantity received<input className={inputClass} type="number" min="1" max="2147483647" step="1" required value={stockForm.quantity} onChange={(event) => setStockForm({ ...stockForm, quantity: event.target.value })} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Reference <span className="font-normal text-stone-500">(optional)</span><input className={inputClass} placeholder="Invoice or delivery reference" value={stockForm.reference} onChange={(event) => setStockForm({ ...stockForm, reference: event.target.value })} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Notes <span className="font-normal text-stone-500">(optional)</span><textarea className={inputClass} rows={3} value={stockForm.notes} onChange={(event) => setStockForm({ ...stockForm, notes: event.target.value })} /></label>
        <div className="sm:col-span-2"><button className={primaryButtonClass} disabled={isSaving || items.length === 0} type="submit">{isSaving ? "Recording receipt..." : "Record stock-in"}</button></div>
      </form>
    </div>}

    {activeTab === "adjustment" && <div className="surface max-w-2xl space-y-4 p-5">
      <div><h3 className="text-lg font-semibold text-stone-800">Reconcile physical stock</h3><p className="mt-1 text-sm text-stone-500">Enter the newly counted on-hand balance, not the difference. The system records an ADJUSTMENT movement and updates inventory together. Zero is allowed.</p></div>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void submitMovement(event, "adjustment")}>
        <label className={labelClass}>Product<select className={inputClass} required value={adjustmentForm.inventoryId} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, inventoryId: event.target.value })}><option value="">Select inventory</option>{items.map((item) => <option key={item.id} value={item.id}>{item.productName} (system balance: {Number(item.quantity)})</option>)}</select></label>
        <label className={labelClass}>New counted balance<input className={inputClass} type="number" min="0" max="2147483647" step="1" required value={adjustmentForm.quantity} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, quantity: event.target.value })} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Reference <span className="font-normal text-stone-500">(optional if notes are provided)</span><input className={inputClass} placeholder="Physical count / audit reference" value={adjustmentForm.reference} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, reference: event.target.value })} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Explanation <span className="font-normal text-stone-500">(required if reference is blank)</span><textarea className={inputClass} rows={3} placeholder="Explain why the physical count differs from the system balance." value={adjustmentForm.notes} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, notes: event.target.value })} /></label>
        <div className="sm:col-span-2"><button className={primaryButtonClass} disabled={isSaving || items.length === 0} type="submit">{isSaving ? "Saving count..." : "Save counted balance"}</button></div>
      </form>
    </div>}

    {activeTab === "history" && <div className="surface space-y-4 p-4">
      <div><h3 className="text-lg font-semibold text-stone-800">Stock movement history</h3><p className="mt-1 text-sm text-stone-500">Complete movement history returned by the stock ledger, newest first.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className={`${labelClass} xl:col-span-1`}>Search<input className={inputClass} placeholder="Product, reference, notes" value={movementSearch} onChange={(event) => setMovementSearch(event.target.value)} /></label>
        <label className={labelClass}>Movement type<select className={inputClass} value={movementType} onChange={(event) => setMovementType(event.target.value as "ALL" | StockMovementType)}><option value="ALL">All types</option><option value="IN">IN</option><option value="OUT">OUT</option><option value="ADJUSTMENT">ADJUSTMENT</option></select></label>
        <label className={labelClass}>Reason<select className={inputClass} value={movementReason} onChange={(event) => setMovementReason(event.target.value as "ALL" | StockMovementReason)}><option value="ALL">All reasons</option><option value="PURCHASE">Purchase</option><option value="SALE">Sale</option><option value="DAMAGE">Damage</option><option value="RETURN">Return</option><option value="MANUAL_ADJUSTMENT">Manual adjustment</option></select></label>
        <label className={labelClass}>Date<input className={inputClass} type="date" value={movementDate} onChange={(event) => setMovementDate(event.target.value)} /></label>
      </div>
      <div className="flex items-center justify-between text-sm text-stone-500"><span>{filteredMovements.length} matching movements</span><button type="button" className="font-semibold text-emerald-800 hover:underline" onClick={() => { setMovementSearch(""); setMovementType("ALL"); setMovementReason("ALL"); setMovementDate(""); }}>Clear filters</button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500"><tr><th className="p-3">Date</th><th className="p-3">Product</th><th className="p-3">Type</th><th className="p-3">Reason</th><th className="p-3">Quantity / balance</th><th className="p-3">Reference / notes</th></tr></thead><tbody>{filteredMovements.map((movement) => <tr className="border-b border-stone-100 align-top last:border-0" key={movement.id}><td className="whitespace-nowrap p-3">{new Date(movement.createdAt).toLocaleString()}</td><td className="p-3 font-medium">{movement.inventory?.product?.name ?? `Inventory #${movement.inventoryId}`}</td><td className="p-3"><StatusBadge value={movement.type} /></td><td className="p-3">{movement.reason.replaceAll("_", " ")}</td><td className="p-3 font-semibold tabular-nums">{movement.type === "ADJUSTMENT" ? `Balance: ${Number(movement.quantity).toLocaleString()}` : Number(movement.quantity).toLocaleString()}</td><td className="max-w-xs whitespace-normal p-3"><div>{movement.reference || "—"}</div>{movement.notes && <p className="mt-1 text-xs text-stone-500">{movement.notes}</p>}</td></tr>)}</tbody></table></div>
      {filteredMovements.length === 0 && <p className="p-6 text-center text-sm text-stone-500">No stock movements match these filters.</p>}
    </div>}
  </section>;
}

export default InventoryPage;
