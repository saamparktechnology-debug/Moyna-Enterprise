-- The lowest price an item may be sold at and the highest price it is meant to sell for (both before GST).
ALTER TABLE "items" ADD COLUMN "min_selling_price" DECIMAL(14,2);
ALTER TABLE "items" ADD COLUMN "max_price" DECIMAL(14,2);
ALTER TABLE "items" ADD CONSTRAINT "chk_items_price_limits"
  CHECK ("min_selling_price" IS NULL OR "max_price" IS NULL OR "min_selling_price" <= "max_price");
