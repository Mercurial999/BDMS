import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createInventorySchema,
  updateInventorySchema,
} from "../src/features/inventory/inventory.validation.js";
import {
  createStockMovementSchema,
} from "../src/features/stock-movements/stock-movement.validation.js";
import { InventoryService } from "../src/features/inventory/inventory.service.js";
import { StockMovementService } from "../src/features/stock-movements/stock-movement.service.js";
import { ValidationError } from "../src/shared/errors/index.js";

const MAX_INTEGER = 2_147_483_647;

const mocks = vi.hoisted(() => ({
  inventoryFindAll: vi.fn(),
  inventoryFindById: vi.fn(),
  inventoryFindByProductId: vi.fn(),
  inventoryFindForUpdate: vi.fn(),
  inventoryCreate: vi.fn(),
  inventoryUpdate: vi.fn(),
  productFindById: vi.fn(),
  movementCreate: vi.fn(),
  movementFindAll: vi.fn(),
  movementFindById: vi.fn(),
  movementFindByInventoryId: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../src/features/inventory/inventory.repository.js", () => ({
  inventoryRepository: {
    findAll: mocks.inventoryFindAll,
    findById: mocks.inventoryFindById,
    findByProductId: mocks.inventoryFindByProductId,
    findForUpdate: mocks.inventoryFindForUpdate,
    create: mocks.inventoryCreate,
    update: mocks.inventoryUpdate,
  },
}));

vi.mock("../src/features/products/product.repository.js", () => ({
  productRepository: {
    findById: mocks.productFindById,
  },
}));

vi.mock("../src/features/stock-movements/stock-movement.repository.js", () => ({
  stockMovementRepository: {
    create: mocks.movementCreate,
    findAll: mocks.movementFindAll,
    findById: mocks.movementFindById,
    findByInventoryId: mocks.movementFindByInventoryId,
  },
}));

vi.mock("../src/database/prisma.js", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

const activeProduct = {
  id: 12,
  status: "ACTIVE",
};

const inventory = {
  id: 4,
  productId: activeProduct.id,
  quantity: 8,
  minimumStock: 2,
};

describe("Inventory input and stock ledger integrity", () => {
  const inventoryService = new InventoryService();
  const stockMovementService = new StockMovementService();

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.inventoryFindByProductId.mockResolvedValue(null);
    mocks.inventoryFindById.mockResolvedValue(inventory);
    mocks.inventoryFindForUpdate.mockResolvedValue(inventory);
    mocks.inventoryCreate.mockResolvedValue({ ...inventory, quantity: 0 });
    mocks.inventoryUpdate.mockResolvedValue(inventory);
    mocks.productFindById.mockResolvedValue(activeProduct);
    mocks.movementCreate.mockResolvedValue({ id: 30, quantity: 0 });
    mocks.transaction.mockImplementation(async (callback: (tx: object) => unknown) =>
      callback({})
    );
  });

  it("requires inventory creation to omit an initial quantity", () => {
    expect(
      createInventorySchema.safeParse({
        productId: 12,
        minimumStock: 2,
      }).success
    ).toBe(true);

    expect(
      createInventorySchema.safeParse({
        productId: 12,
        quantity: 50,
        minimumStock: 2,
      }).success
    ).toBe(false);
  });

  it("allows only whole-number minimum stock within the Int32 range", () => {
    expect(
      createInventorySchema.safeParse({
        productId: 12,
        minimumStock: MAX_INTEGER,
      }).success
    ).toBe(true);

    expect(
      createInventorySchema.safeParse({
        productId: 12,
        minimumStock: MAX_INTEGER + 1,
      }).success
    ).toBe(false);

    expect(
      updateInventorySchema.safeParse({
        minimumStock: 3,
      }).success
    ).toBe(true);

    expect(
      updateInventorySchema.safeParse({
        minimumStock: MAX_INTEGER,
      }).success
    ).toBe(true);

    expect(
      updateInventorySchema.safeParse({
        minimumStock: MAX_INTEGER + 1,
      }).success
    ).toBe(false);

    expect(
      updateInventorySchema.safeParse({
        minimumStock: 1.5,
      }).success
    ).toBe(false);

    expect(
      updateInventorySchema.safeParse({
        quantity: 20,
        minimumStock: 3,
      }).success
    ).toBe(false);
  });

  it("creates inventory at zero without accepting an opening quantity", async () => {
    await inventoryService.createInventory({
      productId: 12,
      minimumStock: 2,
    });

    expect(mocks.inventoryCreate).toHaveBeenCalledWith({
      productId: 12,
      minimumStock: 2,
    });
  });

  it("rejects fractional minimum stock in the service layer", async () => {
    await expect(
      inventoryService.createInventory({
        productId: 12,
        minimumStock: 1.5,
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.inventoryCreate).not.toHaveBeenCalled();
  });

  it("rejects minimum stock above the Int32 limit in the service layer", async () => {
    await expect(
      inventoryService.createInventory({
        productId: 12,
        minimumStock: MAX_INTEGER + 1,
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.inventoryCreate).not.toHaveBeenCalled();
  });

  it("rejects updated minimum stock above the Int32 limit in the service layer", async () => {
    await expect(
      inventoryService.updateInventory(4, {
        minimumStock: MAX_INTEGER + 1,
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.inventoryUpdate).not.toHaveBeenCalled();
  });

  it("requires IN and OUT quantities to be positive whole numbers", () => {
    const base = {
      inventoryId: 4,
      reason: "PURCHASE" as const,
    };

    expect(
      createStockMovementSchema.safeParse({
        ...base,
        type: "IN",
        quantity: 3,
      }).success
    ).toBe(true);

    expect(
      createStockMovementSchema.safeParse({
        ...base,
        type: "IN",
        quantity: 0,
      }).success
    ).toBe(false);

    expect(
      createStockMovementSchema.safeParse({
        ...base,
        type: "IN",
        quantity: 1.25,
      }).success
    ).toBe(false);
  });

  it("accepts the maximum Int32 movement quantity and rejects values above it", () => {
    expect(
      createStockMovementSchema.safeParse({
        inventoryId: 4,
        type: "IN",
        reason: "PURCHASE",
        quantity: MAX_INTEGER,
      }).success
    ).toBe(true);

    expect(
      createStockMovementSchema.safeParse({
        inventoryId: 4,
        type: "IN",
        reason: "PURCHASE",
        quantity: MAX_INTEGER + 1,
      }).success
    ).toBe(false);
  });

  it("allows an ADJUSTMENT to set the absolute balance to zero", async () => {
    const input = {
      inventoryId: 4,
      type: "ADJUSTMENT" as const,
      reason: "MANUAL_ADJUSTMENT" as const,
      quantity: 0,
      reference: "Physical count",
    };

    expect(createStockMovementSchema.safeParse(input).success).toBe(true);

    await stockMovementService.createMovement(input);

    expect(mocks.movementCreate).toHaveBeenCalledWith(input, {});
    expect(mocks.inventoryUpdate).toHaveBeenCalledWith(
      4,
      { quantity: 0 },
      {}
    );
  });

  it("rejects fractional movement quantities before starting a transaction", async () => {
    await expect(
      stockMovementService.createMovement({
        inventoryId: 4,
        type: "IN",
        reason: "PURCHASE",
        quantity: 1.5,
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects movement quantities above the Int32 limit before starting a transaction", async () => {
    await expect(
      stockMovementService.createMovement({
        inventoryId: 4,
        type: "IN",
        reason: "PURCHASE",
        quantity: MAX_INTEGER + 1,
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.movementCreate).not.toHaveBeenCalled();
    expect(mocks.inventoryUpdate).not.toHaveBeenCalled();
  });

  it("rejects an IN movement that would exceed the Int32 inventory balance", async () => {
    mocks.inventoryFindForUpdate.mockResolvedValue({
      ...inventory,
      quantity: MAX_INTEGER - 2,
    });

    await expect(
      stockMovementService.createMovement({
        inventoryId: 4,
        type: "IN",
        reason: "PURCHASE",
        quantity: 3,
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mocks.movementCreate).not.toHaveBeenCalled();
    expect(mocks.inventoryUpdate).not.toHaveBeenCalled();
  });

  it("does not persist an OUT movement when stock is insufficient", async () => {
    mocks.inventoryFindForUpdate.mockResolvedValue({
      ...inventory,
      quantity: 2,
    });

    await expect(
      stockMovementService.createMovement({
        inventoryId: 4,
        type: "OUT",
        reason: "SALE",
        quantity: 3,
      })
    ).rejects.toMatchObject({
      message: "Insufficient inventory quantity.",
    });

    expect(mocks.movementCreate).not.toHaveBeenCalled();
    expect(mocks.inventoryUpdate).not.toHaveBeenCalled();
  });
});
