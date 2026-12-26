import { useEffect, useState, type FormEvent } from "react";
import PageHeader from "../../components/common/PageHeader";
import StatusBadge from "../../components/common/StatusBadge";
import { useAuth } from "../../context/useAuth";
import { getCustomers } from "../../services/customerService";
import { getProducts } from "../../services/productService";
import {
  addOrderItem,
  cancelOrder,
  confirmOrder,
  createOrder,
  deleteOrderItem,
  getOrders,
  updateOrder,
  updateOrderItem,
} from "../../services/orderService";
import type { Customer } from "../../types/customer.types";
import type { Order } from "../../types/order.types";
import type { Product } from "../../types/product.types";

interface DraftItem {
  productId: string;
  quantity: string;
}

const emptyItem: DraftItem = { productId: "", quantity: "1" };

function money(value: number | string): string {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(Number(value));
}

function OrderTotal({ order }: { order: Order }) {
  const gross = order.items.reduce((sum, item) => sum + Number(item.subtotal), 0);
  const discount = gross * Number(order.discountPercent ?? 0) / 100;
  return <span className="font-semibold text-stone-800">{money(gross - discount)}</span>;
}

function OrdersPage() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("orders.create");
  const canUpdate = hasPermission("orders.update");
  const canDelete = hasPermission("orders.delete");
  const canReadCustomers = hasPermission("customers.read");
  const canReadProducts = hasPermission("products.read");
  const canCreateOrder = canCreate && canReadCustomers && canReadProducts;
  const canEditDetails = canUpdate && canReadCustomers;
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [notes, setNotes] = useState("");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([{ ...emptyItem }]);
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [editCustomerId, setEditCustomerId] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editDiscountPercent, setEditDiscountPercent] = useState("0");
  const [newItemByOrder, setNewItemByOrder] = useState<Record<number, DraftItem>>({});
  const [itemQuantities, setItemQuantities] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  async function load(): Promise<void> {
    try {
      setError(null);
      const [orderData, customerData, productData] = await Promise.all([
        getOrders(),
        canReadCustomers ? getCustomers() : Promise.resolve([]),
        canReadProducts ? getProducts() : Promise.resolve([]),
      ]);
      setOrders(orderData);
      setCustomers(customerData.filter((customer) => customer.status === "ACTIVE"));
      setProducts(productData.filter((product) => product.status === "ACTIVE"));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load order data.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    // Data loading is an external synchronization and intentionally updates state after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  function updateDraftItem(index: number, changes: Partial<DraftItem>): void {
    setDraftItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item));
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const parsedCustomerId = Number(customerId);
    const items = draftItems.map((item) => ({ productId: Number(item.productId), quantity: Number(item.quantity) }));
    if (!parsedCustomerId || items.some((item) => !item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0)) {
      setError("Choose a customer and a product for every line, with positive whole-number quantities.");
      return;
    }
    if (new Set(items.map((item) => item.productId)).size !== items.length) {
      setError("A product can only appear once in an order. Adjust its quantity on the existing line.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const discount = Number(discountPercent);
      if (!Number.isFinite(discount) || discount < 0 || discount > 50) {
        setError("Discount must be between 0% and 50%.");
        return;
      }
      await createOrder({ customerId: parsedCustomerId, notes, discountPercent: discount, items });
      setCustomerId("");
      setNotes("");
      setDiscountPercent("0");
      setDraftItems([{ ...emptyItem }]);
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create order.");
    } finally {
      setIsSaving(false);
    }
  }

  function beginEdit(order: Order): void {
    setEditingOrderId(order.id);
    setEditCustomerId(String(order.customerId));
    setEditNotes(order.notes ?? "");
    setEditDiscountPercent(String(order.discountPercent ?? 0));
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!editingOrderId) return;
    setIsSaving(true);
    try {
      const discount = Number(editDiscountPercent);
      if (!Number.isFinite(discount) || discount < 0 || discount > 50) {
        setError("Discount must be between 0% and 50%.");
        return;
      }
      await updateOrder(editingOrderId, { customerId: Number(editCustomerId), notes: editNotes, discountPercent: discount });
      setEditingOrderId(null);
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update order.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddItem(orderId: number): Promise<void> {
    const draft = newItemByOrder[orderId] ?? { ...emptyItem };
    const productId = Number(draft.productId);
    const quantity = Number(draft.quantity);
    if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
      setError("Choose a product and enter a positive whole-number quantity.");
      return;
    }
    try {
      await addOrderItem(orderId, { productId, quantity });
      setNewItemByOrder((current) => ({ ...current, [orderId]: { ...emptyItem } }));
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to add order item.");
    }
  }

  async function handleUpdateItem(orderId: number, itemId: number): Promise<void> {
    const quantity = Number(itemQuantities[itemId]);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Item quantity must be a positive whole number.");
      return;
    }
    try {
      await updateOrderItem(orderId, itemId, { quantity });
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update order item.");
    }
  }

  async function handleDeleteItem(orderId: number, itemId: number): Promise<void> {
    try {
      await deleteOrderItem(orderId, itemId);
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to remove order item.");
    }
  }

  async function handleStatusAction(action: "confirm" | "cancel", orderId: number): Promise<void> {
    try {
      if (action === "confirm") await confirmOrder(orderId);
      else await cancelOrder(orderId);
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : `Unable to ${action} order.`);
    }
  }

  const visibleOrders = orders.filter((order) => {
    const matchesSearch = `#${order.id} ${order.customer?.name ?? ""}`.toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (statusFilter === "ALL" || order.status === statusFilter);
  });

  return (
    <section className="space-y-6">
      <PageHeader eyebrow="Operations" title="Orders" description="Create and manage customer orders. Confirmed orders become available to the Deliveries workflow; stock is not deducted here." />
      {error && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-stone-800">Order register</h3>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Search orders" className="rounded border border-stone-300 px-3 py-2 text-sm" placeholder="Search order or customer" value={search} onChange={(event) => setSearch(event.target.value)} />
              <select aria-label="Filter by status" className="rounded border border-stone-300 px-3 py-2 text-sm" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="ALL">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>
          {isLoading ? <p className="text-sm text-stone-500">Loading orders...</p> : visibleOrders.length === 0 ? (
            <div className="rounded-lg border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">No orders match this view.</div>
          ) : visibleOrders.map((order) => (
            <article key={order.id} className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Order #{order.id}</p>
                  <h4 className="mt-1 text-lg font-semibold text-stone-800">{order.customer?.name ?? `Customer #${order.customerId}`}</h4>
                  <p className="text-sm text-stone-500">{new Date(order.orderDate).toLocaleDateString()} · {order.items.length} item line(s)</p>
                </div>
                <div className="flex items-center gap-3"><StatusBadge value={order.status} /><OrderTotal order={order} /></div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="border-b border-stone-200 text-xs uppercase text-stone-500"><tr><th className="py-2">Product</th><th className="py-2">Qty</th><th className="py-2">Unit price</th><th className="py-2">Subtotal</th>{order.status === "PENDING" && canDelete && <th className="py-2">Action</th>}</tr></thead>
                  <tbody>{order.items.map((item) => (
                    <tr key={item.id} className="border-b border-stone-100">
                      <td className="py-2">{item.product?.name ?? `Product #${item.productId}`}</td>
                      <td className="py-2">{order.status === "PENDING" && canUpdate ? <div className="flex items-center gap-2"><input aria-label={`Quantity for ${item.product?.name ?? item.productId}`} className="w-20 rounded border border-stone-300 px-2 py-1" type="number" min="1" step="1" value={itemQuantities[item.id] ?? String(item.quantity)} onChange={(event) => setItemQuantities((current) => ({ ...current, [item.id]: event.target.value }))} /><button className="text-amber-700 underline" onClick={() => void handleUpdateItem(order.id, item.id)}>Save</button></div> : item.quantity}</td>
                      <td className="py-2">{money(item.unitPrice)}</td><td className="py-2">{money(item.subtotal)}</td>
                      {order.status === "PENDING" && canDelete && <td className="py-2"><button className="text-red-700 underline disabled:opacity-40" disabled={order.items.length <= 1} onClick={() => void handleDeleteItem(order.id, item.id)}>Remove</button></td>}
                    </tr>
                  ))}</tbody>
                </table>
              </div>

              <p className="mt-3 text-sm text-stone-600">Order discount: {Number(order.discountPercent ?? 0).toFixed(2)}%</p>
              {order.notes && <p className="mt-1 text-sm text-stone-600">Notes: {order.notes}</p>}
              {order.status === "PENDING" && canUpdate && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-3">
                  {canEditDetails && <button className="text-sm font-semibold text-amber-700 underline" onClick={() => beginEdit(order)}>Edit order details</button>}
                  {canReadProducts && <div className="flex flex-wrap items-center gap-2">
                    <select aria-label={`Add product to order ${order.id}`} className="rounded border border-stone-300 px-2 py-1.5 text-sm" value={newItemByOrder[order.id]?.productId ?? ""} onChange={(event) => setNewItemByOrder((current) => ({ ...current, [order.id]: { ...(current[order.id] ?? { ...emptyItem }), productId: event.target.value } }))}>
                      <option value="">Add product...</option>{products.filter((product) => !order.items.some((item) => item.productId === product.id)).map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                    </select>
                    <input aria-label={`New item quantity for order ${order.id}`} className="w-20 rounded border border-stone-300 px-2 py-1.5 text-sm" type="number" min="1" step="1" value={newItemByOrder[order.id]?.quantity ?? "1"} onChange={(event) => setNewItemByOrder((current) => ({ ...current, [order.id]: { ...(current[order.id] ?? { ...emptyItem }), quantity: event.target.value } }))} />
                    <button className="text-sm font-semibold text-amber-700 underline" onClick={() => void handleAddItem(order.id)}>Add item</button>
                  </div>}
                  <button className="ml-auto rounded bg-emerald-800 px-3 py-2 text-sm font-semibold text-white" onClick={() => void handleStatusAction("confirm", order.id)}>Confirm order</button>
                  <button className="text-sm text-red-700 underline" onClick={() => void handleStatusAction("cancel", order.id)}>Cancel</button>
                </div>
              )}
              {order.status === "CONFIRMED" && <p className="mt-3 text-sm text-emerald-800">{order.delivery ? `Delivery #${order.delivery.id} · ${order.delivery.status}` : "Ready for staff to select in Deliveries."}</p>}
              {order.status === "CONFIRMED" && canUpdate && !order.delivery && <button className="mt-2 text-sm text-red-700 underline" onClick={() => void handleStatusAction("cancel", order.id)}>Cancel order</button>}
            </article>
          ))}
        </div>

        {canCreateOrder && (
          <form className="h-fit space-y-4 rounded-lg border border-stone-200 bg-white p-5 shadow-sm" onSubmit={handleCreate}>
            <div><h3 className="text-lg font-semibold text-stone-800">Create order</h3><p className="mt-1 text-sm text-stone-500">New orders are saved as Pending. No stock is deducted.</p></div>
            <label className="block space-y-1 text-sm font-medium text-stone-700">Customer
              <select required className="w-full rounded border border-stone-300 px-3 py-2" value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
                <option value="">Select customer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
              </select>
            </label>
            <div className="space-y-3">
              <div className="flex items-center justify-between"><h4 className="text-sm font-semibold text-stone-700">Order items</h4><button type="button" className="text-sm font-semibold text-amber-700 underline" onClick={() => setDraftItems((current) => [...current, { ...emptyItem }])}>Add line</button></div>
              {draftItems.map((item, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_84px_28px] gap-2">
                  <select required aria-label={`Product for line ${index + 1}`} className="min-w-0 rounded border border-stone-300 px-2 py-2 text-sm" value={item.productId} onChange={(event) => updateDraftItem(index, { productId: event.target.value })}>
                    <option value="">Select product</option>{products.filter((product) => !draftItems.some((other, otherIndex) => otherIndex !== index && other.productId === String(product.id))).map((product) => <option key={product.id} value={product.id}>{product.name} · {money(product.price)}</option>)}
                  </select>
                  <input required aria-label={`Quantity for line ${index + 1}`} className="w-full rounded border border-stone-300 px-2 py-2 text-sm" type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateDraftItem(index, { quantity: event.target.value })} />
                  <button type="button" aria-label={`Remove line ${index + 1}`} disabled={draftItems.length === 1} className="text-red-700 disabled:opacity-30" onClick={() => setDraftItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button>
                </div>
              ))}
            </div>
            <label className="block space-y-1 text-sm font-medium text-stone-700">Discount (%)
              <input className="w-full rounded border border-stone-300 px-3 py-2" type="number" min="0" max="50" step="0.01" value={discountPercent} onChange={(event) => setDiscountPercent(event.target.value)} />
              <span className="text-xs font-normal text-stone-500">Manual order-level discount, maximum 50%.</span>
            </label>
            <label className="block space-y-1 text-sm font-medium text-stone-700">Notes
              <textarea className="w-full rounded border border-stone-300 px-3 py-2" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional order notes" />
            </label>
            <button className="w-full rounded bg-amber-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50" disabled={isSaving}>{isSaving ? "Saving..." : "Save pending order"}</button>
          </form>
        )}
      </div>

      {editingOrderId !== null && (
        <div className="fixed inset-0 z-20 grid place-items-center bg-black/40 p-4">
          <form className="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-xl" onSubmit={saveDetails}>
            <h3 className="text-lg font-semibold">Edit order #{editingOrderId}</h3>
            <label className="block space-y-1 text-sm">Customer
              <select className="w-full rounded border border-stone-300 px-3 py-2" value={editCustomerId} onChange={(event) => setEditCustomerId(event.target.value)}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select>
            </label>
            <label className="block space-y-1 text-sm">Discount (%)
              <input className="w-full rounded border border-stone-300 px-3 py-2" type="number" min="0" max="50" step="0.01" value={editDiscountPercent} onChange={(event) => setEditDiscountPercent(event.target.value)} />
            </label>
            <label className="block space-y-1 text-sm">Notes
              <textarea className="w-full rounded border border-stone-300 px-3 py-2" rows={3} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} />
            </label>
            <div className="flex justify-end gap-2"><button type="button" className="rounded border border-stone-300 px-4 py-2" onClick={() => setEditingOrderId(null)}>Close</button><button className="rounded bg-amber-700 px-4 py-2 font-semibold text-white" disabled={isSaving}>Save changes</button></div>
          </form>
        </div>
      )}
    </section>
  );
}

export default OrdersPage;
