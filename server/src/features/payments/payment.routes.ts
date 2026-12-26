import { Router } from "express";
import { paymentController } from "./payment.controller.js";
import { validate } from "../../middleware/validation.middleware.js";
import { createPaymentSchema } from "./payment.validation.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorize, authorizeAny } from "../../middleware/permission.middleware.js";

const router = Router();

router.get("/", authenticate, authorize("payments.read"), paymentController.getPayments.bind(paymentController));
router.get("/delivery-balances", authenticate, authorizeAny("payments.read", "payments.create"), paymentController.getDeliveryBalances.bind(paymentController));
router.post("/", authenticate, authorize("payments.create"), validate(createPaymentSchema), paymentController.createPayment.bind(paymentController));

export default router;