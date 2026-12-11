BEGIN;

-- Check inventory.quantity before converting it to INTEGER.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "inventory"
    WHERE "quantity" <> TRUNC("quantity")
       OR "quantity" < 0
       OR "quantity" > 2147483647
  ) THEN
    RAISE EXCEPTION
      'Cannot convert inventory.quantity to INTEGER: negative, fractional, or out-of-range values exist. No columns were changed.';
  END IF;

  -- Check inventory.minimumStock.
  IF EXISTS (
    SELECT 1
    FROM "inventory"
    WHERE "minimumStock" <> TRUNC("minimumStock")
       OR "minimumStock" < 0
       OR "minimumStock" > 2147483647
  ) THEN
    RAISE EXCEPTION
      'Cannot convert inventory.minimumStock to INTEGER: negative, fractional, or out-of-range values exist. No columns were changed.';
  END IF;

  -- Check stock_movements.quantity.
  IF EXISTS (
    SELECT 1
    FROM "stock_movements"
    WHERE "quantity" <> TRUNC("quantity")
       OR "quantity" < 0
       OR "quantity" > 2147483647
  ) THEN
    RAISE EXCEPTION
      'Cannot convert stock_movements.quantity to INTEGER: negative, fractional, or out-of-range values exist. No columns were changed.';
  END IF;
END;
$$;

-- All checks passed. Convert the three stock quantity columns.
ALTER TABLE "inventory"
  ALTER COLUMN "quantity" TYPE INTEGER USING "quantity"::INTEGER,
  ALTER COLUMN "minimumStock" TYPE INTEGER USING "minimumStock"::INTEGER;

ALTER TABLE "stock_movements"
  ALTER COLUMN "quantity" TYPE INTEGER USING "quantity"::INTEGER;

COMMIT;
