import { describe, expect, it } from "vitest";
import { createPaymentSchema } from "../src/features/payments/payment.validation.js";

const base = {
  method: "CASH" as const,
  amount: 100,
  allocations: [{ deliveryId: 12, amount: 100 }],
};

describe("createPaymentSchema", () => {
  it("accepts a cash payment allocated to one delivery receipt", () => {
    expect(createPaymentSchema.safeParse(base).success).toBe(true);
  });

  it("requires cheque number and cheque date", () => {
    const result = createPaymentSchema.safeParse({
      ...base,
      method: "CHEQUE",
      allocations: [{ deliveryId: 12, amount: 100 }],
    });
    expect(result.success).toBe(false);
  });

  it("accepts one cheque allocated across multiple delivery receipts", () => {
    const result = createPaymentSchema.safeParse({
      method: "CHEQUE",
      amount: 150,
      chequeNumber: "CHK-100",
      chequeDate: "2026-12-26",
      allocations: [
        { deliveryId: 12, amount: 100 },
        { deliveryId: 13, amount: 50 },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects cash allocated across multiple delivery receipts", () => {
    const result = createPaymentSchema.safeParse({
      ...base,
      allocations: [
        { deliveryId: 12, amount: 50 },
        { deliveryId: 13, amount: 50 },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("requires allocation total to equal payment amount", () => {
    const result = createPaymentSchema.safeParse({
      ...base,
      amount: 100,
      allocations: [{ deliveryId: 12, amount: 99 }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects duplicate delivery allocations", () => {
    const result = createPaymentSchema.safeParse({
      method: "CHEQUE",
      amount: 100,
      chequeNumber: "CHK-100",
      chequeDate: "2026-12-26",
      allocations: [
        { deliveryId: 12, amount: 50 },
        { deliveryId: 12, amount: 50 },
      ],
    });
    expect(result.success).toBe(false);
  });
});
