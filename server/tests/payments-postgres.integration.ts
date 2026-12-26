import { afterEach, describe, expect, it } from "vitest";
import { Prisma } from "../src/generated/prisma/client.js";
import { prisma } from "../src/database/prisma.js";
import { paymentService } from "../src/features/payments/payment.service.js";

const createdCustomerIds: number[] = [];
const createdDeliveryIds: number[] = [];
const createdPaymentIds: number[] = [];

async function createDelivery(totalAmount: string) {
  const suffix = `${Date.now()}-${Math.random()}`;
  const customer = await prisma.customer.create({
    data: {
      name: `Payment Integration Customer ${suffix}`,
      address: "Disposable integration test",
    },
  });
  createdCustomerIds.push(customer.id);

  const delivery = await prisma.delivery.create({
    data: {
      customerId: customer.id,
      deliveryDate: new Date(),
      grossSubtotal: new Prisma.Decimal(totalAmount),
      discountPercent: new Prisma.Decimal(0),
      discountAmount: new Prisma.Decimal(0),
      totalAmount: new Prisma.Decimal(totalAmount),
    },
  });
  createdDeliveryIds.push(delivery.id);
  return delivery;
}

afterEach(async () => {
  if (createdPaymentIds.length > 0) {
    await prisma.paymentAllocation.deleteMany({
      where: { paymentId: { in: createdPaymentIds } },
    });
    await prisma.payment.deleteMany({
      where: { id: { in: createdPaymentIds } },
    });
    createdPaymentIds.length = 0;
  }

  if (createdDeliveryIds.length > 0) {
    await prisma.paymentAllocation.deleteMany({
      where: { deliveryId: { in: createdDeliveryIds } },
    });
    await prisma.delivery.deleteMany({
      where: { id: { in: createdDeliveryIds } },
    });
    createdDeliveryIds.length = 0;
  }

  if (createdCustomerIds.length > 0) {
    await prisma.customer.deleteMany({
      where: { id: { in: createdCustomerIds } },
    });
    createdCustomerIds.length = 0;
  }
});

describe("Payments PostgreSQL integration", () => {
  it("persists a cheque with allocations across multiple delivery receipts", async () => {
    const first = await createDelivery("100.00");
    const second = await createDelivery("100.00");

    const payment = await paymentService.createPayment({
      method: "CHEQUE",
      amount: 120,
      chequeNumber: `CHK-${Date.now()}`,
      chequeDate: new Date("2026-12-26T00:00:00.000Z"),
      allocations: [
        { deliveryId: first.id, amount: 70 },
        { deliveryId: second.id, amount: 50 },
      ],
    });

    createdPaymentIds.push(payment.id);

    const persisted = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      include: { allocations: { orderBy: { deliveryId: "asc" } } },
    });

    expect(persisted.method).toBe("CHEQUE");
    expect(Number(persisted.amount)).toBe(120);
    expect(
      persisted.allocations.map((item) => ({
        deliveryId: item.deliveryId,
        amount: Number(item.amount),
      })),
    ).toEqual([
      { deliveryId: first.id, amount: 70 },
      { deliveryId: second.id, amount: 50 },
    ]);
  });

  it("allows only one of two concurrent payments that together exceed a DR balance", async () => {
    const delivery = await createDelivery("100.00");

    const results = await Promise.allSettled([
      paymentService.createPayment({
        method: "CASH",
        amount: 60,
        allocations: [{ deliveryId: delivery.id, amount: 60 }],
      }),
      paymentService.createPayment({
        method: "CASH",
        amount: 60,
        allocations: [{ deliveryId: delivery.id, amount: 60 }],
      }),
    ]);

    const successful = results.filter((result) => result.status === "fulfilled");
    expect(successful).toHaveLength(1);
    if (successful[0]?.status === "fulfilled") {
      createdPaymentIds.push(successful[0].value.id);
    }
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);

    const allocations = await prisma.paymentAllocation.findMany({
      where: { deliveryId: delivery.id },
    });
    expect(allocations).toHaveLength(1);
    expect(Number(allocations[0].amount)).toBe(60);
  });

  it("rolls back the parent payment when a nested allocation violates a database constraint", async () => {
    const delivery = await createDelivery("100.00");
    const referenceNumber = `ROLLBACK-${Date.now()}-${Math.random()}`;

    await expect(
      prisma.payment.create({
        data: {
          method: "CASH",
          amount: new Prisma.Decimal(1),
          referenceNumber,
          allocations: {
            create: {
              deliveryId: delivery.id,
              amount: new Prisma.Decimal(-1),
            },
          },
        },
      }),
    ).rejects.toThrow();

    const persisted = await prisma.payment.findFirst({
      where: { referenceNumber },
    });
    expect(persisted).toBeNull();
  });
});
