import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/database/prisma.js";
import { deliveryService } from "../src/features/deliveries/delivery.service.js";

const triggerName = "reject_delivery_stock_movement_for_test";
const functionName = "reject_delivery_stock_movement_for_test";

beforeAll(async () => {
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION public.${functionName}()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.reference LIKE 'Delivery #%'
      THEN
        RAISE EXCEPTION 'Forced stock movement failure for transaction integration test';
      END IF;

      RETURN NEW;
    END;
    $$;
  `);

  await prisma.$executeRawUnsafe(`
    DROP TRIGGER IF EXISTS ${triggerName} ON public.stock_movements;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER ${triggerName}
    BEFORE INSERT ON public.stock_movements
    FOR EACH ROW
    EXECUTE FUNCTION public.${functionName}();
  `);
});

afterAll(async () => {
  await prisma.$executeRawUnsafe(`
    DROP TRIGGER IF EXISTS ${triggerName} ON public.stock_movements;
  `);

  await prisma.$executeRawUnsafe(`
    DROP FUNCTION IF EXISTS public.${functionName}();
  `);

  await prisma.$disconnect();
});

describe("Delivery completion transaction integration", () => {
  it("rolls back inventory and statuses when stock movement creation fails", async () => {
    let customerId: number | undefined;
    let productId: number | undefined;
    let inventoryId: number | undefined;
    let orderId: number | undefined;
    let deliveryId: number | undefined;

    const uniqueSuffix = `${Date.now()}-${Math.random()}`;

    try {
      const customer = await prisma.customer.create({
        data: {
          name: `Transaction Test Customer ${uniqueSuffix}`,
          address: "Integration test address",
        },
      });
      customerId = customer.id;

      const product = await prisma.product.create({
        data: {
          name: `Transaction Test Product ${uniqueSuffix}`,
          unit: "piece",
          price: "10.00",
        },
      });
      productId = product.id;

      const inventory = await prisma.inventory.create({
        data: {
          productId: product.id,
          quantity: 8,
          minimumStock: 0,
        },
      });
      inventoryId = inventory.id;

      const order = await prisma.order.create({
        data: {
          customerId: customer.id,
          status: "CONFIRMED",
        },
      });
      orderId = order.id;

      const delivery = await prisma.delivery.create({
        data: {
          orderId: order.id,
          customerId: customer.id,
          deliveryDate: new Date(),
          items: {
            create: [
              {
                productId: product.id,
                quantity: 2,
              },
            ],
          },
        },
      });
      deliveryId = delivery.id;

      await expect(
        deliveryService.completeDelivery(delivery.id),
      ).rejects.toThrow(
        "Forced stock movement failure for transaction integration test",
      );

      const savedInventory = await prisma.inventory.findUniqueOrThrow({
        where: { id: inventory.id },
      });

      const savedDelivery = await prisma.delivery.findUniqueOrThrow({
        where: { id: delivery.id },
      });

      const savedOrder = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });

      const movementCount = await prisma.stockMovement.count({
        where: { inventoryId: inventory.id },
      });

      expect(savedInventory.quantity).toBe(8);
      expect(movementCount).toBe(0);
      expect(savedDelivery.status).toBe("DRAFT");
      expect(savedOrder.status).toBe("CONFIRMED");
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
        await prisma.order.deleteMany({
          where: { id: orderId },
        });
      }

      if (inventoryId !== undefined) {
        await prisma.stockMovement.deleteMany({
          where: { inventoryId },
        });

        await prisma.inventory.deleteMany({
          where: { id: inventoryId },
        });
      }

      if (productId !== undefined) {
        await prisma.product.deleteMany({
          where: { id: productId },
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
