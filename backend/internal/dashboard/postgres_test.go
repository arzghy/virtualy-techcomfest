package dashboard

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"net/url"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Integration test PostGIS. Jalankan dengan koneksi admin ke PostgreSQL yang
// memiliki ekstensi PostGIS, misalnya:
//
//	TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres go test ./...
//
// Test membuat satu database sementara virtualy_it_<acak> per eksekusi paket,
// menjalankan migrasi supabase/migrations di atasnya, mengosongkan data di
// antara test, lalu menghapus database itu di TestMain.
var integration struct {
	once    sync.Once
	pool    *pgxpool.Pool
	err     error
	cleanup func()
}

func TestMain(m *testing.M) {
	code := m.Run()
	if integration.cleanup != nil {
		integration.cleanup()
	}
	os.Exit(code)
}

func setupIntegrationDatabase(adminURL string) (*pgxpool.Pool, func(), error) {
	ctx := context.Background()
	suffix := make([]byte, 4)
	if _, err := rand.Read(suffix); err != nil {
		return nil, nil, err
	}
	dbName := "virtualy_it_" + hex.EncodeToString(suffix)

	admin, err := pgx.Connect(ctx, adminURL)
	if err != nil {
		return nil, nil, fmt.Errorf("connect admin database: %w", err)
	}
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+dbName); err != nil {
		admin.Close(ctx)
		return nil, nil, fmt.Errorf("create test database: %w", err)
	}
	var pool *pgxpool.Pool
	cleanup := func() {
		if pool != nil {
			pool.Close()
		}
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if _, err := admin.Exec(cleanupCtx, "DROP DATABASE IF EXISTS "+dbName+" WITH (FORCE)"); err != nil {
			fmt.Fprintf(os.Stderr, "drop test database %s: %v\n", dbName, err)
		}
		admin.Close(cleanupCtx)
	}

	parsed, err := url.Parse(adminURL)
	if err != nil {
		cleanup()
		return nil, nil, err
	}
	parsed.Path = "/" + dbName
	testURL := parsed.String()

	migrate, err := pgx.Connect(ctx, testURL)
	if err != nil {
		cleanup()
		return nil, nil, err
	}
	defer migrate.Close(ctx)
	files := []string{
		filepath.Join("testdata", "supabase_stub.sql"),
		filepath.Join("..", "..", "..", "supabase", "migrations", "0001_initial.sql"),
		filepath.Join("..", "..", "..", "supabase", "migrations", "0003_dashboard_api.sql"),
		filepath.Join("..", "..", "..", "supabase", "migrations", "0008_store_limit.sql"),
	}
	for _, file := range files {
		sql, err := os.ReadFile(file)
		if err != nil {
			cleanup()
			return nil, nil, err
		}
		if _, err := migrate.PgConn().Exec(ctx, string(sql)).ReadAll(); err != nil {
			cleanup()
			return nil, nil, fmt.Errorf("apply %s: %w", file, err)
		}
	}

	pool, err = pgxpool.New(ctx, testURL)
	if err != nil {
		cleanup()
		return nil, nil, err
	}
	return pool, cleanup, nil
}

func newIntegrationRepo(t *testing.T) (*Postgres, *pgxpool.Pool) {
	t.Helper()
	adminURL := os.Getenv("TEST_DATABASE_URL")
	if adminURL == "" {
		t.Skip("TEST_DATABASE_URL tidak diisi; integration test PostGIS dilewati")
	}
	integration.once.Do(func() {
		integration.pool, integration.cleanup, integration.err = setupIntegrationDatabase(adminURL)
	})
	if integration.err != nil {
		t.Fatal(integration.err)
	}
	// auth.users CASCADE ikut mengosongkan users, profiles, stores, ulasan, dan produk.
	if _, err := integration.pool.Exec(context.Background(), "TRUNCATE auth.users CASCADE"); err != nil {
		t.Fatalf("reset test data: %v", err)
	}
	return NewPostgres(integration.pool), integration.pool
}

func seedUser(t *testing.T, pool *pgxpool.Pool, id, email, fullName string) {
	t.Helper()
	_, err := pool.Exec(context.Background(),
		`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, jsonb_build_object('full_name', $3::text))`,
		id, email, fullName)
	if err != nil {
		t.Fatalf("seed user: %v", err)
	}
}

func mustStore(t *testing.T, repo *Postgres, owner, name string, lng, lat float64) Store {
	t.Helper()
	input := StoreInput{Name: name, Address: "Jl. " + name, Location: GeoPoint{Type: "Point", Coordinates: [2]float64{lng, lat}}}
	if err := input.Normalize(); err != nil {
		t.Fatal(err)
	}
	store, err := repo.CreateStore(context.Background(), owner, input)
	if err != nil {
		t.Fatalf("create store %s: %v", name, err)
	}
	return store
}

func TestPostgresStoresNearPoint(t *testing.T) {
	repo, pool := newIntegrationRepo(t)
	ctx := context.Background()
	seedUser(t, pool, ownerID, "owner@example.com", "Pemilik Toko")
	// Batas 1 toko aktif per pengguna: setiap toko memakai pemilik berbeda.
	const ownerBraga = "33333333-3333-4333-8333-333333333333"
	const ownerMenteng = "44444444-4444-4444-8444-444444444444"
	seedUser(t, pool, ownerBraga, "braga@example.com", "Pemilik Braga")
	seedUser(t, pool, ownerMenteng, "menteng@example.com", "Pemilik Menteng")

	dago := mustStore(t, repo, ownerID, "Tenun Dago", 107.61362, -6.88531)
	braga := mustStore(t, repo, ownerBraga, "Kemeja Braga", 107.60932, -6.91751)
	jakarta := mustStore(t, repo, ownerMenteng, "Batik Menteng", 106.8456, -6.2088)

	if braga.Location.Coordinates != [2]float64{107.60932, -6.91751} || braga.Longitude != 107.60932 || braga.Latitude != -6.91751 {
		t.Fatalf("location did not round-trip as [lng, lat]: %+v", braga.Location)
	}
	if braga.OwnerID != ownerBraga || braga.RatingCount != 0 || len(braga.Reviews) != 0 {
		t.Fatalf("unexpected new store: %+v", braga)
	}

	tests := []struct {
		name    string
		query   StoreQuery
		wantIDs []string
	}{
		{name: "all stores by creation", query: StoreQuery{Limit: 10}, wantIDs: []string{dago.ID, braga.ID, jakarta.ID}},
		{name: "5 km around Braga, nearest first", query: StoreQuery{Limit: 10, Near: &NearQuery{Lng: 107.60932, Lat: -6.91751, RadiusM: 5000}}, wantIDs: []string{braga.ID, dago.ID}},
		{name: "500 m around Braga", query: StoreQuery{Limit: 10, Near: &NearQuery{Lng: 107.6094, Lat: -6.9176, RadiusM: 500}}, wantIDs: []string{braga.ID}},
		{name: "around Jakarta", query: StoreQuery{Limit: 10, Near: &NearQuery{Lng: 106.85, Lat: -6.21, RadiusM: 2000}}, wantIDs: []string{jakarta.ID}},
		{name: "empty ocean", query: StoreQuery{Limit: 10, Near: &NearQuery{Lng: 90, Lat: -20, RadiusM: 100000}}, wantIDs: []string{}},
		{name: "limit applies after ordering", query: StoreQuery{Limit: 1, Near: &NearQuery{Lng: 107.6136, Lat: -6.8853, RadiusM: 100000}}, wantIDs: []string{dago.ID}},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			stores, err := repo.ListStores(ctx, test.query)
			if err != nil {
				t.Fatal(err)
			}
			got := make([]string, len(stores))
			for i, store := range stores {
				got[i] = store.ID
				if test.query.Near != nil && store.DistanceM == nil {
					t.Fatalf("distance_m missing for %s", store.Name)
				}
				if test.query.Near == nil && store.DistanceM != nil {
					t.Fatalf("distance_m set without a point for %s", store.Name)
				}
			}
			if len(got) != len(test.wantIDs) {
				t.Fatalf("ids = %v, want %v", got, test.wantIDs)
			}
			for i := range got {
				if got[i] != test.wantIDs[i] {
					t.Fatalf("ids = %v, want %v", got, test.wantIDs)
				}
			}
		})
	}

	// ST_Distance pada geography harus mendekati jarak Haversine Dago-Braga (~3,6 km).
	stores, err := repo.ListStores(ctx, StoreQuery{Limit: 10, Near: &NearQuery{Lng: 107.60932, Lat: -6.91751, RadiusM: 5000}})
	if err != nil {
		t.Fatal(err)
	}
	want := haversineMeters(107.60932, -6.91751, 107.61362, -6.88531)
	if got := *stores[1].DistanceM; math.Abs(got-want)/want > 0.01 {
		t.Fatalf("distance = %.1f m, want about %.1f m", got, want)
	}
}

func haversineMeters(lng1, lat1, lng2, lat2 float64) float64 {
	toRad := func(deg float64) float64 { return deg * math.Pi / 180 }
	dLat, dLng := toRad(lat2-lat1), toRad(lng2-lng1)
	h := math.Pow(math.Sin(dLat/2), 2) + math.Cos(toRad(lat1))*math.Cos(toRad(lat2))*math.Pow(math.Sin(dLng/2), 2)
	return 2 * 6371008.8 * math.Asin(math.Min(1, math.Sqrt(h)))
}

func TestPostgresCreateStoreUnknownOwner(t *testing.T) {
	repo, _ := newIntegrationRepo(t)
	input := StoreInput{Name: "Tanpa Profil", Address: "Bandung", Location: GeoPoint{Type: "Point", Coordinates: [2]float64{107.6, -6.9}}}
	if err := input.Normalize(); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.CreateStore(context.Background(), missingID, input); !errors.Is(err, ErrUnknownUser) {
		t.Fatalf("err = %v, want ErrUnknownUser", err)
	}
}

func TestPostgresStoreLimitOneActivePerOwner(t *testing.T) {
	repo, pool := newIntegrationRepo(t)
	ctx := context.Background()
	seedUser(t, pool, ownerID, "owner@example.com", "Pemilik Toko")
	first := mustStore(t, repo, ownerID, "Toko Pertama", 107.6, -6.9)

	secondInput := StoreInput{Name: "Toko Kedua", Address: "Jl. Kedua", Location: GeoPoint{Type: "Point", Coordinates: [2]float64{107.61, -6.91}}}
	if err := secondInput.Normalize(); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.CreateStore(ctx, ownerID, secondInput); !errors.Is(err, ErrStoreLimit) {
		t.Fatalf("second active store: err = %v, want ErrStoreLimit", err)
	}

	// Soft delete membuka slot untuk toko baru.
	if err := repo.DeleteStore(ctx, first.ID); err != nil {
		t.Fatal(err)
	}
	second, err := repo.CreateStore(ctx, ownerID, secondInput)
	if err != nil {
		t.Fatalf("create after delete: %v", err)
	}

	// Restore ditolak selama masih ada toko aktif.
	if _, err := repo.RestoreStore(ctx, ownerID); !errors.Is(err, ErrStoreLimit) {
		t.Fatalf("restore with active store: err = %v, want ErrStoreLimit", err)
	}

	// Setelah toko aktif dihapus, restore memulihkan toko yang paling baru
	// dinonaktifkan (updated_at trigger).
	if err := repo.DeleteStore(ctx, second.ID); err != nil {
		t.Fatal(err)
	}
	restored, err := repo.RestoreStore(ctx, ownerID)
	if err != nil {
		t.Fatalf("restore after delete: %v", err)
	}
	if restored.ID != second.ID || restored.OwnerID != ownerID {
		t.Fatalf("restored = %+v, want second store %s", restored, second.ID)
	}
	if _, err := repo.RestoreStore(ctx, ownerID); !errors.Is(err, ErrStoreLimit) {
		t.Fatalf("restore twice: err = %v, want ErrStoreLimit", err)
	}
}

func TestPostgresProductsCRUD(t *testing.T) {
	repo, pool := newIntegrationRepo(t)
	ctx := context.Background()
	seedUser(t, pool, ownerID, "owner@example.com", "Pemilik Toko")
	store := mustStore(t, repo, ownerID, "Batik Riau 47", 107.61998, -6.90402)

	input := ProductInput{
		Name: "Kemeja batik Kawung", Category: "kemeja_pendek", Price: 299000, Stock: 9,
		Sizes: "M, L , XL, M", DiscountPercent: 10, ColorName: ptr("Cokelat sogan"),
		Appearance: Appearance{
			PrimaryColor: "#7a4b2a", SecondaryColor: "#D9CDBB", TextureMode: "pattern",
			PatternTexture: ptr("data:image/png;base64,iVBORw0KGgo="), PatternRepeat: ptr(3.5),
		},
	}
	if err := input.Normalize(); err != nil {
		t.Fatal(err)
	}
	created, err := repo.CreateProduct(ctx, store.ID, input)
	if err != nil {
		t.Fatal(err)
	}
	checks := []struct {
		name string
		ok   bool
	}{
		{"store id", created.StoreID == store.ID},
		{"category", created.Category == "kemeja_pendek"},
		{"price", created.Price == 299000},
		{"sizes", created.Sizes == "M, L, XL"},
		{"discount", created.DiscountPercent == 10},
		{"color name", created.ColorName != nil && *created.ColorName == "Cokelat sogan"},
		{"primary color", created.Appearance.PrimaryColor == "#7A4B2A"},
		{"texture mode", created.Appearance.TextureMode == "pattern"},
		{"pattern texture", created.Appearance.PatternTexture != nil},
		{"pattern repeat", created.Appearance.PatternRepeat != nil && *created.Appearance.PatternRepeat == 3.5},
	}
	for _, check := range checks {
		if !check.ok {
			t.Fatalf("created product %s mismatch: %+v", check.name, created)
		}
	}

	input.Name = "Kemeja batik Parang"
	input.DiscountPercent = 99
	input.ColorName = nil
	input.Appearance.PatternTexture = nil
	input.Appearance.PatternRepeat = nil
	updated, err := repo.UpdateProduct(ctx, store.ID, created.ID, input)
	if err != nil {
		t.Fatal(err)
	}
	if updated.Name != "Kemeja batik Parang" || updated.DiscountPercent != 99 || updated.ColorName != nil || updated.Appearance.PatternTexture != nil {
		t.Fatalf("update not applied: %+v", updated)
	}

	if _, err := repo.UpdateProduct(ctx, missingID, created.ID, input); !errors.Is(err, ErrNotFound) {
		t.Fatalf("update through another store: err = %v, want ErrNotFound", err)
	}

	products, err := repo.ListProducts(ctx, store.ID)
	if err != nil || len(products) != 1 {
		t.Fatalf("list = %v, %v", products, err)
	}

	// Batas diskon 0-99 juga ditegakkan oleh database, bukan hanya oleh API.
	_, err = pool.Exec(ctx, `UPDATE public.products SET discount_percent = 100 WHERE id = $1`, created.ID)
	if err == nil {
		t.Fatal("database accepted discount_percent = 100")
	}

	if err := repo.DeleteProduct(ctx, store.ID, created.ID); err != nil {
		t.Fatal(err)
	}
	if err := repo.DeleteProduct(ctx, store.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("second delete: err = %v, want ErrNotFound", err)
	}
	if _, err := repo.GetProduct(ctx, store.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("get deleted product: err = %v, want ErrNotFound", err)
	}
	if products, _ := repo.ListProducts(ctx, store.ID); len(products) != 0 {
		t.Fatalf("deleted product still listed: %+v", products)
	}
	if _, err := repo.ListProducts(ctx, missingID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("list products of missing store: err = %v", err)
	}
}

func TestPostgresReviewsUpdateRating(t *testing.T) {
	repo, pool := newIntegrationRepo(t)
	ctx := context.Background()
	seedUser(t, pool, ownerID, "owner@example.com", "Pemilik Toko")
	seedUser(t, pool, buyerID, "rani@example.com", "Rani P.")
	const otherBuyer = "77777777-7777-4777-8777-777777777777"
	seedUser(t, pool, otherBuyer, "bima@example.com", "")
	store := mustStore(t, repo, ownerID, "Tenun Dago", 107.61362, -6.88531)

	steps := []struct {
		name      string
		user      string
		input     ReviewInput
		wantAvg   float64
		wantCount int
		wantName  string
	}{
		{name: "first review", user: buyerID, input: ReviewInput{Rating: 5, Comment: "Jahitan rapi."}, wantAvg: 5, wantCount: 1, wantName: "Rani P."},
		{name: "second reviewer", user: otherBuyer, input: ReviewInput{Rating: 4}, wantAvg: 4.5, wantCount: 2, wantName: "bima"},
		{name: "re-review replaces earlier one", user: buyerID, input: ReviewInput{Rating: 2, Comment: "Ukuran kecil."}, wantAvg: 3, wantCount: 2, wantName: "Rani P."},
	}
	for _, step := range steps {
		t.Run(step.name, func(t *testing.T) {
			review, err := repo.UpsertReview(ctx, store.ID, step.user, step.input)
			if err != nil {
				t.Fatal(err)
			}
			if review.AuthorName != step.wantName || review.Rating != step.input.Rating || review.Comment != step.input.Comment {
				t.Fatalf("review = %+v", review)
			}
			updated, err := repo.GetStore(ctx, store.ID)
			if err != nil {
				t.Fatal(err)
			}
			if updated.RatingAvg != step.wantAvg || updated.RatingCount != step.wantCount || len(updated.Reviews) != step.wantCount {
				t.Fatalf("rating = %.2f (%d, %d embedded), want %.2f (%d)",
					updated.RatingAvg, updated.RatingCount, len(updated.Reviews), step.wantAvg, step.wantCount)
			}
		})
	}

	reviews, err := repo.ListReviews(ctx, store.ID, 1)
	if err != nil || len(reviews) != 1 || reviews[0].UserID != buyerID {
		t.Fatalf("latest review = %+v, %v", reviews, err)
	}
	if _, err := repo.UpsertReview(ctx, missingID, buyerID, ReviewInput{Rating: 3}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("review missing store: err = %v", err)
	}
	if _, err := repo.UpsertReview(ctx, store.ID, missingID, ReviewInput{Rating: 3}); !errors.Is(err, ErrUnknownUser) {
		t.Fatalf("review by unknown user: err = %v", err)
	}
}
