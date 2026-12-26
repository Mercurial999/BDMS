import { z } from "zod";

export const createPaymentSchema = z.object({
  paymentDate: z.coerce.date().optional(),
  method: z.enum(["CASH", "CHEQUE"]),
  amount: z.number().positive().multipleOf(0.01),
  chequeNumber: z.string().trim().min(1).optional(),
  chequeDate: z.coerce.date().optional(),
  referenceNumber: z.string().trim().optional(),
  notes: z.string().optional(),
  allocations: z.array(z.object({
    deliveryId: z.number().int().positive(),
    amount: z.number().positive().multipleOf(0.01),
  })).min(1),
}).superRefine((data, ctx) => {
  if (data.method === "CHEQUE" && (!data.chequeNumber || !data.chequeDate)) {
    ctx.addIssue({ code: "custom", message: "Cheque number and cheque date are required for cheque payments" });
  }
  if (data.method === "CASH" && (data.chequeNumber || data.chequeDate)) {
    ctx.addIssue({ code: "custom", message: "Cash payments cannot include cheque details" });
  }
  if (data.method === "CASH" && data.allocations.length !== 1) {
    ctx.addIssue({ code: "custom", message: "A cash payment can be allocated to only one delivery receipt" });
  }
  const ids = data.allocations.map((item) => item.deliveryId);
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({ code: "custom", message: "A delivery receipt can appear only once per payment" });
  }
  const allocated = data.allocations.reduce((sum, item) => sum + Math.round(item.amount * 100), 0);
  if (allocated !== Math.round(data.amount * 100)) {
    ctx.addIssue({ code: "custom", message: "The allocation total must equal the payment amount" });
  }
});