package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"virtualy/backend/internal/auth"
	"virtualy/backend/internal/dashboard"
	"virtualy/backend/internal/payment"
	"virtualy/backend/internal/ratelimit"
	"virtualy/backend/internal/virty"
)

func main() {
	if err := run(); err != nil {
		log.Printf("server error: %v", err)
		os.Exit(1)
	}
}

func run() error {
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

	mux := http.NewServeMux()
	mux.Handle("GET /health", http.HandlerFunc(healthHandler))
	mux.Handle("GET /api/v1/me", authMiddleware.Handler(http.HandlerFunc(meHandler)))

	frontendURL := strings.TrimRight(strings.TrimSpace(os.Getenv("FRONTEND_URL")), "/")
	if frontendURL == "" {
		frontendURL = "http://localhost:3000"
	}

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

		if err := registerPayments(mux, pool, limitedAuth, frontendURL); err != nil {
			return err
		}
		if err := registerVirty(mux, pool, repo, authMiddleware.Handler); err != nil {
			return err
		}
	}

	server := &http.Server{
		Addr:              net.JoinHostPort("", port),
		Handler:           securityHeaders(cors(frontendURL, limitWebhook(mux))),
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
// registerVirty memasang asisten Virty. Tanpa AI_API_KEY chat dimatikan dan
// tanpa ELEVENLABS_API_KEY mikrofon dimatikan; keduanya menjawab 503.
func registerVirty(mux *http.ServeMux, pool *pgxpool.Pool, products virty.ProductStore, requireAuth func(http.Handler) http.Handler) error {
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
		opts.Agent = &virty.Agent{Model: model, Data: virty.NewPostgres(pool), Products: products}
	}
	if key := strings.TrimSpace(os.Getenv("ELEVENLABS_API_KEY")); key == "" {
		log.Printf("ELEVENLABS_API_KEY kosong: mikrofon Virty tidak diaktifkan")
	} else {
		opts.STT = &virty.ElevenLabs{
			APIKey:   key,
			Model:    strings.TrimSpace(os.Getenv("ELEVENLABS_STT_MODEL")),
			Language: "ind",
		}
	}
	virty.Register(mux, opts, requireAuth)
	return nil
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

func cors(frontendURL string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		w.Header().Add("Vary", "Origin")
		if origin == frontendURL {
			w.Header().Set("Access-Control-Allow-Origin", frontendURL)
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
