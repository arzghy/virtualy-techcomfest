package payment

import (
	"bytes"
	"context"
	"crypto/sha512"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"
)

// MidtransConfig berisi kredensial server; server key tidak pernah dikirim ke frontend.
type MidtransConfig struct {
	ServerKey    string
	IsProduction bool
	// SnapURL dan APIURL hanya diisi oleh test.
	SnapURL    string
	APIURL     string
	HTTPClient *http.Client
}

// Midtrans memanggil Snap API dan Status API.
type Midtrans struct {
	serverKey string
	snapURL   string
	apiURL    string
	client    *http.Client
}

func NewMidtrans(cfg MidtransConfig) *Midtrans {
	snapURL, apiURL := "https://app.sandbox.midtrans.com", "https://api.sandbox.midtrans.com"
	if cfg.IsProduction {
		snapURL, apiURL = "https://app.midtrans.com", "https://api.midtrans.com"
	}
	if cfg.SnapURL != "" {
		snapURL = cfg.SnapURL
	}
	if cfg.APIURL != "" {
		apiURL = cfg.APIURL
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	return &Midtrans{serverKey: cfg.ServerKey, snapURL: snapURL, apiURL: apiURL, client: client}
}

// Notification adalah body webhook Midtrans sekaligus respons Status API.
type Notification struct {
	OrderID           string `json:"order_id"`
	StatusCode        string `json:"status_code"`
	GrossAmount       string `json:"gross_amount"`
	SignatureKey      string `json:"signature_key"`
	TransactionStatus string `json:"transaction_status"`
	FraudStatus       string `json:"fraud_status"`
	PaymentType       string `json:"payment_type"`
	TransactionID     string `json:"transaction_id"`
}

// ValidSignature memeriksa SHA512(order_id + status_code + gross_amount + server_key).
func (m *Midtrans) ValidSignature(n Notification) bool {
	sum := sha512.Sum512([]byte(n.OrderID + n.StatusCode + n.GrossAmount + m.serverKey))
	expected := hex.EncodeToString(sum[:])
	return subtle.ConstantTimeCompare([]byte(expected), []byte(n.SignatureKey)) == 1
}

// MapStatus memetakan transaction_status Midtrans ke status pesanan.
// String kosong berarti status tidak dikenal dan diabaikan.
func MapStatus(transactionStatus, fraudStatus string) string {
	switch transactionStatus {
	case "settlement":
		return StatusPaid
	case "capture":
		if fraudStatus == "accept" || fraudStatus == "" {
			return StatusPaid
		}
		return StatusPending
	case "pending", "authorize":
		return StatusPending
	case "expire":
		return StatusExpired
	case "cancel":
		return StatusCancelled
	case "deny", "failure":
		return StatusFailed
	case "refund", "partial_refund", "chargeback", "partial_chargeback":
		return StatusRefunded
	default:
		return ""
	}
}

// Update mengubah notifikasi menjadi StatusUpdate.
func (n Notification) Update() (StatusUpdate, error) {
	status := MapStatus(n.TransactionStatus, n.FraudStatus)
	if status == "" {
		return StatusUpdate{}, fmt.Errorf("unknown transaction_status %q", n.TransactionStatus)
	}
	gross, err := strconv.ParseFloat(n.GrossAmount, 64)
	if err != nil {
		return StatusUpdate{}, fmt.Errorf("invalid gross_amount %q", n.GrossAmount)
	}
	return StatusUpdate{Status: status, PaymentMethod: n.PaymentType, Reference: n.TransactionID, GrossAmount: gross}, nil
}

type snapItem struct {
	ID       string `json:"id"`
	Price    int64  `json:"price"`
	Quantity int    `json:"quantity"`
	Name     string `json:"name"`
}

// SnapRequest memuat data minimum transaksi Snap.
type SnapRequest struct {
	OrderCode     string
	Total         int64
	Lines         []OrderLine
	CustomerEmail string
	CustomerName  string
	CustomerPhone string
	FinishURL     string
}

// CreateSnap meminta token Snap. Jumlah item_details selalu sama dengan gross_amount.
func (m *Midtrans) CreateSnap(ctx context.Context, req SnapRequest) (token, redirectURL string, err error) {
	items := make([]snapItem, 0, len(req.Lines))
	for _, line := range req.Lines {
		name := line.ProductName
		if runes := []rune(name); len(runes) > 50 {
			name = string(runes[:50])
		}
		items = append(items, snapItem{ID: line.ProductID, Price: line.FinalUnitPrice, Quantity: line.Quantity, Name: name})
	}
	body := map[string]any{
		"transaction_details": map[string]any{"order_id": req.OrderCode, "gross_amount": req.Total},
		"item_details":        items,
		"credit_card":         map[string]any{"secure": true},
		// Batas bayar di Midtrans sama dengan masa berlaku pesanan pending di database.
		"expiry": map[string]any{"unit": "minute", "duration": int(PendingValidity / time.Minute)},
	}
	customer := map[string]any{}
	if req.CustomerEmail != "" {
		customer["email"] = req.CustomerEmail
	}
	if req.CustomerName != "" {
		customer["first_name"] = req.CustomerName
	}
	if req.CustomerPhone != "" {
		customer["phone"] = req.CustomerPhone
	}
	if len(customer) > 0 {
		body["customer_details"] = customer
	}
	if req.FinishURL != "" {
		body["callbacks"] = map[string]any{"finish": req.FinishURL}
	}

	var out struct {
		Token         string   `json:"token"`
		RedirectURL   string   `json:"redirect_url"`
		ErrorMessages []string `json:"error_messages"`
	}
	if err := m.do(ctx, http.MethodPost, m.snapURL+"/snap/v1/transactions", body, &out); err != nil {
		return "", "", err
	}
	if out.Token == "" {
		return "", "", fmt.Errorf("midtrans snap: token kosong %v", out.ErrorMessages)
	}
	return out.Token, out.RedirectURL, nil
}

// Status membaca status transaksi langsung dari Midtrans (fallback tanpa webhook).
func (m *Midtrans) Status(ctx context.Context, orderCode string) (Notification, error) {
	var out Notification
	err := m.do(ctx, http.MethodGet, m.apiURL+"/v2/"+orderCode+"/status", nil, &out)
	return out, err
}

func (m *Midtrans) do(ctx context.Context, method, url string, body any, out any) error {
	var reader io.Reader
	if body != nil {
		payload, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, url, reader)
	if err != nil {
		return err
	}
	req.SetBasicAuth(m.serverKey, "")
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := m.client.Do(req)
	if err != nil {
		return fmt.Errorf("midtrans request: %w", err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return fmt.Errorf("midtrans response: %w", err)
	}
	if resp.StatusCode >= 300 {
		return fmt.Errorf("midtrans HTTP %d: %s", resp.StatusCode, bytes.TrimSpace(raw))
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("midtrans decode: %w", err)
	}
	return nil
}
