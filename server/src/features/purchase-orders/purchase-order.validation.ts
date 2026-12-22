import { z } from "zod";

const itemSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().positive(),
  unitCost: z.number().finite().nonnegative(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.number().int().positive(),
  expectedDate: z.coerce.date().optional(),
  notes: z.string().trim().optional(),
  items: z.array(itemSchema).min(1),
});

export const updatePurchaseOrderSchema = z.object({
  supplierId: z.number().int().positive().optional(),
  expectedDate: z.union([z.null(), z.coerce.date()]).optional(),
  notes: z.string().trim().nullable().optional(),
  items: z.array(itemSchema).min(1).optional(),
}).refine(value => Object.keys(value).length > 0, { message: "Provide at least one field to update." });

export const purchaseOrderQuerySchema = z.object({
  status: z.enum(["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"]).optional(),
  supplierId: z.coerce.number().int().positive().optional(),
});

export const receivePurchaseOrderSchema = z.object({
  receivedAt: z.coerce.date().optional(),
  reference: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  items: z.array(z.object({
    purchaseOrderItemId: z.number().int().positive(),
    quantity: z.number().int().positive(),
  })).min(1),
});
