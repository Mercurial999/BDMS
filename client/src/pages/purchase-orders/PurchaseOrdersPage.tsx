import { useCallback, useEffect, useState, type FormEvent } from "react";
import PageHeader from "../../components/common/PageHeader";
import StatusBadge from "../../components/common/StatusBadge";
import { useAuth } from "../../context/useAuth";
import { getProducts } from "../../services/productService";
import { getSuppliers } from "../../services/supplierService";
import { cancelPurchaseOrder, confirmPurchaseOrder, createPurchaseOrder, getPurchaseOrder, getPurchaseOrders, receivePurchaseOrder, updatePurchaseOrder } from "../../services/purchaseOrderService";
import type { Product } from "../../types/product.types";
import type { Supplier } from "../../types/supplier.types";
import type { PurchaseOrder, PurchaseOrderInput, PurchaseOrderStatus } from "../../types/purchase-order.types";

type DraftLine = { productId: string; quantity: string; unitCost: string };
const blankLine = (): DraftLine => ({ productId: "", quantity: "1", unitCost: "0" });
const statuses: PurchaseOrderStatus[] = ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"];
const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const getLocalDateInputValue = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function PurchaseOrdersPage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission("purchase-orders.read");
  const canCreate = hasPermission("purchase-orders.create");
  const canUpdate = hasPermission("purchase-orders.update");
  const canReceive = hasPermission("purchase-orders.receive");
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<PurchaseOrder | null>(null);
  const [statusFilter, setStatusFilter] = useState<"" | PurchaseOrderStatus>("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ supplierId: "", expectedDate: "", notes: "" });
  const [lines, setLines] = useState<DraftLine[]>([blankLine()]);
  const [receiptQuantities, setReceiptQuantities] = useState<Record<number, string>>({});
  const [receiptMeta, setReceiptMeta] = useState({ receivedAt: getLocalDateInputValue(), reference: "", notes: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [nextOrders, nextSuppliers, nextProducts] = await Promise.all([
      getPurchaseOrders({ status: statusFilter || undefined, supplierId: supplierFilter ? Number(supplierFilter) : undefined }),
      getSuppliers("ACTIVE"), getProducts(),
    ]);
    setOrders(nextOrders);
    setSuppliers(nextSuppliers);
    setProducts(nextProducts.filter((product) => product.status === "ACTIVE"));
  }, [statusFilter, supplierFilter]);

  useEffect(() => {
    if (!canRead) return;
    let current = true;
    async function fetchOrders() {
      try {
        const [nextOrders, nextSuppliers, nextProducts] = await Promise.all([
          getPurchaseOrders({ status: statusFilter || undefined, supplierId: supplierFilter ? Number(supplierFilter) : undefined }),
          getSuppliers("ACTIVE"), getProducts(),
        ]);
        if (!current) return;
        setOrders(nextOrders);
        setSuppliers(nextSuppliers);
        setProducts(nextProducts.filter((product) => product.status === "ACTIVE"));
      } catch (e: unknown) {
        if (current) setError(e instanceof Error ? e.message : "Unable to load purchase orders.");
      } finally {
        if (current) setLoading(false);
      }
    }
    void fetchOrders();
    return () => { current = false; };
  }, [canRead, statusFilter, supplierFilter]);

  async function refreshSelected(id: number) {
    const order = await getPurchaseOrder(id);
    setSelected(order);
    await load();
  }

  function startCreate() {
    setEditingId(null);
    setForm({ supplierId: "", expectedDate: "", notes: "" });
    setLines([blankLine()]);
    setFormOpen(true);
    setError(null);
  }

  function startEdit(order: PurchaseOrder) {
    setEditingId(order.id);
    setForm({ supplierId: String(order.supplierId), expectedDate: order.expectedDate?.slice(0, 10) ?? "", notes: order.notes ?? "" });
    setLines(order.items.map((item) => ({ productId: String(item.productId), quantity: String(item.quantity), unitCost: String(item.unitCost) })));
    setFormOpen(true);
    setError(null);
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: PurchaseOrderInput = {
      supplierId: Number(form.supplierId),
      expectedDate: form.expectedDate || undefined,
      notes: form.notes.trim() || undefined,
      items: lines.map((line) => ({ productId: Number(line.productId), quantity: Number(line.quantity), unitCost: Number(line.unitCost) })),
    };
    if (!input.supplierId || input.items.some((item) => !item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitCost) || item.unitCost < 0)) {
      setError("Choose a supplier and valid products, whole-number quantities, and nonnegative unit costs.");
      return;
    }
    if (new Set(input.items.map((item) => item.productId)).size !== input.items.length) {
      setError("Each product can appear only once on a purchase order.");
      return;
    }
    setSaving(true); setError(null);
    try {
      const order = editingId ? await updatePurchaseOrder(editingId, input) : await createPurchaseOrder(input);
      setFormOpen(false);
      await refreshSelected(order.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save purchase order."); }
    finally { setSaving(false); }
  }

  async function runAction(action: () => Promise<unknown>, id: number) {
    setSaving(true); setError(null);
    try { await action(); await refreshSelected(id); }
    catch (e) { setError(e instanceof Error ? e.message : "The action could not be completed."); }
    finally { setSaving(false); }
  }

  async function postReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const items = selected.items.map((item) => ({ purchaseOrderItemId: item.id, quantity: Number(receiptQuantities[item.id] || 0) })).filter((item) => item.quantity > 0);
    if (!items.length || items.some((item) => !Number.isInteger(item.quantity))) {
      setError("Enter at least one positive whole-number quantity to receive.");
      return;
    }
    setSaving(true); setError(null);
    try {
      await receivePurchaseOrder(selected.id, { receivedAt: receiptMeta.receivedAt || undefined, reference: receiptMeta.reference || undefined, notes: receiptMeta.notes || undefined, items });
      setReceiptQuantities({});
      await refreshSelected(selected.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to post stock receipt."); }
    finally { setSaving(false); }
  }

  if (!canRead) return <section className="space-y-4"><PageHeader eyebrow="Procurement" title="Purchase orders" description="Track supplier orders and stock receipts." /><p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">You do not have permission to view purchase orders.</p></section>;

  return <section className="space-y-6">
    <PageHeader eyebrow="Procurement" title="Purchase orders" description="Create supplier orders, confirm quantities, and post partial or complete stock receipts." />
    {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm text-stone-600">Status<select className="rounded border border-stone-300 bg-white px-3 py-2" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "" | PurchaseOrderStatus)}><option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
        <label className="grid gap-1 text-sm text-stone-600">Supplier<select className="rounded border border-stone-300 bg-white px-3 py-2" value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)}><option value="">All suppliers</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
      </div>
      {canCreate && <button type="button" onClick={startCreate} className="rounded bg-amber-700 px-4 py-2 font-semibold text-white">Create purchase order</button>}
    </div>
    {formOpen && <form onSubmit={saveDraft} className="surface space-y-4 p-5">
      <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">{editingId ? "Edit draft" : "New purchase order draft"}</h3><button type="button" className="text-sm underline" onClick={() => setFormOpen(false)}>Close</button></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Supplier<select required className="rounded border border-stone-300 px-3 py-2" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}><option value="">Select active supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Expected date<input type="date" className="rounded border border-stone-300 px-3 py-2" value={form.expectedDate} onChange={(e) => setForm({ ...form, expectedDate: e.target.value })} /></label>
      </div>
      <div className="space-y-3">{lines.map((line, index) => <div className="grid gap-2 rounded border border-stone-200 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]" key={index}>
        <label className="grid gap-1 text-sm">Product<select className="rounded border border-stone-300 px-2 py-2" required value={line.productId} onChange={(e) => setLines(lines.map((v, i) => i === index ? { ...v, productId: e.target.value } : v))}><option value="">Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.unit})</option>)}</select></label>
        <label className="grid gap-1 text-sm">Quantity<input className="rounded border border-stone-300 px-2 py-2" type="number" min="1" step="1" required value={line.quantity} onChange={(e) => setLines(lines.map((v, i) => i === index ? { ...v, quantity: e.target.value } : v))} /></label>
        <label className="grid gap-1 text-sm">Unit cost (PHP)<input className="rounded border border-stone-300 px-2 py-2" type="number" min="0" step="0.01" required value={line.unitCost} onChange={(e) => setLines(lines.map((v, i) => i === index ? { ...v, unitCost: e.target.value } : v))} /></label>
        <button type="button" className="self-end rounded border border-stone-300 px-3 py-2 text-sm disabled:opacity-40" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== index))}>Remove</button>
      </div>)}</div>
      <button type="button" className="text-sm font-semibold text-amber-800 underline" onClick={() => setLines([...lines, blankLine()])}>+ Add product line</button>
      <label className="grid gap-1 text-sm">Notes<textarea rows={2} className="rounded border border-stone-300 px-3 py-2" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
      <button disabled={saving} className="rounded bg-amber-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Save draft"}</button>
    </form>}
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.85fr)]">
      <div className="surface overflow-x-auto p-4">
        <h3 className="mb-3 font-semibold">Purchase order register</h3>
        {loading ? <p className="p-3 text-sm text-stone-500">Loading...</p> : <table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b border-stone-200 text-stone-500"><tr><th className="p-3">PO number</th><th className="p-3">Supplier</th><th className="p-3">Date</th><th className="p-3">Status</th><th className="p-3">Total</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className={"cursor-pointer border-b border-stone-100 hover:bg-amber-50 " + (selected?.id === order.id ? "bg-amber-50" : "")} onClick={() => void getPurchaseOrder(order.id).then(setSelected).catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to open order."))}><td className="p-3 font-semibold text-amber-800">{order.poNumber}</td><td className="p-3">{order.supplier.name}</td><td className="p-3">{new Date(order.orderDate).toLocaleDateString()}</td><td className="p-3"><StatusBadge value={order.status} /></td><td className="p-3">{peso.format(order.items.reduce((sum, item) => sum + Number(item.unitCost) * item.quantity, 0))}</td></tr>)}</tbody></table>}
        {!loading && !orders.length && <p className="p-3 text-sm text-stone-500">No purchase orders match these filters.</p>}
      </div>
      <div className="surface space-y-4 p-4">
        {selected ? <>
          <div><p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Purchase order details</p><h3 className="text-lg font-semibold">{selected.poNumber}</h3><p className="text-sm text-stone-600">{selected.supplier.name} · {new Date(selected.orderDate).toLocaleDateString()}</p><div className="mt-2"><StatusBadge value={selected.status} /></div></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-stone-500"><tr><th className="py-2">Product</th><th className="py-2">Ordered</th><th className="py-2">Received</th><th className="py-2">Remaining</th></tr></thead><tbody>{selected.items.map((item) => <tr key={item.id} className="border-b border-stone-100"><td className="py-2">{item.product.name}</td><td className="py-2">{item.quantity}</td><td className="py-2">{item.receivedQuantity}</td><td className="py-2">{item.quantity - item.receivedQuantity}</td></tr>)}</tbody></table></div>
          <p className="text-sm font-semibold">Order total: {peso.format(selected.items.reduce((sum, item) => sum + Number(item.unitCost) * item.quantity, 0))}</p>
          <div className="flex flex-wrap gap-2">
            {selected.status === "DRAFT" && canUpdate && <><button type="button" className="rounded border border-stone-300 px-3 py-2 text-sm" onClick={() => startEdit(selected)}>Edit draft</button><button type="button" disabled={saving} className="rounded bg-amber-700 px-3 py-2 text-sm font-semibold text-white" onClick={() => void runAction(() => confirmPurchaseOrder(selected.id), selected.id)}>Confirm order</button></>}
            {["DRAFT", "ORDERED", "PARTIALLY_RECEIVED"].includes(selected.status) && canUpdate && <button type="button" disabled={saving} className="rounded border border-red-300 px-3 py-2 text-sm text-red-700" onClick={() => { if (window.confirm("Cancel this purchase order? Posted receipts and stock movements will remain.")) void runAction(() => cancelPurchaseOrder(selected.id), selected.id); }}>Cancel order</button>}
          </div>
          {["ORDERED", "PARTIALLY_RECEIVED"].includes(selected.status) && canReceive && <form onSubmit={postReceipt} className="space-y-3 border-t border-stone-200 pt-4">
            <h4 className="font-semibold">Receive stock</h4><p className="text-xs text-stone-500">Enter quantities received in this delivery. Stock increases only after posting. Inventory records must already exist.</p>
            {selected.items.filter((item) => item.quantity > item.receivedQuantity).map((item) => <label key={item.id} className="grid grid-cols-[1fr_110px] items-center gap-2 text-sm"><span>{item.product.name}<small className="block text-stone-500">{item.quantity - item.receivedQuantity} remaining</small></span><input aria-label={"Quantity received for " + item.product.name} className="rounded border border-stone-300 px-2 py-2" type="number" min="0" max={item.quantity - item.receivedQuantity} step="1" value={receiptQuantities[item.id] ?? ""} onChange={(e) => setReceiptQuantities({ ...receiptQuantities, [item.id]: e.target.value })} /></label>)}
            <label className="grid gap-1 text-sm">Received date<input type="date" className="rounded border border-stone-300 px-3 py-2" value={receiptMeta.receivedAt} onChange={(e) => setReceiptMeta({ ...receiptMeta, receivedAt: e.target.value })} /></label>
            <label className="grid gap-1 text-sm">Supplier delivery / invoice reference<input className="rounded border border-stone-300 px-3 py-2" value={receiptMeta.reference} onChange={(e) => setReceiptMeta({ ...receiptMeta, reference: e.target.value })} /></label>
            <label className="grid gap-1 text-sm">Receipt notes<textarea rows={2} className="rounded border border-stone-300 px-3 py-2" value={receiptMeta.notes} onChange={(e) => setReceiptMeta({ ...receiptMeta, notes: e.target.value })} /></label>
            <button disabled={saving} className="rounded bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Posting..." : "Post stock receipt"}</button>
          </form>}
          {!!selected.receipts?.length && <div className="border-t border-stone-200 pt-3"><h4 className="mb-2 font-semibold">Posted receipts</h4>{selected.receipts.map((receipt) => <div key={receipt.id} className="mb-2 rounded bg-stone-50 p-3 text-sm"><strong>{receipt.receiptNumber}</strong><span className="ml-2 text-stone-500">{new Date(receipt.receivedAt).toLocaleDateString()}</span><ul className="mt-1 list-inside list-disc text-stone-600">{receipt.items.map((item) => <li key={item.id}>{item.product.name}: {item.quantity} × {peso.format(Number(item.unitCost))}</li>)}</ul></div>)}</div>}
        </> : <p className="py-8 text-sm text-stone-500">Select a purchase order to view details, confirm it, or post stock receipts.</p>}
      </div>
    </div>
  </section>;
}

export default PurchaseOrdersPage;
