package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"virtualy/backend/internal/analytics"
	"virtualy/backend/internal/auth"
	"virtualy/backend/internal/dashboard"
	"virtualy/backend/internal/payment"
	"virtualy/backend/internal/ratelimit"
	"virtualy/backend/internal/uploads"
	"virtualy/backend/internal/virty"
)

func main() {
	if err := run(); err != nil {
		log.Printf("server error: %v", err)
		os.Exit(1)
	}
}

func run() error {
	loadDotEnv(".env")

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}
	portNumber, err := strconv.Atoi(port)
	if err != nil || portNumber < 1 || portNumber > 65535 {
		return errors.New("PORT must be an integer between 1 and 65535")
	}

	authMiddleware, err := auth.NewMiddleware(auth.Config{
		SupabaseURL: os.Getenv("SUPABASE_URL"),
		JWTSecret:   os.Getenv("SUPABASE_JWT_SECRET"),
	})
	if err != nil {
		return fmt.Errorf("configure Supabase auth: %w", err)
	}
	// Foto produk/toko hanya boleh berasal dari CDN Cloudinary atau storage
	// proyek Supabase ini (https), bukan URL eksternal sembarang.
	if supabase, err := url.Parse(os.Getenv("SUPABASE_URL")); err == nil && supabase.Hostname() != "" {
		dashboard.SetImageHostAllowlist(supabase.Hostname(), "res.cloudinary.com")
	}

	mux := http.NewServeMux()
	mux.Handle("GET /health", http.HandlerFunc(healthHandler))
	mux.Handle("GET /api/v1/me", authMiddleware.Handler(http.HandlerFunc(meHandler)))

	// Tanda tangan unggahan Cloudinary (signed upload): secret hanya di server.
	// Tanpa kredensial Cloudinary endpoint menjawab enabled=false dan frontend
	// memakai Supabase Storage. Dibatasi 30 permintaan/menit per pengguna.
	cloudinary := uploads.FromEnv()
	if cloudinary != nil {
		log.Printf("Cloudinary aktif: unggahan gambar memakai CDN Cloudinary")
	} else {
		log.Printf("Cloudinary tidak dikonfigurasi: unggahan gambar memakai Supabase Storage")
	}
	uploadSignLimit := ratelimit.Middleware(
		func(r *http.Request) string {
			user, _ := auth.UserFromContext(r.Context())
			return user.ID
		},
		ratelimit.Rule{Name: "upload-sign", Limiter: ratelimit.New(30, time.Minute)},
	)
	mux.Handle("POST /api/v1/uploads/sign", authMiddleware.Handler(uploadSignLimit(uploads.Handler(cloudinary))))

	frontendOrigins, primaryFrontendURL := parseFrontendOrigins(os.Getenv("FRONTEND_URL"))

	databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if databaseURL == "" {
		log.Printf("DATABASE_URL kosong: API toko/produk/ulasan tidak diaktifkan")
	} else {
		pool, err := pgxpool.New(context.Background(), databaseURL)
		if err != nil {
			return fmt.Errorf("configure database: %w", err)
		}
		defer pool.Close()
		repo := dashboard.NewPostgres(pool)
		if err := repo.Ping(context.Background()); err != nil {
			return fmt.Errorf("connect database: %w", err)
		}
		// Operasi tulis dibatasi per pengguna setelah token terverifikasi.
		limitWrites := ratelimit.Middleware(
			func(r *http.Request) string {
				user, _ := auth.UserFromContext(r.Context())
				return user.ID
			},
			ratelimit.Rule{Name: "checkout", Match: ratelimit.PathSuffix("/orders/checkout"), Limiter: ratelimit.New(10, time.Minute)},
			ratelimit.Rule{Name: "review", Match: ratelimit.PathSuffix("/reviews"), Limiter: ratelimit.New(5, time.Minute)},
			ratelimit.Rule{Name: "write", Limiter: ratelimit.New(60, time.Minute)},
		)
		limitedAuth := func(next http.Handler) http.Handler {
			return authMiddleware.Handler(limitWrites(next))
		}
		dashboard.Register(mux, repo, limitedAuth)

		// Video produk dari foto (Gemini Omni Flash). Tiap panggilan berbayar,
		// jadi dibatasi 5 video per jam per pengguna.
		videoGen := dashboard.NewOmniFromEnv()
		var generator dashboard.VideoGenerator
		if videoGen != nil {
			generator = videoGen
			log.Printf("Video AI aktif: model %s", videoGen.Model())
		} else {
			log.Printf("GEMINI_API_KEY kosong: pembuatan video AI tidak diaktifkan")
		}
		videoLimit := ratelimit.Middleware(
			func(r *http.Request) string {
				user, _ := auth.UserFromContext(r.Context())
				return user.ID
			},
			ratelimit.Rule{Name: "video-generate", Limiter: ratelimit.New(5, time.Hour)},
		)
		dashboard.RegisterVideo(mux, repo, limitedAuth, func(next http.Handler) http.Handler {
			return authMiddleware.Handler(videoLimit(next))
		}, generator)

		// Analitik penjualan untuk pemilik toko (hanya baca).
		analytics.Register(mux, analytics.NewPostgres(pool), limitedAuth, nil)

		if err := registerPayments(mux, pool, limitedAuth, primaryFrontendURL); err != nil {
			return err
		}
		if err := registerVirty(mux, pool, repo, authMiddleware.Handler); err != nil {
			return err
		}
	}

	server := &http.Server{
		Addr:              net.JoinHostPort("", port),
		Handler:           securityHeaders(cors(frontendOrigins, limitWebhook(mux))),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		errCh <- server.ListenAndServe()
	}()
	log.Printf("Virtualy backend listening on %s", server.Addr)

	select {
	case err := <-errCh:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			_ = server.Close()
			return fmt.Errorf("graceful shutdown: %w", err)
		}
		if err := <-errCh; err != nil && !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	}
}

// registerPayments mengaktifkan checkout Midtrans dan voucher bila MIDTRANS_SERVER_KEY diisi.
// registerVirty memasang asisten Virty. Tanpa AI_API_KEY chat dimatikan; STT
// server memakai Groq bila GROQ_API_KEY diisi. Tanpa key tersebut endpoint
// mikrofon menjawab 503 dan frontend beralih ke Web Speech API browser.
func registerVirty(mux *http.ServeMux, pool *pgxpool.Pool, repo *dashboard.Postgres, requireAuth func(http.Handler) http.Handler) error {
	model, err := virty.NewModel(virty.ModelConfig{
		Provider: os.Getenv("AI_PROVIDER"),
		APIKey:   strings.TrimSpace(os.Getenv("AI_API_KEY")),
		Model:    strings.TrimSpace(os.Getenv("AI_MODEL")),
		BaseURL:  strings.TrimSpace(os.Getenv("AI_BASE_URL")),
	})
	if err != nil {
		return fmt.Errorf("configure Virty: %w", err)
	}
	opts := virty.Options{}
	if model == nil {
		log.Printf("AI_API_KEY kosong: chat Virty tidak diaktifkan")
	} else {
		data := virty.NewPostgres(pool)
		opts.Agent = &virty.Agent{
			Model: model, Data: data, Products: repo, Stores: repo,
			// Riwayat percakapan lintas sesi/perangkat disimpan di server.
			Memory:  data,
			Geocode: virty.GeocodeAddress,
			// Tulis lewat Virty dibatasi sama dengan tulis lewat form (60/menit),
			// karena satu giliran chat bisa memicu banyak tool tulis.
			WriteLimiter: ratelimit.New(60, time.Minute),
		}
		if vouchers := newVoucherService(pool); vouchers != nil {
			opts.Agent.Vouchers = vouchers
		}
	}
	groqKey := strings.TrimSpace(os.Getenv("GROQ_API_KEY"))
	if groqKey != "" {
		opts.STT = &virty.Groq{
			APIKey:   groqKey,
			Model:    strings.TrimSpace(os.Getenv("GROQ_STT_MODEL")),
			Language: "id",
		}
	} else {
		log.Printf("GROQ_API_KEY kosong: STT server tidak diaktifkan (frontend memakai Web Speech API)")
	}
	virty.Register(mux, opts, requireAuth)
	return nil
}

// newVoucherService mengaktifkan tool voucher Virty hanya bila pembayaran aktif
// (MIDTRANS_SERVER_KEY + VOUCHER_HMAC_SECRET valid), memakai repository dan
// penanda tangan yang sama dengan endpoint voucher HTTP.
func newVoucherService(pool *pgxpool.Pool) *virty.PaymentVouchers {
	if strings.TrimSpace(os.Getenv("MIDTRANS_SERVER_KEY")) == "" {
		return nil
	}
	secret := strings.TrimSpace(os.Getenv("VOUCHER_HMAC_SECRET"))
	if len(secret) < 32 {
		return nil
	}
	return &virty.PaymentVouchers{Repo: payment.NewPostgres(pool), Signer: payment.NewSigner(secret)}
}

func registerPayments(mux *http.ServeMux, pool *pgxpool.Pool, requireAuth func(http.Handler) http.Handler, frontendURL string) error {
	serverKey := strings.TrimSpace(os.Getenv("MIDTRANS_SERVER_KEY"))
	if serverKey == "" {
		log.Printf("MIDTRANS_SERVER_KEY kosong: checkout dan voucher tidak diaktifkan")
		return nil
	}
	secret := strings.TrimSpace(os.Getenv("VOUCHER_HMAC_SECRET"))
	if len(secret) < 32 {
		return errors.New("VOUCHER_HMAC_SECRET wajib diisi minimal 32 karakter acak bila MIDTRANS_SERVER_KEY aktif")
	}
	isProduction, _ := strconv.ParseBool(strings.TrimSpace(os.Getenv("MIDTRANS_IS_PRODUCTION")))
	gateway := payment.NewMidtrans(payment.MidtransConfig{ServerKey: serverKey, IsProduction: isProduction})
	payment.Register(mux, payment.NewPostgres(pool), gateway, payment.NewSigner(secret), requireAuth,
		payment.Options{FrontendURL: frontendURL})
	mode := "sandbox"
	if isProduction {
		mode = "production"
	}
	log.Printf("Midtrans %s aktif: checkout dan voucher tersedia", mode)
	return nil
}

func healthHandler(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{
		"status":  "ok",
		"service": "virtualy-backend",
	})
}

func meHandler(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]any{
			"error": map[string]string{
				"code":    "unauthorized",
				"message": "Identitas pengguna tidak tersedia.",
			},
		})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}

// limitWebhook membatasi webhook Midtrans per IP. Tanpa ini, request bertanda
// tangan palsu tetap tercatat di payment_webhook_logs dan bisa membanjiri tabel.
func limitWebhook(next http.Handler) http.Handler {
	trustProxy, _ := strconv.ParseBool(strings.TrimSpace(os.Getenv("TRUST_PROXY")))
	return ratelimit.Middleware(
		func(r *http.Request) string { return ratelimit.ClientIP(r, trustProxy) },
		ratelimit.Rule{
			Name:    "midtrans-webhook",
			Match:   ratelimit.PathEquals("/api/v1/payments/midtrans-webhook"),
			Limiter: ratelimit.New(120, time.Minute),
		},
	)(next)
}

// securityHeaders: API hanya mengirim JSON, jadi tidak boleh dirender, di-frame,
// atau disimpan cache bersama.
func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := w.Header()
		header.Set("X-Content-Type-Options", "nosniff")
		header.Set("X-Frame-Options", "DENY")
		header.Set("Referrer-Policy", "no-referrer")
		header.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			header.Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r)
	})
}

// parseFrontendOrigins mengurai FRONTEND_URL (boleh dipisah koma) menjadi
// himpunan Origin yang diizinkan serta satu URL utama untuk redirect pembayaran.
// Untuk pengembangan lokal, localhost dan 127.0.0.1 pada port yang sama otomatis
// saling diizinkan agar runner dev (mis. http://127.0.0.1:4000) tidak terblokir CORS.
func parseFrontendOrigins(raw string) (map[string]struct{}, string) {
	allowed := make(map[string]struct{})
	primary := ""
	for _, part := range strings.Split(raw, ",") {
		cleaned := strings.TrimRight(strings.TrimSpace(part), "/")
		if cleaned == "" {
			continue
		}
		if primary == "" {
			primary = cleaned
		}
		addAllowedOrigin(allowed, cleaned)
	}
	if primary == "" {
		primary = "http://localhost:3000"
		addAllowedOrigin(allowed, primary)
	}
	return allowed, primary
}

func addAllowedOrigin(allowed map[string]struct{}, origin string) {
	allowed[origin] = struct{}{}
	parsed, err := url.Parse(origin)
	if err != nil || parsed.Host == "" {
		return
	}
	host := parsed.Hostname()
	port := parsed.Port()
	var twinHost string
	switch strings.ToLower(host) {
	case "localhost":
		twinHost = "127.0.0.1"
	case "127.0.0.1":
		twinHost = "localhost"
	default:
		return
	}
	twin := *parsed
	if port != "" {
		twin.Host = net.JoinHostPort(twinHost, port)
	} else {
		twin.Host = twinHost
	}
	allowed[strings.TrimRight(twin.String(), "/")] = struct{}{}
}

func cors(allowedOrigins map[string]struct{}, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		w.Header().Add("Vary", "Origin")
		if _, ok := allowedOrigins[origin]; ok {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Max-Age", "600")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
