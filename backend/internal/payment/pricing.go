package payment

import (
	"fmt"
	"math"
	"strings"
)

const (
	maxCheckoutLines   = 50
	maxLineQuantity    = 20
	maxSelectionLength = 40
)

// ValidationError dikirim ke klien sebagai 422 dengan field yang bermasalah.
type ValidationError struct {
	Field   string
	Message string
}

func (e *ValidationError) Error() string { return e.Field + ": " + e.Message }

func invalid(field, message string) error { return &ValidationError{Field: field, Message: message} }

// FinalUnitPrice sama dengan finalPrice di frontend/src/store3d/catalog.ts:
// diskon dibatasi 0-99% lalu dibulatkan ke rupiah terdekat.
func FinalUnitPrice(price, discountPercent float64) int64 {
	discount := math.Min(99, math.Max(0, discountPercent))
	return int64(math.Round(price * (1 - discount/100)))
}

func cleanSelection(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	if runes := []rune(trimmed); len(runes) > maxSelectionLength {
		trimmed = string(runes[:maxSelectionLength])
	}
	return &trimmed
}

// NormalizeItems menggabungkan baris dengan produk, ukuran, dan warna yang sama
// sehingga keranjang berisi produk berulang menjadi satu baris berjumlah.
func NormalizeItems(items []CheckoutItem) ([]CheckoutItem, error) {
	if len(items) == 0 {
		return nil, invalid("items", "Keranjang masih kosong.")
	}
	merged := make([]CheckoutItem, 0, len(items))
	index := map[string]int{}
	for i, item := range items {
		if !isUUID(item.ProductID) {
			return nil, invalid(fmt.Sprintf("items[%d].product_id", i), "Produk contoh tidak dapat dibeli. Pilih produk milik toko.")
		}
		if item.Quantity < 1 || item.Quantity > maxLineQuantity {
			return nil, invalid(fmt.Sprintf("items[%d].quantity", i), "Jumlah per produk 1 sampai 20.")
		}
		item.ProductID = strings.ToLower(item.ProductID)
		item.SelectedSize = cleanSelection(item.SelectedSize)
		item.SelectedColor = cleanSelection(item.SelectedColor)
		key := item.ProductID + "|" + deref(item.SelectedSize) + "|" + deref(item.SelectedColor)
		if at, ok := index[key]; ok {
			merged[at].Quantity += item.Quantity
			if merged[at].Quantity > maxLineQuantity {
				return nil, invalid(fmt.Sprintf("items[%d].quantity", i), "Jumlah per produk 1 sampai 20.")
			}
			continue
		}
		index[key] = len(merged)
		merged = append(merged, item)
	}
	if len(merged) > maxCheckoutLines {
		return nil, invalid("items", "Maksimal 50 jenis produk per pesanan.")
	}
	return merged, nil
}

// PriceOrder menghitung ulang seluruh harga dari data produk di database.
// Harga dari frontend tidak pernah dipakai.
func PriceOrder(items []CheckoutItem, catalog map[string]CatalogProduct, storeID string) ([]OrderLine, Totals, error) {
	stockNeeded := map[string]int{}
	for _, item := range items {
		stockNeeded[item.ProductID] += item.Quantity
	}

	lines := make([]OrderLine, 0, len(items))
	var totals Totals
	for i, item := range items {
		product, ok := catalog[item.ProductID]
		if !ok || product.StoreID != storeID {
			return nil, Totals{}, invalid(fmt.Sprintf("items[%d].product_id", i), "Produk tidak ditemukan di toko ini.")
		}
		if product.Stock < stockNeeded[item.ProductID] {
			return nil, Totals{}, invalid(
				fmt.Sprintf("items[%d].quantity", i),
				fmt.Sprintf("Stok %s tinggal %d.", product.Name, product.Stock),
			)
		}
		unit := int64(math.Round(product.Price))
		final := FinalUnitPrice(product.Price, product.DiscountPercent)
		if unit <= 0 || final <= 0 {
			return nil, Totals{}, invalid(fmt.Sprintf("items[%d].product_id", i), "Harga produk belum valid.")
		}
		color := item.SelectedColor
		if color == nil {
			color = product.ColorName
		}
		size, err := matchSize(item.SelectedSize, product)
		if err != nil {
			return nil, Totals{}, invalid(fmt.Sprintf("items[%d].selected_size", i), err.Error())
		}
		line := OrderLine{
			ProductID:       product.ID,
			ProductName:     product.Name,
			Category:        product.Category,
			SelectedSize:    size,
			SelectedColor:   color,
			Quantity:        item.Quantity,
			UnitPrice:       unit,
			DiscountPercent: math.Min(99, math.Max(0, product.DiscountPercent)),
			FinalUnitPrice:  final,
			LineTotal:       final * int64(item.Quantity),
		}
		lines = append(lines, line)
		totals.Subtotal += unit * int64(item.Quantity)
		totals.Total += line.LineTotal
	}
	totals.DiscountTotal = totals.Subtotal - totals.Total
	return lines, totals, nil
}

func deref(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func isUUID(value string) bool {
	if len(value) != 36 {
		return false
	}
	for i, r := range value {
		switch i {
		case 8, 13, 18, 23:
			if r != '-' {
				return false
			}
		default:
			if !strings.ContainsRune("0123456789abcdefABCDEF", r) {
				return false
			}
		}
	}
	return true
}

// matchSize memastikan ukuran yang dipilih memang dijual untuk produk itu.
// Ukuran dikembalikan dengan penulisan dari katalog (mis. "xl" -> "XL").
// Produk tanpa daftar ukuran menerima ukuran kosong saja.
func matchSize(selected *string, product CatalogProduct) (*string, error) {
	if selected == nil {
		return nil, nil
	}
	for _, size := range product.Sizes {
		if strings.EqualFold(strings.TrimSpace(size), *selected) {
			canonical := strings.TrimSpace(size)
			return &canonical, nil
		}
	}
	if len(product.Sizes) == 0 {
		return nil, fmt.Errorf("%s tidak memiliki pilihan ukuran.", product.Name)
	}
	return nil, fmt.Errorf("Ukuran %s tidak tersedia untuk %s. Pilih: %s.",
		*selected, product.Name, strings.Join(product.Sizes, ", "))
}

const (
	maxRecipientName = 80
	maxBuyerNote     = 280
)

// NormalizeContact merapikan data penerima. Nomor WhatsApp disimpan dalam
// format 62xxxxxxxxxx agar bisa langsung dipakai tautan wa.me.
func NormalizeContact(contact *CheckoutContact) (*CheckoutContact, error) {
	if contact == nil {
		return nil, invalid("contact.recipient_name", "Isi nama penerima dan nomor WhatsApp.")
	}
	name := strings.Join(strings.Fields(contact.RecipientName), " ")
	if len([]rune(name)) < 2 {
		return nil, invalid("contact.recipient_name", "Nama penerima minimal 2 huruf.")
	}
	if len([]rune(name)) > maxRecipientName {
		return nil, invalid("contact.recipient_name", "Nama penerima maksimal 80 karakter.")
	}
	phone, ok := normalizePhone(contact.Phone)
	if !ok {
		return nil, invalid("contact.phone", "Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890.")
	}
	note := strings.TrimSpace(contact.Note)
	if len([]rune(note)) > maxBuyerNote {
		return nil, invalid("contact.note", "Catatan maksimal 280 karakter.")
	}
	return &CheckoutContact{RecipientName: name, Phone: phone, Note: note}, nil
}

func normalizePhone(raw string) (string, bool) {
	var digits strings.Builder
	for i, r := range strings.TrimSpace(raw) {
		switch {
		case r >= '0' && r <= '9':
			digits.WriteRune(r)
		case r == '+' && i == 0, r == ' ', r == '-', r == '.', r == '(', r == ')':
		default:
			return "", false
		}
	}
	number := digits.String()
	switch {
	case strings.HasPrefix(number, "62"):
	case strings.HasPrefix(number, "0"):
		number = "62" + number[1:]
	case strings.HasPrefix(number, "8"):
		number = "62" + number
	default:
		return "", false
	}
	if !strings.HasPrefix(number, "628") || len(number) < 10 || len(number) > 15 {
		return "", false
	}
	return number, true
}
