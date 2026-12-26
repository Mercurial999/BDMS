import { prisma } from "../../database/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";

export class PaymentRepository {
  async findAll() {
    return prisma.payment.findMany({
      orderBy: [{ paymentDate: "desc" }, { id: "desc" }],
      include: {
        allocations: {
          include: {
            delivery: { include: { customer: true } },
          },
        },
      },
    });
  }

  async findDeliveryBalances() {
    const deliveries = await prisma.delivery.findMany({
      where: { status: { not: "CANCELLED" } },
      orderBy: [{ deliveryDate: "desc" }, { id: "desc" }],
      include: {
        customer: true,
        paymentAllocations: true,
      },
    });

    return deliveries.map((delivery) => {
      const paidAmount = delivery.paymentAllocations.reduce(
        (sum, allocation) => sum.add(allocation.amount),
        new Prisma.Decimal(0),
      );
      const balance = new Prisma.Decimal(delivery.totalAmount).sub(paidAmount).toDecimalPlaces(2);
      return {
        id: delivery.id,
        deliveryDate: delivery.deliveryDate,
        status: delivery.status,
        customer: delivery.customer,
        grossSubtotal: delivery.grossSubtotal,
        discountPercent: delivery.discountPercent,
        discountAmount: delivery.discountAmount,
        totalAmount: delivery.totalAmount,
        paidAmount,
        balance,
        paymentStatus: paidAmount.lte(0) ? "UNPAID" : balance.lte(0) ? "FULLY_PAID" : "PARTIALLY_PAID",
      };
    });
  }
}

export const paymentRepository = new PaymentRepository();