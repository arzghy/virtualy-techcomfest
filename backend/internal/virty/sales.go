package virty

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// salesPeriodClause membatasi pesanan berdasarkan waktu dibuat (Asia/Jakarta).
// Omzet dihitung dari pesanan berstatus paid pada periode yang sama.
func salesPeriodClause(period string) string {
	switch period {
	case "today":
		return " AND o.created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')"
	case "7d":
		return " AND o.created_at >= now() - interval '7 days'"
	case "30d":
		return " AND o.created_at >= now() - interval '30 days'"
	default:
		return ""
	}
}

// SalesSummary menghitung omzet, jumlah transaksi, dan produk terlaris untuk
// toko milik pengguna. Hanya pesanan berstatus paid yang dihitung sebagai omzet.
func (p *Postgres) SalesSummary(ctx context.Context, storeIDs []string, period string) (map[string]any, error) {
	if len(storeIDs) == 0 {
		return map[string]any{"revenue": 0, "paid_orders": 0, "message": "Pengguna belum memiliki toko."}, nil
	}
	periodClause := salesPeriodClause(period)
	var (
		revenue                    float64
		paid, pending, lost, total int
	)
	err := p.pool.QueryRow(ctx, `
SELECT coalesce(sum(o.total) FILTER (WHERE o.status = 'paid'), 0)::float8,
       count(*) FILTER (WHERE o.status = 'paid')::int,
       count(*) FILTER (WHERE o.status = 'pending')::int,
       count(*) FILTER (WHERE o.status IN ('cancelled', 'expired', 'failed'))::int,
       count(*)::int
FROM public.orders AS o
WHERE o.store_id = ANY($1::uuid[])`+periodClause, storeIDs).
		Scan(&revenue, &paid, &pending, &lost, &total)
	if err != nil {
		return nil, fmt.Errorf("sales summary: %w", err)
	}
	average := int64(0)
	if paid > 0 {
		average = int64(revenue/float64(paid) + 0.5)
	}

	rows, err := p.pool.Query(ctx, `
SELECT oi.product_name, sum(oi.quantity)::int, sum(oi.line_total)::float8
FROM public.order_items AS oi
JOIN public.orders AS o ON o.id = oi.order_id
WHERE o.store_id = ANY($1::uuid[]) AND o.status = 'paid'`+periodClause+`
GROUP BY oi.product_name
ORDER BY sum(oi.quantity) DESC, oi.product_name
LIMIT 5`, storeIDs)
	if err != nil {
		return nil, fmt.Errorf("top products: %w", err)
	}
	defer rows.Close()
	top := make([]map[string]any, 0)
	for rows.Next() {
		var (
			name    string
			qty     int
			lineSum float64
		)
		if err := rows.Scan(&name, &qty, &lineSum); err != nil {
			return nil, fmt.Errorf("scan top product: %w", err)
		}
		top = append(top, map[string]any{"product": name, "quantity": qty, "revenue": int64(lineSum + 0.5)})
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate top products: %w", err)
	}
	return map[string]any{
		"period":             period,
		"revenue":            int64(revenue + 0.5),
		"paid_orders":        paid,
		"pending_orders":     pending,
		"lost_orders":        lost,
		"total_orders":       total,
		"average_order_value": average,
		"top_products":       top,
	}, nil
}

const orderSummarySelect = `
SELECT o.code, o.status, s.name, round(o.total)::bigint,
       to_char(o.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI'),
       coalesce(to_char(o.paid_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI'), ''),
       coalesce(items.lines, '[]'::json)
FROM public.orders AS o
JOIN public.stores AS s ON s.id = o.store_id
LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
        'name', oi.product_name, 'quantity', oi.quantity,
        'size', coalesce(oi.selected_size, '')) ORDER BY oi.id) AS lines
    FROM public.order_items AS oi WHERE oi.order_id = o.id
) AS items ON true`

func scanOrderSummaries(rows pgx.Rows) ([]OrderSummary, error) {
	defer rows.Close()
	orders := make([]OrderSummary, 0)
	for rows.Next() {
		var (
			order     OrderSummary
			total     int64
			itemsJSON []byte
		)
		if err := rows.Scan(&order.Code, &order.Status, &order.StoreName, &total,
			&order.CreatedAt, &order.PaidAt, &itemsJSON); err != nil {
			return nil, fmt.Errorf("scan order: %w", err)
		}
		order.Total = total
		order.Items = []OrderLineSummary{}
		if err := json.Unmarshal(itemsJSON, &order.Items); err != nil {
			return nil, fmt.Errorf("decode order items: %w", err)
		}
		orders = append(orders, order)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate orders: %w", err)
	}
	return orders, nil
}

// BuyerOrders hanya memuat pesanan milik userID dari JWT — bukan pesanan orang lain.
func (p *Postgres) BuyerOrders(ctx context.Context, userID string, limit int) ([]OrderSummary, error) {
	rows, err := p.pool.Query(ctx, orderSummarySelect+`
WHERE o.user_id = $1::uuid
ORDER BY o.created_at DESC, o.id
LIMIT $2`, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("buyer orders: %w", err)
	}
	return scanOrderSummaries(rows)
}

// StoreOrders memuat pesanan masuk sebuah toko; kepemilikan diperiksa executor.
func (p *Postgres) StoreOrders(ctx context.Context, storeID string, limit int) ([]OrderSummary, error) {
	rows, err := p.pool.Query(ctx, orderSummarySelect+`
WHERE o.store_id = $1::uuid
ORDER BY o.created_at DESC, o.id
LIMIT $2`, storeID, limit)
	if err != nil {
		return nil, fmt.Errorf("store orders: %w", err)
	}
	return scanOrderSummaries(rows)
}