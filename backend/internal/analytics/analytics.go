// Package analytics menyajikan ringkasan penjualan toko untuk pemiliknya:
// omzet, pesanan lunas, rata-rata per pesanan, barang terjual, voucher yang
// ditukar, deret omzet harian, dan produk terlaris. Semua angka dihitung di
// server dari pesanan berstatus paid (berdasarkan paid_at, zona WIB).
package analytics

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"time"

	"virtualy/backend/internal/auth"
)

// ErrNotFound berarti toko tidak ada atau tidak aktif.
var ErrNotFound = errors.New("not found")

// WIB dipakai untuk batas hari. Zona tetap (tanpa tzdata) agar sama di semua OS;
// Indonesia barat tidak memakai daylight saving.
var WIB = time.FixedZone("WIB", 7*60*60)

// Rentang yang diizinkan; selain ini ditolak agar query tetap ringan.
var allowedDays = map[int]bool{7: true, 30: true, 90: true}

const topProductLimit = 5

// Window adalah rentang waktu setengah terbuka [From, To).
type Window struct {
	From time.Time
	To   time.Time
}

// Summary adalah angka ringkasan satu periode.
type Summary struct {
	Revenue          float64 `json:"revenue"`
	PaidOrders       int     `json:"paid_orders"`
	AverageOrder     float64 `json:"average_order"`
	ItemsSold        int     `json:"items_sold"`
	VouchersRedeemed int     `json:"vouchers_redeemed"`
	PendingOrders    int     `json:"pending_orders"`
}

// DailyPoint adalah omzet satu hari kalender WIB.
type DailyPoint struct {
	Date    string  `json:"date"`
	Revenue float64 `json:"revenue"`
	Orders  int     `json:"orders"`
}

// TopProduct adalah produk terlaris menurut omzet.
type TopProduct struct {
	ProductID string  `json:"product_id"`
	Name      string  `json:"name"`
	Category  int     `json:"category"`
	Quantity  int     `json:"quantity"`
	Revenue   float64 `json:"revenue"`
}

// Report adalah body GET /stores/{storeID}/analytics.
type Report struct {
	Days        int          `json:"days"`
	From        string       `json:"from"`
	To          string       `json:"to"`
	Current     Summary      `json:"current"`
	Previous    Summary      `json:"previous"`
	Daily       []DailyPoint `json:"daily"`
	TopProducts []TopProduct `json:"top_products"`
}

// Repository adalah sumber data analitik.
type Repository interface {
	StoreOwner(ctx context.Context, storeID string) (string, error)
	Summary(ctx context.Context, storeID string, window Window) (Summary, error)
	Daily(ctx context.Context, storeID string, firstDay, lastDay time.Time) ([]DailyPoint, error)
	TopProducts(ctx context.Context, storeID string, window Window, limit int) ([]TopProduct, error)
}

// Windows menghitung periode berjalan (days hari terakhir termasuk hari ini,
// WIB) dan periode pembanding dengan panjang sama tepat sebelumnya.
func Windows(now time.Time, days int) (current, previous Window, firstDay, lastDay time.Time) {
	local := now.In(WIB)
	today := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, WIB)
	firstDay = today.AddDate(0, 0, -(days - 1))
	lastDay = today
	current = Window{From: firstDay, To: today.AddDate(0, 0, 1)}
	previous = Window{From: firstDay.AddDate(0, 0, -days), To: firstDay}
	return current, previous, firstDay, lastDay
}

// Register memasang GET /api/v1/stores/{storeID}/analytics (khusus pemilik).
func Register(mux *http.ServeMux, repo Repository, requireAuth func(http.Handler) http.Handler, now func() time.Time) {
	if now == nil {
		now = time.Now
	}
	h := &handler{repo: repo, now: now}
	mux.Handle("GET /api/v1/stores/{storeID}/analytics", requireAuth(http.HandlerFunc(h.report)))
}

type handler struct {
	repo Repository
	now  func() time.Time
}

var uuidPattern = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func (h *handler) report(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok || user.ID == "" {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Identitas pengguna tidak tersedia.")
		return
	}
	storeID := r.PathValue("storeID")
	if !uuidPattern.MatchString(storeID) {
		writeError(w, http.StatusNotFound, "not_found", "Toko tidak ditemukan.")
		return
	}
	days := 30
	if raw := r.URL.Query().Get("days"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || !allowedDays[parsed] {
			writeError(w, http.StatusUnprocessableEntity, "validation_failed", "Rentang hanya boleh 7, 30, atau 90 hari.")
			return
		}
		days = parsed
	}

	ctx := r.Context()
	ownerID, err := h.repo.StoreOwner(ctx, storeID)
	if errors.Is(err, ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "Toko tidak ditemukan.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Analitik belum bisa dimuat. Coba lagi.")
		return
	}
	if ownerID != user.ID {
		writeError(w, http.StatusForbidden, "forbidden", "Hanya pemilik toko yang dapat melihat analitik penjualan.")
		return
	}

	current, previous, firstDay, lastDay := Windows(h.now(), days)
	report := Report{
		Days: days,
		From: firstDay.Format("2006-01-02"),
		To:   lastDay.Format("2006-01-02"),
	}
	if report.Current, err = h.repo.Summary(ctx, storeID, current); err == nil {
		if report.Previous, err = h.repo.Summary(ctx, storeID, previous); err == nil {
			if report.Daily, err = h.repo.Daily(ctx, storeID, firstDay, lastDay); err == nil {
				report.TopProducts, err = h.repo.TopProducts(ctx, storeID, current, topProductLimit)
			}
		}
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Analitik belum bisa dimuat. Coba lagi.")
		return
	}
	if report.Daily == nil {
		report.Daily = []DailyPoint{}
	}
	if report.TopProducts == nil {
		report.TopProducts = []TopProduct{}
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, report)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]string{"code": code, "message": message}})
}
