package payment

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Postgres menyimpan pesanan di Supabase Postgres. Backend memakai koneksi
// tepercaya, jadi otorisasi pembeli/pemilik toko dilakukan di handler.
type Postgres struct {
	pool *pgxpool.Pool
}

func NewPostgres(pool *pgxpool.Pool) *Postgres { return &Postgres{pool: pool} }

const orderSelect = `
SELECT
    o.id::text, o.code, o.user_id::text,
    coalesce(nullif(btrim(pr.full_name), ''), 'Pembeli'),
    o.status, o.recipient_name, o.recipient_phone, o.buyer_note, o.fulfillment,
    o.subtotal::float8, o.discount_total::float8, o.total::float8,
    o.payment_method, o.paid_at, o.expires_at, o.created_at, o.snap_token, o.snap_redirect_url,
    s.id::text, s.owner_id::text, s.name, s.address, s.image_url,
    ST_Y(s.location::geometry), ST_X(s.location::geometry),
    v.code, v.status, v.signature, v.issued_at, v.expires_at, v.redeemed_at,
    coalesce(items.lines, '[]'::json)
FROM public.orders AS o
JOIN public.stores AS s ON s.id = o.store_id
LEFT JOIN public.profiles AS pr ON pr.id = o.user_id
LEFT JOIN public.order_vouchers AS v ON v.order_id = o.id
LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
        'product_id', oi.product_id::text,
        'product_name', oi.product_name,
        'category', oi.category,
        'selected_size', oi.selected_size,
        'selected_color', oi.selected_color,
        'quantity', oi.quantity,
        'unit_price', round(oi.unit_price)::bigint,
        'discount_percent', oi.discount_percent::float8,
        'final_unit_price', round(oi.line_total / oi.quantity)::bigint,
        'line_total', round(oi.line_total)::bigint
    ) ORDER BY oi.created_at, oi.id) AS lines
    FROM public.order_items AS oi
    WHERE oi.order_id = o.id
) AS items ON true`

type rowScanner interface {
	Scan(dest ...any) error
}

func scanOrder(row rowScanner) (Order, error) {
	var (
		order                         Order
		subtotal, discount, total     float64
		voucherCode, voucherStatus    *string
		voucherSignature              *string
		voucherIssued                 *time.Time
		voucherExpires, voucherRedeem *time.Time
		linesJSON                     []byte
	)
	err := row.Scan(
		&order.ID, &order.Code, &order.UserID, &order.BuyerName,
		&order.Status, &order.RecipientName, &order.RecipientPhone, &order.BuyerNote, &order.Fulfillment,
		&subtotal, &discount, &total,
		&order.PaymentMethod, &order.PaidAt, &order.ExpiresAt, &order.CreatedAt, &order.SnapToken, &order.SnapRedirectURL,
		&order.Store.ID, &order.Store.OwnerID, &order.Store.Name, &order.Store.Address, &order.Store.ImageURL,
		&order.Store.Latitude, &order.Store.Longitude,
		&voucherCode, &voucherStatus, &voucherSignature, &voucherIssued, &voucherExpires, &voucherRedeem,
		&linesJSON,
	)
	if err != nil {
		return Order{}, err
	}
	order.Subtotal = int64(math.Round(subtotal))
	order.DiscountTotal = int64(math.Round(discount))
	order.Total = int64(math.Round(total))
	order.Items = []OrderLine{}
	if err := json.Unmarshal(linesJSON, &order.Items); err != nil {
		return Order{}, fmt.Errorf("decode order items: %w", err)
	}
	if voucherCode != nil && voucherStatus != nil && voucherSignature != nil && voucherIssued != nil {
		order.Voucher = &Voucher{
			Code:       *voucherCode,
			Status:     *voucherStatus,
			Signature:  *voucherSignature,
			IssuedAt:   *voucherIssued,
			ExpiresAt:  voucherExpires,
			RedeemedAt: voucherRedeem,
		}
	}
	return order, nil
}

func (p *Postgres) queryOrders(ctx context.Context, where string, args ...any) ([]Order, error) {
	rows, err := p.pool.Query(ctx, orderSelect+" "+where, args...)
	if err != nil {
		return nil, fmt.Errorf("list orders: %w", err)
	}
	defer rows.Close()
	orders := []Order{}
	for rows.Next() {
		order, err := scanOrder(rows)
		if err != nil {
			return nil, fmt.Errorf("scan order: %w", err)
		}
		orders = append(orders, order)
	}
	return orders, rows.Err()
}

func (p *Postgres) oneOrder(ctx context.Context, where string, args ...any) (Order, error) {
	order, err := scanOrder(p.pool.QueryRow(ctx, orderSelect+" "+where, args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return Order{}, ErrNotFound
	}
	if err != nil {
		return Order{}, fmt.Errorf("get order: %w", err)
	}
	return order, nil
}

func (p *Postgres) OrderByCode(ctx context.Context, code string) (Order, error) {
	return p.oneOrder(ctx, "WHERE o.code = $1", code)
}

func (p *Postgres) VoucherOrder(ctx context.Context, voucherCode string) (Order, error) {
	return p.oneOrder(ctx, "WHERE v.code = $1", voucherCode)
}

func (p *Postgres) ListBuyerOrders(ctx context.Context, userID string) ([]Order, error) {
	return p.queryOrders(ctx, "WHERE o.user_id = $1 ORDER BY o.created_at DESC LIMIT 100", userID)
}

func (p *Postgres) ListStoreOrders(ctx context.Context, storeID string) ([]Order, error) {
	return p.queryOrders(ctx, "WHERE o.store_id = $1 ORDER BY o.created_at DESC LIMIT 200", storeID)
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

func (p *Postgres) CheckoutProducts(ctx context.Context, storeID string, productIDs []string) (map[string]CatalogProduct, error) {
	rows, err := p.pool.Query(ctx, `
SELECT id::text, store_id::text, name, category::int, price::float8, discount_percent::float8, stock, color_name, sizes
FROM public.products
WHERE store_id = $1 AND is_active AND id = ANY($2::uuid[])`, storeID, productIDs)
	if err != nil {
		return nil, fmt.Errorf("checkout products: %w", err)
	}
	defer rows.Close()
	catalog := map[string]CatalogProduct{}
	for rows.Next() {
		var product CatalogProduct
		if err := rows.Scan(&product.ID, &product.StoreID, &product.Name, &product.Category,
			&product.Price, &product.DiscountPercent, &product.Stock, &product.ColorName, &product.Sizes); err != nil {
			return nil, fmt.Errorf("scan checkout product: %w", err)
		}
		catalog[product.ID] = product
	}
	return catalog, rows.Err()
}

func (p *Postgres) CreateOrder(ctx context.Context, order NewOrder) (Order, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Order{}, fmt.Errorf("begin create order: %w", err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck // rollback setelah commit tidak berpengaruh.

	var contactName, contactPhone, contactNote *string
	if order.Contact != nil {
		contactName, contactPhone = &order.Contact.RecipientName, &order.Contact.Phone
		if order.Contact.Note != "" {
			contactNote = &order.Contact.Note
		}
	}
	var orderID string
	err = tx.QueryRow(ctx, `
INSERT INTO public.orders
    (code, user_id, store_id, status, subtotal, discount_total, total, expires_at,
     recipient_name, recipient_phone, buyer_note, fulfillment)
VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8, $9, $10, 'pickup')
RETURNING id::text`,
		order.Code, order.UserID, order.StoreID,
		order.Totals.Subtotal, order.Totals.DiscountTotal, order.Totals.Total, order.ExpiresAt,
		contactName, contactPhone, contactNote,
	).Scan(&orderID)
	if err != nil {
		return Order{}, mapWriteError("create order", err)
	}
	for _, line := range order.Lines {
		_, err = tx.Exec(ctx, `
INSERT INTO public.order_items
    (order_id, product_id, product_name, category, selected_size, selected_color,
     quantity, unit_price, discount_percent, line_total)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
			orderID, line.ProductID, line.ProductName, line.Category, line.SelectedSize, line.SelectedColor,
			line.Quantity, line.UnitPrice, line.DiscountPercent, line.LineTotal,
		)
		if err != nil {
			return Order{}, mapWriteError("create order item", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return Order{}, fmt.Errorf("commit create order: %w", err)
	}
	return p.OrderByCode(ctx, order.Code)
}

func (p *Postgres) SetSnap(ctx context.Context, code, token, redirectURL string) error {
	tag, err := p.pool.Exec(ctx,
		`UPDATE public.orders SET snap_token = $2, snap_redirect_url = $3 WHERE code = $1`,
		code, token, redirectURL)
	if err != nil {
		return fmt.Errorf("set snap token: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ApplyStatus mengunci baris pesanan (FOR UPDATE) sehingga webhook ganda atau
// webhook yang bersamaan dengan sync-status tidak mengurangi stok dua kali.
func (p *Postgres) ApplyStatus(ctx context.Context, code string, update StatusUpdate, issue VoucherIssuer) (Order, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Order{}, fmt.Errorf("begin apply status: %w", err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck // rollback setelah commit tidak berpengaruh.

	var (
		orderID, status, storeID string
		total                    float64
	)
	err = tx.QueryRow(ctx,
		`SELECT id::text, status, total::float8, store_id::text FROM public.orders WHERE code = $1 FOR UPDATE`, code,
	).Scan(&orderID, &status, &total, &storeID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Order{}, ErrNotFound
	}
	if err != nil {
		return Order{}, fmt.Errorf("lock order: %w", err)
	}

	switch {
	case status == StatusPaid:
		// Sudah final; notifikasi berikutnya tidak mengubah apa pun.
	case update.Status == StatusPaid:
		if math.Abs(update.GrossAmount-total) > 0.5 {
			return Order{}, fmt.Errorf("gross_amount %.2f tidak sama dengan total pesanan %.2f", update.GrossAmount, total)
		}
		if _, err := tx.Exec(ctx, `
UPDATE public.orders
SET status = 'paid', paid_at = now(),
    payment_method = coalesce(nullif($2, ''), payment_method),
    payment_reference = coalesce(nullif($3, ''), payment_reference)
WHERE id = $1`, orderID, update.PaymentMethod, update.Reference); err != nil {
			return Order{}, fmt.Errorf("mark paid: %w", err)
		}
		if _, err := tx.Exec(ctx, `
UPDATE public.products AS pr
SET stock = GREATEST(0, pr.stock - sold.quantity)
FROM (
    SELECT product_id, sum(quantity)::int AS quantity
    FROM public.order_items WHERE order_id = $1 GROUP BY product_id
) AS sold
WHERE pr.id = sold.product_id`, orderID); err != nil {
			return Order{}, fmt.Errorf("reduce stock: %w", err)
		}
		if err := insertVoucher(ctx, tx, orderID, storeID, code, issue); err != nil {
			return Order{}, err
		}
	case update.Status == StatusPending:
		if _, err := tx.Exec(ctx,
			`UPDATE public.orders SET payment_method = coalesce(nullif($2, ''), payment_method) WHERE id = $1`,
			orderID, update.PaymentMethod); err != nil {
			return Order{}, fmt.Errorf("update pending: %w", err)
		}
	case status == StatusPending:
		if _, err := tx.Exec(ctx, `UPDATE public.orders SET status = $2 WHERE id = $1`, orderID, update.Status); err != nil {
			return Order{}, fmt.Errorf("update status: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return Order{}, fmt.Errorf("commit apply status: %w", err)
	}
	return p.OrderByCode(ctx, code)
}

func insertVoucher(ctx context.Context, tx pgx.Tx, orderID, storeID, orderCode string, issue VoucherIssuer) error {
	stub := Order{Code: orderCode, Store: StoreSummary{ID: storeID}}
	for attempt := 0; attempt < 5; attempt++ {
		voucherCode, signature := issue(stub)
		tag, err := tx.Exec(ctx, `
INSERT INTO public.order_vouchers (order_id, store_id, code, signature, status, expires_at)
VALUES ($1, $2, $3, $4, 'active', now() + $5::interval)
ON CONFLICT (code) DO NOTHING`,
			orderID, storeID, voucherCode, signature, fmt.Sprintf("%d hours", int(VoucherValidity.Hours())))
		if err != nil {
			return fmt.Errorf("issue voucher: %w", err)
		}
		if tag.RowsAffected() == 1 {
			return nil
		}
	}
	return errors.New("issue voucher: kode voucher bentrok berulang kali")
}

func (p *Postgres) RedeemVoucher(ctx context.Context, voucherCode, ownerID string, now time.Time) (Order, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Order{}, fmt.Errorf("begin redeem: %w", err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck // rollback setelah commit tidak berpengaruh.

	var (
		voucherID, status, storeOwner, orderStatus string
		expiresAt                                  *time.Time
	)
	err = tx.QueryRow(ctx, `
SELECT v.id::text, v.status, v.expires_at, s.owner_id::text, o.status
FROM public.order_vouchers AS v
JOIN public.orders AS o ON o.id = v.order_id
JOIN public.stores AS s ON s.id = v.store_id
WHERE v.code = $1
FOR UPDATE OF v`, voucherCode).Scan(&voucherID, &status, &expiresAt, &storeOwner, &orderStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return Order{}, ErrNotFound
	}
	if err != nil {
		return Order{}, fmt.Errorf("lock voucher: %w", err)
	}

	switch {
	case storeOwner != ownerID:
		return Order{}, ErrForbidden
	case status == VoucherRedeemed:
		return Order{}, ErrVoucherUsed
	case orderStatus != StatusPaid || status != VoucherActive:
		return Order{}, ErrVoucherInactive
	case expiresAt != nil && !now.Before(*expiresAt):
		if _, err := tx.Exec(ctx, `UPDATE public.order_vouchers SET status = 'expired' WHERE id = $1`, voucherID); err != nil {
			return Order{}, fmt.Errorf("expire voucher: %w", err)
		}
		if err := tx.Commit(ctx); err != nil {
			return Order{}, fmt.Errorf("commit expire voucher: %w", err)
		}
		return Order{}, ErrVoucherExpired
	}

	if _, err := tx.Exec(ctx, `
UPDATE public.order_vouchers
SET status = 'redeemed', redeemed_at = $2, redeemed_by = $3
WHERE id = $1`, voucherID, now, ownerID); err != nil {
		return Order{}, mapWriteError("redeem voucher", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Order{}, fmt.Errorf("commit redeem: %w", err)
	}
	return p.VoucherOrder(ctx, voucherCode)
}

func (p *Postgres) LogWebhook(ctx context.Context, orderCode string, payload []byte, signatureValid bool, processing, message string) error {
	if !json.Valid(payload) || len(payload) == 0 || payload[0] != '{' {
		payload = []byte("{}")
	}
	_, err := p.pool.Exec(ctx, `
INSERT INTO public.payment_webhook_logs (order_id, notification, signature_valid, processing_status, error_message)
VALUES ((SELECT id FROM public.orders WHERE code = $1), $2::jsonb, $3, $4, nullif($5, ''))`,
		orderCode, string(payload), signatureValid, processing, message)
	if err != nil {
		return fmt.Errorf("log webhook: %w", err)
	}
	return nil
}

func mapWriteError(action string, err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" {
		switch pgErr.ConstraintName {
		case "orders_user_id_fkey", "order_vouchers_redeemed_by_fkey":
			return ErrUnknownUser
		}
	}
	return fmt.Errorf("%s: %w", action, err)
}

func (p *Postgres) Ping(ctx context.Context) error { return p.pool.Ping(ctx) }
