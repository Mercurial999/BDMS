import { beforeEach, describe, expect, it, vi } from "vitest";

import { DeliveryService } from "../src/features/deliveries/delivery.service.js";
import { ConflictError, ValidationError } from "../src/shared/errors/index.js";

const mocks = vi.hoisted(() => ({
  deliveryFindForUpdate: vi.fn(),
  deliveryFindById: vi.fn(),
  deliveryUpdateStatus: vi.fn(),
  inventoryFindForUpdateByProductId: vi.fn(),
  inventoryUpdate: vi.fn(),
  movementCreate: vi.fn(),
  orderUpdate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../src/features/deliveries/delivery.repository.js", () => ({
  deliveryRepository: {
    findForUpdate: mocks.deliveryFindForUpdate,
    findById: mocks.deliveryFindById,
    updateStatus: mocks.deliveryUpdateStatus,
  },
}));

vi.mock("../src/features/inventory/inventory.repository.js", () => ({
  inventoryRepository: {
    findForUpdateByProductId: mocks.inventoryFindForUpdateByProductId,
    update: mocks.inventoryUpdate,
  },
}));

vi.mock("../src/features/stock-movements/stock-movement.repository.js", () => ({
  stockMovementRepository: {
    create: mocks.movementCreate,
  },
}));

vi.mock("../src/database/prisma.js", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

const tx = {
  order: {
    update: mocks.orderUpdate,
  },
};

const delivery = {
  id: 22,
  orderId: 9,
  items: [
    {
      productId: 12,
      quantity: 2,
    },
  ],
};

const inventory = {
  id: 4,
  productId: 12,
  quantity: 8,
  minimumStock: 2,
};

describe("Delivery completion and inventory integrity", () => {
  const deliveryService = new DeliveryService();

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.deliveryFindForUpdate.mockResolvedValue({
      id: delivery.id,
      status: "DRAFT",
    });

    mocks.deliveryFindById.mockResolvedValue(delivery);

    mocks.deliveryUpdateStatus.mockResolvedValue({
      id: delivery.id,
      status: "COMPLETED",
    });

    mocks.inventoryFindForUpdateByProductId.mockResolvedValue(inventory);
    mocks.inventoryUpdate.mockResolvedValue({
      ...inventory,
      quantity: 6,
    });

    mocks.movementCreate.mockResolvedValue({
      id: 30,
      inventoryId: inventory.id,
      type: "OUT",
      reason: "SALE",
      quantity: 2,
    });

    mocks.orderUpdate.mockResolvedValue({
      id: delivery.orderId,
      status: "COMPLETED",
    });

    mocks.transaction.mockImplementation(
      async (callback: (tx: object) => unknown) => callback(tx)
    );
  });

  it("deducts whole-package stock and records the matching OUT movement", async () => {
    const result = await deliveryService.completeDelivery(delivery.id);

    expect(mocks.inventoryUpdate).toHaveBeenCalledWith(
      inventory.id,
      { quantity: 6 },
      tx
    );

    expect(mocks.movementCreate).toHaveBeenCalledWith(
      {
        inventoryId: inventory.id,
        type: "OUT",
        reason: "SALE",
        quantity: 2,
        reference: "Delivery #22",
      },
      tx
    );

    expect(mocks.deliveryUpdateStatus).toHaveBeenCalledWith(
      delivery.id,
      "COMPLETED",
      tx
    );

    expect(mocks.orderUpdate).toHaveBeenCalledWith({
      where: { id: delivery.orderId },
      data: { status: "COMPLETED" },
    });

    expect(result).toMatchObject({
      id: delivery.id,
      status: "COMPLETED",
    });
  });

  it("rejects completion when available stock is insufficient", async () => {
    mocks.inventoryFindForUpdateByProductId.mockResolvedValue({
      ...inventory,
      quantity: 1,
    });

    await expect(
      deliveryService.completeDelivery(delivery.id)
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.inventoryUpdate).not.toHaveBeenCalled();
    expect(mocks.movementCreate).not.toHaveBeenCalled();
    expect(mocks.deliveryUpdateStatus).not.toHaveBeenCalled();
    expect(mocks.orderUpdate).not.toHaveBeenCalled();
  });

  it("propagates a stock movement failure without completing the delivery", async () => {
    mocks.movementCreate.mockRejectedValue(
      new Error("Stock movement creation failed")
    );

    await expect(
      deliveryService.completeDelivery(delivery.id)
    ).rejects.toThrow("Stock movement creation failed");

    expect(mocks.inventoryUpdate).toHaveBeenCalledWith(
      inventory.id,
      { quantity: 6 },
      tx
    );

    expect(mocks.deliveryUpdateStatus).not.toHaveBeenCalled();
    expect(mocks.orderUpdate).not.toHaveBeenCalled();
  });

  it("prevents cancelling a delivery receipt that has recorded payments", async () => {
    mocks.deliveryFindForUpdate.mockResolvedValue({ id: delivery.id, status: "DRAFT" });
    mocks.deliveryFindById.mockResolvedValue({
      ...delivery,
      paymentAllocations: [{ id: 90, amount: "10.00" }],
    });

    await expect(deliveryService.cancelDelivery(delivery.id)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(mocks.deliveryUpdateStatus).not.toHaveBeenCalled();
  });

  it("cancels an unpaid draft delivery receipt", async () => {
    mocks.deliveryFindForUpdate.mockResolvedValue({ id: delivery.id, status: "DRAFT" });
    mocks.deliveryFindById.mockResolvedValue({
      ...delivery,
      paymentAllocations: [],
    });
    mocks.deliveryUpdateStatus.mockResolvedValue({ id: delivery.id, status: "CANCELLED" });

    await deliveryService.cancelDelivery(delivery.id);

    expect(mocks.deliveryUpdateStatus).toHaveBeenCalledWith(
      delivery.id,
      "CANCELLED",
      tx,
    );
  });
});
