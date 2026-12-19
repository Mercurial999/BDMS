-- Purchase order and stock-in tracking.
CREATE TYPE "PurchaseOrderStatus" AS ENUM (
  'DRAFT',
  'ORDERED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED'
);

CREATE TABLE "purchase_orders" (
  "id" SERIAL NOT NULL,
  "poNumber" TEXT NOT NULL,
  "supplierId" INTEGER NOT NULL,
  "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expectedDate" TIMESTAMP(3),
  "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "purchase_order_items" (
  "id" SERIAL NOT NULL,
  "purchaseOrderId" INTEGER NOT NULL,
  "productId" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL,
  "receivedQuantity" INTEGER NOT NULL DEFAULT 0,
  "unitCost" DECIMAL(12,2) NOT NULL,
  CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_order_items_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "purchase_order_items_received_check" CHECK ("receivedQuantity" >= 0 AND "receivedQuantity" <= "quantity"),
  CONSTRAINT "purchase_order_items_unit_cost_check" CHECK ("unitCost" >= 0)
);

CREATE TABLE "purchase_receipts" (
  "id" SERIAL NOT NULL,
  "receiptNumber" TEXT NOT NULL,
  "purchaseOrderId" INTEGER NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reference" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "purchase_receipts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "purchase_receipt_items" (
  "id" SERIAL NOT NULL,
  "purchaseReceiptId" INTEGER NOT NULL,
  "purchaseOrderItemId" INTEGER NOT NULL,
  "productId" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitCost" DECIMAL(12,2) NOT NULL,
  "stockMovementId" INTEGER NOT NULL,
  CONSTRAINT "purchase_receipt_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_receipt_items_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "purchase_receipt_items_unit_cost_check" CHECK ("unitCost" >= 0)
);

CREATE UNIQUE INDEX "purchase_orders_poNumber_key" ON "purchase_orders"("poNumber");
CREATE INDEX "purchase_orders_supplierId_idx" ON "purchase_orders"("supplierId");
CREATE INDEX "purchase_orders_status_idx" ON "purchase_orders"("status");
CREATE INDEX "purchase_orders_orderDate_idx" ON "purchase_orders"("orderDate");

CREATE UNIQUE INDEX "purchase_order_items_purchaseOrderId_productId_key" ON "purchase_order_items"("purchaseOrderId", "productId");
CREATE INDEX "purchase_order_items_productId_idx" ON "purchase_order_items"("productId");

CREATE UNIQUE INDEX "purchase_receipts_receiptNumber_key" ON "purchase_receipts"("receiptNumber");
CREATE INDEX "purchase_receipts_purchaseOrderId_idx" ON "purchase_receipts"("purchaseOrderId");
CREATE INDEX "purchase_receipts_receivedAt_idx" ON "purchase_receipts"("receivedAt");

CREATE UNIQUE INDEX "purchase_receipt_items_stockMovementId_key" ON "purchase_receipt_items"("stockMovementId");
CREATE INDEX "purchase_receipt_items_purchaseOrderItemId_idx" ON "purchase_receipt_items"("purchaseOrderItemId");
CREATE INDEX "purchase_receipt_items_productId_idx" ON "purchase_receipt_items"("productId");

ALTER TABLE "purchase_orders"
  ADD CONSTRAINT "purchase_orders_supplierId_fkey"
  FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_order_items"
  ADD CONSTRAINT "purchase_order_items_purchaseOrderId_fkey"
  FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "purchase_order_items"
  ADD CONSTRAINT "purchase_order_items_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_receipts"
  ADD CONSTRAINT "purchase_receipts_purchaseOrderId_fkey"
  FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_receipt_items"
  ADD CONSTRAINT "purchase_receipt_items_purchaseReceiptId_fkey"
  FOREIGN KEY ("purchaseReceiptId") REFERENCES "purchase_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "purchase_receipt_items"
  ADD CONSTRAINT "purchase_receipt_items_purchaseOrderItemId_fkey"
  FOREIGN KEY ("purchaseOrderItemId") REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_receipt_items"
  ADD CONSTRAINT "purchase_receipt_items_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_receipt_items"
  ADD CONSTRAINT "purchase_receipt_items_stockMovementId_fkey"
  FOREIGN KEY ("stockMovementId") REFERENCES "stock_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
