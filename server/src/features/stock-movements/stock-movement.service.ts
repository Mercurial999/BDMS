import { stockMovementRepository } from "./stock-movement.repository.js";
import { inventoryRepository } from "../inventory/inventory.repository.js";
import { productRepository } from "../products/product.repository.js";
import {
  ValidationError,
  NotFoundError,
} from "../../shared/errors/index.js";
import { prisma } from "../../database/prisma.js";

const MAX_INTEGER = 2_147_483_647;

type StockMovementType =
  | "IN"
  | "OUT"
  | "ADJUSTMENT";

type StockMovementReason =
  | "PURCHASE"
  | "SALE"
  | "DAMAGE"
  | "RETURN"
  | "MANUAL_ADJUSTMENT";

export class StockMovementService {
  async createMovement(data: {
    inventoryId: number;
    type: StockMovementType;
    reason: StockMovementReason;
    quantity: number;
    reference?: string;
    notes?: string;
  }) {
    if (!Number.isInteger(data.quantity)) {
      throw new ValidationError(
        "Movement quantity must be a whole number."
      );
    }

    if (data.quantity > MAX_INTEGER) {
      throw new ValidationError(
        "Movement quantity cannot exceed 2,147,483,647."
      );
    }

    if (data.type === "ADJUSTMENT") {
      if (data.quantity < 0) {
        throw new ValidationError(
          "Adjustment quantity cannot be negative."
        );
      }

      if (!data.reference?.trim() && !data.notes?.trim()) {
        throw new ValidationError(
          "Adjustment requires a reference or notes."
        );
      }
    } else if (data.quantity <= 0) {
      throw new ValidationError(
        "IN and OUT movement quantities must be greater than zero."
      );
    }

    const movement = await prisma.$transaction(
      async (tx) => {
        const inventory =
          await inventoryRepository.findForUpdate(
            data.inventoryId,
            tx
          );

        if (!inventory) {
          throw new NotFoundError("Inventory not found.");
        }

        const product = await productRepository.findById(
          inventory.productId
        );

        if (!product) {
          throw new NotFoundError("Product not found.");
        }

        if (product.status === "INACTIVE") {
          throw new ValidationError(
            "Cannot create stock movement for an inactive product."
          );
        }

        const currentQuantity = Number(inventory.quantity);

        let newQuantity: number;

        if (data.type === "IN") {
          newQuantity = currentQuantity + data.quantity;
        } else if (data.type === "OUT") {
          newQuantity = currentQuantity - data.quantity;

          if (newQuantity < 0) {
            throw new ValidationError(
              "Insufficient inventory quantity."
            );
          }
        } else {
          // ADJUSTMENT quantity is the absolute newly counted balance.
          newQuantity = data.quantity;
        }

        if (newQuantity > MAX_INTEGER) {
          throw new ValidationError(
            "Resulting inventory quantity cannot exceed 2,147,483,647."
          );
        }

        const movement = await stockMovementRepository.create(
          data,
          tx
        );

        await inventoryRepository.update(
          data.inventoryId,
          {
            quantity: newQuantity,
          },
          tx
        );

        return movement;
      }
    );

    return movement;
  }

  async getMovements() {
    return stockMovementRepository.findAll();
  }

  async getMovementById(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError("Invalid stock movement ID.");
    }

    const movement = await stockMovementRepository.findById(id);

    if (!movement) {
      throw new NotFoundError("Stock movement not found.");
    }

    return movement;
  }

  async getMovementsByInventoryId(inventoryId: number) {
    if (!Number.isInteger(inventoryId) || inventoryId <= 0) {
      throw new ValidationError("Invalid inventory ID.");
    }

    const inventory = await inventoryRepository.findById(inventoryId);

    if (!inventory) {
      throw new NotFoundError("Inventory not found.");
    }

    return stockMovementRepository.findByInventoryId(inventoryId);
  }
}

export const stockMovementService = new StockMovementService();
