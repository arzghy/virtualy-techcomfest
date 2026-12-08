package auth

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"math/big"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestMiddlewareHS256InstallsUser(t *testing.T) {
	now := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	middleware := newTestMiddleware(t, "test-secret", "https://project.supabase.co", now)
	claims := validClaims("https://project.supabase.co/auth/v1", now)
	token := signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")

	handler := middleware.Handler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, ok := UserFromContext(r.Context())
		if !ok {
			t.Fatal("authenticated user was not installed in context")
		}
		if user.ID != "7d1194f2-0a5f-4ed0-a3f5-b9db49947f62" || user.Email != "buyer@example.com" || user.Role != "authenticated" {
			t.Fatalf("unexpected user: %#v", user)
		}
		w.WriteHeader(http.StatusNoContent)
	}))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/me", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, req)
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("expected 204, got %d: %s", recorder.Code, recorder.Body.String())
	}
}

func TestMiddlewareHS256AllowsMissingAudience(t *testing.T) {
	now := time.Now()
	issuer := "https://project.supabase.co/auth/v1"
	middleware := newTestMiddleware(t, "test-secret", "https://project.supabase.co", now)
	claims := validClaims(issuer, now)
	claims.Audience = nil
	token := signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")

	recorder := httptest.NewRecorder()
	middleware.Handler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})).ServeHTTP(recorder, authorizedRequest(token))
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("expected token without aud to pass, got %d", recorder.Code)
	}
}

func TestMiddlewareRejectsMissingAndInvalidTokens(t *testing.T) {
	now := time.Now()
	baseURL := "https://project.supabase.co"
	issuer := baseURL + "/auth/v1"

	tests := []struct {
		name  string
		token func() string
	}{
		{name: "malformed", token: func() string { return "not-a-jwt" }},
		{name: "wrong signature", token: func() string {
			return signToken(t, jwt.SigningMethodHS256, "wrong-secret", validClaims(issuer, now), "hs-key")
		}},
		{name: "expired", token: func() string {
			claims := validClaims(issuer, now)
			claims.ExpiresAt = jwt.NewNumericDate(now.Add(-time.Minute))
			return signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")
		}},
		{name: "not before in future", token: func() string {
			claims := validClaims(issuer, now)
			claims.NotBefore = jwt.NewNumericDate(now.Add(time.Hour))
			return signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")
		}},
		{name: "missing expiry", token: func() string {
			claims := validClaims(issuer, now)
			claims.ExpiresAt = nil
			return signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")
		}},
		{name: "wrong issuer", token: func() string {
			claims := validClaims(issuer, now)
			claims.Issuer = "https://attacker.example/auth/v1"
			return signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")
		}},
		{name: "wrong audience", token: func() string {
			claims := validClaims(issuer, now)
			claims.Audience = jwt.ClaimStrings{"service_role"}
			return signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")
		}},
		{name: "missing subject", token: func() string {
			claims := validClaims(issuer, now)
			claims.Subject = ""
			return signToken(t, jwt.SigningMethodHS256, "test-secret", claims, "hs-key")
		}},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			middleware := newTestMiddleware(t, "test-secret", baseURL, now)
			called := false
			handler := middleware.Handler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				called = true
				w.WriteHeader(http.StatusNoContent)
			}))
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, authorizedRequest(test.token()))
			assertUnauthorized(t, recorder, called)
		})
	}

	t.Run("missing authorization", func(t *testing.T) {
		middleware := newTestMiddleware(t, "test-secret", baseURL, now)
		called := false
		recorder := httptest.NewRecorder()
		middleware.Handler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			called = true
		})).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/me", nil))
		assertUnauthorized(t, recorder, called)
	})
}

func TestMiddlewareJWKSAndKIDRefresh(t *testing.T) {
	now := time.Now()
	rsaKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	ecKey, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}

	rsaJWK := rsaTestJWK(t, "rsa-1", &rsaKey.PublicKey)
	ecJWK := ecTestJWK("ec-1", &ecKey.PublicKey)
	currentKeys := atomic.Value{}
	currentKeys.Store([]jwk{rsaJWK, ecJWK})
	var fetches atomic.Int32
	jwksServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/auth/v1/.well-known/jwks.json" {
			http.NotFound(w, r)
			return
		}
		fetches.Add(1)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(jwkDocument{Keys: currentKeys.Load().([]jwk)})
	}))
	defer jwksServer.Close()

	middleware, err := NewMiddleware(Config{
		SupabaseURL:         jwksServer.URL,
		HTTPClient:          jwksServer.Client(),
		JWKSCacheTTL:        time.Hour,
		JWKSRefreshCooldown: time.Nanosecond,
		Now:                 func() time.Time { return now },
	})
	if err != nil {
		t.Fatal(err)
	}
	handler := middleware.Handler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	issuer := jwksServer.URL + "/auth/v1"

	rsaToken := signToken(t, jwt.SigningMethodRS256, rsaKey, validClaims(issuer, now), "rsa-1")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, authorizedRequest(rsaToken))
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("RS256 token rejected: %d %s", recorder.Code, recorder.Body.String())
	}

	ecToken := signToken(t, jwt.SigningMethodES256, ecKey, validClaims(issuer, now), "ec-1")
	recorder = httptest.NewRecorder()
	handler.ServeHTTP(recorder, authorizedRequest(ecToken))
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("ES256 token rejected: %d %s", recorder.Code, recorder.Body.String())
	}
	if got := fetches.Load(); got != 1 {
		t.Fatalf("expected one cached JWKS fetch, got %d", got)
	}

	newRSAKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	currentKeys.Store([]jwk{rsaTestJWK(t, "rsa-2", &newRSAKey.PublicKey)})
	// Move past the configured refresh cooldown without sleeping.
	middleware.jwks.mu.Lock()
	middleware.jwks.lastFetchTry = now.Add(-time.Second)
	middleware.jwks.mu.Unlock()

	rotatedToken := signToken(t, jwt.SigningMethodRS256, newRSAKey, validClaims(issuer, now), "rsa-2")
	recorder = httptest.NewRecorder()
	handler.ServeHTTP(recorder, authorizedRequest(rotatedToken))
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("token with rotated kid rejected: %d %s", recorder.Code, recorder.Body.String())
	}
	if got := fetches.Load(); got != 2 {
		t.Fatalf("expected kid refresh, got %d JWKS fetches", got)
	}
}

func newTestMiddleware(t *testing.T, secret, baseURL string, now time.Time) *Middleware {
	t.Helper()
	middleware, err := NewMiddleware(Config{
		SupabaseURL: baseURL,
		JWTSecret:   secret,
		Now:         func() time.Time { return now },
	})
	if err != nil {
		t.Fatal(err)
	}
	return middleware
}

func validClaims(issuer string, now time.Time) Claims {
	claims := Claims{
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    issuer,
			Subject:   "7d1194f2-0a5f-4ed0-a3f5-b9db49947f62",
			Audience:  jwt.ClaimStrings{"authenticated"},
			ExpiresAt: jwt.NewNumericDate(now.Add(time.Hour)),
			NotBefore: jwt.NewNumericDate(now.Add(-time.Minute)),
			IssuedAt:  jwt.NewNumericDate(now),
		},
		Email: "buyer@example.com",
		Role:  "authenticated",
	}
	return claims
}

func signToken(t *testing.T, method jwt.SigningMethod, key any, claims Claims, kid string) string {
	t.Helper()
	if method.Alg() == "HS256" {
		secret, ok := key.(string)
		if !ok {
			t.Fatal("HS256 test key must be a string")
		}
		key = []byte(secret)
	}
	token := jwt.NewWithClaims(method, claims)
	token.Header["kid"] = kid
	signed, err := token.SignedString(key)
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

func authorizedRequest(token string) *http.Request {
	req := httptest.NewRequest(http.MethodGet, "/api/v1/me", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	return req
}

func assertUnauthorized(t *testing.T, recorder *httptest.ResponseRecorder, handlerCalled bool) {
	t.Helper()
	if recorder.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d: %s", recorder.Code, recorder.Body.String())
	}
	if handlerCalled {
		t.Fatal("protected handler must not be called")
	}
	if !strings.Contains(recorder.Body.String(), `"code":"unauthorized"`) {
		t.Fatalf("unexpected error body: %s", recorder.Body.String())
	}
}

func rsaTestJWK(t *testing.T, kid string, key *rsa.PublicKey) jwk {
	t.Helper()
	return jwk{
		KeyID:     kid,
		KeyType:   "RSA",
		Use:       "sig",
		Algorithm: "RS256",
		Modulus:   base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
		Exponent:  base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()),
	}
}

func ecTestJWK(kid string, key *ecdsa.PublicKey) jwk {
	x := make([]byte, 32)
	y := make([]byte, 32)
	key.X.FillBytes(x)
	key.Y.FillBytes(y)
	return jwk{
		KeyID:     kid,
		KeyType:   "EC",
		Use:       "sig",
		Algorithm: "ES256",
		Curve:     "P-256",
		X:         base64.RawURLEncoding.EncodeToString(x),
		Y:         base64.RawURLEncoding.EncodeToString(y),
	}
}
