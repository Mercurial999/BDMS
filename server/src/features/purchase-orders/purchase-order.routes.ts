import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorize } from "../../middleware/permission.middleware.js";
import { validate } from "../../middleware/validation.middleware.js";
import { validateQuery } from "../../middleware/validate-query.middleware.js";
import { purchaseOrderController } from "./purchase-order.controller.js";
import {
  createPurchaseOrderSchema,
  updatePurchaseOrderSchema,
  purchaseOrderQuerySchema,
  receivePurchaseOrderSchema,
} from "./purchase-order.validation.js";

const router = Router();

router.get("/", authenticate, authorize("purchase-orders.read"), validateQuery(purchaseOrderQuerySchema), purchaseOrderController.getAll.bind(purchaseOrderController));
router.get("/:id", authenticate, authorize("purchase-orders.read"), purchaseOrderController.getById.bind(purchaseOrderController));
router.post("/", authenticate, authorize("purchase-orders.create"), validate(createPurchaseOrderSchema), purchaseOrderController.create.bind(purchaseOrderController));
router.put("/:id", authenticate, authorize("purchase-orders.update"), validate(updatePurchaseOrderSchema), purchaseOrderController.update.bind(purchaseOrderController));
router.patch("/:id/confirm", authenticate, authorize("purchase-orders.update"), purchaseOrderController.confirm.bind(purchaseOrderController));
router.patch("/:id/cancel", authenticate, authorize("purchase-orders.update"), purchaseOrderController.cancel.bind(purchaseOrderController));
router.post("/:id/receipts", authenticate, authorize("purchase-orders.receive"), validate(receivePurchaseOrderSchema), purchaseOrderController.receive.bind(purchaseOrderController));

export default router;
