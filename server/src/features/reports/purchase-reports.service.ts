import { prisma } from "../../database/prisma.js";
import { ValidationError } from "../../shared/errors/index.js";

type PurchaseFilters = { from?: string; to?: string; supplierId?: string; productId?: string; status?: string };
const statuses = ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"] as const;

function parseFilters(filters: PurchaseFilters) {
  const from = filters.from ? new Date(filters.from + "T00:00:00.000") : undefined;
  const to = filters.to ? new Date(filters.to + "T23:59:59.999") : undefined;
  if (from && Number.isNaN(from.getTime())) throw new ValidationError("Invalid 'from' date.");
  if (to && Number.isNaN(to.getTime())) throw new ValidationError("Invalid 'to' date.");
  if (from && to && from > to) throw new ValidationError("'from' date cannot be later than 'to' date.");
  const supplierId = filters.supplierId ? Number(filters.supplierId) : undefined;
  const productId = filters.productId ? Number(filters.productId) : undefined;
  if (supplierId !== undefined && (!Number.isInteger(supplierId) || supplierId <= 0)) throw new ValidationError("Invalid supplier filter.");
  if (productId !== undefined && (!Number.isInteger(productId) || productId <= 0)) throw new ValidationError("Invalid product filter.");
  if (filters.status && !statuses.includes(filters.status as typeof statuses[number])) throw new ValidationError("Invalid purchase order status filter.");
  return { from, to, supplierId, productId, status: filters.status as typeof statuses[number] | undefined };
}

export class PurchaseReportsService {
  async getPurchaseOrders(filters: PurchaseFilters) {
    const parsed = parseFilters(filters);
    const orders = await prisma.purchaseOrder.findMany({
      where: {
        ...(parsed.from || parsed.to ? { orderDate: { ...(parsed.from ? { gte: parsed.from } : {}), ...(parsed.to ? { lte: parsed.to } : {}) } } : {}),
        ...(parsed.supplierId ? { supplierId: parsed.supplierId } : {}),
        ...(parsed.status ? { status: parsed.status } : {}),
        ...(parsed.productId ? { items: { some: { productId: parsed.productId } } } : {}),
      },
      include: { supplier: true, items: { include: { product: true } } },
      orderBy: { orderDate: "desc" },
    });
    return orders.map((order) => ({
      id: order.id, poNumber: order.poNumber, supplier: order.supplier.name,
      supplierId: order.supplierId, orderDate: order.orderDate, expectedDate: order.expectedDate,
      status: order.status,
      itemCount: order.items.length,
      totalQuantity: order.items.reduce((sum, item) => sum + item.quantity, 0),
      receivedQuantity: order.items.reduce((sum, item) => sum + item.receivedQuantity, 0),
      totalCost: order.items.reduce((sum, item) => sum + Number(item.unitCost) * item.quantity, 0),
    }));
  }

  async getStockIn(filters: PurchaseFilters) {
    const parsed = parseFilters(filters);
    const items = await prisma.purchaseReceiptItem.findMany({
      where: {
        ...(parsed.productId ? { productId: parsed.productId } : {}),
        purchaseReceipt: {
          ...(parsed.from || parsed.to ? { receivedAt: { ...(parsed.from ? { gte: parsed.from } : {}), ...(parsed.to ? { lte: parsed.to } : {}) } } : {}),
          ...(parsed.supplierId ? { purchaseOrder: { supplierId: parsed.supplierId } } : {}),
        },
      },
      include: { product: true, purchaseReceipt: { include: { purchaseOrder: { include: { supplier: true } } } } },
      orderBy: { purchaseReceipt: { receivedAt: "desc" } },
    });
    return items.map((item) => ({
      id: item.id, receivedAt: item.purchaseReceipt.receivedAt,
      receiptNumber: item.purchaseReceipt.receiptNumber,
      purchaseOrderNumber: item.purchaseReceipt.purchaseOrder.poNumber,
      supplier: item.purchaseReceipt.purchaseOrder.supplier.name,
      supplierId: item.purchaseReceipt.purchaseOrder.supplierId,
      product: item.product.name, productId: item.productId, unit: item.product.unit,
      quantity: item.quantity, unitCost: Number(item.unitCost),
      totalCost: item.quantity * Number(item.unitCost),
      reference: item.purchaseReceipt.reference,
    }));
  }

  async getSupplierPurchases(filters: PurchaseFilters) {
    const rows = await this.getStockIn(filters);
    const grouped = new Map<string, {
      supplier: string; supplierId: number; product: string; productId: number; unit: string;
      receiptCount: Set<string>; totalQuantityReceived: number; totalPurchaseCost: number; lastReceivedAt: Date;
    }>();
    for (const row of rows) {
      const key = row.supplierId + ":" + row.productId;
      const current = grouped.get(key) ?? {
        supplier: row.supplier, supplierId: row.supplierId, product: row.product,
        productId: row.productId, unit: row.unit, receiptCount: new Set<string>(),
        totalQuantityReceived: 0, totalPurchaseCost: 0, lastReceivedAt: row.receivedAt,
      };
      current.receiptCount.add(row.receiptNumber);
      current.totalQuantityReceived += row.quantity;
      current.totalPurchaseCost += row.totalCost;
      if (row.receivedAt > current.lastReceivedAt) current.lastReceivedAt = row.receivedAt;
      grouped.set(key, current);
    }
    return Array.from(grouped.values()).map((row) => ({
      supplier: row.supplier, supplierId: row.supplierId, product: row.product,
      productId: row.productId, unit: row.unit, receiptCount: row.receiptCount.size,
      totalQuantityReceived: row.totalQuantityReceived, totalPurchaseCost: row.totalPurchaseCost,
      lastReceivedAt: row.lastReceivedAt,
    })).sort((a, b) => b.totalPurchaseCost - a.totalPurchaseCost);
  }
}}

export const purchaseReportsService = new PurchaseReportsService();
