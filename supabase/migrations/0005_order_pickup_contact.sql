-- Data penerima untuk pesanan yang diambil di toko fisik.
-- Diisi dari modal checkout kasir 3D; pesanan lama tetap valid (kolom nullable).

BEGIN;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS recipient_name text,
    ADD COLUMN IF NOT EXISTS recipient_phone text,
    ADD COLUMN IF NOT EXISTS buyer_note text,
    ADD COLUMN IF NOT EXISTS fulfillment text NOT NULL DEFAULT 'pickup';

ALTER TABLE public.orders
    DROP CONSTRAINT IF EXISTS orders_recipient_name_len,
    ADD CONSTRAINT orders_recipient_name_len
        CHECK (recipient_name IS NULL OR char_length(recipient_name) BETWEEN 2 AND 80),
    DROP CONSTRAINT IF EXISTS orders_recipient_phone_format,
    ADD CONSTRAINT orders_recipient_phone_format
        CHECK (recipient_phone IS NULL OR recipient_phone ~ '^628[0-9]{7,12}$'),
    DROP CONSTRAINT IF EXISTS orders_buyer_note_len,
    ADD CONSTRAINT orders_buyer_note_len
        CHECK (buyer_note IS NULL OR char_length(buyer_note) <= 280),
    DROP CONSTRAINT IF EXISTS orders_fulfillment_check,
    ADD CONSTRAINT orders_fulfillment_check
        CHECK (fulfillment IN ('pickup'));

COMMENT ON COLUMN public.orders.recipient_phone IS
'Nomor WhatsApp penerima dalam format 62xxxxxxxxxx.';

COMMIT;
