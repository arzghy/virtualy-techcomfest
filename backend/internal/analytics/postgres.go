package analytics

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Postgres membaca analitik langsung dari tabel pesanan (hanya baca).
type Postgres struct {
	pool *pgxpool.Pool
}

// NewPostgres membuat repository analitik di atas pool yang sudah ada.
func NewPostgres(pool *pgxpool.Pool) *Postgres {
	return &Postgres{pool: pool}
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
		return "", fmt.Errorf("store owner: %w", err)
	}
	return ownerID, nil
}

// Summary: omzet dan pesanan lunas menurut paid_at; pesanan menunggu menurut
// created_at; voucher menurut redeemed_at. Semua dalam jendela [from, to).
func (p *Postgres) Summary(ctx context.Context, storeID string, window Window) (Summary, error) {
	var summary Summary
	err := p.pool.QueryRow(ctx, `
SELECT
    coalesce((SELECT sum(o.total) FROM public.orders o
              WHERE o.store_id = $1 AND o.status = 'paid' AND o.paid_at >= $2 AND o.paid_at < $3), 0)::float8,
    (SELECT count(*) FROM public.orders o
     WHERE o.store_id = $1 AND o.status = 'paid' AND o.paid_at >= $2 AND o.paid_at < $3)::int,
    coalesce((SELECT sum(oi.quantity) FROM public.order_items oi
              JOIN public.orders o ON o.id = oi.order_id
              WHERE o.store_id = $1 AND o.status = 'paid' AND o.paid_at >= $2 AND o.paid_at < $3), 0)::int,
    (SELECT count(*) FROM public.order_vouchers v
     WHERE v.store_id = $1 AND v.status = 'redeemed' AND v.redeemed_at >= $2 AND v.redeemed_at < $3)::int,
    (SELECT count(*) FROM public.orders o
     WHERE o.store_id = $1 AND o.status = 'pending' AND o.created_at >= $2 AND o.created_at < $3)::int`,
		storeID, window.From, window.To,
	).Scan(&summary.Revenue, &summary.PaidOrders, &summary.ItemsSold, &summary.VouchersRedeemed, &summary.PendingOrders)
	if err != nil {
		return Summary{}, fmt.Errorf("analytics summary: %w", err)
	}
	if summary.PaidOrders > 0 {
		summary.AverageOrder = float64(int64(summary.Revenue/float64(summary.PaidOrders) + 0.5))
	}
	return summary, nil
}

// Daily mengembalikan satu baris per hari WIB dari firstDay sampai lastDay,
// termasuk hari tanpa penjualan (nol), agar grafik tidak bolong.
func (p *Postgres) Daily(ctx context.Context, storeID string, firstDay, lastDay time.Time) ([]DailyPoint, error) {
	rows, err := p.pool.Query(ctx, `
WITH days AS (
    SELECT generate_series($2::date, $3::date, interval '1 day')::date AS day
)
SELECT to_char(d.day, 'YYYY-MM-DD'),
       coalesce(sum(o.total), 0)::float8,
       count(o.id)::int
FROM days d
LEFT JOIN public.orders o
       ON o.store_id = $1
      AND o.status = 'paid'
      AND (o.paid_at AT TIME ZONE 'Asia/Jakarta')::date = d.day
GROUP BY d.day
ORDER BY d.day`,
		storeID, firstDay.Format("2006-01-02"), lastDay.Format("2006-01-02"))
	if err != nil {
		return nil, fmt.Errorf("analytics daily: %w", err)
	}
	defer rows.Close()
	points := []DailyPoint{}
	for rows.Next() {
		var point DailyPoint
		if err := rows.Scan(&point.Date, &point.Revenue, &point.Orders); err != nil {
			return nil, fmt.Errorf("scan daily: %w", err)
		}
		points = append(points, point)
	}
	return points, rows.Err()
}

// TopProducts mengurutkan produk menurut omzet pada jendela berjalan.
func (p *Postgres) TopProducts(ctx context.Context, storeID string, window Window, limit int) ([]TopProduct, error) {
	rows, err := p.pool.Query(ctx, `
SELECT oi.product_id::text,
       (array_agg(oi.product_name ORDER BY o.paid_at DESC))[1],
       min(oi.category)::int,
       sum(oi.quantity)::int,
       sum(oi.line_total)::float8
FROM public.order_items oi
JOIN public.orders o ON o.id = oi.order_id
WHERE o.store_id = $1 AND o.status = 'paid' AND o.paid_at >= $2 AND o.paid_at < $3
GROUP BY oi.product_id
ORDER BY sum(oi.line_total) DESC, sum(oi.quantity) DESC
LIMIT $4`,
		storeID, window.From, window.To, limit)
	if err != nil {
		return nil, fmt.Errorf("analytics top products: %w", err)
	}
	defer rows.Close()
	products := []TopProduct{}
	for rows.Next() {
		var product TopProduct
		if err := rows.Scan(&product.ProductID, &product.Name, &product.Category, &product.Quantity, &product.Revenue); err != nil {
			return nil, fmt.Errorf("scan top product: %w", err)
		}
		products = append(products, product)
	}
	return products, rows.Err()
}
