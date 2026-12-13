package virty

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Postgres membaca data lintas toko untuk tool Virty.
type Postgres struct {
	pool *pgxpool.Pool
}

// NewPostgres membungkus pool koneksi yang sudah dibuka.
func NewPostgres(pool *pgxpool.Pool) *Postgres {
	return &Postgres{pool: pool}
}

// likePattern meloloskan wildcard agar kata kunci dicari apa adanya.
func likePattern(value string) string {
	replacer := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return "%" + replacer.Replace(value) + "%"
}

// finalPriceSQL sama dengan finalPrice() di catalog.ts (pembulatan setengah ke atas).
const finalPriceSQL = `round(p.price * (1 - least(99, greatest(0, p.discount_percent)) / 100))::bigint`

const productHitSelect = `
SELECT p.id::text, p.store_id::text, s.name, p.name, p.category, p.price::float8, p.discount_percent::float8,
       ` + finalPriceSQL + `, coalesce(p.sizes, '{}'), coalesce(p.color_name, ''),
       coalesce(p.dominant_color, '#FFFFFF'), p.photo_url, p.stock
FROM public.products AS p
JOIN public.stores AS s ON s.id = p.store_id AND s.is_active`

func scanProductHits(rows pgx.Rows) ([]ProductHit, error) {
	defer rows.Close()
	hits := make([]ProductHit, 0)
	for rows.Next() {
		var (
			hit      ProductHit
			category int16
		)
		if err := rows.Scan(&hit.ID, &hit.StoreID, &hit.StoreName, &hit.Name, &category, &hit.Price,
			&hit.DiscountPercent, &hit.FinalPrice, &hit.Sizes, &hit.ColorName, &hit.PrimaryColor, &hit.ImageURL, &hit.Stock); err != nil {
			return nil, fmt.Errorf("scan product: %w", err)
		}
		hit.Category = categoryID(category)
		hits = append(hits, hit)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate products: %w", err)
	}
	return hits, nil
}

var productOrder = map[string]string{
	"cheapest":         "final_price ASC, p.created_at DESC",
	"expensive":        "final_price DESC, p.created_at DESC",
	"highest_discount": "p.discount_percent DESC, final_price ASC",
	"newest":           "p.created_at DESC",
}

func (p *Postgres) SearchProducts(ctx context.Context, filter ProductFilter) ([]ProductHit, error) {
	where := []string{"p.is_active"}
	args := []any{}
	add := func(clause string, value any) {
		args = append(args, value)
		where = append(where, strings.ReplaceAll(clause, "$?", fmt.Sprintf("$%d", len(args))))
	}
	if filter.ID != "" {
		add("p.id = $?::uuid", filter.ID)
	}
	if filter.Query != "" {
		add(`(p.name ILIKE $? OR coalesce(p.color_name, '') ILIKE $?)`, likePattern(filter.Query))
	}
	if code, ok := categoryCode(filter.Category); ok {
		add("p.category = $?", code)
	}
	if filter.MinPrice != nil {
		add(finalPriceSQL+" >= $?", *filter.MinPrice)
	}
	if filter.MaxPrice != nil {
		add(finalPriceSQL+" <= $?", *filter.MaxPrice)
	}
	if filter.OnlyDiscounted {
		where = append(where, "p.discount_percent > 0")
	}
	if filter.Size != "" {
		add("EXISTS (SELECT 1 FROM unnest(p.sizes) AS z(size) WHERE upper(btrim(z.size)) = upper($?))", filter.Size)
	}
	if filter.Color != "" {
		add("coalesce(p.color_name, '') ILIKE $?", likePattern(filter.Color))
	}
	if filter.InStockOnly {
		where = append(where, "p.stock > 0")
	}
	if len(filter.StoreIDs) > 0 {
		add("p.store_id = ANY($?::uuid[])", filter.StoreIDs)
	}
	order, ok := productOrder[filter.SortBy]
	if !ok {
		order = productOrder["newest"]
	}
	limit := filter.Limit
	if limit < 1 || limit > maxSearchLimit {
		limit = 10
	}
	args = append(args, limit)
	sql := strings.Replace(productHitSelect, "::bigint,", "::bigint AS final_price,", 1) +
		"\nWHERE " + strings.Join(where, " AND ") +
		"\nORDER BY " + order + ", p.id" +
		fmt.Sprintf("\nLIMIT $%d", len(args))
	rows, err := p.pool.Query(ctx, sql, args...)
	if err != nil {
		return nil, fmt.Errorf("search products: %w", err)
	}
	return scanProductHits(rows)
}

const storeHitColumns = `
SELECT s.id::text, s.name, s.image_url, s.address,
       ST_Y(s.location::geometry), ST_X(s.location::geometry),
       s.rating_avg::float8, s.rating_count,
       (SELECT count(*) FROM public.products AS p WHERE p.store_id = s.id AND p.is_active)::int`

func scanStoreHit(row interface{ Scan(...any) error }, withDistance bool) (StoreHit, error) {
	var (
		hit      StoreHit
		distance *float64
	)
	dest := []any{&hit.ID, &hit.Name, &hit.ImageURL, &hit.Address, &hit.Latitude, &hit.Longitude,
		&hit.RatingAvg, &hit.RatingCount, &hit.ProductCount}
	if withDistance {
		dest = append(dest, &distance)
	}
	if err := row.Scan(dest...); err != nil {
		return StoreHit{}, err
	}
	if distance != nil {
		km := float64(int64(*distance/10+0.5)) / 100 // dibulatkan ke 10 meter
		hit.DistanceKm = &km
	}
	return hit, nil
}

var storeOrder = map[string]string{
	"highest_rating": "s.rating_avg DESC, s.rating_count DESC",
	"most_reviews":   "s.rating_count DESC, s.rating_avg DESC",
	"newest":         "s.created_at DESC",
}

func (p *Postgres) SearchStores(ctx context.Context, filter StoreFilter) ([]StoreHit, error) {
	where := []string{"s.is_active"}
	args := []any{}
	next := func(value any) string {
		args = append(args, value)
		return fmt.Sprintf("$%d", len(args))
	}
	columns := storeHitColumns
	from := "\nFROM public.stores AS s"
	withDistance := filter.NearLat != nil && filter.NearLng != nil
	if withDistance {
		point := fmt.Sprintf("ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography", next(*filter.NearLng), next(*filter.NearLat))
		from += "\nCROSS JOIN (SELECT " + point + " AS point) AS origin"
		columns += ",\n       ST_Distance(s.location, origin.point)"
		where = append(where, "ST_DWithin(s.location, origin.point, "+next(filter.RadiusKm*1000)+")")
	}
	if filter.Query != "" {
		placeholder := next(likePattern(filter.Query))
		where = append(where, "(s.name ILIKE "+placeholder+" OR s.address ILIKE "+placeholder+")")
	}
	if filter.Region != "" {
		where = append(where, "s.address ILIKE "+next(likePattern(filter.Region)))
	}
	if filter.MinRating != nil {
		where = append(where, "s.rating_avg >= "+next(*filter.MinRating))
	}
	if code, ok := categoryCode(filter.HasCategory); ok {
		where = append(where, "EXISTS (SELECT 1 FROM public.products AS p WHERE p.store_id = s.id AND p.is_active AND p.category = "+next(code)+")")
	}
	order, ok := storeOrder[filter.SortBy]
	switch {
	case withDistance && (filter.SortBy == "nearest" || !ok):
		order = "ST_Distance(s.location, origin.point)"
	case !ok:
		order = storeOrder["highest_rating"]
	}
	limit := filter.Limit
	if limit < 1 || limit > maxSearchLimit {
		limit = 10
	}
	sql := columns + from + "\nWHERE " + strings.Join(where, " AND ") + "\nORDER BY " + order + ", s.id\nLIMIT " + next(limit)
	rows, err := p.pool.Query(ctx, sql, args...)
	if err != nil {
		return nil, fmt.Errorf("search stores: %w", err)
	}
	defer rows.Close()
	hits := make([]StoreHit, 0)
	for rows.Next() {
		hit, err := scanStoreHit(rows, withDistance)
		if err != nil {
			return nil, fmt.Errorf("scan store: %w", err)
		}
		hits = append(hits, hit)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate stores: %w", err)
	}
	return hits, nil
}

func (p *Postgres) StoreDetail(ctx context.Context, storeID, storeName string) (StoreDetail, error) {
	var (
		row pgx.Row
	)
	if storeID != "" {
		row = p.pool.QueryRow(ctx, storeHitColumns+"\nFROM public.stores AS s WHERE s.is_active AND s.id = $1::uuid", storeID)
	} else {
		// Nama persis lebih diutamakan daripada yang hanya mengandung kata kunci.
		row = p.pool.QueryRow(ctx, storeHitColumns+`
FROM public.stores AS s
WHERE s.is_active AND s.name ILIKE $1
ORDER BY (lower(s.name) = lower($2)) DESC, s.rating_count DESC, s.id
LIMIT 1`, likePattern(storeName), storeName)
	}
	store, err := scanStoreHit(row, false)
	if errors.Is(err, pgx.ErrNoRows) {
		return StoreDetail{}, ErrNotFound
	}
	if err != nil {
		return StoreDetail{}, fmt.Errorf("get store: %w", err)
	}
	detail := StoreDetail{Store: store, Reviews: []ReviewSnippet{}, Categories: map[string]int{}}

	rows, err := p.pool.Query(ctx, `
SELECT coalesce(nullif(btrim(pr.full_name), ''), 'Pembeli'), rv.rating::int, coalesce(rv.comment, ''),
       to_char(rv.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
FROM public.store_reviews AS rv
LEFT JOIN public.profiles AS pr ON pr.id = rv.user_id
WHERE rv.store_id = $1::uuid
ORDER BY rv.created_at DESC, rv.id
LIMIT 5`, store.ID)
	if err != nil {
		return StoreDetail{}, fmt.Errorf("query reviews: %w", err)
	}
	for rows.Next() {
		var review ReviewSnippet
		if err := rows.Scan(&review.AuthorName, &review.Rating, &review.Comment, &review.CreatedAt); err != nil {
			rows.Close()
			return StoreDetail{}, fmt.Errorf("scan review: %w", err)
		}
		detail.Reviews = append(detail.Reviews, review)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return StoreDetail{}, fmt.Errorf("iterate reviews: %w", err)
	}

	products, err := p.SearchProducts(ctx, ProductFilter{StoreIDs: []string{store.ID}, SortBy: "newest", Limit: maxSearchLimit})
	if err != nil {
		return StoreDetail{}, err
	}
	detail.Products = products

	counts, err := p.pool.Query(ctx, `
SELECT category, count(*)::int FROM public.products
WHERE store_id = $1::uuid AND is_active GROUP BY category`, store.ID)
	if err != nil {
		return StoreDetail{}, fmt.Errorf("count categories: %w", err)
	}
	defer counts.Close()
	for counts.Next() {
		var (
			code  int16
			total int
		)
		if err := counts.Scan(&code, &total); err != nil {
			return StoreDetail{}, fmt.Errorf("scan category: %w", err)
		}
		detail.Categories[categoryID(code)] = total
	}
	return detail, counts.Err()
}

func (p *Postgres) Summary(ctx context.Context, scope string, ownedStoreIDs []string) (map[string]any, error) {
	switch scope {
	case "overview":
		var stores, products, discounted, totalStock, reviews int
		var avgRating float64
		err := p.pool.QueryRow(ctx, `
SELECT
  (SELECT count(*) FROM public.stores WHERE is_active)::int,
  (SELECT count(*) FROM public.products AS p JOIN public.stores AS s ON s.id = p.store_id AND s.is_active WHERE p.is_active)::int,
  (SELECT count(*) FROM public.products AS p JOIN public.stores AS s ON s.id = p.store_id AND s.is_active WHERE p.is_active AND p.discount_percent > 0)::int,
  (SELECT coalesce(sum(p.stock), 0) FROM public.products AS p JOIN public.stores AS s ON s.id = p.store_id AND s.is_active WHERE p.is_active)::int,
  (SELECT count(*) FROM public.store_reviews)::int,
  (SELECT coalesce(avg(rating_avg) FILTER (WHERE rating_count > 0), 0) FROM public.stores WHERE is_active)::float8`,
		).Scan(&stores, &products, &discounted, &totalStock, &reviews, &avgRating)
		if err != nil {
			return nil, fmt.Errorf("overview: %w", err)
		}
		return map[string]any{
			"total_stores": stores, "total_products": products, "discounted_products": discounted,
			"total_stock": totalStock, "total_reviews": reviews, "average_store_rating": avgRating,
		}, nil
	case "category_breakdown":
		rows, err := p.pool.Query(ctx, `
SELECT p.category, count(*)::int, min(`+finalPriceSQL+`), max(`+finalPriceSQL+`)
FROM public.products AS p JOIN public.stores AS s ON s.id = p.store_id AND s.is_active
WHERE p.is_active GROUP BY p.category ORDER BY p.category`)
		if err != nil {
			return nil, fmt.Errorf("category breakdown: %w", err)
		}
		defer rows.Close()
		items := make([]map[string]any, 0)
		for rows.Next() {
			var (
				code          int16
				total         int
				cheapest, top int64
			)
			if err := rows.Scan(&code, &total, &cheapest, &top); err != nil {
				return nil, fmt.Errorf("scan category: %w", err)
			}
			id := categoryID(code)
			items = append(items, map[string]any{
				"category": id, "label": categoryLabels[id], "products": total,
				"cheapest_final_price": cheapest, "highest_final_price": top,
			})
		}
		return map[string]any{"categories": items}, rows.Err()
	case "top_stores":
		stores, err := p.SearchStores(ctx, StoreFilter{SortBy: "highest_rating", Limit: 5})
		if err != nil {
			return nil, err
		}
		return map[string]any{"stores": stores}, nil
	case "top_discounts":
		products, err := p.SearchProducts(ctx, ProductFilter{OnlyDiscounted: true, InStockOnly: true, SortBy: "highest_discount", Limit: 5})
		if err != nil {
			return nil, err
		}
		return map[string]any{"products": products}, nil
	case "low_stock_my_store":
		rows, err := p.pool.Query(ctx, productHitSelect+`
WHERE p.is_active AND p.store_id = ANY($1::uuid[]) AND p.stock <= 5
ORDER BY p.stock, p.name
LIMIT 50`, ownedStoreIDs)
		if err != nil {
			return nil, fmt.Errorf("low stock: %w", err)
		}
		products, err := scanProductHits(rows)
		if err != nil {
			return nil, err
		}
		return map[string]any{"threshold": 5, "products": products}, nil
	}
	return nil, fmt.Errorf("unknown summary scope %q", scope)
}

func (p *Postgres) OwnedStores(ctx context.Context, userID string) ([]StoreRef, error) {
	rows, err := p.pool.Query(ctx, `
SELECT id::text, name FROM public.stores
WHERE owner_id = $1::uuid AND is_active
ORDER BY created_at, id`, userID)
	if err != nil {
		return nil, fmt.Errorf("owned stores: %w", err)
	}
	defer rows.Close()
	stores := make([]StoreRef, 0)
	for rows.Next() {
		var store StoreRef
		if err := rows.Scan(&store.ID, &store.Name); err != nil {
			return nil, fmt.Errorf("scan owned store: %w", err)
		}
		stores = append(stores, store)
	}
	return stores, rows.Err()
}
