package uploads

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestSignMatchesCloudinaryAlgorithm(t *testing.T) {
	c := &Cloudinary{CloudName: "demo", APIKey: "key123", APISecret: "secret456"}
	now := time.Unix(1700000000, 0)
	payload, err := c.sign("product-photos", now)
	if err != nil {
		t.Fatal(err)
	}
	// Cloudinary: SHA-1 dari parameter terurut abjad (tanpa file/api_key) + secret.
	want := sha1.Sum([]byte("folder=virtualy/product-photos&timestamp=1700000000" + "secret456"))
	if payload["signature"] != hex.EncodeToString(want[:]) {
		t.Fatalf("signature = %v, want %s", payload["signature"], hex.EncodeToString(want[:]))
	}
	if payload["folder"] != "virtualy/product-photos" || payload["cloud_name"] != "demo" || payload["api_key"] != "key123" {
		t.Fatalf("payload = %+v", payload)
	}
	if _, ok := payload["api_secret"]; ok {
		t.Fatal("api_secret must never be sent to the client")
	}
}

func TestSignRejectsUnknownBucket(t *testing.T) {
	c := &Cloudinary{CloudName: "demo", APIKey: "key", APISecret: "secret"}
	if _, err := c.sign("avatars", time.Now()); err == nil {
		t.Fatal("unknown bucket accepted")
	}
}

func TestHandlerDisabledWithoutConfig(t *testing.T) {
	rec := httptest.NewRecorder()
	Handler(nil).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/uploads/sign", strings.NewReader(`{"bucket":"product-photos"}`)))
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"enabled":false}` {
		t.Fatalf("disabled handler = %d %s", rec.Code, rec.Body.String())
	}
}

func TestHandlerSignsValidBucket(t *testing.T) {
	c := &Cloudinary{CloudName: "demo", APIKey: "key", APISecret: "secret"}
	rec := httptest.NewRecorder()
	Handler(c).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/uploads/sign", strings.NewReader(`{"bucket":"store-images"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("sign = %d: %s", rec.Code, rec.Body.String())
	}
	var payload map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload["enabled"] != true || payload["folder"] != "virtualy/store-images" {
		t.Fatalf("payload = %+v", payload)
	}
	if fmt.Sprint(payload["signature"]) == "" || len(fmt.Sprint(payload["signature"])) != 40 {
		t.Fatalf("signature = %v", payload["signature"])
	}
}

func TestHandlerRejectsInvalidBucket(t *testing.T) {
	c := &Cloudinary{CloudName: "demo", APIKey: "key", APISecret: "secret"}
	rec := httptest.NewRecorder()
	Handler(c).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/uploads/sign", strings.NewReader(`{"bucket":"../../etc"}`)))
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("invalid bucket = %d", rec.Code)
	}
}