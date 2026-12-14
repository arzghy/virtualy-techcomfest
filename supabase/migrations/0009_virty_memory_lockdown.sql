-- Pengerasan memori Virty (audit #10):
-- 1. Klien tidak boleh lagi menyisipkan giliran sendiri ke virty_messages.
--    Sebelumnya policy INSERT mengizinkan pengguna menulis baris "assistant"
--    palsu ke riwayatnya sendiri (membingungkan model). Tulis hanya lewat
--    backend (koneksi tepercaya, pemilik tabel mem-bypass RLS).
-- 2. Pengguna boleh menghapus riwayatnya sendiri (tombol "Hapus riwayat").

BEGIN;

DROP POLICY IF EXISTS virty_messages_insert_own ON public.virty_messages;

DROP POLICY IF EXISTS virty_messages_delete_own ON public.virty_messages;
CREATE POLICY virty_messages_delete_own ON public.virty_messages
FOR DELETE TO authenticated USING (user_id = auth.uid());

COMMIT;