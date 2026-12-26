import { useEffect, useState, type FormEvent } from "react";
import PageHeader from "../../components/common/PageHeader";
import StatusBadge from "../../components/common/StatusBadge";
import { useAuth } from "../../context/useAuth";
import { completeDelivery, createDelivery, getDeliveries } from "../../services/deliveryService";
import { getOrders } from "../../services/orderService";
import type { Delivery } from "../../types/delivery.types";
import type { Order } from "../../types/order.types";

function money(value: number | string): string {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(Number(value));
}

function DeliveriesPage() {
  const { hasPermission } = useAuth();
  const canReadDeliveries = hasPermission("deliveries.read");
  const canReadOrders = hasPermission("orders.read");
  const canCreate = hasPermission("deliveries.create") && canReadOrders;
  const canUpdate = hasPermission("deliveries.update");
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  async function load(): Promise<void> {
    try {
      setError(null);
      const [deliveryData, orderData] = await Promise.all([
        canReadDeliveries ? getDeliveries() : Promise.resolve([]),
        canReadOrders ? getOrders() : Promise.resolve([]),
      ]);
      setDeliveries(deliveryData);
      setOrders(orderData);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load delivery data.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    // Data loading is an external synchronization and intentionally updates state after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const parsedOrderId = Number(orderId);
    if (!parsedOrderId || !deliveryDate) {
      setError("Select a confirmed order and delivery date.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await createDelivery({
        orderId: parsedOrderId,
        deliveryDate: new Date(`${deliveryDate}T00:00:00`).toISOString(),
        notes,
      });
      setOrderId("");
      setNotes("");
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create delivery.");
    } finally {
      setIsSaving(false);
    }
  }

  async function finish(id: number): Promise<void> {
    try {
      setError(null);
      await completeDelivery(id);
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to complete delivery.");
    }
  }

  const availableOrders = orders.filter((order) => order.status === "CONFIRMED" && !order.delivery);

  return (
    <section className="space-y-6">
      <PageHeader eyebrow="Operations" title="Deliveries" description="Select a confirmed customer order to prepare its delivery. Inventory is deducted only when a draft delivery is completed." />
      {error && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {canReadDeliveries && <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
          <h3 className="mb-4 text-lg font-semibold text-stone-800">Delivery history</h3>
          {isLoading ? <p className="text-sm text-stone-500">Loading deliveries...</p> : deliveries.length === 0 ? (
            <p className="py-6 text-center text-sm text-stone-500">No deliveries have been created yet.</p>
          ) : (
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b border-stone-200 text-stone-500"><tr><th className="p-3">Delivery</th><th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Date</th><th className="p-3">Total</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
              <tbody>{deliveries.map((delivery) => (
                <tr className="border-b border-stone-100" key={delivery.id}>
                  <td className="p-3">#{delivery.id}</td>
                  <td className="p-3">#{delivery.orderId}</td>
                  <td className="p-3">{delivery.customer?.name ?? delivery.customerId}</td>
                  <td className="p-3">{new Date(delivery.deliveryDate).toLocaleDateString()}</td>
                  <td className="p-3"><div className="font-semibold">{money(delivery.totalAmount)}</div>{Number(delivery.discountPercent) > 0 && <div className="text-xs text-stone-500">{Number(delivery.discountPercent).toFixed(2)}% discount</div>}</td>
                  <td className="p-3"><StatusBadge value={delivery.status} /></td>
                  <td className="p-3">{delivery.status === "DRAFT" && canUpdate ? <button className="font-semibold text-amber-700 underline" onClick={() => void finish(delivery.id)}>Complete</button> : "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>}

        {canCreate && (
          <form className="h-fit space-y-4 rounded-lg border border-stone-200 bg-white p-5 shadow-sm" onSubmit={submit}>
            <div><h3 className="text-lg font-semibold text-stone-800">Prepare delivery</h3><p className="mt-1 text-sm text-stone-500">Only confirmed orders without an existing delivery can be selected.</p></div>
            <label className="block space-y-1 text-sm font-medium text-stone-700">Confirmed order
              <select required className="w-full rounded border border-stone-300 px-3 py-2" value={orderId} onChange={(event) => setOrderId(event.target.value)}>
                <option value="">Select order</option>
                {availableOrders.map((order) => <option key={order.id} value={order.id}>Order #{order.id} · {order.customer?.name ?? `Customer #${order.customerId}`} · {order.items.length} line(s)</option>)}
              </select>
            </label>
            {orderId && (() => {
              const selected = availableOrders.find((order) => order.id === Number(orderId));
              return selected ? <div className="rounded bg-stone-50 p-3 text-sm"><p className="font-semibold">{selected.customer?.name ?? `Customer #${selected.customerId}`}</p><ul className="mt-2 list-disc pl-5 text-stone-600">{selected.items.map((item) => <li key={item.id}>{item.product?.name ?? `Product #${item.productId}`} — {item.quantity}</li>)}</ul></div> : null;
            })()}
            <label className="block space-y-1 text-sm font-medium text-stone-700">Delivery date
              <input required className="w-full rounded border border-stone-300 px-3 py-2" type="date" value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} />
            </label>
            <label className="block space-y-1 text-sm font-medium text-stone-700">Notes
              <textarea className="w-full rounded border border-stone-300 px-3 py-2" rows={3} placeholder="Optional delivery notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
            </label>
            <button className="w-full rounded bg-amber-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50" disabled={isSaving || availableOrders.length === 0}>{isSaving ? "Creating..." : "Create draft delivery"}</button>
            {availableOrders.length === 0 && <p className="text-xs text-stone-500">There are no eligible confirmed orders. Create and confirm an order first.</p>}
          </form>
        )}
      </div>
    </section>
  );
}

export default DeliveriesPage;
