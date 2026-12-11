package ratelimit

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestLimiterSlidingWindow(t *testing.T) {
	now := time.Date(2026, 12, 11, 10, 0, 0, 0, time.UTC)
	l := New(2, time.Minute).WithClock(func() time.Time { return now })
	for i := 0; i < 2; i++ {
		if ok, _ := l.Allow("a"); !ok {
			t.Fatalf("request %d harus lolos", i+1)
		}
	}
	ok, wait := l.Allow("a")
	if ok || wait != time.Minute {
		t.Fatalf("request ketiga harus ditolak dengan tunggu 1 menit, dapat ok=%v wait=%v", ok, wait)
	}
	if ok, _ := l.Allow("b"); !ok {
		t.Fatal("kunci lain tidak boleh ikut terbatas")
	}
	now = now.Add(61 * time.Second)
	if ok, _ := l.Allow("a"); !ok {
		t.Fatal("setelah jendela lewat, request harus lolos lagi")
	}
}

func TestMiddlewareRulesAndSafeMethods(t *testing.T) {
	checkout := New(1, time.Minute)
	writes := New(3, time.Minute)
	mw := Middleware(func(*http.Request) string { return "user-1" },
		Rule{Name: "checkout", Match: PathSuffix("/orders/checkout"), Limiter: checkout},
		Rule{Name: "write", Limiter: writes},
	)
	handler := mw(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	call := func(method, path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
		return rec
	}

	if call(http.MethodPost, "/api/v1/orders/checkout").Code != http.StatusNoContent {
		t.Fatal("checkout pertama harus lolos")
	}
	rec := call(http.MethodPost, "/api/v1/orders/checkout")
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") == "" {
		t.Fatalf("checkout kedua harus 429 dengan Retry-After, dapat %d", rec.Code)
	}
	for i := 0; i < 5; i++ {
		if call(http.MethodGet, "/api/v1/orders").Code != http.StatusNoContent {
			t.Fatal("GET tidak boleh dibatasi")
		}
	}
	for i := 0; i < 3; i++ {
		if call(http.MethodPost, "/api/v1/stores").Code != http.StatusNoContent {
			t.Fatalf("tulis umum ke-%d harus lolos (bucket terpisah dari checkout)", i+1)
		}
	}
	if call(http.MethodDelete, "/api/v1/stores/x/products/y").Code != http.StatusTooManyRequests {
		t.Fatal("tulis umum ke-4 harus 429")
	}
}

func TestMiddlewareSkipsEmptyKey(t *testing.T) {
	mw := Middleware(func(*http.Request) string { return "" }, Rule{Name: "all", Limiter: New(1, time.Minute)})
	handler := mw(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) }))
	for i := 0; i < 3; i++ {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/x", nil))
		if rec.Code != http.StatusOK {
			t.Fatal("tanpa kunci, request tidak dibatasi (auth yang akan menolak)")
		}
	}
}

func TestClientIP(t *testing.T) {
	r := httptest.NewRequest(http.MethodPost, "/", nil)
	r.RemoteAddr = "10.0.0.5:4321"
	r.Header.Set("X-Forwarded-For", "6.6.6.6, 203.0.113.9")
	if got := ClientIP(r, false); got != "10.0.0.5" {
		t.Fatalf("tanpa proxy tepercaya harus RemoteAddr, dapat %s", got)
	}
	if got := ClientIP(r, true); got != "203.0.113.9" {
		t.Fatalf("dengan proxy harus alamat terakhir, dapat %s", got)
	}
	r.Header.Set("X-Forwarded-For", "bukan-ip")
	if got := ClientIP(r, true); got != "10.0.0.5" {
		t.Fatalf("header rusak harus jatuh ke RemoteAddr, dapat %s", got)
	}
}
