import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/database/prisma.js";
import { purchaseOrderService } from "../src/features/purchase-orders/purchase-order.service.js";

const triggerName = "reject_purchase_receipt_stock_movement_for_test";
const functionName = "reject_purchase_receipt_stock_movement_for_test";
const forcedFailureNote = "FORCE_PURCHASE_RECEIPT_MOVEMENT_FAILURE";

beforeAll(async () => {
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION public.${functionName}()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.notes = '${forcedFailureNote}'
      THEN
        RAISE EXCEPTION 'Forced purchase stock movement failure for transaction integration test';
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
});

async function createOrderedPurchaseOrder(uniqueSuffix: string) {
  const supplier = await prisma.supplier.create({
    data: { name: `PO Integration Supplier ${uniqueSuffix}` },
  });

  const product = await prisma.product.create({
    data: {
      name: `PO Integration Product ${uniqueSuffix}`,
      unit: "bag",
      price: "25.00",
    },
  });

  const inventory = await prisma.inventory.create({
    data: {
      productId: product.id,
      quantity: 8,
      minimumStock: 0,
    },
  });

  const purchaseOrder = await purchaseOrderService.create({
    supplierId: supplier.id,
    items: [{ productId: product.id, quantity: 5, unitCost: 18.5 }],
  });

  await purchaseOrderService.confirm(purchaseOrder.id);

  return {
    supplierId: supplier.id,
    productId: product.id,
    inventoryId: inventory.id,
    purchaseOrderId: purchaseOrder.id,
    purchaseOrderItemId: purchaseOrder.items[0].id,
  };
}

async function cleanUpPurchaseOrderFixture(fixture: {
  supplierId: number;
  productId: number;
  inventoryId: number;
  purchaseOrderId: number;
}) {
  await prisma.purchaseReceiptItem.deleteMany({
    where: { productId: fixture.productId },
  });

  await prisma.purchaseReceipt.deleteMany({
    where: { purchaseOrderId: fixture.purchaseOrderId },
  });

  await prisma.purchaseOrder.deleteMany({
    where: { id: fixture.purchaseOrderId },
  });

  await prisma.stockMovement.deleteMany({
    where: { inventoryId: fixture.inventoryId },
  });

  await prisma.inventory.deleteMany({
    where: { id: fixture.inventoryId },
  });

  await prisma.product.deleteMany({
    where: { id: fixture.productId },
  });

  await prisma.supplier.deleteMany({
    where: { id: fixture.supplierId },
  });
}

describe("Purchase order receipt transaction integration", () => {
  it("posts a partial receipt, increases inventory, and records an IN/PURCHASE movement", async () => {
    let fixture: Awaited<ReturnType<typeof createOrderedPurchaseOrder>> | undefined;
    const uniqueSuffix = `${Date.now()}-${Math.random()}`;

    try {
      fixture = await createOrderedPurchaseOrder(uniqueSuffix);

      const receipt = await purchaseOrderService.receive(fixture.purchaseOrderId, {
        reference: "Supplier delivery integration test",
        items: [{ purchaseOrderItemId: fixture.purchaseOrderItemId, quantity: 2 }],
      });

      const savedInventory = await prisma.inventory.findUniqueOrThrow({
        where: { id: fixture.inventoryId },
      });
      const savedOrder = await prisma.purchaseOrder.findUniqueOrThrow({
        where: { id: fixture.purchaseOrderId },
        include: { items: true },
      });
      const movements = await prisma.stockMovement.findMany({
        where: { inventoryId: fixture.inventoryId },
      });
      const receiptItems = await prisma.purchaseReceiptItem.findMany({
        where: { purchaseReceiptId: receipt!.id },
      });

      expect(savedInventory.quantity).toBe(10);
      expect(savedOrder.status).toBe("PARTIALLY_RECEIVED");
      expect(savedOrder.items[0].receivedQuantity).toBe(2);
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        type: "IN",
        reason: "PURCHASE",
        quantity: 2,
      });
      expect(movements[0].reference).toContain("Receipt ");
      expect(receiptItems).toHaveLength(1);
      expect(receiptItems[0]).toMatchObject({
        purchaseOrderItemId: fixture.purchaseOrderItemId,
        productId: fixture.productId,
        quantity: 2,
        stockMovementId: movements[0].id,
      });
    } finally {
      if (fixture) await cleanUpPurchaseOrderFixture(fixture);
    }
  });

  it("rolls back the receipt and inventory update when stock movement creation fails", async () => {
    let fixture: Awaited<ReturnType<typeof createOrderedPurchaseOrder>> | undefined;
    const uniqueSuffix = `${Date.now()}-${Math.random()}`;

    try {
      fixture = await createOrderedPurchaseOrder(uniqueSuffix);

      await expect(
        purchaseOrderService.receive(fixture.purchaseOrderId, {
          notes: forcedFailureNote,
          items: [{ purchaseOrderItemId: fixture.purchaseOrderItemId, quantity: 2 }],
        }),
      ).rejects.toThrow(
        "Forced purchase stock movement failure for transaction integration test",
      );

      const savedInventory = await prisma.inventory.findUniqueOrThrow({
        where: { id: fixture.inventoryId },
      });
      const savedOrder = await prisma.purchaseOrder.findUniqueOrThrow({
        where: { id: fixture.purchaseOrderId },
        include: { items: true, receipts: true },
      });
      const movementCount = await prisma.stockMovement.count({
        where: { inventoryId: fixture.inventoryId },
      });

      expect(savedInventory.quantity).toBe(8);
      expect(savedOrder.status).toBe("ORDERED");
      expect(savedOrder.items[0].receivedQuantity).toBe(0);
      expect(savedOrder.receipts).toHaveLength(0);
      expect(movementCount).toBe(0);
    } finally {
      if (fixture) await cleanUpPurchaseOrderFixture(fixture);
    }
  });

  it("rejects over-receiving without changing inventory or creating a receipt", async () => {
    let fixture: Awaited<ReturnType<typeof createOrderedPurchaseOrder>> | undefined;
    const uniqueSuffix = `${Date.now()}-${Math.random()}`;

    try {
      fixture = await createOrderedPurchaseOrder(uniqueSuffix);

      await expect(
        purchaseOrderService.receive(fixture.purchaseOrderId, {
          items: [{ purchaseOrderItemId: fixture.purchaseOrderItemId, quantity: 6 }],
        }),
      ).rejects.toThrow("Received quantity exceeds the remaining quantity");

      const savedInventory = await prisma.inventory.findUniqueOrThrow({
        where: { id: fixture.inventoryId },
      });
      const savedOrder = await prisma.purchaseOrder.findUniqueOrThrow({
        where: { id: fixture.purchaseOrderId },
        include: { items: true, receipts: true },
      });
      const movementCount = await prisma.stockMovement.count({
        where: { inventoryId: fixture.inventoryId },
      });

      expect(savedInventory.quantity).toBe(8);
      expect(savedOrder.status).toBe("ORDERED");
      expect(savedOrder.items[0].receivedQuantity).toBe(0);
      expect(savedOrder.receipts).toHaveLength(0);
      expect(movementCount).toBe(0);
    } finally {
      if (fixture) await cleanUpPurchaseOrderFixture(fixture);
    }
  });
});
