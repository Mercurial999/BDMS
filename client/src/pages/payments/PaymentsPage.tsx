import { useEffect, useState, type FormEvent } from "react";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/useAuth";
import { createPayment, getDeliveryBalances, getPayments } from "../../services/paymentService";
import type { DeliveryBalance, PaymentRecord, PaymentMethod } from "../../types/payment.types";

type AllocationDraft = { deliveryId: string; amount: string };
const money = (value: number | string) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(Number(value));

function PaymentsPage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission("payments.read");
  const canCreate = hasPermission("payments.create");
  const [balances, setBalances] = useState<DeliveryBalance[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [chequeNumber, setChequeNumber] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [allocations, setAllocations] = useState<AllocationDraft[]>([{ deliveryId: "", amount: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setError(null);
      const result = await Promise.all([canRead || canCreate ? getDeliveryBalances() : Promise.resolve([]), canRead ? getPayments() : Promise.resolve([])]);
      setBalances(result[0]);
      setPayments(result[1]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load payment records.");
    } finally { setLoading(false); }
  }

  useEffect(() => {
    // Initial data synchronization.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  function changeAllocation(index: number, changes: Partial<AllocationDraft>) {
    setAllocations((current) => current.map((item, i) => i === index ? { ...item, ...changes } : item));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedAmount = Number(amount);
    const lines = allocations.map((item) => ({ deliveryId: Number(item.deliveryId), amount: Number(item.amount) }));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || lines.some((line) => !line.deliveryId || !Number.isFinite(line.amount) || line.amount <= 0)) {
      setError("Enter a valid payment amount and a positive allocation for each DR.");
      return;
    }
    if (method === "CASH" && lines.length !== 1) { setError("Cash payments can cover only one DR."); return; }
    if (method === "CHEQUE" && (!chequeNumber.trim() || !chequeDate)) { setError("Cheque number and date are required."); return; }
    setSaving(true);
    setError(null);
    try {
      await createPayment({ paymentDate, method, amount: parsedAmount, ...(method === "CHEQUE" ? { chequeNumber, chequeDate } : {}), referenceNumber, notes, allocations: lines });
      setAmount(""); setChequeNumber(""); setChequeDate(""); setReferenceNumber(""); setNotes("");
      setAllocations([{ deliveryId: "", amount: "" }]);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to record payment."); }
    finally { setSaving(false); }
  }

  const available = balances.filter((item) => Number(item.balance) > 0);
  const statusText = (status: DeliveryBalance["paymentStatus"]) => status === "FULLY_PAID" ? "Fully paid" : status === "PARTIALLY_PAID" ? "Partially paid" : "Unpaid";

  return <section className="space-y-6">
    <PageHeader eyebrow="Finance" title="Payments" description="Record customer payments against delivery receipts and track outstanding balances." />
    {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        <section className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-stone-800">Delivery receipt balances</h3>
          <p className="mt-1 text-sm text-stone-500">Only existing, non-cancelled DRs can receive payments. Draft and completed DRs are eligible.</p>
          {loading ? <p className="mt-4 text-sm text-stone-500">Loading...</p> : <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase text-stone-500"><tr><th className="py-2">DR</th><th>Customer</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>{balances.map((item) => <tr key={item.id} className="border-b border-stone-100">
                <td className="py-3 font-medium">DR #{item.id}</td><td>{item.customer.name}</td><td>{money(item.totalAmount)}</td><td>{money(item.paidAmount)}</td><td className="font-semibold">{money(item.balance)}</td><td>{statusText(item.paymentStatus)}</td>
              </tr>)}</tbody>
            </table>
            {balances.length === 0 && <p className="py-4 text-sm text-stone-500">No delivery receipts found.</p>}
          </div>}
        </section>
        {canRead && <section className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-stone-800">Payment history</h3>
          <div className="mt-3 space-y-3">
            {payments.map((payment) => <article key={payment.id} className="rounded border border-stone-100 p-3">
              <div className="flex flex-wrap justify-between gap-2"><div><p className="font-semibold">Payment #{payment.id} · {payment.method}</p><p className="text-xs text-stone-500">{new Date(payment.paymentDate).toLocaleDateString()}{payment.chequeNumber ? " · Cheque " + payment.chequeNumber : ""}</p></div><p className="font-semibold">{money(payment.amount)}</p></div>
              <p className="mt-2 text-sm text-stone-600">{payment.allocations.map((line) => "DR #" + line.deliveryId + " " + money(line.amount)).join(" · ")}</p>
            </article>)}
            {!loading && payments.length === 0 && <p className="text-sm text-stone-500">No payments recorded yet.</p>}
          </div>
        </section>}
      </div>
      {canCreate && <form onSubmit={submit} className="h-fit space-y-4 rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
        <div><h3 className="text-lg font-semibold">Record payment</h3><p className="mt-1 text-sm text-stone-500">Each payment is retained separately.</p></div>
        <label className="block space-y-1 text-sm font-medium">Payment date<input required type="date" className="w-full rounded border border-stone-300 px-3 py-2" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></label>
        <label className="block space-y-1 text-sm font-medium">Method<select className="w-full rounded border border-stone-300 px-3 py-2" value={method} onChange={(e) => { const next = e.target.value as PaymentMethod; setMethod(next); if (next === "CASH") setAllocations((current) => current.slice(0, 1)); }}>
          <option value="CASH">Cash</option><option value="CHEQUE">Cheque</option>
        </select></label>
        <label className="block space-y-1 text-sm font-medium">Payment amount (₱)<input required type="number" min="0.01" step="0.01" className="w-full rounded border border-stone-300 px-3 py-2" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        {method === "CHEQUE" && <>
          <label className="block space-y-1 text-sm font-medium">Cheque number<input required className="w-full rounded border border-stone-300 px-3 py-2" value={chequeNumber} onChange={(e) => setChequeNumber(e.target.value)} /></label>
          <label className="block space-y-1 text-sm font-medium">Cheque date<input required type="date" className="w-full rounded border border-stone-300 px-3 py-2" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} /></label>
        </>}
        <div className="space-y-2"><div className="flex items-center justify-between"><h4 className="text-sm font-semibold">Allocate to DR</h4>{method === "CHEQUE" && <button type="button" className="text-sm font-semibold text-amber-700 underline" onClick={() => setAllocations((current) => [...current, { deliveryId: "", amount: "" }])}>Add DR</button>}</div>
          {allocations.map((line, index) => <div key={index} className="space-y-2 rounded border border-stone-100 p-2">
            <select required aria-label="Delivery receipt" className="w-full rounded border border-stone-300 px-2 py-2 text-sm" value={line.deliveryId} onChange={(e) => changeAllocation(index, { deliveryId: e.target.value })}>
              <option value="">Select DR</option>{available.filter((item) => !allocations.some((other, otherIndex) => otherIndex !== index && other.deliveryId === String(item.id))).map((item) => <option key={item.id} value={item.id}>DR #{item.id} · {item.customer.name} · {money(item.balance)} due</option>)}
            </select>
            <div className="flex gap-2"><input required aria-label="Allocated amount" type="number" min="0.01" step="0.01" placeholder="Allocated amount" className="min-w-0 flex-1 rounded border border-stone-300 px-2 py-2 text-sm" value={line.amount} onChange={(e) => changeAllocation(index, { amount: e.target.value })} />
              {method === "CHEQUE" && allocations.length > 1 && <button type="button" className="text-sm text-red-700" onClick={() => setAllocations((current) => current.filter((_, i) => i !== index))}>Remove</button>}</div>
          </div>)}
          <p className="text-xs text-stone-500">Allocation total must equal the payment amount. Each DR allocation cannot exceed its remaining balance. Cash covers one DR only.</p>
        </div>
        <label className="block space-y-1 text-sm font-medium">Reference number<input className="w-full rounded border border-stone-300 px-3 py-2" value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} /></label>
        <label className="block space-y-1 text-sm font-medium">Notes<textarea rows={2} className="w-full rounded border border-stone-300 px-3 py-2" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <button disabled={saving || available.length === 0} className="w-full rounded bg-emerald-800 px-4 py-2.5 font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Record payment"}</button>
      </form>}
    </div>
  </section>;
}

export default PaymentsPage;
