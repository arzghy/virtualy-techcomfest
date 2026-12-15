package analytics

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"virtualy/backend/internal/auth"
)

const (
	testSupabaseURL = "https://project.supabase.co"
	testJWTSecret   = "test-secret"
	ownerID         = "11111111-1111-4111-8111-111111111111"
	buyerID         = "22222222-2222-4222-8222-222222222222"
	storeID         = "33333333-3333-4333-8333-333333333333"
	missingID       = "55555555-5555-4555-8555-555555555555"
)

type fakeRepo struct {
	windows []Window
	first   time.Time
	last    time.Time
}

func (f *fakeRepo) StoreOwner(_ context.Context, id string) (string, error) {
	if id != storeID {
		return "", ErrNotFound
	}
	return ownerID, nil
}

func (f *fakeRepo) Summary(_ context.Context, _ string, window Window) (Summary, error) {
	f.windows = append(f.windows, window)
	if len(f.windows) == 1 {
		return Summary{Revenue: 450000, PaidOrders: 3, AverageOrder: 150000, ItemsSold: 5, VouchersRedeemed: 2}, nil
	}
	return Summary{Revenue: 300000, PaidOrders: 2, AverageOrder: 150000, ItemsSold: 2}, nil
}

func (f *fakeRepo) Daily(_ context.Context, _ string, first, last time.Time) ([]DailyPoint, error) {
	f.first, f.last = first, last
	return []DailyPoint{{Date: first.Format("2006-01-02"), Revenue: 450000, Orders: 3}}, nil
}

func (f *fakeRepo) TopProducts(_ context.Context, _ string, _ Window, limit int) ([]TopProduct, error) {
	if limit != topProductLimit {
		return nil, io.ErrUnexpectedEOF
	}
	return nil, nil
}

// 14 Des 2026 18:30 UTC = 15 Des 2026 01:30 WIB: hari WIB sudah berganti.
var fixedNow = time.Date(2026, 12, 14, 18, 30, 0, 0, time.UTC)

func newServer(t *testing.T, repo *fakeRepo) *httptest.Server {
	t.Helper()
	middleware, err := auth.NewMiddleware(auth.Config{SupabaseURL: testSupabaseURL, JWTSecret: testJWTSecret})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	Register(mux, repo, middleware.Handler, func() time.Time { return fixedNow })
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	return server
}

func tokenFor(t *testing.T, userID string) string {
	t.Helper()
	now := time.Now()
	claims := auth.Claims{
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    testSupabaseURL + "/auth/v1",
			Subject:   userID,
			Audience:  jwt.ClaimStrings{"authenticated"},
			ExpiresAt: jwt.NewNumericDate(now.Add(time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now),
		},
		Role: "authenticated",
	}
	signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(testJWTSecret))
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

func get(t *testing.T, server *httptest.Server, path, user string) (int, string) {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, server.URL+path, nil)
	if err != nil {
		t.Fatal(err)
	}
	if user != "" {
		req.Header.Set("Authorization", "Bearer "+tokenFor(t, user))
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(body)
}

func TestAnalyticsAccess(t *testing.T) {
	path := "/api/v1/stores/" + storeID + "/analytics"
	tests := []struct {
		name       string
		path       string
		user       string
		wantStatus int
		wantCode   string
	}{
		{name: "requires token", path: path, wantStatus: http.StatusUnauthorized},
		{name: "buyer forbidden", path: path, user: buyerID, wantStatus: http.StatusForbidden, wantCode: "forbidden"},
		{name: "missing store", path: "/api/v1/stores/" + missingID + "/analytics", user: ownerID, wantStatus: http.StatusNotFound, wantCode: "not_found"},
		{name: "bad store id", path: "/api/v1/stores/bukan-uuid/analytics", user: ownerID, wantStatus: http.StatusNotFound, wantCode: "not_found"},
		{name: "bad days", path: path + "?days=365", user: ownerID, wantStatus: http.StatusUnprocessableEntity, wantCode: "validation_failed"},
		{name: "non numeric days", path: path + "?days=abc", user: ownerID, wantStatus: http.StatusUnprocessableEntity, wantCode: "validation_failed"},
		{name: "owner ok", path: path + "?days=7", user: ownerID, wantStatus: http.StatusOK},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			status, body := get(t, newServer(t, &fakeRepo{}), tt.path, tt.user)
			if status != tt.wantStatus || !strings.Contains(body, tt.wantCode) {
				t.Fatalf("got %d %s", status, body)
			}
		})
	}
}

func TestAnalyticsReport(t *testing.T) {
	repo := &fakeRepo{}
	status, body := get(t, newServer(t, repo), "/api/v1/stores/"+storeID+"/analytics?days=7", ownerID)
	if status != http.StatusOK {
		t.Fatalf("got %d %s", status, body)
	}
	var report Report
	if err := json.Unmarshal([]byte(body), &report); err != nil {
		t.Fatal(err)
	}
	if report.Days != 7 || report.From != "2026-12-09" || report.To != "2026-12-15" {
		t.Fatalf("range = %d %s..%s", report.Days, report.From, report.To)
	}
	if report.Current.Revenue != 450000 || report.Previous.Revenue != 300000 || report.Current.VouchersRedeemed != 2 {
		t.Fatalf("summary = %+v / %+v", report.Current, report.Previous)
	}
	if report.TopProducts == nil || !strings.Contains(body, `"top_products":[]`) {
		t.Fatalf("top products must be an empty array, body %s", body)
	}
	if len(repo.windows) != 2 {
		t.Fatalf("summary calls = %d", len(repo.windows))
	}
	current, previous := repo.windows[0], repo.windows[1]
	wantFrom := time.Date(2026, 12, 9, 0, 0, 0, 0, WIB)
	if !current.From.Equal(wantFrom) || !current.To.Equal(time.Date(2026, 12, 16, 0, 0, 0, 0, WIB)) {
		t.Fatalf("current window = %v..%v", current.From, current.To)
	}
	if !previous.To.Equal(current.From) || !previous.From.Equal(wantFrom.AddDate(0, 0, -7)) {
		t.Fatalf("previous window = %v..%v", previous.From, previous.To)
	}
}

func TestAnalyticsDefaultsTo30Days(t *testing.T) {
	repo := &fakeRepo{}
	status, body := get(t, newServer(t, repo), "/api/v1/stores/"+storeID+"/analytics", ownerID)
	if status != http.StatusOK || !strings.Contains(body, `"days":30`) {
		t.Fatalf("got %d %s", status, body)
	}
	if days := int(repo.last.Sub(repo.first).Hours()/24) + 1; days != 30 {
		t.Fatalf("daily span = %d days", days)
	}
}
