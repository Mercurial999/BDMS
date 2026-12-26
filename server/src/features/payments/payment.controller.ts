import { Request, Response } from "express";
import { paymentService } from "./payment.service.js";

export class PaymentController {
  async getPayments(_req: Request, res: Response) {
    const data = await paymentService.getPayments();
    return res.status(200).json({ success: true, data });
  }

  async getDeliveryBalances(_req: Request, res: Response) {
    const data = await paymentService.getDeliveryBalances();
    return res.status(200).json({ success: true, data });
  }

  async createPayment(req: Request, res: Response) {
    const data = await paymentService.createPayment(req.body);
    return res.status(201).json({ success: true, data });
  }
}

export const paymentController = new PaymentController();