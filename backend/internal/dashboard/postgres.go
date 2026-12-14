package dashboard

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Postgres menyimpan data dashboard di Supabase Postgres + PostGIS. Backend
// memakai koneksi database tepercaya, jadi otorisasi pemilik dilakukan di handler.
type Postgres struct {
	pool *pgxpool.Pool
}

// NewPostgres membungkus pool koneksi yang sudah dibuka.
func NewPostgres(pool *pgxpool.Pool) *Postgres {
	return &Postgres{pool: pool}
}

const reviewColumns = `
    rv.id::text AS id,
    rv.store_id::text AS store_id,
    rv.user_id::text AS user_id,
    coalesce(nullif(btrim(p.full_name), ''), 'Pembeli') AS author_name,
    rv.rating::int AS rating,
    coalesce(rv.comment, '') AS comment,
    rv.created_at AS created_at`

// storeSelect memuat ulasan terbaru per toko dalam satu query lewat LATERAL.
var storeSelect = fmt.Sprintf(`
SELECT
    s.id::text, s.owner_id::text, s.name, s.image_url, s.facade_color, s.address,
    ST_X(s.location::geometry), ST_Y(s.location::geometry),
    s.rating_avg::float8, s.rating_count, s.created_at, s.theme,
    coalesce(recent.reviews, '[]'::json)%%s
FROM public.stores AS s%%s
LEFT JOIN LATERAL (
    SELECT json_agg(to_json(r) ORDER BY r.created_at DESC, r.id) AS reviews
    FROM (
        SELECT %s
        FROM public.store_reviews AS rv
        LEFT JOIN public.profiles AS p ON p.id = rv.user_id
        WHERE rv.store_id = s.id
        ORDER BY rv.created_at DESC, rv.id
        LIMIT %d
    ) AS r
) AS recent ON true`, reviewColumns, storeReviewPreview)

type rowScanner interface {
	Scan(dest ...any) error
}

func scanStore(row rowScanner, withDistance bool) (Store, error) {
	var (
		store       Store
		reviewsJSON []byte
		themeJSON   []byte
		distance    float64
	)
	dest := []any{
		&store.ID, &store.OwnerID, &store.Name, &store.ImageURL, &store.FacadeColor, &store.Address,
		&store.Longitude, &store.Latitude, &store.RatingAvg, &store.RatingCount, &store.CreatedAt,
		&themeJSON, &reviewsJSON,
	}
	if withDistance {
		dest = append(dest, &distance)
	}
	if err := row.Scan(dest...); err != nil {
		return Store{}, err
	}
	store.Location = GeoPoint{Type: "Point", Coordinates: [2]float64{store.Longitude, store.Latitude}}
	if len(themeJSON) > 0 && string(themeJSON) != "null" {
		var theme StoreTheme
		if err := json.Unmarshal(themeJSON, &theme); err != nil {
			return Store{}, fmt.Errorf("decode store theme: %w", err)
		}
		store.Theme = &theme
	}
	store.Reviews = []Review{}
	if err := json.Unmarshal(reviewsJSON, &store.Reviews); err != nil {
		return Store{}, fmt.Errorf("decode store reviews: %w", err)
	}
	if withDistance {
		store.DistanceM = &distance
	}
	return store, nil
}

// ListStores mengembalikan toko aktif. Dengan Near, hanya toko dalam radius
// (ST_DWithin, memakai indeks GiST) yang diurutkan dari terdekat (ST_Distance).
func (p *Postgres) ListStores(ctx context.Context, query StoreQuery) ([]Store, error) {
	var (
		rows pgx.Rows
		err  error
	)
	withDistance := query.Near != nil
	if withDistance {
		sql := fmt.Sprintf(storeSelect,
			",\n    ST_Distance(s.location, origin.point)",
			"\nCROSS JOIN (SELECT ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography AS point) AS origin",
		) + `
WHERE s.is_active AND ST_DWithin(s.location, origin.point, $3)
ORDER BY ST_Distance(s.location, origin.point), s.id
LIMIT $4`
		rows, err = p.pool.Query(ctx, sql, query.Near.Lng, query.Near.Lat, query.Near.RadiusM, query.Limit)
	} else {
		sql := fmt.Sprintf(storeSelect, "", "") + `
WHERE s.is_active
ORDER BY s.created_at, s.id
LIMIT $1`
		rows, err = p.pool.Query(ctx, sql, query.Limit)
	}
	if err != nil {
		return nil, fmt.Errorf("query stores: %w", err)
	}
	defer rows.Close()

	stores := make([]Store, 0)
	for rows.Next() {
		store, err := scanStore(rows, withDistance)
		if err != nil {
			return nil, fmt.Errorf("scan store: %w", err)
		}
		stores = append(stores, store)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate stores: %w", err)
	}
	return stores, nil
}

func (p *Postgres) GetStore(ctx context.Context, storeID string) (Store, error) {
	sql := fmt.Sprintf(storeSelect, "", "") + "\nWHERE s.id = $1 AND s.is_active"
	store, err := scanStore(p.pool.QueryRow(ctx, sql, storeID), false)
	if errors.Is(err, pgx.ErrNoRows) {
		return Store{}, ErrNotFound
	}
	if err != nil {
		return Store{}, fmt.Errorf("get store: %w", err)
	}
	return store, nil
}

// CreateStore membuat toko baru. Maksimal 1 toko aktif per pengguna: guard di
// SQL ini berlaku untuk semua jalur (form manual maupun Virty), dan unique
// index parsial stores_one_active_per_owner menutup celah request paralel.
// Toko yang dinonaktifkan (soft delete) tidak dihitung, jadi pemilik bisa
// membuat toko baru lagi setelah menghapus tokonya.
func (p *Postgres) CreateStore(ctx context.Context, ownerID string, input StoreInput) (Store, error) {
	var storeID string
	err := p.pool.QueryRow(ctx, `
INSERT INTO public.stores (owner_id, name, image_url, facade_color, address, location)
SELECT $1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography
WHERE (SELECT count(*) FROM public.stores WHERE owner_id = $1 AND is_active) = 0
RETURNING id::text`,
		ownerID, input.Name, input.ImageURL, input.FacadeColor, input.Address,
		input.Location.Coordinates[0], input.Location.Coordinates[1],
	).Scan(&storeID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Store{}, ErrStoreLimit
	}
	if err != nil {
		return Store{}, mapWriteError("create store", err)
	}
	return p.GetStore(ctx, storeID)
}

func (p *Postgres) UpdateStore(ctx context.Context, storeID string, input StoreInput) (Store, error) {
	tag, err := p.pool.Exec(ctx, `
UPDATE public.stores
SET name = $2, image_url = $3, facade_color = $4, address = $5,
    location = ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography
WHERE id = $1 AND is_active`,
		storeID, input.Name, input.ImageURL, input.FacadeColor, input.Address,
		input.Location.Coordinates[0], input.Location.Coordinates[1],
	)
	if err != nil {
		return Store{}, mapWriteError("update store", err)
	}
	if tag.RowsAffected() == 0 {
		return Store{}, ErrNotFound
	}
	return p.GetStore(ctx, storeID)
}

// DeleteStore menonaktifkan toko. Produk dan riwayat pesanan tetap tersimpan;
// toko hilang dari peta dan pencarian, dan pemilik bisa membuat toko baru lagi.
func (p *Postgres) DeleteStore(ctx context.Context, storeID string) error {
	tag, err := p.pool.Exec(ctx, `UPDATE public.stores SET is_active = false WHERE id = $1 AND is_active`, storeID)
	if err != nil {
		return mapWriteError("delete store", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// PurgeStore menghapus toko secara PERMANEN (hard delete), berbeda dari
// DeleteStore yang hanya menonaktifkan. Produk, tema, dan ulasan ikut terhapus
// lewat ON DELETE CASCADE, sehingga slot "1 toko aktif" langsung terbuka.
//
// Riwayat pesanan memakai ON DELETE RESTRICT: toko yang sudah pernah menerima
// pesanan TIDAK bisa dihapus permanen dan mendapat ErrStoreHasOrders. Ini
// disengaja — catatan transaksi/pembayaran harus tetap ada. Toko seperti itu
// hanya boleh dinonaktifkan.
//
// Gambar di Cloudinary/Supabase Storage tidak ikut dihapus di sini (aset
// bersifat append-only); berkas yatim itu tidak lagi dirujuk baris mana pun.
func (p *Postgres) PurgeStore(ctx context.Context, storeID string) error {
	tag, err := p.pool.Exec(ctx, `DELETE FROM public.stores WHERE id = $1`, storeID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return ErrStoreHasOrders
		}
		return fmt.Errorf("purge store: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// RestoreStore mengaktifkan kembali toko nonaktif milik ownerID (membatalkan
// soft delete). Toko yang paling baru dinonaktifkan dipulihkan lebih dulu.
// Kepemilikan ditegakkan di SQL lewat owner_id. Batas 1 toko aktif tetap
// berlaku: restore ditolak (ErrStoreLimit) bila pemilik masih punya toko aktif.
func (p *Postgres) RestoreStore(ctx context.Context, ownerID string) (Store, error) {
	var storeID string
	err := p.pool.QueryRow(ctx, `
UPDATE public.stores SET is_active = true
WHERE id = (
    SELECT id FROM public.stores
    WHERE owner_id = $1 AND NOT is_active
      AND NOT EXISTS (
        SELECT 1 FROM public.stores AS active
        WHERE active.owner_id = $1 AND active.is_active
      )
    ORDER BY updated_at DESC, id
    LIMIT 1
)
RETURNING id::text`, ownerID).Scan(&storeID)
	if errors.Is(err, pgx.ErrNoRows) {
		var active int
		if countErr := p.pool.QueryRow(ctx,
			`SELECT count(*) FROM public.stores WHERE owner_id = $1 AND is_active`, ownerID,
		).Scan(&active); countErr != nil {
			return Store{}, fmt.Errorf("restore store: %w", countErr)
		}
		if active > 0 {
			return Store{}, ErrStoreLimit
		}
		return Store{}, ErrNotFound
	}
	if err != nil {
		return Store{}, mapWriteError("restore store", err)
	}
	return p.GetStore(ctx, storeID)
}

func (p *Postgres) UpdateStoreTheme(ctx context.Context, storeID string, theme *StoreTheme) (Store, error) {
	var payload any
	if theme != nil {
		raw, err := json.Marshal(theme)
		if err != nil {
			return Store{}, fmt.Errorf("encode store theme: %w", err)
		}
		payload = string(raw)
	}
	tag, err := p.pool.Exec(ctx,
		`UPDATE public.stores SET theme = $2::jsonb WHERE id = $1 AND is_active`, storeID, payload,
	)
	if err != nil {
		return Store{}, mapWriteError("update store theme", err)
	}
	if tag.RowsAffected() == 0 {
		return Store{}, ErrNotFound
	}
	return p.GetStore(ctx, storeID)
}

func (p *Postgres) StoreOwner(ctx context.Context, storeID string) (string, error) {
	var ownerID string
	err := p.pool.QueryRow(ctx,
		`SELECT owner_id::text FROM public.stores WHERE id = $1 AND is_active`, storeID,
	).Scan(&ownerID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("get store owner: %w", err)
	}
	return ownerID, nil
}

const productColumns = `
    id::text, store_id::text, name, category, price::float8, stock,
    array_to_string(sizes, ', '), discount_percent::float8, color_name, photo_url,
    coalesce(dominant_color, '#FFFFFF'), coalesce(secondary_color, dominant_color, '#FFFFFF'),
    texture_mode, fabric_texture_url, pattern_repeat::float8, video_url, created_at`

func scanProduct(row rowScanner) (Product, error) {
	var (
		product  Product
		category int16
	)
	err := row.Scan(
		&product.ID, &product.StoreID, &product.Name, &category, &product.Price, &product.Stock,
		&product.Sizes, &product.DiscountPercent, &product.ColorName, &product.ImageURL,
		&product.Appearance.PrimaryColor, &product.Appearance.SecondaryColor,
		&product.Appearance.TextureMode, &product.Appearance.PatternTexture, &product.Appearance.PatternRepeat,
		&product.VideoURL, &product.CreatedAt,
	)
	if err != nil {
		return Product{}, err
	}
	id, ok := categoryIDs[category]
	if !ok {
		return Product{}, fmt.Errorf("unknown product category %d", category)
	}
	product.Category = id
	return product, nil
}

func (p *Postgres) ListProducts(ctx context.Context, storeID string) ([]Product, error) {
	if _, err := p.StoreOwner(ctx, storeID); err != nil {
		return nil, err
	}
	rows, err := p.pool.Query(ctx, `
SELECT`+productColumns+`
FROM public.products
WHERE store_id = $1 AND is_active
ORDER BY created_at, id`, storeID)
	if err != nil {
		return nil, fmt.Errorf("query products: %w", err)
	}
	defer rows.Close()

	products := make([]Product, 0)
	for rows.Next() {
		product, err := scanProduct(rows)
		if err != nil {
			return nil, fmt.Errorf("scan product: %w", err)
		}
		products = append(products, product)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate products: %w", err)
	}
	return products, nil
}

func (p *Postgres) GetProduct(ctx context.Context, storeID, productID string) (Product, error) {
	product, err := scanProduct(p.pool.QueryRow(ctx, `
SELECT`+productColumns+`
FROM public.products
WHERE id = $1 AND store_id = $2 AND is_active`, productID, storeID))
	if errors.Is(err, pgx.ErrNoRows) {
		return Product{}, ErrNotFound
	}
	if err != nil {
		return Product{}, fmt.Errorf("get product: %w", err)
	}
	return product, nil
}

func productArgs(input ProductInput) ([]any, error) {
	sizes, err := normalizeSizes(input.Sizes)
	if err != nil {
		return nil, err
	}
	return []any{
		categoryCodes[input.Category], input.Name, input.Price, input.DiscountPercent, sizes, input.Stock,
		input.Appearance.PrimaryColor, input.Appearance.SecondaryColor, input.Appearance.TextureMode,
		input.Appearance.PatternTexture, input.Appearance.PatternRepeat, input.ColorName, input.ImageURL,
	}, nil
}

func (p *Postgres) CreateProduct(ctx context.Context, storeID string, input ProductInput) (Product, error) {
	args, err := productArgs(input)
	if err != nil {
		return Product{}, err
	}
	product, err := scanProduct(p.pool.QueryRow(ctx, `
INSERT INTO public.products (
    category, name, price, discount_percent, sizes, stock,
    dominant_color, secondary_color, texture_mode, fabric_texture_url, pattern_repeat, color_name, photo_url, store_id
)
VALUES ($1, $2, $3::numeric, $4::numeric, $5, $6, $7, $8, $9, $10, $11::float8, $12, $13, $14)
RETURNING`+productColumns, append(args, storeID)...))
	if err != nil {
		return Product{}, mapWriteError("create product", err)
	}
	return product, nil
}

func (p *Postgres) SetProductVideo(ctx context.Context, storeID, productID string, videoURL *string) (Product, error) {
	product, err := scanProduct(p.pool.QueryRow(ctx, `
UPDATE public.products
SET video_url = $1
WHERE id = $2 AND store_id = $3 AND is_active
RETURNING`+productColumns, videoURL, productID, storeID))
	if errors.Is(err, pgx.ErrNoRows) {
		return Product{}, ErrNotFound
	}
	if err != nil {
		return Product{}, mapWriteError("set product video", err)
	}
	return product, nil
}

func (p *Postgres) UpdateProduct(ctx context.Context, storeID, productID string, input ProductInput) (Product, error) {
	args, err := productArgs(input)
	if err != nil {
		return Product{}, err
	}
	product, err := scanProduct(p.pool.QueryRow(ctx, `
UPDATE public.products
SET category = $1, name = $2, price = $3::numeric, discount_percent = $4::numeric, sizes = $5, stock = $6,
    dominant_color = $7, secondary_color = $8, texture_mode = $9, fabric_texture_url = $10,
    pattern_repeat = $11::float8, color_name = $12, photo_url = coalesce($13, photo_url)
WHERE id = $14 AND store_id = $15 AND is_active
RETURNING`+productColumns, append(args, productID, storeID)...))
	if errors.Is(err, pgx.ErrNoRows) {
		return Product{}, ErrNotFound
	}
	if err != nil {
		return Product{}, mapWriteError("update product", err)
	}
	return product, nil
}

// DeleteProduct menonaktifkan produk; order_items tetap merujuk ke baris aslinya.
func (p *Postgres) DeleteProduct(ctx context.Context, storeID, productID string) error {
	tag, err := p.pool.Exec(ctx, `
UPDATE public.products SET is_active = false
WHERE id = $1 AND store_id = $2 AND is_active`, productID, storeID)
	if err != nil {
		return fmt.Errorf("delete product: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// RestoreProducts mengaktifkan kembali produk nonaktif yang cocok dengan filter
// nama/kategori (keyword & category kosong = semua) di sebuah toko, maksimal 100
// per panggilan. Penghapusan produk bersifat soft delete, jadi ini membatalkannya.
func (p *Postgres) RestoreProducts(ctx context.Context, storeID, keyword, category string) ([]Product, error) {
	where := []string{"store_id = $1", "NOT is_active"}
	args := []any{storeID}
	add := func(clause string, value any) {
		args = append(args, value)
		where = append(where, strings.ReplaceAll(clause, "$?", fmt.Sprintf("$%d", len(args))))
	}
	if keyword != "" {
		pattern := "%" + strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(keyword) + "%"
		add("name ILIKE $?", pattern)
	}
	if category != "" {
		code, ok := categoryCodes[category]
		if !ok {
			return []Product{}, nil
		}
		add("category = $?", code)
	}
	idSQL := "SELECT id::text FROM public.products WHERE " + strings.Join(where, " AND ") +
		" ORDER BY updated_at DESC, id LIMIT 100"
	rows, err := p.pool.Query(ctx, idSQL, args...)
	if err != nil {
		return nil, fmt.Errorf("select inactive products: %w", err)
	}
	ids := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan inactive product id: %w", err)
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate inactive products: %w", err)
	}
	if len(ids) == 0 {
		return []Product{}, nil
	}
	updated, err := p.pool.Query(ctx,
		`UPDATE public.products SET is_active = true WHERE id = ANY($1::uuid[]) RETURNING `+productColumns, ids)
	if err != nil {
		return nil, fmt.Errorf("restore products: %w", err)
	}
	defer updated.Close()
	products := make([]Product, 0, len(ids))
	for updated.Next() {
		product, err := scanProduct(updated)
		if err != nil {
			return nil, fmt.Errorf("scan restored product: %w", err)
		}
		products = append(products, product)
	}
	return products, updated.Err()
}

func scanReview(row rowScanner) (Review, error) {
	var review Review
	err := row.Scan(&review.ID, &review.StoreID, &review.UserID, &review.AuthorName,
		&review.Rating, &review.Comment, &review.CreatedAt)
	return review, err
}

func (p *Postgres) ListReviews(ctx context.Context, storeID string, limit int) ([]Review, error) {
	if _, err := p.StoreOwner(ctx, storeID); err != nil {
		return nil, err
	}
	rows, err := p.pool.Query(ctx, `
SELECT`+reviewColumns+`
FROM public.store_reviews AS rv
LEFT JOIN public.profiles AS p ON p.id = rv.user_id
WHERE rv.store_id = $1
ORDER BY rv.created_at DESC, rv.id
LIMIT $2`, storeID, limit)
	if err != nil {
		return nil, fmt.Errorf("query reviews: %w", err)
	}
	defer rows.Close()

	reviews := make([]Review, 0)
	for rows.Next() {
		review, err := scanReview(rows)
		if err != nil {
			return nil, fmt.Errorf("scan review: %w", err)
		}
		reviews = append(reviews, review)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate reviews: %w", err)
	}
	return reviews, nil
}

// UpsertReview menyimpan satu ulasan per pengguna per toko; ulasan ulang
// memperbarui ulasan sebelumnya. Trigger 0001 menghitung ulang rating_avg.
func (p *Postgres) UpsertReview(ctx context.Context, storeID, userID string, input ReviewInput) (Review, error) {
	var reviewID string
	err := p.pool.QueryRow(ctx, `
INSERT INTO public.store_reviews (store_id, user_id, rating, comment)
SELECT s.id, $2, $3, nullif($4, '')
FROM public.stores AS s
WHERE s.id = $1 AND s.is_active
ON CONFLICT (store_id, user_id) DO UPDATE
SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, created_at = now()
RETURNING id::text`, storeID, userID, input.Rating, input.Comment).Scan(&reviewID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Review{}, ErrNotFound
	}
	if err != nil {
		return Review{}, mapWriteError("upsert review", err)
	}
	review, err := scanReview(p.pool.QueryRow(ctx, `
SELECT`+reviewColumns+`
FROM public.store_reviews AS rv
LEFT JOIN public.profiles AS p ON p.id = rv.user_id
WHERE rv.id = $1`, reviewID))
	if err != nil {
		return Review{}, fmt.Errorf("read review: %w", err)
	}
	return review, nil
}

func mapWriteError(action string, err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23503": // foreign_key_violation
			if pgErr.ConstraintName == "stores_owner_id_fkey" || pgErr.ConstraintName == "store_reviews_user_id_fkey" {
				return ErrUnknownUser
			}
			return ErrNotFound
		case "23505": // unique_violation
			if pgErr.ConstraintName == "stores_one_active_per_owner" {
				return ErrStoreLimit
			}
		case "23514": // check_violation
			return invalid(pgErr.ConstraintName, "Data melanggar batasan database.")
		}
	}
	return fmt.Errorf("%s: %w", action, err)
}

// Ping memastikan database dapat dijangkau saat server dinyalakan.
func (p *Postgres) Ping(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	return p.pool.Ping(ctx)
}
