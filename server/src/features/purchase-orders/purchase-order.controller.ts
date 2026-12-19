import type { Request, Response, NextFunction } from "express";
import { purchaseOrderService } from "./purchase-order.service.js";

export class PurchaseOrderController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const status = typeof req.query.status === "string" ? req.query.status as "DRAFT" | "ORDERED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED" : undefined;
      const supplierId = req.query.supplierId === undefined ? undefined : Number(req.query.supplierId);
      const data = await purchaseOrderService.getAll({ status, supplierId });
      res.status(200).json({ success: true, data });
    } catch (error) { next(error); }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await purchaseOrderService.getById(Number(req.params.id));
      res.status(200).json({ success: true, data });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await purchaseOrderService.create(req.body);
      res.status(201).json({ success: true, message: "Purchase order created.", data });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await purchaseOrderService.updateDraft(Number(req.params.id), req.body);
      res.status(200).json({ success: true, message: "Purchase order updated.", data });
    } catch (error) { next(error); }
  }

  async confirm(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await purchaseOrderService.confirm(Number(req.params.id));
      res.status(200).json({ success: true, message: "Purchase order confirmed.", data });
    } catch (error) { next(error); }
  }

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await purchaseOrderService.cancel(Number(req.params.id));
      res.status(200).json({ success: true, message: "Purchase order cancelled.", data });
    } catch (error) { next(error); }
  }

  async receive(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await purchaseOrderService.receive(Number(req.params.id), req.body);
      res.status(201).json({ success: true, message: "Stock receipt posted successfully.", data });
    } catch (error) { next(error); }
  }
}
export const purchaseOrderController = new PurchaseOrderController();
