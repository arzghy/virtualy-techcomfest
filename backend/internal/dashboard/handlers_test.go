package dashboard

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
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
	productID       = "44444444-4444-4444-8444-444444444444"
	missingID       = "55555555-5555-4555-8555-555555555555"
)

// fakeRepo adalah Repository in-memory untuk menguji routing, auth, dan validasi.
type fakeRepo struct {
	mu        sync.Mutex
	stores    map[string]Store
	products  map[string]Product
	reviews   []Review
	hasOrders map[string]bool // toko yang punya pesanan: hapus permanen ditolak
}

func newFakeRepo() *fakeRepo {
	created := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	return &fakeRepo{
		stores: map[string]Store{
			storeID: {
				ID: storeID, OwnerID: ownerID, Name: "Kemeja Braga", FacadeColor: "#A0522D",
				Address: "Jl. Braga 58", Longitude: 107.60932, Latitude: -6.91751,
				Location: GeoPoint{Type: "Point", Coordinates: [2]float64{107.60932, -6.91751}},
				Reviews:  []Review{}, CreatedAt: created,
			},
		},
		products: map[string]Product{
			productID: {ID: productID, StoreID: storeID, Name: "Kemeja kotak", Category: "kemeja_pendek", Price: 229000},
		},
		hasOrders: map[string]bool{},
	}
}

func (f *fakeRepo) ListStores(_ context.Context, _ StoreQuery) ([]Store, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	stores := make([]Store, 0, len(f.stores))
	for _, store := range f.stores {
		stores = append(stores, store)
	}
	return stores, nil
}

func (f *fakeRepo) GetStore(_ context.Context, id string) (Store, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	store, ok := f.stores[id]
	if !ok {
		return Store{}, ErrNotFound
	}
	return store, nil
}

func (f *fakeRepo) CreateStore(_ context.Context, owner string, input StoreInput) (Store, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	// Meniru guard repository asli: maksimal 1 toko aktif per pengguna.
	for _, existing := range f.stores {
		if existing.OwnerID == owner {
			return Store{}, ErrStoreLimit
		}
	}
	store := Store{
		ID: missingID, OwnerID: owner, Name: input.Name, ImageURL: input.ImageURL, FacadeColor: input.FacadeColor,
		Address: input.Address, Longitude: input.Location.Coordinates[0], Latitude: input.Location.Coordinates[1],
		Location: input.Location, Reviews: []Review{},
	}
	f.stores[store.ID] = store
	return store, nil
}

func (f *fakeRepo) UpdateStore(_ context.Context, id string, input StoreInput) (Store, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	store, ok := f.stores[id]
	if !ok {
		return Store{}, ErrNotFound
	}
	store.Name, store.ImageURL, store.FacadeColor, store.Address, store.Location = input.Name, input.ImageURL, input.FacadeColor, input.Address, input.Location
	store.Longitude, store.Latitude = input.Location.Coordinates[0], input.Location.Coordinates[1]
	f.stores[id] = store
	return store, nil
}

func (f *fakeRepo) DeleteStore(_ context.Context, id string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, ok := f.stores[id]; !ok {
		return ErrNotFound
	}
	delete(f.stores, id)
	return nil
}

func (f *fakeRepo) PurgeStore(_ context.Context, id string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, ok := f.stores[id]; !ok {
		return ErrNotFound
	}
	if f.hasOrders[id] {
		return ErrStoreHasOrders
	}
	delete(f.stores, id)
	return nil
}

func (f *fakeRepo) UpdateStoreTheme(_ context.Context, id string, theme *StoreTheme) (Store, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	store, ok := f.stores[id]
	if !ok {
		return Store{}, ErrNotFound
	}
	store.Theme = theme
	f.stores[id] = store
	return store, nil
}

func (f *fakeRepo) StoreOwner(ctx context.Context, id string) (string, error) {
	store, err := f.GetStore(ctx, id)
	return store.OwnerID, err
}

func (f *fakeRepo) ListProducts(ctx context.Context, store string) ([]Product, error) {
	if _, err := f.GetStore(ctx, store); err != nil {
		return nil, err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	products := make([]Product, 0)
	for _, product := range f.products {
		if product.StoreID == store {
			products = append(products, product)
		}
	}
	return products, nil
}

func (f *fakeRepo) GetProduct(_ context.Context, store, id string) (Product, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	product, ok := f.products[id]
	if !ok || product.StoreID != store {
		return Product{}, ErrNotFound
	}
	return product, nil
}

func productFromInput(id, store string, input ProductInput) Product {
	return Product{
		ID: id, StoreID: store, Name: input.Name, Category: input.Category, Price: input.Price,
		Stock: input.Stock, Sizes: input.Sizes, DiscountPercent: input.DiscountPercent,
		ColorName: input.ColorName, ImageURL: input.ImageURL, Appearance: input.Appearance,
	}
}

func (f *fakeRepo) CreateProduct(_ context.Context, store string, input ProductInput) (Product, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	product := productFromInput("66666666-6666-4666-8666-666666666666", store, input)
	f.products[product.ID] = product
	return product, nil
}

func (f *fakeRepo) UpdateProduct(ctx context.Context, store, id string, input ProductInput) (Product, error) {
	if _, err := f.GetProduct(ctx, store, id); err != nil {
		return Product{}, err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	product := productFromInput(id, store, input)
	f.products[id] = product
	return product, nil
}

func (f *fakeRepo) DeleteProduct(ctx context.Context, store, id string) error {
	if _, err := f.GetProduct(ctx, store, id); err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	delete(f.products, id)
	return nil
}

func (f *fakeRepo) ListReviews(ctx context.Context, store string, _ int) ([]Review, error) {
	if _, err := f.GetStore(ctx, store); err != nil {
		return nil, err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]Review{}, f.reviews...), nil
}

func (f *fakeRepo) UpsertReview(_ context.Context, store, user string, input ReviewInput) (Review, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	review := Review{ID: "r1", StoreID: store, UserID: user, AuthorName: "Pembeli", Rating: input.Rating, Comment: input.Comment}
	f.reviews = append(f.reviews, review)
	return review, nil
}

func newTestServer(t *testing.T) *httptest.Server {
	t.Helper()
	middleware, err := auth.NewMiddleware(auth.Config{SupabaseURL: testSupabaseURL, JWTSecret: testJWTSecret})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	Register(mux, newFakeRepo(), middleware.Handler)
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

const validStoreBody = `{"name":"Tenun Dago","address":"Jl. Ir. H. Juanda 142","location":{"type":"Point","coordinates":[107.61362,-6.88531]}}`

const validThemeBody = `{"preset":"sport","wall_color":"#f4f6fa","floor_style":"beton","floor_color":"#9AA3AE",
  "accent_color":"#E4572E","rack_color":"#1B1F24","lighting":"dingin","window_view":"kota",
  "logo_url":null,"tagline":"  Lari   lebih jauh "}`

const validProductBody = `{
  "name": "Kemeja tenun Garut", "category": "kemeja_panjang", "price": 345000, "stock": 8,
  "sizes": "M, L, XL", "discountPercent": 15, "colorName": "Biru royal",
  "imageUrl": "https://project.supabase.co/storage/v1/object/public/product-photos/kemeja-tenun.jpg",
  "appearance": {"primaryColor": "#4169E1", "secondaryColor": "#1D3557", "textureMode": "plain", "patternTexture": null}
}`

func TestRoutes(t *testing.T) {
	storePath := "/api/v1/stores/" + storeID
	tests := []struct {
		name       string
		method     string
		path       string
		user       string
		body       string
		wantStatus int
		wantCode   string
		wantBody   string
	}{
		{name: "list stores is public", method: http.MethodGet, path: "/api/v1/stores", wantStatus: http.StatusOK, wantBody: `"stores":[`},
		{name: "list stores near point", method: http.MethodGet, path: "/api/v1/stores?lat=-6.9&lng=107.6&radius_m=5000", wantStatus: http.StatusOK},
		{name: "list stores invalid point", method: http.MethodGet, path: "/api/v1/stores?lat=100&lng=107.6", wantStatus: http.StatusUnprocessableEntity, wantCode: "validation_failed"},
		{name: "get store", method: http.MethodGet, path: storePath, wantStatus: http.StatusOK, wantBody: `"coordinates":[107.60932,-6.91751]`},
		{name: "local seed id is not found", method: http.MethodGet, path: "/api/v1/stores/seed-tenun-dago", wantStatus: http.StatusNotFound, wantCode: "not_found"},
		{name: "get missing store", method: http.MethodGet, path: "/api/v1/stores/" + missingID, wantStatus: http.StatusNotFound, wantCode: "not_found"},

		{name: "create store requires token", method: http.MethodPost, path: "/api/v1/stores", body: validStoreBody, wantStatus: http.StatusUnauthorized, wantCode: "unauthorized"},
		{name: "create store", method: http.MethodPost, path: "/api/v1/stores", user: buyerID, body: validStoreBody, wantStatus: http.StatusCreated, wantBody: `"owner_id":"` + buyerID + `"`},
		{name: "create second store rejected", method: http.MethodPost, path: "/api/v1/stores", user: ownerID, body: validStoreBody, wantStatus: http.StatusUnprocessableEntity, wantCode: "store_limit"},
		{name: "create store rejects lat/lng order", method: http.MethodPost, path: "/api/v1/stores", user: buyerID,
			body:       `{"name":"Tenun","address":"Dago","location":{"type":"Point","coordinates":[-6.88531,107.61362]}}`,
			wantStatus: http.StatusUnprocessableEntity, wantCode: "validation_failed", wantBody: `"field":"location"`},
		{name: "create store invalid json", method: http.MethodPost, path: "/api/v1/stores", user: buyerID, body: `{"name":`, wantStatus: http.StatusBadRequest, wantCode: "invalid_json"},
		{name: "create store trailing json", method: http.MethodPost, path: "/api/v1/stores", user: buyerID, body: validStoreBody + `{}`, wantStatus: http.StatusBadRequest, wantCode: "invalid_json"},
		{name: "create store body too large", method: http.MethodPost, path: "/api/v1/stores", user: buyerID,
			body:       `{"name":"` + strings.Repeat("a", maxBodyBytes) + `"}`,
			wantStatus: http.StatusRequestEntityTooLarge, wantCode: "payload_too_large"},

		{name: "delete store requires token", method: http.MethodDelete, path: storePath, wantStatus: http.StatusUnauthorized, wantCode: "unauthorized"},
		{name: "delete store by non-owner", method: http.MethodDelete, path: storePath, user: buyerID, wantStatus: http.StatusForbidden, wantCode: "forbidden"},
		{name: "deactivate store by owner", method: http.MethodDelete, path: storePath, user: ownerID, wantStatus: http.StatusOK, wantBody: `"deleted":true`},

		{name: "list products is public", method: http.MethodGet, path: storePath + "/products", wantStatus: http.StatusOK, wantBody: `"products":[`},
		{name: "list products of missing store", method: http.MethodGet, path: "/api/v1/stores/" + missingID + "/products", wantStatus: http.StatusNotFound},
		{name: "get product", method: http.MethodGet, path: storePath + "/products/" + productID, wantStatus: http.StatusOK, wantBody: `"category":"kemeja_pendek"`},
		{name: "create product requires token", method: http.MethodPost, path: storePath + "/products", body: validProductBody, wantStatus: http.StatusUnauthorized},
		{name: "create product by non-owner", method: http.MethodPost, path: storePath + "/products", user: buyerID, body: validProductBody, wantStatus: http.StatusForbidden, wantCode: "forbidden"},
		{name: "create product by owner", method: http.MethodPost, path: storePath + "/products", user: ownerID, body: validProductBody, wantStatus: http.StatusCreated, wantBody: `"discountPercent":15`},
		{name: "create product discount 100", method: http.MethodPost, path: storePath + "/products", user: ownerID,
			body:       strings.Replace(validProductBody, `"discountPercent": 15`, `"discountPercent": 100`, 1),
			wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"discountPercent"`},
		{name: "create product without photo", method: http.MethodPost, path: storePath + "/products", user: ownerID,
			body:       strings.Replace(validProductBody, `"imageUrl": "https://project.supabase.co/storage/v1/object/public/product-photos/kemeja-tenun.jpg",`, "", 1),
			wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"imageUrl"`},
		{name: "create product external photo rejected", method: http.MethodPost, path: storePath + "/products", user: ownerID,
			body:       strings.Replace(validProductBody, "https://project.supabase.co/storage/v1/object/public/product-photos/kemeja-tenun.jpg", "https://evil.example.com/pixel.jpg", 1),
			wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"imageUrl"`},
		{name: "update product by owner", method: http.MethodPut, path: storePath + "/products/" + productID, user: ownerID, body: validProductBody, wantStatus: http.StatusOK, wantBody: `"colorName":"Biru royal"`},
		{name: "update missing product", method: http.MethodPut, path: storePath + "/products/" + missingID, user: ownerID, body: validProductBody, wantStatus: http.StatusNotFound},
		{name: "delete product by non-owner", method: http.MethodDelete, path: storePath + "/products/" + productID, user: buyerID, wantStatus: http.StatusForbidden},
		{name: "delete product by owner", method: http.MethodDelete, path: storePath + "/products/" + productID, user: ownerID, wantStatus: http.StatusNoContent},

		{name: "theme requires token", method: http.MethodPut, path: storePath + "/theme", body: validThemeBody, wantStatus: http.StatusUnauthorized},
		{name: "theme by non-owner", method: http.MethodPut, path: storePath + "/theme", user: buyerID, body: validThemeBody, wantStatus: http.StatusForbidden, wantCode: "forbidden"},
		{name: "theme by owner", method: http.MethodPut, path: storePath + "/theme", user: ownerID, body: validThemeBody, wantStatus: http.StatusOK,
			wantBody: `"wall_color":"#F4F6FA","floor_style":"beton"`},
		{name: "theme tagline normalized", method: http.MethodPut, path: storePath + "/theme", user: ownerID, body: validThemeBody, wantStatus: http.StatusOK, wantBody: `"tagline":"Lari lebih jauh"`},
		{name: "theme unknown preset", method: http.MethodPut, path: storePath + "/theme", user: ownerID,
			body: strings.Replace(validThemeBody, `"sport"`, `"neon"`, 1), wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"preset"`},
		{name: "theme bad color", method: http.MethodPut, path: storePath + "/theme", user: ownerID,
			body: strings.Replace(validThemeBody, `"#E4572E"`, `"red"`, 1), wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"accent_color"`},
		{name: "theme script logo rejected", method: http.MethodPut, path: storePath + "/theme", user: ownerID,
			body: strings.Replace(validThemeBody, `"logo_url":null`, `"logo_url":"javascript:alert(1)"`, 1), wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"logo_url"`},
		{name: "theme svg logo rejected", method: http.MethodPut, path: storePath + "/theme", user: ownerID,
			body: strings.Replace(validThemeBody, `"logo_url":null`, `"logo_url":"data:image/svg+xml;base64,PHN2Zz4="`, 1), wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"logo_url"`},
		{name: "theme missing store", method: http.MethodPut, path: "/api/v1/stores/" + missingID + "/theme", user: ownerID, body: validThemeBody, wantStatus: http.StatusNotFound},
		{name: "reset theme by owner", method: http.MethodDelete, path: storePath + "/theme", user: ownerID, wantStatus: http.StatusOK, wantBody: `"theme":null`},
		{name: "reset theme by non-owner", method: http.MethodDelete, path: storePath + "/theme", user: buyerID, wantStatus: http.StatusForbidden},

		{name: "update profile requires token", method: http.MethodPut, path: storePath, body: `{"name":"Tenun Baru"}`, wantStatus: http.StatusUnauthorized},
		{name: "update profile by non-owner", method: http.MethodPut, path: storePath, user: buyerID, body: `{"name":"Tenun Baru"}`, wantStatus: http.StatusForbidden},
		{name: "update profile by owner", method: http.MethodPut, path: storePath, user: ownerID,
			body: `{"name":"Tenun Baru","facade_color":"#7A2E3A"}`, wantStatus: http.StatusOK, wantBody: `"facade_color":"#7A2E3A"`},
		{name: "update profile renames store", method: http.MethodPut, path: storePath, user: ownerID, body: `{"name":"  Tenun Baru "}`, wantStatus: http.StatusOK, wantBody: `"name":"Tenun Baru"`},
		{name: "update profile clears photo", method: http.MethodPut, path: storePath, user: ownerID, body: `{"image_url":""}`, wantStatus: http.StatusOK, wantBody: `"image_url":null`},
		{name: "update profile bad color", method: http.MethodPut, path: storePath, user: ownerID, body: `{"facade_color":"merah"}`, wantStatus: http.StatusUnprocessableEntity},

		{name: "list reviews is public", method: http.MethodGet, path: storePath + "/reviews", wantStatus: http.StatusOK, wantBody: `"reviews":[`},
		{name: "list reviews bad limit", method: http.MethodGet, path: storePath + "/reviews?limit=0", wantStatus: http.StatusUnprocessableEntity},
		{name: "create review requires token", method: http.MethodPost, path: storePath + "/reviews", body: `{"rating":5}`, wantStatus: http.StatusUnauthorized},
		{name: "owner cannot review own store", method: http.MethodPost, path: storePath + "/reviews", user: ownerID, body: `{"rating":5}`, wantStatus: http.StatusForbidden},
		{name: "review rating out of range", method: http.MethodPost, path: storePath + "/reviews", user: buyerID, body: `{"rating":6}`, wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"rating"`},
		{name: "create review", method: http.MethodPost, path: storePath + "/reviews", user: buyerID, body: `{"rating":4,"comment":"  Jahitan rapi. "}`, wantStatus: http.StatusCreated, wantBody: `"comment":"Jahitan rapi."`},
		{name: "review missing store", method: http.MethodPost, path: "/api/v1/stores/" + missingID + "/reviews", user: buyerID, body: `{"rating":4}`, wantStatus: http.StatusNotFound},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			server := newTestServer(t)
			req, err := http.NewRequest(test.method, server.URL+test.path, strings.NewReader(test.body))
			if err != nil {
				t.Fatal(err)
			}
			if test.body != "" {
				req.Header.Set("Content-Type", "application/json")
			}
			if test.user != "" {
				req.Header.Set("Authorization", "Bearer "+tokenFor(t, test.user))
			}
			resp, err := server.Client().Do(req)
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()
			var raw json.RawMessage
			_ = json.NewDecoder(resp.Body).Decode(&raw)
			body := string(raw)

			if resp.StatusCode != test.wantStatus {
				t.Fatalf("status = %d, want %d; body %s", resp.StatusCode, test.wantStatus, body)
			}
			if test.wantCode != "" && !strings.Contains(body, `"code":"`+test.wantCode+`"`) {
				t.Fatalf("body %s does not contain code %q", body, test.wantCode)
			}
			if test.wantBody != "" && !strings.Contains(body, test.wantBody) {
				t.Fatalf("body %s does not contain %s", body, test.wantBody)
			}
		})
	}
}

// TestPurgeStoreRoute menguji hapus PERMANEN: hanya pemilik, ditolak (409) bila
// toko sudah punya riwayat pesanan, dan baris toko benar-benar hilang bila boleh.
func TestPurgeStoreRoute(t *testing.T) {
	middleware, err := auth.NewMiddleware(auth.Config{SupabaseURL: testSupabaseURL, JWTSecret: testJWTSecret})
	if err != nil {
		t.Fatal(err)
	}
	repo := newFakeRepo()
	mux := http.NewServeMux()
	Register(mux, repo, middleware.Handler)
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)

	do := func(user string) (int, string) {
		req, err := http.NewRequest(http.MethodDelete, server.URL+"/api/v1/stores/"+storeID+"/permanent", nil)
		if err != nil {
			t.Fatal(err)
		}
		if user != "" {
			req.Header.Set("Authorization", "Bearer "+tokenFor(t, user))
		}
		resp, err := server.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		var raw json.RawMessage
		_ = json.NewDecoder(resp.Body).Decode(&raw)
		return resp.StatusCode, string(raw)
	}

	if status, _ := do(""); status != http.StatusUnauthorized {
		t.Fatalf("purge without token = %d, want 401", status)
	}
	if status, _ := do(buyerID); status != http.StatusForbidden {
		t.Fatalf("purge by non-owner = %d, want 403", status)
	}

	repo.hasOrders[storeID] = true
	status, body := do(ownerID)
	if status != http.StatusConflict || !strings.Contains(body, "store_has_orders") {
		t.Fatalf("purge with orders = %d %s, want 409 store_has_orders", status, body)
	}
	if _, ok := repo.stores[storeID]; !ok {
		t.Fatal("store removed even though it has orders")
	}

	repo.hasOrders[storeID] = false
	status, body = do(ownerID)
	if status != http.StatusOK || !strings.Contains(body, `"purged":true`) {
		t.Fatalf("purge = %d %s, want 200 purged", status, body)
	}
	if _, ok := repo.stores[storeID]; ok {
		t.Fatal("store still present after permanent delete")
	}
}

func TestParseStoreQuery(t *testing.T) {
	tests := []struct {
		name      string
		query     string
		wantErr   string
		wantNear  *NearQuery
		wantLimit int
	}{
		{name: "all stores", query: "", wantLimit: defaultStoreLimit},
		{name: "custom limit", query: "limit=25", wantLimit: 25},
		{name: "near with default radius", query: "lat=-6.9&lng=107.6", wantNear: &NearQuery{Lng: 107.6, Lat: -6.9, RadiusM: defaultNearRadiusM}, wantLimit: defaultStoreLimit},
		{name: "near with radius", query: "lat=-6.9&lng=107.6&radius_m=2500", wantNear: &NearQuery{Lng: 107.6, Lat: -6.9, RadiusM: 2500}, wantLimit: defaultStoreLimit},
		{name: "only lat", query: "lat=-6.9", wantErr: "lat"},
		{name: "latitude out of range", query: "lat=-91&lng=107.6", wantErr: "lat"},
		{name: "longitude not a number", query: "lat=-6.9&lng=east", wantErr: "lat"},
		{name: "radius without point", query: "radius_m=500", wantErr: "radius_m"},
		{name: "radius too large", query: "lat=-6.9&lng=107.6&radius_m=200000", wantErr: "radius_m"},
		{name: "radius zero", query: "lat=-6.9&lng=107.6&radius_m=0", wantErr: "radius_m"},
		{name: "limit too large", query: "limit=501", wantErr: "limit"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/v1/stores?"+test.query, nil)
			query, err := parseStoreQuery(req)
			if test.wantErr != "" {
				validation, ok := err.(*ValidationError)
				if !ok || validation.Field != test.wantErr {
					t.Fatalf("err = %v, want validation error on %q", err, test.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if query.Limit != test.wantLimit {
				t.Fatalf("limit = %d, want %d", query.Limit, test.wantLimit)
			}
			if (query.Near == nil) != (test.wantNear == nil) || (query.Near != nil && *query.Near != *test.wantNear) {
				t.Fatalf("near = %+v, want %+v", query.Near, test.wantNear)
			}
		})
	}
}
