package virty

import (
	"context"
	"errors"
	"regexp"
	"strings"
)

// STTKeyterms membantu penyedia STT mengenali istilah domain Virtualy
// (dikirim lewat parameter prompt di Groq Whisper): nama brand, jenis
// pakaian, kata perintah UI, dan kota yang sering disebut pengguna.
var STTKeyterms = []string{
	"Virty", "Virtualy", "kaos lengan pendek", "kaos lengan panjang", "celana panjang", "celana pendek",
	"rok panjang", "rok pendek", "kemeja lengan pendek", "kemeja lengan panjang", "jaket", "sepatu",
	"diskon", "stok", "oversized", "sneakers",
	"keranjang", "kasir", "ruang coba", "rak", "peta", "pesanan", "voucher", "omzet", "ulasan", "rating",
	"logout", "profil", "beranda", "ukuran", "warna", "foto", "unggah", "toko", "butik",
	"Bogor", "Bandung", "Jakarta", "Surabaya", "Semarang", "Yogyakarta", "Depok", "Tangerang", "Bekasi", "Malang",
}

// transcriptFixes memperbaiki salah dengar yang umum dan tidak ambigu pada
// istilah domain. Hanya kata utuh (word boundary) yang diganti, sehingga
// kata lain yang kebetulan mirip tidak ikut berubah.
var transcriptFixes = []struct {
	pattern *regexp.Regexp
	repl    string
}{
	{regexp.MustCompile(`(?i)\b(virti|firti|viti|vir ti)\b`), "Virty"},
	{regexp.MustCompile(`(?i)\b(virtuali|virtual i|virtualy)\b`), "Virtualy"},
	{regexp.MustCompile(`(?i)\b(log out|lok out|logaut|lok aut)\b`), "logout"},
}

// normalizeTranscript merapikan hasil STT sebelum dikirim ke agen, supaya
// typo ringan pada nama brand/perintah tidak menggagalkan eksekusi tool.
func normalizeTranscript(text string) string {
	text = strings.TrimSpace(text)
	for _, fix := range transcriptFixes {
		text = fix.pattern.ReplaceAllString(text, fix.repl)
	}
	return text
}

// Transcriber mengubah rekaman suara menjadi teks. Satu-satunya penyedia
// server adalah Groq Whisper; bila tidak aktif, frontend memakai Web Speech
// API browser sebagai fallback.
type Transcriber interface {
	Transcribe(ctx context.Context, audio []byte, filename, contentType string) (string, error)
}

// ErrSTTUnavailable berarti layanan transkripsi gagal.
var ErrSTTUnavailable = errors.New("speech-to-text unavailable")