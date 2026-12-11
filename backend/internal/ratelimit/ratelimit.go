// Package ratelimit membatasi jumlah request per kunci (pengguna atau IP)
// dalam jendela waktu geser. Penyimpanan di memori, cukup untuk satu instance.
package ratelimit

import (
	"encoding/json"
	"math"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// maxKeys membatasi memori bila banyak kunci berbeda (mis. banjir IP palsu).
const maxKeys = 50_000

// Limiter menghitung request per kunci dalam jendela geser.
type Limiter struct {
	mu        sync.Mutex
	limit     int
	window    time.Duration
	now       func() time.Time
	hits      map[string][]time.Time
	nextSweep time.Time
}

// New membuat limiter yang mengizinkan limit request per window untuk tiap kunci.
func New(limit int, window time.Duration) *Limiter {
	return &Limiter{limit: limit, window: window, now: time.Now, hits: map[string][]time.Time{}}
}

// WithClock mengganti sumber waktu; dipakai tes.
func (l *Limiter) WithClock(now func() time.Time) *Limiter {
	l.now = now
	return l
}

// Allow mencatat satu request. Bila ditolak, retryAfter berisi sisa waktu tunggu.
func (l *Limiter) Allow(key string) (allowed bool, retryAfter time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	cutoff := now.Add(-l.window)
	if now.After(l.nextSweep) {
		l.sweep(cutoff)
		l.nextSweep = now.Add(l.window)
	}

	recent := l.hits[key][:0]
	for _, hit := range l.hits[key] {
		if hit.After(cutoff) {
			recent = append(recent, hit)
		}
	}
	if len(recent) >= l.limit {
		l.hits[key] = recent
		return false, recent[0].Add(l.window).Sub(now)
	}
	if _, exists := l.hits[key]; !exists && len(l.hits) >= maxKeys {
		// Lebih baik menolak kunci baru daripada memori server habis.
		return false, l.window
	}
	l.hits[key] = append(recent, now)
	return true, 0
}

func (l *Limiter) sweep(cutoff time.Time) {
	for key, hits := range l.hits {
		if len(hits) == 0 || !hits[len(hits)-1].After(cutoff) {
			delete(l.hits, key)
		}
	}
}

// Rule memilih limiter untuk request yang cocok. Match nil berarti cocok semua.
type Rule struct {
	Name    string
	Match   func(*http.Request) bool
	Limiter *Limiter
}

// Middleware menerapkan rule pertama yang cocok. key mengembalikan string kosong
// bila request tidak perlu dibatasi. Request GET/HEAD/OPTIONS tidak dihitung.
func Middleware(key func(*http.Request) string, rules ...Rule) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodGet || r.Method == http.MethodHead || r.Method == http.MethodOptions {
				next.ServeHTTP(w, r)
				return
			}
			for _, rule := range rules {
				if rule.Match != nil && !rule.Match(r) {
					continue
				}
				id := key(r)
				if id == "" {
					break
				}
				if ok, wait := rule.Limiter.Allow(rule.Name + "|" + id); !ok {
					writeTooMany(w, wait)
					return
				}
				break
			}
			next.ServeHTTP(w, r)
		})
	}
}

func writeTooMany(w http.ResponseWriter, wait time.Duration) {
	seconds := int(math.Ceil(wait.Seconds()))
	if seconds < 1 {
		seconds = 1
	}
	w.Header().Set("Retry-After", strconv.Itoa(seconds))
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusTooManyRequests)
	_ = json.NewEncoder(w).Encode(map[string]any{"error": map[string]string{
		"code":    "rate_limited",
		"message": "Terlalu banyak permintaan. Tunggu " + strconv.Itoa(seconds) + " detik lalu coba lagi.",
	}})
}

// PathSuffix cocok bila path diakhiri suffix.
func PathSuffix(suffix string) func(*http.Request) bool {
	return func(r *http.Request) bool { return strings.HasSuffix(r.URL.Path, suffix) }
}

// PathEquals cocok untuk satu path persis.
func PathEquals(path string) func(*http.Request) bool {
	return func(r *http.Request) bool { return r.URL.Path == path }
}

// ClientIP mengambil IP klien. Bila trustProxy aktif, alamat terakhir di
// X-Forwarded-For (yang ditambahkan proxy kita sendiri) dipakai; alamat lain di
// header itu bisa dipalsukan klien sehingga diabaikan.
func ClientIP(r *http.Request, trustProxy bool) string {
	if trustProxy {
		if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
			parts := strings.Split(forwarded, ",")
			if ip := strings.TrimSpace(parts[len(parts)-1]); net.ParseIP(ip) != nil {
				return ip
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
