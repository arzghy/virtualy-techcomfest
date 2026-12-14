package payment

import (
	"bytes"
	"context"
	"crypto/sha512"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"virtualy/backend/internal/auth"
)

const (
	testServerKey = "SB-Mid-server-TEST"
	storeID       = "11111111-1111-1111-1111-111111111111"
	ownerID       = "22222222-2222-2222-2222-222222222222"
	buyerID       = "33333333-3333-3333-3333-333333333333"
	productA      = "44444444-4444-4444-4444-444444444444"
	productB      = "55555555-5555-5555-5555-555555555555"
)

var fixedNow = time.Date(2026, 12, 11, 8, 0, 0, 0, time.UTC)

func ptr[T any](v T) *T { return &v }

// Pricing ----------------------------------------------------------------------

func TestFinalUnitPriceMatchesFrontend(t *testing.T) {
	cases := []struct {
		price, discount float64
		want            int64
	}{
		{250000, 30, 175000},
		{199000, 15, 169150},
		{99999, 33, 66999},
		{150000, 0, 150000},
		{150000, 120, 1500}, // dibatasi 99%
		{150000, -5, 150000},
	}
	for _, c := range cases {
		if got := FinalUnitPrice(c.price, c.discount); got != c.want {
			t.Errorf("FinalUnitPrice(%v, %v) = %d, want %d", c.price, c.discount, got, c.want)
		}
	}
}

func catalog() map[string]CatalogProduct {
	return map[string]CatalogProduct{
		productA: {ID: productA, StoreID: storeID, Name: "Kaos hijau", Category: 1, Price: 250000, DiscountPercent: 30, Stock: 3, ColorName: ptr("Hijau"), Sizes: []string{"S", "M", "L"}},
		productB: {ID: productB, StoreID: storeID, Name: "Chino ivory", Category: 3, Price: 199000, Stock: 1},
	}
}

func TestPriceOrderRecomputesTotals(t *testing.T) {
	items, err := NormalizeItems([]CheckoutItem{
		{ProductID: productA, Quantity: 1},
		{ProductID: productA, Quantity: 1},
		{ProductID: productB, Quantity: 1},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 || items[0].Quantity != 2 {
		t.Fatalf("baris sama harus digabung, dapat %+v", items)
	}
	lines, totals, err := PriceOrder(items, catalog(), storeID)
	if err != nil {
		t.Fatal(err)
	}
	if totals.Subtotal != 699000 || totals.Total != 549000 || totals.DiscountTotal != 150000 {
		t.Fatalf("totals = %+v", totals)
	}
	if lines[0].LineTotal != 350000 || lines[0].SelectedColor == nil || *lines[0].SelectedColor != "Hijau" {
		t.Fatalf("line = %+v", lines[0])
	}
}

func TestPriceOrderRejects(t *testing.T) {
	tests := []struct {
		name  string
		items []CheckoutItem
		field string
	}{
		{"stok kurang", []CheckoutItem{{ProductID: productB, Quantity: 2}}, "items[0].quantity"},
		{"produk toko lain", []CheckoutItem{{ProductID: "66666666-6666-6666-6666-666666666666", Quantity: 1}}, "items[0].product_id"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			items, err := NormalizeItems(tt.items)
			if err != nil {
				t.Fatal(err)
			}
			_, _, err = PriceOrder(items, catalog(), storeID)
			var v *ValidationError
			if !errors.As(err, &v) || v.Field != tt.field {
				t.Fatalf("err = %v, want field %s", err, tt.field)
			}
		})
	}
}

func TestNormalizeItemsRejectsSampleAndQuantity(t *testing.T) {
	for _, items := range [][]CheckoutItem{
		nil,
		{{ProductID: "sample-kaos", Quantity: 1}},
		{{ProductID: productA, Quantity: 0}},
		{{ProductID: productA, Quantity: 21}},
	} {
		if _, err := NormalizeItems(items); err == nil {
			t.Errorf("NormalizeItems(%+v) harus gagal", items)
		}
	}
}

// Voucher ------------------------------------------------------------------------

func TestVoucherCodeFormat(t *testing.T) {
	for i := 0; i < 200; i++ {
		code := NewVoucherCode()
		if len(code) != 13 || !strings.HasPrefix(code, "VRT-") || strings.ContainsAny(code[4:], "O0I1") {
			t.Fatalf("kode tidak valid: %s", code)
		}
	}
	if code := NewOrderCode(fixedNow); !strings.HasPrefix(code, "ORD-20261211-") || len(code) != 19 {
		t.Fatalf("kode order tidak valid: %s", code)
	}
}

func TestParseVoucherInput(t *testing.T) {
	signer := NewSigner("rahasia-uji-yang-panjangnya-cukup-32")
	sig := signer.Sign("VRT-8K4P-92MX", "ORD-1", storeID)
	tests := []struct {
		raw, code, sig string
		ok             bool
	}{
		{"VRT-8K4P-92MX", "VRT-8K4P-92MX", "", true},
		{" vrt 8k4p 92mx ", "VRT-8K4P-92MX", "", true},
		{"8K4P92MX", "VRT-8K4P-92MX", "", true},
		{QRPayload("VRT-8K4P-92MX", sig), "VRT-8K4P-92MX", sig, true},
		{"VRT-8K4P-920X", "", "", false},
		{"virtualy-voucher:VRT-8K4P-92MX", "", "", false},
	}
	for _, tt := range tests {
		code, gotSig, err := ParseVoucherInput(tt.raw)
		if (err == nil) != tt.ok || code != tt.code || gotSig != tt.sig {
			t.Errorf("ParseVoucherInput(%q) = %q, %q, %v", tt.raw, code, gotSig, err)
		}
	}
	if !signer.Verify("VRT-8K4P-92MX", "ORD-1", storeID, sig) {
		t.Fatal("signature sah ditolak")
	}
	if signer.Verify("VRT-8K4P-92MX", "ORD-2", storeID, sig) {
		t.Fatal("signature untuk pesanan lain diterima")
	}
}

// Midtrans ----------------------------------------------------------------------

func signNotification(n Notification) Notification {
	sum := sha512.Sum512([]byte(n.OrderID + n.StatusCode + n.GrossAmount + testServerKey))
	n.SignatureKey = hex.EncodeToString(sum[:])
	return n
}

func TestMapStatus(t *testing.T) {
	cases := map[[2]string]string{
		{"settlement", ""}:       StatusPaid,
		{"capture", "accept"}:    StatusPaid,
		{"capture", "challenge"}: StatusPending,
		{"pending", ""}:          StatusPending,
		{"expire", ""}:           StatusExpired,
		{"cancel", ""}:           StatusCancelled,
		{"deny", ""}:             StatusFailed,
		{"refund", ""}:           StatusRefunded,
		{"mystery", ""}:          "",
	}
	for in, want := range cases {
		if got := MapStatus(in[0], in[1]); got != want {
			t.Errorf("MapStatus(%v) = %q, want %q", in, got, want)
		}
	}
}

func TestMidtransClient(t *testing.T) {
	var gotAuth string
	var gotBody map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		switch {
		case r.URL.Path == "/snap/v1/transactions":
			_ = json.NewDecoder(r.Body).Decode(&gotBody)
			_, _ = w.Write([]byte(`{"token":"snap-token","redirect_url":"https://pay/x"}`))
		case strings.HasSuffix(r.URL.Path, "/status"):
			_, _ = w.Write([]byte(`{"order_id":"ORD-1","status_code":"200","gross_amount":"175000.00","transaction_status":"settlement","payment_type":"qris"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()

	m := NewMidtrans(MidtransConfig{ServerKey: testServerKey, SnapURL: server.URL, APIURL: server.URL})
	token, redirect, err := m.CreateSnap(context.Background(), SnapRequest{
		OrderCode: "ORD-1", Total: 175000,
		Lines: []OrderLine{{ProductID: productA, ProductName: "Kaos hijau", Quantity: 1, FinalUnitPrice: 175000}},
	})
	if err != nil || token != "snap-token" || redirect != "https://pay/x" {
		t.Fatalf("CreateSnap = %q, %q, %v", token, redirect, err)
	}
	if !strings.HasPrefix(gotAuth, "Basic ") {
		t.Fatalf("auth header = %q", gotAuth)
	}
	details := gotBody["transaction_details"].(map[string]any)
	if details["gross_amount"].(float64) != 175000 {
		t.Fatalf("gross_amount = %v", details["gross_amount"])
	}
	expiry, _ := gotBody["expiry"].(map[string]any)
	if expiry["unit"] != "minute" || expiry["duration"].(float64) != PendingValidity.Minutes() {
		t.Fatalf("expiry = %v", gotBody["expiry"])
	}
	status, err := m.Status(context.Background(), "ORD-1")
	if err != nil || status.TransactionStatus != "settlement" {
		t.Fatalf("Status = %+v, %v", status, err)
	}

	valid := signNotification(Notification{OrderID: "ORD-1", StatusCode: "200", GrossAmount: "175000.00"})
	if !m.ValidSignature(valid) {
		t.Fatal("signature sah ditolak")
	}
	valid.GrossAmount = "1.00"
	if m.ValidSignature(valid) {
		t.Fatal("signature dengan nominal diubah diterima")
	}
}

// Handlers dengan repository tiruan ---------------------------------------------

type memRepo struct {
	mu       sync.Mutex
	stock    map[string]int
	orders   map[string]*Order
	logs     []string
	vouchers int
}

func newMemRepo() *memRepo {
	return &memRepo{stock: map[string]int{productA: 3, productB: 1}, orders: map[string]*Order{}}
}

func (m *memRepo) CheckoutProducts(_ context.Context, store string, ids []string) (map[string]CatalogProduct, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := map[string]CatalogProduct{}
	for id, p := range catalog() {
		p.Stock = m.stock[id]
		if p.StoreID == store {
			out[id] = p
		}
	}
	return out, nil
}

func (m *memRepo) CreateOrder(_ context.Context, o NewOrder) (Order, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	order := &Order{
		ID: o.Code, Code: o.Code, UserID: o.UserID, Status: StatusPending, Items: o.Lines,
		Subtotal: o.Totals.Subtotal, DiscountTotal: o.Totals.DiscountTotal, Total: o.Totals.Total,
		Store: StoreSummary{ID: o.StoreID, OwnerID: ownerID, Name: "Kemeja Braga"}, CreatedAt: fixedNow,
		Fulfillment: FulfillmentPickup,
	}
	if o.Contact != nil {
		order.RecipientName, order.RecipientPhone = &o.Contact.RecipientName, &o.Contact.Phone
	}
	m.orders[o.Code] = order
	return *order, nil
}

func (m *memRepo) SetSnap(_ context.Context, code, token, redirect string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.orders[code].SnapToken, m.orders[code].SnapRedirectURL = &token, &redirect
	return nil
}

func (m *memRepo) OrderByCode(_ context.Context, code string) (Order, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if o, ok := m.orders[code]; ok {
		return *o, nil
	}
	return Order{}, ErrNotFound
}

func (m *memRepo) ListBuyerOrders(_ context.Context, user string) ([]Order, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []Order{}
	for _, o := range m.orders {
		if o.UserID == user {
			out = append(out, *o)
		}
	}
	return out, nil
}

func (m *memRepo) ListStoreOrders(context.Context, string) ([]Order, error) { return nil, nil }

func (m *memRepo) StoreOwner(_ context.Context, store string) (string, error) {
	if store == storeID {
		return ownerID, nil
	}
	return "", ErrNotFound
}

func (m *memRepo) ApplyStatus(_ context.Context, code string, u StatusUpdate, issue VoucherIssuer) (Order, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	o, ok := m.orders[code]
	if !ok {
		return Order{}, ErrNotFound
	}
	switch {
	case o.Status == StatusPaid:
	case u.Status == StatusPaid:
		o.Status, o.PaidAt = StatusPaid, ptr(fixedNow)
		for _, line := range o.Items {
			m.stock[line.ProductID] -= line.Quantity
		}
		voucherCode, sig := issue(*o)
		o.Voucher = &Voucher{Code: voucherCode, Signature: sig, Status: VoucherActive, IssuedAt: fixedNow, ExpiresAt: ptr(fixedNow.Add(VoucherValidity))}
		m.vouchers++
	case o.Status == StatusPending && u.Status != StatusPending:
		o.Status = u.Status
	}
	return *o, nil
}

func (m *memRepo) LogWebhook(_ context.Context, code string, _ []byte, valid bool, processing, _ string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.logs = append(m.logs, processing)
	return nil
}

func (m *memRepo) VoucherOrder(_ context.Context, code string) (Order, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, o := range m.orders {
		if o.Voucher != nil && o.Voucher.Code == code {
			return *o, nil
		}
	}
	return Order{}, ErrNotFound
}

func (m *memRepo) RedeemVoucher(_ context.Context, code, owner string, now time.Time) (Order, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, o := range m.orders {
		if o.Voucher == nil || o.Voucher.Code != code {
			continue
		}
		if o.Store.OwnerID != owner {
			return Order{}, ErrForbidden
		}
		if o.Voucher.Status == VoucherRedeemed {
			return Order{}, ErrVoucherUsed
		}
		o.Voucher.Status, o.Voucher.RedeemedAt = VoucherRedeemed, &now
		return *o, nil
	}
	return Order{}, ErrNotFound
}

type fakeGateway struct {
	*Midtrans
	status  Notification
	snapErr error
}

func (f *fakeGateway) CreateSnap(context.Context, SnapRequest) (string, string, error) {
	if f.snapErr != nil {
		return "", "", f.snapErr
	}
	return "snap-token", "https://pay/x", nil
}

func (f *fakeGateway) Status(context.Context, string) (Notification, error) { return f.status, nil }

// asUser memasang identitas seperti middleware JWT Supabase.
func asUser(id string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			user := r.Header.Get("X-Test-User")
			if user == "" {
				user = id
			}
			next.ServeHTTP(w, r.WithContext(auth.ContextWithUser(r.Context(), auth.User{ID: user, Email: "pembeli@example.com"})))
		})
	}
}

type testEnv struct {
	mux     *http.ServeMux
	repo    *memRepo
	gateway *fakeGateway
}

func newEnv() testEnv {
	mux := http.NewServeMux()
	repo := newMemRepo()
	gateway := &fakeGateway{Midtrans: NewMidtrans(MidtransConfig{ServerKey: testServerKey})}
	Register(mux, repo, gateway, NewSigner("rahasia-uji-yang-panjangnya-cukup-32"), asUser(buyerID),
		Options{FrontendURL: "http://localhost:3000", Now: func() time.Time { return fixedNow }})
	return testEnv{mux: mux, repo: repo, gateway: gateway}
}

func (e testEnv) do(t *testing.T, method, path, user string, body any) (int, map[string]any) {
	t.Helper()
	var reader *bytes.Reader
	switch b := body.(type) {
	case nil:
		reader = bytes.NewReader(nil)
	case []byte:
		reader = bytes.NewReader(b)
	default:
		raw, _ := json.Marshal(b)
		reader = bytes.NewReader(raw)
	}
	req := httptest.NewRequest(method, path, reader)
	if user != "" {
		req.Header.Set("X-Test-User", user)
	}
	rec := httptest.NewRecorder()
	e.mux.ServeHTTP(rec, req)
	out := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

var testContact = map[string]any{"recipient_name": "Rani Putri", "phone": "0812-3456-7890", "note": "Ambil sore"}

func checkout(t *testing.T, e testEnv) string {
	t.Helper()
	code, body := e.do(t, http.MethodPost, "/api/v1/orders/checkout", "", map[string]any{
		"store_id": storeID,
		"items":    []map[string]any{{"product_id": productA, "quantity": 1, "selected_size": "m"}},
		"contact":  testContact,
	})
	if code != http.StatusCreated {
		t.Fatalf("checkout = %d %v", code, body)
	}
	order := body["order"].(map[string]any)
	if order["recipient_phone"] != "6281234567890" || order["fulfillment"] != FulfillmentPickup {
		t.Fatalf("kontak penerima = %v / %v", order["recipient_phone"], order["fulfillment"])
	}
	item := order["items"].([]any)[0].(map[string]any)
	if item["selected_size"] != "M" {
		t.Fatalf("ukuran harus mengikuti katalog, dapat %v", item["selected_size"])
	}
	if order["total"].(float64) != 175000 || order["snap_token"] != "snap-token" {
		t.Fatalf("order = %v", order)
	}
	return order["code"].(string)
}

func TestCheckoutWebhookRedeemFlow(t *testing.T) {
	e := newEnv()
	orderCode := checkout(t, e)

	notification := signNotification(Notification{
		OrderID: orderCode, StatusCode: "200", GrossAmount: "175000.00",
		TransactionStatus: "settlement", PaymentType: "qris", TransactionID: "trx-1",
	})
	raw, _ := json.Marshal(notification)
	for i := 0; i < 2; i++ { // webhook ganda tidak boleh mengurangi stok dua kali
		if code, body := e.do(t, http.MethodPost, "/api/v1/payments/midtrans-webhook", "", raw); code != http.StatusOK {
			t.Fatalf("webhook #%d = %d %v", i, code, body)
		}
	}
	if e.repo.stock[productA] != 2 || e.repo.vouchers != 1 {
		t.Fatalf("stok = %d, voucher = %d", e.repo.stock[productA], e.repo.vouchers)
	}

	_, body := e.do(t, http.MethodGet, "/api/v1/orders/"+orderCode, "", nil)
	order := body["order"].(map[string]any)
	voucher := order["voucher"].(map[string]any)
	qr := voucher["qr"].(string)
	if order["status"] != StatusPaid || !strings.HasPrefix(qr, "virtualy-voucher:VRT-") {
		t.Fatalf("order = %v", order)
	}

	// Pembeli tidak boleh menukar voucher sendiri; pemilik toko boleh.
	if code, _ := e.do(t, http.MethodPost, "/api/v1/vouchers/verify", buyerID, map[string]string{"code": qr}); code != http.StatusForbidden {
		t.Fatalf("verify oleh pembeli = %d", code)
	}
	code, body := e.do(t, http.MethodPost, "/api/v1/vouchers/verify", ownerID, map[string]string{"code": qr})
	if code != http.StatusOK || body["can_redeem"] != true {
		t.Fatalf("verify = %d %v", code, body)
	}
	if v := body["order"].(map[string]any)["voucher"].(map[string]any); v["qr"] != nil {
		t.Fatalf("QR pembeli bocor ke pemilik toko: %v", v)
	}
	tampered := qr[:len(qr)-1] + "0"
	if strings.HasSuffix(qr, "0") {
		tampered = qr[:len(qr)-1] + "1"
	}
	if code, _ := e.do(t, http.MethodPost, "/api/v1/vouchers/redeem", ownerID, map[string]string{"code": tampered}); code != http.StatusUnprocessableEntity {
		t.Fatalf("QR palsu = %d", code)
	}
	if code, _ := e.do(t, http.MethodPost, "/api/v1/vouchers/redeem", ownerID, map[string]string{"code": voucher["code"].(string)}); code != http.StatusOK {
		t.Fatalf("redeem = %d", code)
	}
	if code, _ := e.do(t, http.MethodPost, "/api/v1/vouchers/redeem", ownerID, map[string]string{"code": qr}); code != http.StatusConflict {
		t.Fatalf("redeem kedua = %d", code)
	}
}

func TestWebhookRejectsBadSignature(t *testing.T) {
	e := newEnv()
	orderCode := checkout(t, e)
	notification := signNotification(Notification{OrderID: orderCode, StatusCode: "200", GrossAmount: "175000.00", TransactionStatus: "settlement"})
	notification.SignatureKey = strings.Repeat("0", 128)
	code, _ := e.do(t, http.MethodPost, "/api/v1/payments/midtrans-webhook", "", notification)
	if code != http.StatusForbidden || e.repo.vouchers != 0 {
		t.Fatalf("webhook palsu = %d, voucher = %d", code, e.repo.vouchers)
	}
}

func TestSyncStatusFallback(t *testing.T) {
	e := newEnv()
	orderCode := checkout(t, e)

	e.gateway.status = Notification{StatusCode: "404"}
	_, body := e.do(t, http.MethodPost, "/api/v1/orders/"+orderCode+"/sync-status", "", nil)
	if body["order"].(map[string]any)["status"] != StatusPending {
		t.Fatalf("belum bayar harus tetap pending: %v", body)
	}

	e.gateway.status = Notification{OrderID: orderCode, StatusCode: "200", GrossAmount: "175000.00", TransactionStatus: "settlement"}
	_, body = e.do(t, http.MethodPost, "/api/v1/orders/"+orderCode+"/sync-status", "", nil)
	if body["order"].(map[string]any)["status"] != StatusPaid {
		t.Fatalf("sync = %v", body)
	}

	// Pengguna lain tidak boleh melihat pesanan ini.
	if code, _ := e.do(t, http.MethodPost, "/api/v1/orders/"+orderCode+"/sync-status", "77777777-7777-7777-7777-777777777777", nil); code != http.StatusNotFound {
		t.Fatalf("sync oleh orang lain = %d", code)
	}
}

func TestCheckoutGuards(t *testing.T) {
	e := newEnv()
	if code, _ := e.do(t, http.MethodPost, "/api/v1/orders/checkout", ownerID, map[string]any{
		"store_id": storeID, "items": []map[string]any{{"product_id": productA, "quantity": 1}},
		"contact": testContact,
	}); code != http.StatusUnprocessableEntity {
		t.Fatalf("pemilik membeli tokonya sendiri = %d", code)
	}

	e.gateway.snapErr = errors.New("midtrans down")
	code, _ := e.do(t, http.MethodPost, "/api/v1/orders/checkout", "", map[string]any{
		"store_id": storeID, "items": []map[string]any{{"product_id": productA, "quantity": 1}},
		"contact": testContact,
	})
	if code != http.StatusBadGateway {
		t.Fatalf("snap gagal = %d", code)
	}
	for _, o := range e.repo.orders {
		if o.Status != StatusFailed {
			t.Fatalf("pesanan gagal Snap harus failed, dapat %s", o.Status)
		}
	}
}

func TestPriceOrderValidatesSize(t *testing.T) {
	bad := []CheckoutItem{{ProductID: productA, Quantity: 1, SelectedSize: ptr("XXL")}}
	if _, _, err := PriceOrder(bad, catalog(), storeID); err == nil {
		t.Fatal("ukuran yang tidak dijual harus ditolak")
	}
	noSizes := []CheckoutItem{{ProductID: productB, Quantity: 1, SelectedSize: ptr("M")}}
	if _, _, err := PriceOrder(noSizes, catalog(), storeID); err == nil {
		t.Fatal("produk tanpa ukuran tidak boleh menerima ukuran")
	}
	lines, _, err := PriceOrder([]CheckoutItem{{ProductID: productA, Quantity: 1, SelectedSize: ptr("l")}}, catalog(), storeID)
	if err != nil || *lines[0].SelectedSize != "L" {
		t.Fatalf("ukuran = %v, err = %v", lines, err)
	}
}

func TestNormalizeContact(t *testing.T) {
	cases := map[string]string{
		"0812 3456 7890":   "6281234567890",
		"+62 812-3456-789": "628123456789",
		"81234567890":      "6281234567890",
	}
	for raw, want := range cases {
		got, err := NormalizeContact(&CheckoutContact{RecipientName: "  Rani   Putri ", Phone: raw})
		if err != nil || got.Phone != want || got.RecipientName != "Rani Putri" {
			t.Fatalf("%q -> %+v, %v", raw, got, err)
		}
	}
	for _, raw := range []string{"", "021555", "0812abc4567", "62812"} {
		if _, err := NormalizeContact(&CheckoutContact{RecipientName: "Rani", Phone: raw}); err == nil {
			t.Fatalf("nomor %q harus ditolak", raw)
		}
	}
	if _, err := NormalizeContact(nil); err == nil {
		t.Fatal("kontak kosong harus ditolak")
	}
	if _, err := NormalizeContact(&CheckoutContact{RecipientName: "R", Phone: "081234567890"}); err == nil {
		t.Fatal("nama satu huruf harus ditolak")
	}
}
