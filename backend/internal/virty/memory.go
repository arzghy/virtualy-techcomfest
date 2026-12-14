package virty

import (
	"context"
	"fmt"
)

// memoryKeep adalah jumlah giliran maksimum yang disimpan per pengguna; sisanya
// dipangkas agar tabel tidak tumbuh tanpa batas.
const memoryKeep = maxHistoryTurns * 3

// LoadHistory memuat giliran terbaru pengguna dari server, terlama ke terbaru.
func (p *Postgres) LoadHistory(ctx context.Context, userID string, limit int) ([]ChatTurn, error) {
	if limit < 1 {
		limit = maxHistoryTurns
	}
	rows, err := p.pool.Query(ctx, `
SELECT role, text FROM public.virty_messages
WHERE user_id = $1::uuid
ORDER BY seq DESC
LIMIT $2`, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("load virty history: %w", err)
	}
	defer rows.Close()
	reversed := make([]ChatTurn, 0, limit)
	for rows.Next() {
		var turn ChatTurn
		if err := rows.Scan(&turn.Role, &turn.Text); err != nil {
			return nil, fmt.Errorf("scan virty history: %w", err)
		}
		reversed = append(reversed, turn)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate virty history: %w", err)
	}
	// Query mengambil yang terbaru dulu; balik agar kronologis (terlama dulu).
	turns := make([]ChatTurn, 0, len(reversed))
	for i := len(reversed) - 1; i >= 0; i-- {
		turns = append(turns, reversed[i])
	}
	return turns, nil
}

// SaveTurns menambahkan giliran baru lalu memangkas riwayat lama pengguna.
func (p *Postgres) SaveTurns(ctx context.Context, userID string, turns []ChatTurn) error {
	for _, turn := range turns {
		text := truncate(turn.Text, maxTurnChars)
		if text == "" {
			continue
		}
		role := turn.Role
		if role != "user" && role != "assistant" {
			continue
		}
		if _, err := p.pool.Exec(ctx, `
INSERT INTO public.virty_messages (user_id, role, text) VALUES ($1::uuid, $2, $3)`,
			userID, role, text); err != nil {
			return fmt.Errorf("save virty turn: %w", err)
		}
	}
	// Simpan hanya memoryKeep giliran terbaru per pengguna.
	if _, err := p.pool.Exec(ctx, `
DELETE FROM public.virty_messages
WHERE user_id = $1::uuid
  AND seq NOT IN (
      SELECT seq FROM public.virty_messages
      WHERE user_id = $1::uuid
      ORDER BY seq DESC
      LIMIT $2
  )`, userID, memoryKeep); err != nil {
		return fmt.Errorf("prune virty history: %w", err)
	}
	return nil
}

// ClearHistory menghapus seluruh riwayat percakapan pengguna atas permintaannya.
func (p *Postgres) ClearHistory(ctx context.Context, userID string) error {
	if _, err := p.pool.Exec(ctx, `
DELETE FROM public.virty_messages WHERE user_id = $1::uuid`, userID); err != nil {
		return fmt.Errorf("clear virty history: %w", err)
	}
	return nil
}

// Postgres harus memenuhi Memory (riwayat percakapan lintas sesi).
var _ Memory = (*Postgres)(nil)