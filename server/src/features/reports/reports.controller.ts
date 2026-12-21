import { Request, Response } from "express";
import { reportsService } from "./reports.service.js";
import { purchaseReportsService } from "./purchase-reports.service.js";

export class ReportsController {
  private reportsService = reportsService;

  async getSalesSummary(req: Request, res: Response) {
    const from =
      typeof req.query.from === "string"
        ? req.query.from
        : undefined;

    const to =
      typeof req.query.to === "string"
        ? req.query.to
        : undefined;

    const summary =
      await this.reportsService.getSalesSummary(from, to);

    return res.status(200).json({
      success: true,
      data: summary,
    });
  }

  async getSalesDetails(req: Request, res: Response) {
  const from =
    typeof req.query.from === "string"
      ? req.query.from
      : undefined;

  const to =
    typeof req.query.to === "string"
      ? req.query.to
      : undefined;

  const details =
    await this.reportsService.getSalesDetails(from, to);

  return res.status(200).json({
    success: true,
    data: details,
  });
}

async getProductSales(req: Request, res: Response) {
  const from =
    typeof req.query.from === "string"
      ? req.query.from
      : undefined;

  const to =
    typeof req.query.to === "string"
      ? req.query.to
      : undefined;

  const productSales =
    await this.reportsService.getProductSales(from, to);

  return res.status(200).json({
    success: true,
    data: productSales,
  });
}

async getCustomerSales(req: Request, res: Response) {
  const from =
    typeof req.query.from === "string"
      ? req.query.from
      : undefined;

  const to =
    typeof req.query.to === "string"
      ? req.query.to
      : undefined;

  const customerSales =
    await this.reportsService.getCustomerSales(from, to);

  return res.status(200).json({
    success: true,
    data: customerSales,
  });
}

async getInventoryReport(req: Request, res: Response) {
  const inventory = await this.reportsService.getInventoryReport();

  return res.status(200).json({
    success: true,
    data: inventory,
  });
}

async getStockMovementReport(req: Request, res: Response) {
  const from =
    typeof req.query.from === "string" ? req.query.from : undefined;

  const to =
    typeof req.query.to === "string" ? req.query.to : undefined;

  const movements =
    await this.reportsService.getStockMovementReport(from, to);

  return res.status(200).json({
    success: true,
    data: movements,
  });
}

async getDeliveryReport(req: Request, res: Response) {
  const from =
    typeof req.query.from === "string" ? req.query.from : undefined;

  const to =
    typeof req.query.to === "string" ? req.query.to : undefined;

  const deliveries =
    await this.reportsService.getDeliveryReport(from, to);

  return res.status(200).json({
    success: true,
    data: deliveries,
  });
}

  async getPurchaseOrderReport(req: Request, res: Response) {
    const data = await purchaseReportsService.getPurchaseOrders({
      from: typeof req.query.from === "string" ? req.query.from : undefined,
      to: typeof req.query.to === "string" ? req.query.to : undefined,
      supplierId: typeof req.query.supplierId === "string" ? req.query.supplierId : undefined,
      productId: typeof req.query.productId === "string" ? req.query.productId : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
    });
    return res.status(200).json({ success: true, data });
  }

  async getStockInReport(req: Request, res: Response) {
    const data = await purchaseReportsService.getStockIn({
      from: typeof req.query.from === "string" ? req.query.from : undefined,
      to: typeof req.query.to === "string" ? req.query.to : undefined,
      supplierId: typeof req.query.supplierId === "string" ? req.query.supplierId : undefined,
      productId: typeof req.query.productId === "string" ? req.query.productId : undefined,
    });
    return res.status(200).json({ success: true, data });
  }

  async getSupplierPurchaseReport(req: Request, res: Response) {
    const data = await purchaseReportsService.getSupplierPurchases({
      from: typeof req.query.from === "string" ? req.query.from : undefined,
      to: typeof req.query.to === "string" ? req.query.to : undefined,
      supplierId: typeof req.query.supplierId === "string" ? req.query.supplierId : undefined,
      productId: typeof req.query.productId === "string" ? req.query.productId : undefined,
    });
    return res.status(200).json({ success: true, data });
  }

}

export const reportsController = new ReportsController();