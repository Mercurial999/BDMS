import { beforeEach, describe, expect, it, vi } from "vitest";

import { PurchaseOrderService } from "../src/features/purchase-orders/purchase-order.service.js";
import {
  ConflictError,
  ValidationError,
} from "../src/shared/errors/index.js";

const mocks = vi.hoisted(() => ({
  supplierFindUnique: vi.fn(),
  productFindUnique: vi.fn(),
  purchaseOrderCreate: vi.fn(),
  purchaseOrderFindUnique: vi.fn(),
  purchaseOrderFindMany: vi.fn(),
  purchaseOrderUpdate: vi.fn(),
  purchaseOrderItemCount: vi.fn(),
  purchaseOrderItemDeleteMany: vi.fn(),
  purchaseOrderItemUpdate: vi.fn(),
  purchaseReceiptCreate: vi.fn(),
  purchaseReceiptFindUnique: vi.fn(),
  purchaseReceiptItemCreate: vi.fn(),
  inventoryUpdate: vi.fn(),
  stockMovementCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../src/database/prisma.js", () => ({
  prisma: {
    supplier: { findUnique: mocks.supplierFindUnique },
    product: { findUnique: mocks.productFindUnique },
    purchaseOrder: {
      create: mocks.purchaseOrderCreate,
      findUnique: mocks.purchaseOrderFindUnique,
      findMany: mocks.purchaseOrderFindMany,
      update: mocks.purchaseOrderUpdate,
    },
    $transaction: mocks.transaction,
  },
}));

const supplier = { id: 7, status: "ACTIVE" };
const product = { id: 12, status: "ACTIVE" };
const orderItem = {
  id: 31,
  productId: 12,
  quantity: 5,
  receivedQuantity: 0,
  unitCost: 18.5,
};
const order = {
  id: 22,
  supplierId: supplier.id,
  status: "ORDERED",
  items: [{ ...orderItem }],
};
const inventory = { id: 4, quantity: 8 };

const tx = {
  $queryRaw: mocks.queryRaw,
  purchaseOrder: {
    findUnique: mocks.purchaseOrderFindUnique,
    update: mocks.purchaseOrderUpdate,
  },
  purchaseOrderItem: {
    count: mocks.purchaseOrderItemCount,
    deleteMany: mocks.purchaseOrderItemDeleteMany,
    update: mocks.purchaseOrderItemUpdate,
  },
  purchaseReceipt: {
    create: mocks.purchaseReceiptCreate,
    findUnique: mocks.purchaseReceiptFindUnique,
  },
  purchaseReceiptItem: { create: mocks.purchaseReceiptItemCreate },
  inventory: { update: mocks.inventoryUpdate },
  stockMovement: { create: mocks.stockMovementCreate },
};

describe("PurchaseOrderService", () => {
  let service: PurchaseOrderService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PurchaseOrderService();

    mocks.supplierFindUnique.mockResolvedValue(supplier);
    mocks.productFindUnique.mockResolvedValue(product);
    mocks.purchaseOrderCreate.mockResolvedValue({ id: 22, status: "DRAFT" });
    mocks.purchaseOrderFindUnique.mockResolvedValue({ ...order, items: [{ ...orderItem }] });
    mocks.purchaseOrderUpdate.mockResolvedValue({ ...order, status: "ORDERED" });
    mocks.purchaseOrderItemCount.mockResolvedValue(1);
    mocks.purchaseReceiptCreate.mockResolvedValue({ id: 41, receiptNumber: "GR-TEST" });
    mocks.purchaseReceiptFindUnique.mockResolvedValue({ id: 41 });
    mocks.purchaseReceiptItemCreate.mockResolvedValue({ id: 51 });
    mocks.inventoryUpdate.mockResolvedValue({ ...inventory, quantity: 10 });
    mocks.stockMovementCreate.mockResolvedValue({ id: 61 });
    mocks.queryRaw.mockResolvedValue([{ status: "ORDERED" }]);
    mocks.transaction.mockImplementation(
      async (callback: (transaction: typeof tx) => unknown) => callback(tx)
    );
  });

  it("creates a draft with validated supplier and product lines", async () => {
    await service.create({
      supplierId: supplier.id,
      items: [{ productId: product.id, quantity: 5, unitCost: 18.5 }],
    });

    expect(mocks.purchaseOrderCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          supplierId: supplier.id,
          items: { create: [{ productId: product.id, quantity: 5, unitCost: 18.5 }] },
        }),
      })
    );
  });

  it("rejects inactive suppliers and invalid whole-number quantities", async () => {
    mocks.supplierFindUnique.mockResolvedValueOnce({ ...supplier, status: "INACTIVE" });
    await expect(
      service.create({
        supplierId: supplier.id,
        items: [{ productId: product.id, quantity: 1, unitCost: 2 }],
      })
    ).rejects.toBeInstanceOf(ValidationError);

    mocks.supplierFindUnique.mockResolvedValue(supplier);
    await expect(
      service.create({
        supplierId: supplier.id,
        items: [{ productId: product.id, quantity: 1.5, unitCost: 2 }],
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.purchaseOrderCreate).not.toHaveBeenCalled();
  });

  it("updates draft details but rejects edits after confirmation", async () => {
    mocks.queryRaw.mockResolvedValueOnce([{ status: "DRAFT" }]);
    mocks.purchaseOrderFindUnique.mockResolvedValueOnce({
      ...order,
      status: "DRAFT",
      items: [{ ...orderItem }],
    });
    await service.updateDraft(22, {
      notes: "Updated quantities",
      items: [{ productId: product.id, quantity: 8, unitCost: 20 }],
    });

    expect(mocks.purchaseOrderItemDeleteMany).toHaveBeenCalledWith({
      where: { purchaseOrderId: 22 },
    });
    expect(mocks.purchaseOrderUpdate).toHaveBeenCalled();

    mocks.purchaseOrderFindUnique.mockResolvedValueOnce({
      ...order,
      status: "ORDERED",
    });
    await expect(service.updateDraft(22, { notes: "Not allowed" })).rejects.toBeInstanceOf(
      ConflictError
    );
  });

  it("confirms a non-empty draft and cancels an ordered purchase order", async () => {
    mocks.queryRaw.mockResolvedValueOnce([{ status: "DRAFT" }]);
    await service.confirm(22);
    expect(mocks.purchaseOrderUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: "ORDERED" } })
    );

    mocks.queryRaw.mockResolvedValueOnce([{ status: "ORDERED" }]);
    await service.cancel(22);
    expect(mocks.purchaseOrderUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { status: "CANCELLED" } })
    );
  });

  it("posts a partial receipt, increases inventory, and records an IN/PURCHASE movement", async () => {
    mocks.queryRaw
      .mockResolvedValueOnce([{ status: "ORDERED" }])
      .mockResolvedValueOnce([{ id: inventory.id, quantity: inventory.quantity }]);
    mocks.purchaseOrderFindUnique.mockResolvedValueOnce({
      ...order,
      items: [{ ...orderItem }],
    });

    await service.receive(22, {
      reference: "Supplier delivery 001",
      items: [{ purchaseOrderItemId: orderItem.id, quantity: 2 }],
    });

    expect(mocks.inventoryUpdate).toHaveBeenCalledWith({
      where: { id: inventory.id },
      data: { quantity: 10 },
    });
    expect(mocks.stockMovementCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        inventoryId: inventory.id,
        type: "IN",
        reason: "PURCHASE",
        quantity: 2,
      }),
    });
    expect(mocks.purchaseReceiptItemCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        purchaseOrderItemId: orderItem.id,
        quantity: 2,
        stockMovementId: 61,
      }),
    });
    expect(mocks.purchaseOrderUpdate).toHaveBeenCalledWith({
      where: { id: 22 },
      data: { status: "PARTIALLY_RECEIVED" },
    });
  });

  it("marks the purchase order received when all remaining quantities arrive", async () => {
    mocks.purchaseOrderFindUnique.mockResolvedValueOnce({
      ...order,
      items: [{ ...orderItem, receivedQuantity: 3 }],
    });

    await service.receive(22, {
      items: [{ purchaseOrderItemId: orderItem.id, quantity: 2 }],
    });

    expect(mocks.purchaseOrderUpdate).toHaveBeenCalledWith({
      where: { id: 22 },
      data: { status: "RECEIVED" },
    });
  });

  it("rejects over-receiving and receipt lines from another purchase order", async () => {
    mocks.purchaseOrderFindUnique.mockResolvedValueOnce({
      ...order,
      items: [{ ...orderItem, receivedQuantity: 4 }],
    });
    await expect(
      service.receive(22, {
        items: [{ purchaseOrderItemId: orderItem.id, quantity: 2 }],
      })
    ).rejects.toBeInstanceOf(ValidationError);

    mocks.purchaseOrderFindUnique.mockResolvedValueOnce({
      ...order,
      items: [{ ...orderItem }],
    });
    await expect(
      service.receive(22, {
        items: [{ purchaseOrderItemId: 999, quantity: 1 }],
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.inventoryUpdate).not.toHaveBeenCalled();
  });

  it("propagates stock movement failure so the receipt transaction can roll back", async () => {
    mocks.purchaseOrderFindUnique.mockResolvedValueOnce({
      ...order,
      items: [{ ...orderItem }],
    });
    mocks.stockMovementCreate.mockRejectedValueOnce(
      new Error("Stock movement write failed")
    );

    await expect(
      service.receive(22, {
        items: [{ purchaseOrderItemId: orderItem.id, quantity: 2 }],
      })
    ).rejects.toThrow("Stock movement write failed");

    expect(mocks.purchaseReceiptItemCreate).not.toHaveBeenCalled();
    expect(mocks.purchaseOrderItemUpdate).not.toHaveBeenCalled();
  });
});
