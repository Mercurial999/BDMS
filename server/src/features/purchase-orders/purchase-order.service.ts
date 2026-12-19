import { randomUUID } from "node:crypto";
import { prisma } from "../../database/prisma.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/index.js";

const MAX_STOCK = 2_147_483_647;

type PurchaseLineInput = {
  productId: number;
  quantity: number;
  unitCost: number;
};

export class PurchaseOrderService {
  private validateId(id: number) {
    if (!Number.isInteger(id) || id <= 0) throw new ValidationError("Invalid purchase order ID.");
  }

  async getAll(filters: { status?: "DRAFT" | "ORDERED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED"; supplierId?: number }) {
    return prisma.purchaseOrder.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
      },
      include: { supplier: true, items: { include: { product: true } }, receipts: { include: { items: true } } },
      orderBy: { orderDate: "desc" },
    });
  }

  async getById(id: number) {
    this.validateId(id);
    const order = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { supplier: true, items: { include: { product: true } }, receipts: { include: { items: { include: { product: true, stockMovement: true } } } } },
    });
    if (!order) throw new NotFoundError("Purchase order not found.");
    return order;
  }

  async create(data: { supplierId: number; expectedDate?: Date; notes?: string; items: PurchaseLineInput[] }) {
    if (!Number.isInteger(data.supplierId) || data.supplierId <= 0) throw new ValidationError("Invalid supplier ID.");
    if (!data.items.length) throw new ValidationError("A purchase order must contain at least one item.");
    if (new Set(data.items.map(x => x.productId)).size !== data.items.length) throw new ValidationError("Duplicate products are not allowed.");
    const supplier = await prisma.supplier.findUnique({ where: { id: data.supplierId } });
    if (!supplier || supplier.status !== "ACTIVE") throw new ValidationError("Select an active supplier.");
    for (const item of data.items) {
      if (!Number.isInteger(item.productId) || item.productId <= 0 || !Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitCost) || item.unitCost < 0) throw new ValidationError("Each item requires a valid product, positive whole quantity, and nonnegative unit cost.");
      const product = await prisma.product.findUnique({ where: { id: item.productId } });
      if (!product || product.status !== "ACTIVE") throw new ValidationError(`Product ${item.productId} is unavailable.`);
    }
    return prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-${randomUUID().slice(0, 8).toUpperCase()}`,
        supplierId: data.supplierId,
        expectedDate: data.expectedDate,
        notes: data.notes,
        items: { create: data.items.map(item => ({ productId: item.productId, quantity: item.quantity, unitCost: item.unitCost })) },
      },
      include: { supplier: true, items: { include: { product: true } } },
    });
  }

  async updateDraft(id: number, data: { supplierId?: number; expectedDate?: Date | null; notes?: string | null; items?: PurchaseLineInput[] }) {
    this.validateId(id);
    const current = await this.getById(id);
    if (current.status !== "DRAFT") throw new ConflictError("Only draft purchase orders can be edited.");
    const supplierId = data.supplierId ?? current.supplierId;
    if (data.supplierId !== undefined) {
      const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
      if (!supplier || supplier.status !== "ACTIVE") throw new ValidationError("Select an active supplier.");
    }
    if (data.items) {
      if (!data.items.length || new Set(data.items.map(x => x.productId)).size !== data.items.length) throw new ValidationError("A purchase order needs unique product lines.");
      for (const item of data.items) {
        if (!Number.isInteger(item.productId) || !Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitCost) || item.unitCost < 0) throw new ValidationError("Invalid purchase order item.");
        const product = await prisma.product.findUnique({ where: { id: item.productId } });
        if (!product || product.status !== "ACTIVE") throw new ValidationError(`Product ${item.productId} is unavailable.`);
      }
    }
    return prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<Array<{ status: string }>>`SELECT status FROM "purchase_orders" WHERE id = ${id} FOR UPDATE`;
      if (!locked.length) throw new NotFoundError("Purchase order not found.");
      if (locked[0].status !== "DRAFT") throw new ConflictError("Only draft purchase orders can be edited.");
      if (data.items) {
        await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      }
      return tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId,
          ...(data.expectedDate !== undefined ? { expectedDate: data.expectedDate } : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          ...(data.items ? { items: { create: data.items.map(item => ({ productId: item.productId, quantity: item.quantity, unitCost: item.unitCost })) } } : {}),
        },
        include: { supplier: true, items: { include: { product: true } } },
      });
    });
  }

  async confirm(id: number) {
    this.validateId(id);
    return prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<Array<{ status: string }>>`SELECT status FROM "purchase_orders" WHERE id = ${id} FOR UPDATE`;
      if (!rows.length) throw new NotFoundError("Purchase order not found.");
      if (rows[0].status !== "DRAFT") throw new ConflictError("Only draft purchase orders can be confirmed.");
      const count = await tx.purchaseOrderItem.count({ where: { purchaseOrderId: id } });
      if (!count) throw new ValidationError("Cannot confirm an empty purchase order.");
      return tx.purchaseOrder.update({ where: { id }, data: { status: "ORDERED" }, include: { supplier: true, items: { include: { product: true } } } });
    });
  }

  async cancel(id: number) {
    this.validateId(id);
    return prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<Array<{ status: string }>>`SELECT status FROM "purchase_orders" WHERE id = ${id} FOR UPDATE`;
      if (!rows.length) throw new NotFoundError("Purchase order not found.");
      if (!["DRAFT", "ORDERED", "PARTIALLY_RECEIVED"].includes(rows[0].status)) throw new ConflictError("This purchase order cannot be cancelled.");
      return tx.purchaseOrder.update({ where: { id }, data: { status: "CANCELLED" }, include: { supplier: true, items: true } });
    });
  }

  async receive(id: number, data: { receivedAt?: Date; reference?: string; notes?: string; items: { purchaseOrderItemId: number; quantity: number }[] }) {
    this.validateId(id);
    if (!data.items.length || new Set(data.items.map(x => x.purchaseOrderItemId)).size !== data.items.length) throw new ValidationError("Provide unique receipt lines.");
    for (const item of data.items) if (!Number.isInteger(item.purchaseOrderItemId) || item.purchaseOrderItemId <= 0 || !Number.isInteger(item.quantity) || item.quantity <= 0) throw new ValidationError("Receipt quantities must be positive whole numbers.");
    return prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<Array<{ status: string }>>`SELECT status FROM "purchase_orders" WHERE id = ${id} FOR UPDATE`;
      if (!locked.length) throw new NotFoundError("Purchase order not found.");
      if (!["ORDERED", "PARTIALLY_RECEIVED"].includes(locked[0].status)) throw new ConflictError("Only ordered purchase orders can receive stock.");
      const order = await tx.purchaseOrder.findUnique({ where: { id }, include: { items: true } });
      if (!order) throw new NotFoundError("Purchase order not found.");
      const receipt = await tx.purchaseReceipt.create({
        data: { receiptNumber: `GR-${randomUUID().slice(0, 8).toUpperCase()}`, purchaseOrderId: id, receivedAt: data.receivedAt, reference: data.reference, notes: data.notes },
      });
      for (const line of data.items) {
        const orderItem = order.items.find(item => item.id === line.purchaseOrderItemId);
        if (!orderItem) throw new ValidationError("Receipt item does not belong to this purchase order.");
        const remaining = orderItem.quantity - orderItem.receivedQuantity;
        if (line.quantity > remaining) throw new ValidationError(`Received quantity exceeds the remaining quantity for product ${orderItem.productId}.`);
        const inventory = await tx.$queryRaw<Array<{ id: number; quantity: number }>>`SELECT id, quantity FROM "inventory" WHERE "productId" = ${orderItem.productId} FOR UPDATE`;
        if (!inventory.length) throw new NotFoundError(`Inventory record not found for product ${orderItem.productId}. Create its inventory record before receiving stock.`);
        const nextQuantity = inventory[0].quantity + line.quantity;
        if (nextQuantity > MAX_STOCK) throw new ValidationError("The resulting inventory quantity exceeds the supported maximum.");
        await tx.inventory.update({ where: { id: inventory[0].id }, data: { quantity: nextQuantity } });
        const movement = await tx.stockMovement.create({ data: { inventoryId: inventory[0].id, type: "IN", reason: "PURCHASE", quantity: line.quantity, reference: `Receipt ${receipt.receiptNumber}`, notes: data.notes } });
        await tx.purchaseReceiptItem.create({ data: { purchaseReceiptId: receipt.id, purchaseOrderItemId: orderItem.id, productId: orderItem.productId, quantity: line.quantity, unitCost: orderItem.unitCost, stockMovementId: movement.id } });
        await tx.purchaseOrderItem.update({ where: { id: orderItem.id }, data: { receivedQuantity: { increment: line.quantity } } });
        orderItem.receivedQuantity += line.quantity;
      }
      const fullyReceived = order.items.every(item => item.receivedQuantity === item.quantity);
      const hasReceived = order.items.some(item => item.receivedQuantity > 0);
      await tx.purchaseOrder.update({ where: { id }, data: { status: fullyReceived ? "RECEIVED" : hasReceived ? "PARTIALLY_RECEIVED" : "ORDERED" } });
      return tx.purchaseReceipt.findUnique({ where: { id: receipt.id }, include: { items: { include: { product: true, stockMovement: true } }, purchaseOrder: true } });
    });
  }
}
export const purchaseOrderService = new PurchaseOrderService();
