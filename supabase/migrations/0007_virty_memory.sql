-- Memori percakapan Virty lintas sesi/perangkat. Backend menulis dan membaca
-- lewat koneksi tepercaya; riwayat sebelumnya hanya hidup di sessionStorage satu tab.
-- seq (identity) menjamin urutan sisip yang stabil meski created_at sama.

BEGIN;

CREATE TABLE IF NOT EXISTS public.virty_messages (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL,
    role text NOT NULL CHECK (role IN ('user', 'assistant')),
    text text NOT NULL CHECK (char_length(text) <= 4000),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS virty_messages_user_seq_idx
    ON public.virty_messages (user_id, seq DESC);

COMMENT ON TABLE public.virty_messages IS
'Riwayat percakapan Virty per pengguna (dipangkas ke ~60 giliran terbaru oleh backend).';

-- RLS: klien hanya boleh melihat/menulis miliknya sendiri; backend service role
-- mem-bypass RLS. Tidak ada FK ke public.users agar tidak bergantung pada sinkronisasi profil.
ALTER TABLE public.virty_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS virty_messages_select_own ON public.virty_messages;
CREATE POLICY virty_messages_select_own ON public.virty_messages
FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS virty_messages_insert_own ON public.virty_messages;
CREATE POLICY virty_messages_insert_own ON public.virty_messages
FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

COMMIT;