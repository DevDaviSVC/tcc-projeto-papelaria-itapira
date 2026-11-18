-- Existing public.products: preserve IDs, names, prices, image URLs and timestamps.
-- Run once before deploying the product API. Safe to re-run.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS category varchar(100);
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.products'::regclass AND conname = 'products_price_range_check') THEN
        -- NOT VALID preserves any pre-existing invalid records for manual review.
        ALTER TABLE public.products ADD CONSTRAINT products_price_range_check
            CHECK (price >= 0 AND price <= 99999999.99) NOT VALID;
    END IF;
END $$;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
-- Access is through Express/pg, never the anonymous Supabase Data API.
REVOKE ALL ON TABLE public.products FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.products_id_seq FROM PUBLIC, anon, authenticated;
COMMIT;
