import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../database/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../../shared/errors/index.js";
import { paymentRepository } from "./payment.repository.js";

type PaymentInput = {
  paymentDate?: Date;
  method: "CASH" | "CHEQUE";
  amount: number;
  chequeNumber?: string;
  chequeDate?: Date;
  referenceNumber?: string;
  notes?: string;
  allocations: { deliveryId: number; amount: number }[];
};

export class PaymentService {
  async getPayments() {
    return paymentRepository.findAll();
  }

  async getDeliveryBalances() {
    return paymentRepository.findDeliveryBalances();
  }

  async createPayment(data: PaymentInput) {
    if (!Number.isFinite(data.amount) || data.amount <= 0) {
      throw new ValidationError("Payment amount must be greater than zero");
    }
    if (data.method === "CHEQUE" && (!data.chequeNumber?.trim() || !data.chequeDate)) {
      throw new ValidationError("Cheque number and cheque date are required");
    }
    if (data.method === "CASH" && (data.chequeNumber || data.chequeDate)) {
      throw new ValidationError("Cash payments cannot include cheque details");
    }
    if (data.method === "CASH" && data.allocations.length !== 1) {
      throw new ValidationError("A cash payment can be allocated to only one delivery receipt");
    }
    if (data.allocations.length === 0) {
      throw new ValidationError("At least one delivery receipt allocation is required");
    }

    const amount = new Prisma.Decimal(data.amount).toDecimalPlaces(2);
    const allocationTotal = data.allocations.reduce(
      (sum, item) => sum.add(new Prisma.Decimal(item.amount).toDecimalPlaces(2)),
      new Prisma.Decimal(0),
    );
    if (!allocationTotal.equals(amount)) {
      throw new ValidationError("The allocation total must equal the payment amount");
    }

    const ids = data.allocations.map((item) => item.deliveryId);
    if (new Set(ids).size !== ids.length) {
      throw new ValidationError("A delivery receipt can appear only once per payment");
    }
    if (data.allocations.some((item) => !Number.isInteger(item.deliveryId) || item.deliveryId <= 0 ||
      !Number.isFinite(item.amount) || item.amount <= 0)) {
      throw new ValidationError("Invalid delivery allocation");
    }

    return prisma.$transaction(async (tx) => {
      const sortedIds = [...ids].sort((a, b) => a - b);
      await tx.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM "deliveries"
        WHERE id IN (${Prisma.join(sortedIds)})
        ORDER BY id
        FOR UPDATE
      `;

      const deliveries = await tx.delivery.findMany({
        where: { id: { in: sortedIds } },
        select: { id: true, status: true, totalAmount: true },
      });
      if (deliveries.length !== ids.length) {
        throw new NotFoundError("One or more delivery receipts were not found");
      }

      for (const allocation of data.allocations) {
        const delivery = deliveries.find((item) => item.id === allocation.deliveryId);
        if (!delivery) throw new NotFoundError("Delivery receipt not found");
        if (delivery.status === "CANCELLED") {
          throw new ValidationError(`Delivery receipt #${delivery.id} is cancelled`);
        }

        const existing = await tx.paymentAllocation.aggregate({
          where: { deliveryId: delivery.id },
          _sum: { amount: true },
        });
        const paid = existing._sum.amount ?? new Prisma.Decimal(0);
        const remaining = new Prisma.Decimal(delivery.totalAmount).sub(paid);
        const requested = new Prisma.Decimal(allocation.amount).toDecimalPlaces(2);
        if (requested.gt(remaining)) {
          throw new ConflictError(`Payment exceeds the remaining balance of delivery receipt #${delivery.id}`);
        }
      }

      const payment = await tx.payment.create({
        data: {
          paymentDate: data.paymentDate ?? new Date(),
          method: data.method,
          amount,
          chequeNumber: data.method === "CHEQUE" ? data.chequeNumber!.trim() : null,
          chequeDate: data.method === "CHEQUE" ? data.chequeDate! : null,
          referenceNumber: data.referenceNumber?.trim() || null,
          notes: data.notes?.trim() || null,
          allocations: {
            create: data.allocations.map((item) => ({
              deliveryId: item.deliveryId,
              amount: new Prisma.Decimal(item.amount).toDecimalPlaces(2),
            })),
          },
        },
        include: {
          allocations: {
            include: { delivery: { include: { customer: true } } },
          },
        },
      });
      return payment;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }
}

export const paymentService = new PaymentService();