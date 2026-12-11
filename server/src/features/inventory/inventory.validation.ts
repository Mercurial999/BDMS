import { z } from "zod";

export const createInventorySchema = z
  .object({
    productId: z.number().int().positive("Product ID must be a positive number."),
    minimumStock: z
      .number()
      .int()
      .nonnegative("Minimum stock must be a nonnegative whole number.")
      .max(2_147_483_647, "Minimum stock cannot exceed 2,147,483,647."),
  })
  .strict();

export const updateInventorySchema = z
  .object({
    minimumStock: z
      .number()
      .int()
      .nonnegative("Minimum stock must be a nonnegative whole number.")
      .max(2_147_483_647, "Minimum stock cannot exceed 2,147,483,647."),
  })
  .strict();
