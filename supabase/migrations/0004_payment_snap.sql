-- Kolom Midtrans Snap untuk melanjutkan pembayaran pesanan yang masih pending.
-- Tabel orders, order_items, order_vouchers, dan payment_webhook_logs sudah dibuat di 0001.

BEGIN;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS snap_token text,
    ADD COLUMN IF NOT EXISTS snap_redirect_url text;

COMMENT ON COLUMN public.orders.snap_token IS
'Token Midtrans Snap; hanya dikirim ke pembeli pemilik pesanan untuk melanjutkan bayar.';

CREATE INDEX IF NOT EXISTS order_vouchers_code_idx ON public.order_vouchers (code);

COMMIT;
