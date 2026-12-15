import { describe, expect, it } from "vitest";
import { prisma } from "../src/database/prisma.js";
import { orderService } from "../src/features/orders/order.service.js";
import { deliveryService } from "../src/features/deliveries/delivery.service.js";
import { salesService } from "../src/features/sales/sales.service.js";

describe("Core order-to-sales workflow integration", () => {
  it("keeps stock unchanged until completion and records multi-product sales exactly once", async () => {
    const uniqueSuffix = `${Date.now()}-${Math.random()}`;
    let customerId: number | undefined;
    const productIds: number[] = [];
    const inventoryIds: number[] = [];
    let orderId: number | undefined;
    let deliveryId: number | undefined;

    try {
      const customer = await prisma.customer.create({
        data: {
          name: `Core Workflow Test Customer ${uniqueSuffix}`,
          address: "Integration test address",
        },
      });
      customerId = customer.id;

      const firstProduct = await prisma.product.create({
        data: {
          name: `Core Workflow Test Product A ${uniqueSuffix}`,
          unit: "bag",
          price: "10.00",
        },
      });
      productIds.push(firstProduct.id);

      const secondProduct = await prisma.product.create({
        data: {
          name: `Core Workflow Test Product B ${uniqueSuffix}`,
          unit: "pail",
          price: "20.00",
        },
      });
      productIds.push(secondProduct.id);

      const firstInventory = await prisma.inventory.create({
        data: {
          productId: firstProduct.id,
          quantity: 10,
          minimumStock: 0,
        },
      });
      inventoryIds.push(firstInventory.id);

      const secondInventory = await prisma.inventory.create({
        data: {
          productId: secondProduct.id,
          quantity: 7,
          minimumStock: 0,
        },
      });
      inventoryIds.push(secondInventory.id);

      const salesBefore = await salesService.getSalesSummary();

      const order = await orderService.createOrder({
        customerId: customer.id,
        items: [
          { productId: firstProduct.id, quantity: 2 },
          { productId: secondProduct.id, quantity: 3 },
        ],
      });
      orderId = order.id;

      await orderService.confirmOrder(order.id);

      const inventoryAfterConfirmation = await prisma.inventory.findMany({
        where: { id: { in: inventoryIds } },
        orderBy: { productId: "asc" },
      });

      expect(inventoryAfterConfirmation.map((item) => item.quantity)).toEqual([
        10,
        7,
      ]);

      const delivery = await deliveryService.createDelivery({
        orderId: order.id,
        deliveryDate: new Date(),
      });
      deliveryId = delivery.id;

      const inventoryAfterDeliveryCreation = await prisma.inventory.findMany({
        where: { id: { in: inventoryIds } },
        orderBy: { productId: "asc" },
      });

      expect(inventoryAfterDeliveryCreation.map((item) => item.quantity)).toEqual([
        10,
        7,
      ]);

      expect(
        await prisma.stockMovement.count({
          where: { inventoryId: { in: inventoryIds } },
        }),
      ).toBe(0);

      await deliveryService.completeDelivery(delivery.id);

      const inventoryAfterCompletion = await prisma.inventory.findMany({
        where: { id: { in: inventoryIds } },
        orderBy: { productId: "asc" },
      });

      expect(inventoryAfterCompletion.map((item) => item.quantity)).toEqual([
        8,
        4,
      ]);

      const movements = await prisma.stockMovement.findMany({
        where: { inventoryId: { in: inventoryIds } },
        orderBy: { inventoryId: "asc" },
      });

      expect(
        movements.map((movement) => ({
          inventoryId: movement.inventoryId,
          type: movement.type,
          reason: movement.reason,
          quantity: movement.quantity,
          reference: movement.reference,
        })),
      ).toEqual([
        {
          inventoryId: firstInventory.id,
          type: "OUT",
          reason: "SALE",
          quantity: 2,
          reference: `Delivery #${delivery.id}`,
        },
        {
          inventoryId: secondInventory.id,
          type: "OUT",
          reason: "SALE",
          quantity: 3,
          reference: `Delivery #${delivery.id}`,
        },
      ]);

      await expect(
        deliveryService.completeDelivery(delivery.id),
      ).rejects.toThrow("Only draft deliveries can be completed");

      const inventoryAfterDuplicateAttempt = await prisma.inventory.findMany({
        where: { id: { in: inventoryIds } },
        orderBy: { productId: "asc" },
      });

      expect(inventoryAfterDuplicateAttempt.map((item) => item.quantity)).toEqual([
        8,
        4,
      ]);

      expect(
        await prisma.stockMovement.count({
          where: { inventoryId: { in: inventoryIds } },
        }),
      ).toBe(2);

      const completedOrder = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      const completedDelivery = await prisma.delivery.findUniqueOrThrow({
        where: { id: delivery.id },
      });

      expect(completedOrder.status).toBe("COMPLETED");
      expect(completedDelivery.status).toBe("COMPLETED");

      const salesAfter = await salesService.getSalesSummary();

      expect(salesAfter.completedDeliveries - salesBefore.completedDeliveries).toBe(1);
      expect(salesAfter.totalQuantitySold - salesBefore.totalQuantitySold).toBe(5);
      expect(
        Number((salesAfter.totalSales - salesBefore.totalSales).toFixed(2)),
      ).toBe(80);
    } finally {
      if (deliveryId !== undefined) {
        await prisma.deliveryItem.deleteMany({
          where: { deliveryId },
        });
        await prisma.delivery.deleteMany({
          where: { id: deliveryId },
        });
      }

      if (orderId !== undefined) {
        await prisma.orderItem.deleteMany({
          where: { orderId },
        });
        await prisma.order.deleteMany({
          where: { id: orderId },
        });
      }

      if (inventoryIds.length > 0) {
        await prisma.stockMovement.deleteMany({
          where: { inventoryId: { in: inventoryIds } },
        });
        await prisma.inventory.deleteMany({
          where: { id: { in: inventoryIds } },
        });
      }

      if (productIds.length > 0) {
        await prisma.product.deleteMany({
          where: { id: { in: productIds } },
        });
      }

      if (customerId !== undefined) {
        await prisma.customer.deleteMany({
          where: { id: customerId },
        });
      }
    }
  });
});
