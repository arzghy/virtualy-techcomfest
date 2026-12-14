-- Batas keras: maksimal 1 toko AKTIF per pengguna, di semua jalur (form manual
-- maupun Virty). Sebelumnya batas ini hanya diperiksa di kode Virty, sehingga
-- request paralel atau form manual bisa membuat lebih dari satu toko.
--
-- Langkah 1: bila ada pengguna yang terlanjur punya beberapa toko aktif,
-- pertahankan yang paling baru (created_at, lalu id) dan nonaktifkan sisanya.
-- Ini soft delete (is_active=false), bukan hapus permanen: produk dan riwayat
-- pesanan tetap utuh, dan toko lama masih bisa dipulihkan lewat restore_store.
--
-- Langkah 2: unique index parsial menutup celah race antar request. Toko yang
-- dinonaktifkan tidak dihitung, jadi pemilik boleh membuat toko baru lagi
-- setelah menghapus tokonya.

BEGIN;

UPDATE public.stores AS s
SET is_active = false
WHERE s.is_active
  AND EXISTS (
    SELECT 1
    FROM public.stores AS newer
    WHERE newer.owner_id = s.owner_id
      AND newer.is_active
      AND (newer.created_at, newer.id) > (s.created_at, s.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS stores_one_active_per_owner
    ON public.stores (owner_id)
    WHERE is_active;

COMMIT;