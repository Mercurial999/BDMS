import { beforeEach, describe, expect, it, vi } from "vitest";

import { PaymentService } from "../src/features/payments/payment.service.js";
import {
  ConflictError,
  ValidationError,
} from "../src/shared/errors/index.js";

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  deliveryFindMany: vi.fn(),
  allocationAggregate: vi.fn(),
  paymentCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../src/database/prisma.js", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

const tx = {
  $queryRaw: mocks.queryRaw,
  delivery: {
    findMany: mocks.deliveryFindMany,
  },
  paymentAllocation: {
    aggregate: mocks.allocationAggregate,
  },
  payment: {
    create: mocks.paymentCreate,
  },
};

const cashPayment = {
  method: "CASH" as const,
  amount: 30,
  allocations: [{ deliveryId: 10, amount: 30 }],
};

describe("PaymentService", () => {
  const service = new PaymentService();

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.queryRaw.mockResolvedValue([]);
    mocks.deliveryFindMany.mockResolvedValue([
      { id: 10, status: "DRAFT", totalAmount: "100.00" },
    ]);
    mocks.allocationAggregate.mockResolvedValue({
      _sum: { amount: "20.00" },
    });
    mocks.paymentCreate.mockResolvedValue({ id: 50 });
    mocks.transaction.mockImplementation(
      async (callback: (transaction: typeof tx) => unknown) => callback(tx),
    );
  });

  it("records successive partial cash payments against one delivery receipt", async () => {
    await service.createPayment(cashPayment);

    mocks.allocationAggregate.mockResolvedValueOnce({
      _sum: { amount: "50.00" },
    });
    await service.createPayment({
      ...cashPayment,
      amount: 50,
      allocations: [{ deliveryId: 10, amount: 50 }],
    });

    expect(mocks.paymentCreate).toHaveBeenCalledTimes(2);
    expect(mocks.paymentCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: expect.anything(),
          allocations: {
            create: [{ deliveryId: 10, amount: expect.anything() }],
          },
        }),
      }),
    );
  });

  it("rejects a payment that exceeds the remaining delivery balance", async () => {
    mocks.allocationAggregate.mockResolvedValue({
      _sum: { amount: "80.00" },
    });

    await expect(
      service.createPayment({
        ...cashPayment,
        amount: 21,
        allocations: [{ deliveryId: 10, amount: 21 }],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });

  it("creates one cheque with allocations across multiple delivery receipts", async () => {
    mocks.deliveryFindMany.mockResolvedValue([
      { id: 10, status: "DRAFT", totalAmount: "100.00" },
      { id: 20, status: "COMPLETED", totalAmount: "200.00" },
    ]);
    mocks.allocationAggregate.mockResolvedValue({
      _sum: { amount: "0.00" },
    });

    await service.createPayment({
      method: "CHEQUE",
      amount: 125,
      chequeNumber: "CHQ-1001",
      chequeDate: new Date("2026-12-26T00:00:00.000Z"),
      allocations: [
        { deliveryId: 20, amount: 75 },
        { deliveryId: 10, amount: 50 },
      ],
    });

    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
    expect(mocks.deliveryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [10, 20] } },
      }),
    );
    expect(mocks.paymentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          method: "CHEQUE",
          chequeNumber: "CHQ-1001",
          allocations: {
            create: [
              { deliveryId: 20, amount: expect.anything() },
              { deliveryId: 10, amount: expect.anything() },
            ],
          },
        }),
      }),
    );
  });

  it("rejects payments for cancelled delivery receipts", async () => {
    mocks.deliveryFindMany.mockResolvedValue([
      { id: 10, status: "CANCELLED", totalAmount: "100.00" },
    ]);

    await expect(service.createPayment(cashPayment)).rejects.toBeInstanceOf(
      ValidationError,
    );

    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });

  it("rejects missing delivery receipts", async () => {
    mocks.deliveryFindMany.mockResolvedValue([]);

    await expect(service.createPayment(cashPayment)).rejects.toThrow(
      "One or more delivery receipts were not found",
    );

    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });

  it("propagates a payment write failure so the database transaction can roll back", async () => {
    mocks.paymentCreate.mockRejectedValueOnce(
      new Error("Payment write failed"),
    );

    await expect(service.createPayment(cashPayment)).rejects.toThrow(
      "Payment write failed",
    );

    expect(mocks.transaction).toHaveBeenCalledTimes(1);
  });

  it("locks multiple delivery receipts in ascending ID order", async () => {
    mocks.deliveryFindMany.mockResolvedValue([
      { id: 10, status: "DRAFT", totalAmount: "100.00" },
      { id: 20, status: "DRAFT", totalAmount: "100.00" },
    ]);
    mocks.allocationAggregate.mockResolvedValue({
      _sum: { amount: "0.00" },
    });

    await service.createPayment({
      method: "CHEQUE",
      amount: 40,
      chequeNumber: "CHQ-1002",
      chequeDate: new Date("2026-12-26T00:00:00.000Z"),
      allocations: [
        { deliveryId: 20, amount: 20 },
        { deliveryId: 10, amount: 20 },
      ],
    });

    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
    expect(mocks.deliveryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [10, 20] } },
      }),
    );
  });
});
