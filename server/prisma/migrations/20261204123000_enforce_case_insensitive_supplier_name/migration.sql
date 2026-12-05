-- Prisma 7.9 does not represent PostgreSQL expression indexes in the Prisma schema.
-- Keep this custom SQL index in a dedicated migration and retain the schema's
-- ordinary unique constraint for exact-name uniqueness.

DO $$
DECLARE
  duplicate_summary TEXT;
BEGIN
  SELECT string_agg(
    format('%s [supplier IDs: %s]', duplicate_name, supplier_ids),
    '; '
  )
  INTO duplicate_summary
  FROM (
    SELECT
      LOWER("name") AS duplicate_name,
      string_agg("id"::TEXT, ', ' ORDER BY "id") AS supplier_ids
    FROM "suppliers"
    GROUP BY LOWER("name")
    HAVING COUNT(*) > 1
  ) AS duplicates;

  IF duplicate_summary IS NOT NULL THEN
    RAISE EXCEPTION
      'Cannot enforce case-insensitive supplier name uniqueness; resolve these existing duplicates first: %',
      duplicate_summary;
  END IF;
END $$;

CREATE UNIQUE INDEX "suppliers_name_lower_key"
ON "suppliers" (LOWER("name"));
