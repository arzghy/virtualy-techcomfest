package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const maxBearerTokenBytes = 16 * 1024

// Config contains the public Supabase settings used to validate access tokens.
// JWTSecret is optional; asymmetric keys are always resolved through JWKS.
type Config struct {
	SupabaseURL         string
	JWTSecret           string
	HTTPClient          *http.Client
	JWKSCacheTTL        time.Duration
	JWKSRefreshCooldown time.Duration
	Now                 func() time.Time
}

// Claims is the subset of Supabase JWT claims exposed to application handlers.
type Claims struct {
	jwt.RegisteredClaims
	Email       string `json:"email"`
	Role        string `json:"role"`
	AppMetadata struct {
		Role string `json:"role"`
	} `json:"app_metadata"`
}

// User is the authenticated identity stored in the request context.
type User struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Role  string `json:"role"`
}

type userContextKey struct{}

// ContextWithUser installs an authenticated identity, as Middleware does after
// verifying a token. Other packages use it to test handlers without signing JWTs.
func ContextWithUser(ctx context.Context, user User) context.Context {
	return context.WithValue(ctx, userContextKey{}, user)
}

// UserFromContext returns the identity installed by Middleware.
func UserFromContext(ctx context.Context) (User, bool) {
	user, ok := ctx.Value(userContextKey{}).(User)
	return user, ok
}

// Middleware verifies Supabase HS256, RS256, and ES256 access tokens.
type Middleware struct {
	secret []byte
	issuer string
	jwks   *jwksCache
	now    func() time.Time
}

// NewMiddleware validates configuration and constructs a reusable middleware.
func NewMiddleware(cfg Config) (*Middleware, error) {
	baseURL, err := normalizeSupabaseURL(cfg.SupabaseURL)
	if err != nil {
		return nil, err
	}

	now := cfg.Now
	if now == nil {
		now = time.Now
	}

	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 5 * time.Second}
	}

	cacheTTL := cfg.JWKSCacheTTL
	if cacheTTL == 0 {
		cacheTTL = 5 * time.Minute
	}
	if cacheTTL < 0 {
		return nil, errors.New("JWKS cache TTL cannot be negative")
	}

	cooldown := cfg.JWKSRefreshCooldown
	if cooldown == 0 {
		cooldown = 30 * time.Second
	}
	if cooldown < 0 {
		return nil, errors.New("JWKS refresh cooldown cannot be negative")
	}

	return &Middleware{
		secret: []byte(cfg.JWTSecret),
		issuer: baseURL + "/auth/v1",
		jwks: newJWKSCache(
			baseURL+"/auth/v1/.well-known/jwks.json",
			client,
			cacheTTL,
			cooldown,
			now,
		),
		now: now,
	}, nil
}

func normalizeSupabaseURL(raw string) (string, error) {
	raw = strings.TrimRight(strings.TrimSpace(raw), "/")
	parsed, err := url.Parse(raw)
	if err != nil {
		return "", fmt.Errorf("invalid SUPABASE_URL: %w", err)
	}
	if parsed.Host == "" || (parsed.Scheme != "https" && parsed.Scheme != "http") {
		return "", errors.New("SUPABASE_URL must be an absolute HTTP(S) URL")
	}
	if parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" || parsed.Path != "" {
		return "", errors.New("SUPABASE_URL must not contain credentials, a path, query, or fragment")
	}
	return raw, nil
}

// Handler protects next and returns the same JSON shape for every auth failure.
func (m *Middleware) Handler(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rawToken, ok := bearerToken(r.Header.Get("Authorization"))
		if !ok {
			writeUnauthorized(w)
			return
		}

		claims := &Claims{}
		token, err := jwt.ParseWithClaims(
			rawToken,
			claims,
			func(token *jwt.Token) (any, error) {
				return m.keyForToken(r.Context(), token)
			},
			jwt.WithValidMethods([]string{"HS256", "RS256", "ES256"}),
			jwt.WithIssuer(m.issuer),
			jwt.WithExpirationRequired(),
			jwt.WithTimeFunc(m.now),
		)
		if err != nil || !token.Valid || claims.Subject == "" {
			writeUnauthorized(w)
			return
		}

		// Some Supabase tokens omit aud. If present, it must include authenticated.
		if len(claims.Audience) > 0 && !contains(claims.Audience, "authenticated") {
			writeUnauthorized(w)
			return
		}

		role := claims.Role
		if role == "" {
			role = claims.AppMetadata.Role
		}
		user := User{ID: claims.Subject, Email: claims.Email, Role: role}
		ctx := ContextWithUser(r.Context(), user)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (m *Middleware) keyForToken(ctx context.Context, token *jwt.Token) (any, error) {
	switch token.Method.Alg() {
	case "HS256":
		if len(m.secret) == 0 {
			return nil, errors.New("HS256 verification is not configured")
		}
		return m.secret, nil
	case "RS256", "ES256":
		kid, _ := token.Header["kid"].(string)
		if kid == "" {
			return nil, errors.New("asymmetric token is missing kid")
		}
		return m.jwks.key(ctx, kid, token.Method.Alg())
	default:
		return nil, errors.New("unsupported signing algorithm")
	}
}

func bearerToken(header string) (string, bool) {
	parts := strings.Fields(header)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return "", false
	}
	if len(parts[1]) == 0 || len(parts[1]) > maxBearerTokenBytes {
		return "", false
	}
	return parts[1], true
}

func contains(values []string, expected string) bool {
	for _, value := range values {
		if value == expected {
			return true
		}
	}
	return false
}

func writeUnauthorized(w http.ResponseWriter) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("WWW-Authenticate", `Bearer realm="virtualy"`)
	w.WriteHeader(http.StatusUnauthorized)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]string{
			"code":    "unauthorized",
			"message": "Token autentikasi tidak valid atau kedaluwarsa.",
		},
	})
}
