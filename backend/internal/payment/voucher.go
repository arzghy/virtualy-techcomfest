package payment

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
	"time"
)

// voucherAlphabet tanpa O/0 dan I/1 agar kode mudah diketik ulang oleh kasir.
const voucherAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

const qrPrefix = "virtualy-voucher:"

// Signer menandatangani voucher dengan HMAC-SHA256 agar QR tidak bisa dipalsukan.
type Signer struct {
	secret []byte
}

func NewSigner(secret string) Signer { return Signer{secret: []byte(secret)} }

// Sign mengikat kode voucher ke pesanan dan toko tujuan.
func (s Signer) Sign(voucherCode, orderCode, storeID string) string {
	mac := hmac.New(sha256.New, s.secret)
	mac.Write([]byte(voucherCode + "|" + orderCode + "|" + storeID))
	return hex.EncodeToString(mac.Sum(nil))
}

// Verify membandingkan tanda tangan dalam waktu konstan.
func (s Signer) Verify(voucherCode, orderCode, storeID, signature string) bool {
	expected := s.Sign(voucherCode, orderCode, storeID)
	return hmac.Equal([]byte(expected), []byte(strings.ToLower(signature)))
}

// Issuer membuat VoucherIssuer untuk Repository.ApplyStatus.
func (s Signer) Issuer() VoucherIssuer {
	return func(order Order) (string, string) {
		code := NewVoucherCode()
		return code, s.Sign(code, order.Code, order.Store.ID)
	}
}

// NewVoucherCode menghasilkan kode seperti VRT-8K4P-92MX.
func NewVoucherCode() string {
	return "VRT-" + randomFrom(voucherAlphabet, 4) + "-" + randomFrom(voucherAlphabet, 4)
}

// NewOrderCode menghasilkan kode seperti ORD-20261211-7F3A9C (dipakai sebagai order_id Midtrans).
func NewOrderCode(now time.Time) string {
	return fmt.Sprintf("ORD-%s-%s", now.UTC().Format("20060102"), randomFrom("0123456789ABCDEF", 6))
}

func randomFrom(alphabet string, length int) string {
	buf := make([]byte, length)
	if _, err := rand.Read(buf); err != nil {
		panic(fmt.Sprintf("crypto/rand unavailable: %v", err))
	}
	out := make([]byte, length)
	for i, b := range buf {
		// Panjang alfabet 16 atau 32 membagi 256 habis, jadi tidak ada bias modulo.
		out[i] = alphabet[int(b)%len(alphabet)]
	}
	return string(out)
}

// QRPayload adalah isi QR yang ditunjukkan pembeli di toko.
func QRPayload(voucherCode, signature string) string {
	return qrPrefix + voucherCode + ":" + signature
}

// ParseVoucherInput menerima kode ketik manual ("vrt-8k4p-92mx") atau isi QR.
// signature kosong berarti kode diketik manual.
func ParseVoucherInput(raw string) (code, signature string, err error) {
	value := strings.TrimSpace(raw)
	if strings.HasPrefix(value, qrPrefix) {
		parts := strings.Split(strings.TrimPrefix(value, qrPrefix), ":")
		if len(parts) != 2 || parts[1] == "" {
			return "", "", invalid("code", "QR voucher tidak dikenali.")
		}
		value, signature = parts[0], parts[1]
	}
	code = normalizeVoucherCode(value)
	if code == "" {
		return "", "", invalid("code", "Format kode voucher adalah VRT-XXXX-XXXX.")
	}
	return code, signature, nil
}

func normalizeVoucherCode(value string) string {
	compact := strings.ToUpper(strings.NewReplacer("-", "", " ", "").Replace(value))
	compact = strings.TrimPrefix(compact, "VRT")
	if len(compact) != 8 {
		return ""
	}
	for _, r := range compact {
		if !strings.ContainsRune(voucherAlphabet, r) {
			return ""
		}
	}
	return "VRT-" + compact[:4] + "-" + compact[4:]
}

// EffectiveVoucherStatus menandai voucher aktif yang sudah lewat masa berlaku.
func EffectiveVoucherStatus(v Voucher, now time.Time) string {
	if v.Status == VoucherActive && v.ExpiresAt != nil && !now.Before(*v.ExpiresAt) {
		return VoucherExpired
	}
	return v.Status
}
