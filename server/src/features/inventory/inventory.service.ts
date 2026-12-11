import { inventoryRepository } from "./inventory.repository.js";
import { productRepository } from "../products/product.repository.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/index.js";

export class InventoryService {
  async getAllInventory() {
    const inventory = await inventoryRepository.findAll();

    return inventory.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      quantity: item.quantity,
      minimumStock: item.minimumStock,
      stockStatus: this.getStockStatus(
        Number(item.quantity),
        Number(item.minimumStock)
      ),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));
  }

  async getInventoryById(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid inventory ID.");
    }

    const inventory = await inventoryRepository.findById(id);

    if (!inventory) {
      throw new NotFoundError("Inventory not found.");
    }

    return {
      id: inventory.id,
      productId: inventory.productId,
      productName: inventory.product.name,
      quantity: inventory.quantity,
      minimumStock: inventory.minimumStock,
      stockStatus: this.getStockStatus(
        Number(inventory.quantity),
        Number(inventory.minimumStock)
      ),
      createdAt: inventory.createdAt,
      updatedAt: inventory.updatedAt,
    };
  }

  async createInventory(data: {
    productId: number;
    minimumStock: number;
  }) {
    if (!Number.isInteger(data.productId) || data.productId <= 0) {
      throw new ValidationError("Product ID must be a positive integer.");
    }

    if (
      !Number.isInteger(data.minimumStock) ||
      data.minimumStock < 0 ||
      data.minimumStock > 2_147_483_647
    ) {
      throw new ValidationError(
        "Minimum stock must be a whole number between 0 and 2,147,483,647."
      );
    }

    const product = await productRepository.findById(data.productId);

    if (!product) {
      throw new NotFoundError("Product not found.");
    }

    if (product.status !== "ACTIVE") {
      throw new ConflictError(
        "Cannot create inventory for an inactive product."
      );
    }

    const existingInventory =
      await inventoryRepository.findByProductId(data.productId);

    if (existingInventory) {
      throw new ConflictError(
        "Inventory already exists for this product."
      );
    }

    // New inventory always starts at zero. Stock enters through an IN movement.
    return inventoryRepository.create(data);
  }

  async updateInventory(
    id: number,
    data: {
      minimumStock: number;
    }
  ) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid inventory ID.");
    }

    if (
      !Number.isInteger(data.minimumStock) ||
      data.minimumStock < 0 ||
      data.minimumStock > 2_147_483_647
    ) {
      throw new ValidationError(
        "Minimum stock must be a whole number between 0 and 2,147,483,647."
      );
    }

    const inventory = await inventoryRepository.findById(id);

    if (!inventory) {
      throw new NotFoundError("Inventory not found.");
    }

    // Quantity is intentionally not accepted here; use a stock movement.
    return inventoryRepository.update(id, {
      minimumStock: data.minimumStock,
    });
  }

  private getStockStatus(
    quantity: number,
    minimumStock: number
  ): "NORMAL" | "LOW_STOCK" | "OUT_OF_STOCK" {
    if (quantity === 0) {
      return "OUT_OF_STOCK";
    }

    if (quantity <= minimumStock) {
      return "LOW_STOCK";
    }

    return "NORMAL";
  }
}

export const inventoryService = new InventoryService();
