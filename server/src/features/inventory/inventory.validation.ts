import { z } from "zod";

export const createInventorySchema = z
  .object({
    productId: z.number().int().positive("Product ID must be a positive number."),
    minimumStock: z
      .number()
      .int()
      .nonnegative("Minimum stock must be a nonnegative whole number."),
  })
  .strict();

export const updateInventorySchema = z
  .object({
    minimumStock: z
      .number()
      .int()
      .nonnegative("Minimum stock must be a nonnegative whole number."),
  })
  .strict();
