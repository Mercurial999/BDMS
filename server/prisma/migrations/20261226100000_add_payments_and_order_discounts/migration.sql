BEGIN;

-- Order-level discounts are manually entered percentages capped at 50%.
ALTER TABLE "orders"
  ADD COLUMN "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD CONSTRAINT "orders_discount_percent_check"
    CHECK ("discountPercent" >= 0 AND "discountPercent" <= 50);

-- Store the final delivery amount as a snapshot so later order edits cannot
-- change the amount against which payments are balanced.
ALTER TABLE "deliveries"
  ADD COLUMN "grossSubtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "totalAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD CONSTRAINT "deliveries_gross_subtotal_check" CHECK ("grossSubtotal" >= 0),
  ADD CONSTRAINT "deliveries_discount_percent_check"
    CHECK ("discountPercent" >= 0 AND "discountPercent" <= 50),
  ADD CONSTRAINT "deliveries_discount_amount_check"
    CHECK ("discountAmount" >= 0 AND "discountAmount" <= "grossSubtotal"),
  ADD CONSTRAINT "deliveries_total_amount_check"
    CHECK ("totalAmount" >= 0 AND "totalAmount" = "grossSubtotal" - "discountAmount");

-- Preserve the current value of existing delivery records.
UPDATE "deliveries" AS d
SET
  "grossSubtotal" = totals.amount,
  "totalAmount" = totals.amount
FROM (
  SELECT "deliveryId", COALESCE(SUM("subtotal"), 0)::DECIMAL(12,2) AS amount
  FROM "delivery_items"
  GROUP BY "deliveryId"
) AS totals
WHERE d."id" = totals."deliveryId";

CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CHEQUE');

CREATE TABLE "payments" (
  "id" SERIAL NOT NULL,
  "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "method" "PaymentMethod" NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "chequeNumber" TEXT,
  "chequeDate" TIMESTAMP(3),
  "referenceNumber" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payments_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "payments_cheque_details_check" CHECK (
    ("method" = 'CASH' AND "chequeNumber" IS NULL AND "chequeDate" IS NULL)
    OR
    ("method" = 'CHEQUE' AND "chequeNumber" IS NOT NULL
      AND length(btrim("chequeNumber")) > 0 AND "chequeDate" IS NOT NULL)
  )
);

CREATE TABLE "payment_allocations" (
  "id" SERIAL NOT NULL,
  "paymentId" INTEGER NOT NULL,
  "deliveryId" INTEGER NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_allocations_amount_check" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "payments_chequeNumber_paymentDate_idx"
  ON "payments"("chequeNumber", "paymentDate")
  WHERE "method" = 'CHEQUE';
CREATE INDEX "payments_paymentDate_idx" ON "payments"("paymentDate");
CREATE INDEX "payments_method_idx" ON "payments"("method");
CREATE INDEX "payments_chequeNumber_idx" ON "payments"("chequeNumber");

CREATE UNIQUE INDEX "payment_allocations_paymentId_deliveryId_key"
  ON "payment_allocations"("paymentId", "deliveryId");
CREATE INDEX "payment_allocations_deliveryId_idx"
  ON "payment_allocations"("deliveryId");

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "payments"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_deliveryId_fkey"
  FOREIGN KEY ("deliveryId") REFERENCES "deliveries"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
