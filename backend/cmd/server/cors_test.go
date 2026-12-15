package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestParseFrontendOriginsLoopbackTwin(t *testing.T) {
	allowed, primary := parseFrontendOrigins("http://localhost:4000/")
	if primary != "http://localhost:4000" {
		t.Fatalf("unexpected primary URL: %q", primary)
	}
	for _, want := range []string{"http://localhost:4000", "http://127.0.0.1:4000"} {
		if _, ok := allowed[want]; !ok {
			t.Errorf("expected origin %q to be allowed", want)
		}
	}
	for _, blocked := range []string{"http://localhost:3000", "https://evil.example"} {
		if _, ok := allowed[blocked]; ok {
			t.Errorf("expected origin %q to be rejected", blocked)
		}
	}
}

func TestCORSMiddlewareAllowsLoopbackAndBlocksForeignOrigin(t *testing.T) {
	allowed, _ := parseFrontendOrigins("http://localhost:4000")
	handler := cors(allowed, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	reqAllowed := httptest.NewRequest(http.MethodGet, "/health", nil)
	reqAllowed.Header.Set("Origin", "http://127.0.0.1:4000")
	recAllowed := httptest.NewRecorder()
	handler.ServeHTTP(recAllowed, reqAllowed)
	if got := recAllowed.Header().Get("Access-Control-Allow-Origin"); got != "http://127.0.0.1:4000" {
		t.Fatalf("Access-Control-Allow-Origin = %q, want http://127.0.0.1:4000", got)
	}

	reqBlocked := httptest.NewRequest(http.MethodGet, "/health", nil)
	reqBlocked.Header.Set("Origin", "https://attacker.example")
	recBlocked := httptest.NewRecorder()
	handler.ServeHTTP(recBlocked, reqBlocked)
	if got := recBlocked.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("expected empty Access-Control-Allow-Origin for foreign origin, got %q", got)
	}
}
