// Package payment menangani checkout Midtrans Snap, pembaruan status otomatis
// (webhook + sinkronisasi), serta voucher penukaran barang di toko fisik.
package payment

import (
	"context"
	"errors"
	"time"
)

// Status pesanan mengikuti constraint orders.status di migrasi 0001.
const (
	StatusPending   = "pending"
	StatusPaid      = "paid"
	StatusFailed    = "failed"
	StatusCancelled = "cancelled"
	StatusExpired   = "expired"
	StatusRefunded  = "refunded"
)

// Status voucher mengikuti constraint order_vouchers.status.
const (
	VoucherActive   = "active"
	VoucherRedeemed = "redeemed"
	VoucherExpired  = "expired"
)

// VoucherValidity adalah masa berlaku penukaran sejak lunas.
const VoucherValidity = 30 * 24 * time.Hour

// PendingValidity mengikuti masa berlaku default transaksi Snap.
const PendingValidity = 24 * time.Hour

var (
	ErrNotFound        = errors.New("not found")
	ErrForbidden       = errors.New("forbidden")
	ErrUnknownUser     = errors.New("user is not synced to public.users")
	ErrVoucherUsed     = errors.New("voucher already redeemed")
	ErrVoucherExpired  = errors.New("voucher expired")
	ErrVoucherInactive = errors.New("voucher is not active")
	ErrBadSignature    = errors.New("invalid voucher signature")
)

// CatalogProduct adalah data produk yang dipakai server untuk menghitung harga.
type CatalogProduct struct {
	ID              string
	StoreID         string
	Name            string
	Category        int
	Price           float64
	DiscountPercent float64
	Stock           int
	ColorName       *string
	Sizes           []string
}

// CheckoutContact adalah data penerima untuk ambil di toko.
type CheckoutContact struct {
	RecipientName string `json:"recipient_name"`
	Phone         string `json:"phone"`
	Note          string `json:"note"`
}

// FulfillmentPickup adalah satu-satunya cara serah terima saat ini.
const FulfillmentPickup = "pickup"

// CheckoutItem adalah satu baris keranjang dari frontend.
type CheckoutItem struct {
	ProductID     string  `json:"product_id"`
	Quantity      int     `json:"quantity"`
	SelectedSize  *string `json:"selected_size"`
	SelectedColor *string `json:"selected_color"`
}

// CheckoutInput adalah body POST /orders/checkout.
type CheckoutInput struct {
	StoreID string           `json:"store_id"`
	Items   []CheckoutItem   `json:"items"`
	Contact *CheckoutContact `json:"contact"`
}

// OrderLine adalah order_items yang dihitung server.
type OrderLine struct {
	ProductID       string  `json:"product_id"`
	ProductName     string  `json:"product_name"`
	Category        int     `json:"category"`
	SelectedSize    *string `json:"selected_size"`
	SelectedColor   *string `json:"selected_color"`
	Quantity        int     `json:"quantity"`
	UnitPrice       int64   `json:"unit_price"`
	DiscountPercent float64 `json:"discount_percent"`
	FinalUnitPrice  int64   `json:"final_unit_price"`
	LineTotal       int64   `json:"line_total"`
}

// Totals selalu memenuhi Total = Subtotal - DiscountTotal (constraint orders).
type Totals struct {
	Subtotal      int64 `json:"subtotal"`
	DiscountTotal int64 `json:"discount_total"`
	Total         int64 `json:"total"`
}

// NewOrder adalah pesanan pending yang akan disimpan.
type NewOrder struct {
	Code      string
	UserID    string
	StoreID   string
	Lines     []OrderLine
	Totals    Totals
	ExpiresAt time.Time
	Contact   *CheckoutContact
}

// StoreSummary dipakai voucher untuk menunjukkan lokasi penukaran.
type StoreSummary struct {
	ID        string  `json:"id"`
	OwnerID   string  `json:"owner_id"`
	Name      string  `json:"name"`
	Address   string  `json:"address"`
	ImageURL  *string `json:"image_url"`
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

// Voucher adalah bukti lunas yang ditukarkan di toko.
type Voucher struct {
	Code       string     `json:"code"`
	Status     string     `json:"status"`
	QR         string     `json:"qr,omitempty"`
	Signature  string     `json:"-"`
	IssuedAt   time.Time  `json:"issued_at"`
	ExpiresAt  *time.Time `json:"expires_at"`
	RedeemedAt *time.Time `json:"redeemed_at"`
}

// Order adalah pesanan lengkap untuk pembeli maupun pemilik toko.
type Order struct {
	ID              string       `json:"-"`
	Code            string       `json:"code"`
	UserID          string       `json:"user_id"`
	BuyerName       string       `json:"buyer_name"`
	Status          string       `json:"status"`
	RecipientName   *string      `json:"recipient_name"`
	RecipientPhone  *string      `json:"recipient_phone"`
	BuyerNote       *string      `json:"buyer_note"`
	Fulfillment     string       `json:"fulfillment"`
	Store           StoreSummary `json:"store"`
	Items           []OrderLine  `json:"items"`
	Subtotal        int64        `json:"subtotal"`
	DiscountTotal   int64        `json:"discount_total"`
	Total           int64        `json:"total"`
	PaymentMethod   *string      `json:"payment_method"`
	PaidAt          *time.Time   `json:"paid_at"`
	ExpiresAt       *time.Time   `json:"expires_at"`
	CreatedAt       time.Time    `json:"created_at"`
	SnapToken       *string      `json:"snap_token,omitempty"`
	SnapRedirectURL *string      `json:"snap_redirect_url,omitempty"`
	Voucher         *Voucher     `json:"voucher"`
}

// StatusUpdate adalah hasil notifikasi/status Midtrans yang sudah dipetakan.
type StatusUpdate struct {
	Status        string
	PaymentMethod string
	Reference     string
	GrossAmount   float64
}

// VoucherIssuer membuat kode dan tanda tangan voucher saat pesanan lunas.
type VoucherIssuer func(order Order) (code, signature string)

// Repository adalah penyimpanan pesanan dan voucher.
type Repository interface {
	CheckoutProducts(ctx context.Context, storeID string, productIDs []string) (map[string]CatalogProduct, error)
	CreateOrder(ctx context.Context, order NewOrder) (Order, error)
	SetSnap(ctx context.Context, code, token, redirectURL string) error
	OrderByCode(ctx context.Context, code string) (Order, error)
	ListBuyerOrders(ctx context.Context, userID string) ([]Order, error)
	ListStoreOrders(ctx context.Context, storeID string) ([]Order, error)
	StoreOwner(ctx context.Context, storeID string) (string, error)
	// ApplyStatus menerapkan status pembayaran secara idempoten: pesanan yang sudah
	// lunas tidak diproses ulang, stok dikurangi dan voucher diterbitkan tepat sekali.
	ApplyStatus(ctx context.Context, code string, update StatusUpdate, issue VoucherIssuer) (Order, error)
	LogWebhook(ctx context.Context, orderCode string, payload []byte, signatureValid bool, processing, message string) error
	VoucherOrder(ctx context.Context, voucherCode string) (Order, error)
	// RedeemVoucher mengunci voucher aktif milik toko ownerID menjadi redeemed.
	RedeemVoucher(ctx context.Context, voucherCode, ownerID string, now time.Time) (Order, error)
}
