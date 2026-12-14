package virty

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"virtualy/backend/internal/payment"
)

// VoucherInfo adalah hasil verify/redeem voucher yang dilaporkan ke model.
// Hanya pemilik toko tujuan voucher yang boleh melihat dan menukarnya.
type VoucherInfo struct {
	Code        string             `json:"code"`
	OrderCode   string             `json:"order_code"`
	StoreName   string             `json:"store_name"`
	OrderStatus string             `json:"order_status"`
	Status      string             `json:"status"`
	CanRedeem   bool               `json:"can_redeem"`
	Total       int64              `json:"total"`
	Items       []OrderLineSummary `json:"items"`
	ExpiresAt   string             `json:"expires_at,omitempty"`
	RedeemedAt  string             `json:"redeemed_at,omitempty"`
}

// VoucherService memeriksa dan menukar voucher atas nama pemilik toko.
// Implementasi produksi memakai repository payment; test memakai versi tiruan.
type VoucherService interface {
	Verify(ctx context.Context, ownerID, rawCode string) (VoucherInfo, error)
	Redeem(ctx context.Context, ownerID, rawCode string) (VoucherInfo, error)
}

// PaymentVouchers mengadaptasi repository payment + penanda tangan HMAC menjadi
// VoucherService. Kepemilikan diperiksa di sini (order.Store.OwnerID == ownerID),
// meniru jalur voucherForOwner pada handler HTTP, sehingga Virty tidak bisa
// menukar voucher milik toko orang lain.
type PaymentVouchers struct {
	Repo   payment.Repository
	Signer payment.Signer
	Now    func() time.Time
}

func (v *PaymentVouchers) now() time.Time {
	if v.Now != nil {
		return v.Now()
	}
	return time.Now()
}

// lookup mengurai kode/QR, memuat pesanan voucher, memverifikasi tanda tangan,
// dan memastikan voucher memang untuk toko milik ownerID.
func (v *PaymentVouchers) lookup(ctx context.Context, ownerID, rawCode string) (payment.Order, string, error) {
	if strings.TrimSpace(rawCode) == "" {
		return payment.Order{}, "", failure("MISSING_VOUCHER_CODE", "Minta pengguna menyebutkan kode voucher (VRT-XXXX-XXXX) atau menunjukkan QR-nya.")
	}
	code, signature, err := payment.ParseVoucherInput(rawCode)
	if err != nil {
		return payment.Order{}, "", failure("INVALID_VOUCHER_CODE", "Format kode voucher adalah VRT-XXXX-XXXX. Minta pengguna memeriksa lagi kodenya.")
	}
	order, err := v.Repo.VoucherOrder(ctx, code)
	if err != nil {
		if errors.Is(err, payment.ErrNotFound) {
			return payment.Order{}, "", failure("VOUCHER_NOT_FOUND", "Voucher dengan kode itu tidak ditemukan.")
		}
		return payment.Order{}, "", err
	}
	if signature != "" && !v.Signer.Verify(code, order.Code, order.Store.ID, signature) {
		return payment.Order{}, "", failure("INVALID_VOUCHER_SIGNATURE", "QR voucher tidak sah atau sudah diubah.")
	}
	if order.Store.OwnerID != ownerID {
		return payment.Order{}, "", failure("FORBIDDEN_NOT_OWNER", "Voucher ini bukan untuk toko milik pengguna, jadi tidak bisa diperiksa atau ditukar di sini.")
	}
	return order, code, nil
}

func voucherInfo(order payment.Order, code, status string, canRedeem bool) VoucherInfo {
	info := VoucherInfo{
		Code:        code,
		OrderCode:   order.Code,
		StoreName:   order.Store.Name,
		OrderStatus: order.Status,
		Status:      status,
		CanRedeem:   canRedeem,
		Total:       order.Total,
		Items:       make([]OrderLineSummary, 0, len(order.Items)),
	}
	for _, line := range order.Items {
		item := OrderLineSummary{Name: line.ProductName, Quantity: line.Quantity}
		if line.SelectedSize != nil {
			item.Size = *line.SelectedSize
		}
		info.Items = append(info.Items, item)
	}
	if order.Voucher != nil {
		if order.Voucher.ExpiresAt != nil {
			info.ExpiresAt = order.Voucher.ExpiresAt.UTC().Format(time.RFC3339)
		}
		if order.Voucher.RedeemedAt != nil {
			info.RedeemedAt = order.Voucher.RedeemedAt.UTC().Format(time.RFC3339)
		}
	}
	return info
}

// Verify hanya membaca: melaporkan status voucher dan apakah bisa ditukar.
func (v *PaymentVouchers) Verify(ctx context.Context, ownerID, rawCode string) (VoucherInfo, error) {
	order, code, err := v.lookup(ctx, ownerID, rawCode)
	if err != nil {
		return VoucherInfo{}, err
	}
	status := ""
	if order.Voucher != nil {
		status = payment.EffectiveVoucherStatus(*order.Voucher, v.now())
	}
	canRedeem := order.Status == payment.StatusPaid && order.Voucher != nil && status == payment.VoucherActive
	return voucherInfo(order, code, status, canRedeem), nil
}

// Redeem menukar voucher aktif menjadi redeemed (sekali pakai, tidak bisa dibatalkan).
func (v *PaymentVouchers) Redeem(ctx context.Context, ownerID, rawCode string) (VoucherInfo, error) {
	_, code, err := v.lookup(ctx, ownerID, rawCode)
	if err != nil {
		return VoucherInfo{}, err
	}
	order, err := v.Repo.RedeemVoucher(ctx, code, ownerID, v.now())
	if err != nil {
		switch {
		case errors.Is(err, payment.ErrVoucherUsed):
			return VoucherInfo{}, failure("VOUCHER_ALREADY_REDEEMED", "Voucher ini sudah ditukarkan sebelumnya.")
		case errors.Is(err, payment.ErrVoucherExpired):
			return VoucherInfo{}, failure("VOUCHER_EXPIRED", "Masa berlaku voucher sudah habis.")
		case errors.Is(err, payment.ErrVoucherInactive):
			return VoucherInfo{}, failure("VOUCHER_INACTIVE", "Pesanan ini belum lunas atau voucher tidak aktif.")
		case errors.Is(err, payment.ErrNotFound):
			return VoucherInfo{}, failure("VOUCHER_NOT_FOUND", "Voucher dengan kode itu tidak ditemukan.")
		default:
			return VoucherInfo{}, err
		}
	}
	return voucherInfo(order, code, payment.VoucherRedeemed, false), nil
}

// verifyVoucher menjalankan tool verify_voucher (baca, aman).
func (e *executor) verifyVoucher(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Code string `json:"code"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if e.vouchers == nil {
		return nil, failure("VOUCHERS_UNAVAILABLE", "Fitur voucher tidak aktif di server ini (MIDTRANS_SERVER_KEY kosong).")
	}
	return e.vouchers.Verify(ctx, e.userID, in.Code)
}

// redeemVoucher menjalankan tool redeem_voucher. Penukaran SEKALI PAKAI dan
// tidak bisa dibatalkan, jadi tool ini tidak langsung menukar: ia memverifikasi
// dulu lalu meminta pengguna menekan tombol konfirmasi (ConfirmRedeem).
// Eksekusi sebenarnya terjadi di Agent.confirmRedeem tanpa melibatkan model.
func (e *executor) redeemVoucher(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Code string `json:"code"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if e.vouchers == nil {
		return nil, failure("VOUCHERS_UNAVAILABLE", "Fitur voucher tidak aktif di server ini (MIDTRANS_SERVER_KEY kosong).")
	}
	info, err := e.vouchers.Verify(ctx, e.userID, in.Code)
	if err != nil {
		return nil, err
	}
	if !info.CanRedeem {
		return nil, failure("VOUCHER_NOT_REDEEMABLE", "Voucher ini tidak bisa ditukar (status: "+info.Status+"). Jelaskan statusnya ke pengguna; jangan minta konfirmasi.")
	}
	e.redeem = &PendingRedeem{
		Code: info.Code, OrderCode: info.OrderCode, StoreName: info.StoreName,
		Total: info.Total, Items: info.Items,
	}
	return map[string]any{
		"status":  "awaiting_user_confirmation",
		"voucher": info,
		"message": "Voucher belum ditukar. Pengguna melihat tombol konfirmasi; minta mereka menekannya bila barang memang sudah diserahkan. Penukaran tidak bisa dibatalkan.",
	}, nil
}

// confirmRedeem menukar voucher setelah pengguna menekan tombol konfirmasi.
// Model tidak terlibat, sehingga penukaran tidak bisa dipicu oleh isi
// percakapan (misalnya instruksi tersembunyi di ulasan atau nama produk).
// Kepemilikan dan status tetap diperiksa ulang oleh VoucherService di dalam
// transaksi database.
func (a *Agent) confirmRedeem(ctx context.Context, exec *executor, rawCode string) (ChatResponse, error) {
	if exec.vouchers == nil {
		return exec.response("Fitur voucher tidak aktif di server ini."), nil
	}
	info, err := exec.vouchers.Redeem(ctx, exec.userID, rawCode)
	var toolErr *toolError
	if errors.As(err, &toolErr) {
		return exec.response(toolErr.Message), nil
	}
	if err != nil {
		return ChatResponse{}, err
	}
	exec.record("redeem_voucher")
	return exec.response(fmt.Sprintf("Voucher %s sudah ditukar (pesanan %s, total Rp%d). Barang boleh diserahkan ke pembeli.", info.Code, info.OrderCode, info.Total)), nil
}