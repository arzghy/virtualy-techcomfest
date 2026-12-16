package dashboard

import (
	"fmt"
	"math"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"
)

const (
	maxStoreImageChars     = 1_500_000
	maxPatternTextureChars = 2_000_000
	maxSizesEntries        = 30
	maxSizeLabelChars      = 20
	maxReviewCommentChars  = 2000
	maxProductPrice        = 999_999_999_999.99
	maxProductStock        = 1_000_000
	defaultNearRadiusM     = 10_000
	maxNearRadiusM         = 100_000
	defaultStoreLimit      = 200
	maxStoreLimit          = 500
	defaultReviewLimit     = 50
	maxReviewLimit         = 200
	storeReviewPreview     = 20
)

// FacadeColors sama dengan FACADE_COLORS di stores.ts.
var FacadeColors = [...]string{"#2F5D62", "#A0522D", "#B8860B", "#1D3557", "#5B6B3A", "#7A2E3A"}

// categoryCodes memetakan GarmentCategoryId ke products.category (lihat
// COMMENT ON COLUMN public.products.category di 0001_initial.sql).
var categoryCodes = map[string]int16{
	"kaos_pendek":    1,
	"kaos_panjang":   2,
	"celana_panjang": 3,
	"celana_pendek":  4,
	"sepatu":         5,
	"rok_panjang":    6,
	"rok_pendek":     7,
	"kemeja_pendek":  8,
	"kemeja_panjang": 9,
	"jaket":          10,
}

var categoryIDs = func() map[int16]string {
	ids := make(map[int16]string, len(categoryCodes))
	for id, code := range categoryCodes {
		ids[code] = id
	}
	return ids
}()

var (
	hexColorPattern   = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)
	uuidPattern       = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
	imageDataURLRegex = regexp.MustCompile(`^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$`)
)

// ValidationError dikirim ke klien sebagai HTTP 422.
type ValidationError struct {
	Field   string
	Message string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("%s: %s", e.Field, e.Message)
}

func invalid(field, message string) error {
	return &ValidationError{Field: field, Message: message}
}

func isUUID(value string) bool {
	return uuidPattern.MatchString(value)
}

func runeLen(value string) int {
	return utf8.RuneCountInString(value)
}

func validLngLat(lng, lat float64) bool {
	return !math.IsNaN(lng) && !math.IsNaN(lat) && !math.IsInf(lng, 0) && !math.IsInf(lat, 0) &&
		lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90
}

// imageHostAllowlist membatasi host URL gambar (wajib https) agar foto produk
// tidak bisa menunjuk server eksternal sembarang (tracking pixel, konten
// phishing, pelacakan pembeli). Default: CDN Cloudinary dan domain storage
// Supabase standar. SetImageHostAllowlist menguncinya ke host proyek sendiri
// saat server start.
var imageHostAllowlist = []string{"res.cloudinary.com", ".supabase.co", ".supabase.in"}

// SetImageHostAllowlist mengganti daftar host gambar yang diizinkan. Entri
// berawalan "." diperlakukan sebagai sufiks domain (mis. ".supabase.co");
// entri lain harus cocok persis (mis. "miovspiqwfvbfihhvonx.supabase.co").
// Panggilan tanpa entri valid diabaikan agar default tetap berlaku.
func SetImageHostAllowlist(hosts ...string) {
	cleaned := make([]string, 0, len(hosts))
	for _, host := range hosts {
		host = strings.ToLower(strings.TrimSpace(host))
		if host != "" {
			cleaned = append(cleaned, host)
		}
	}
	if len(cleaned) > 0 {
		imageHostAllowlist = cleaned
	}
}

func imageHostAllowed(hostname string) bool {
	hostname = strings.ToLower(hostname)
	for _, allowed := range imageHostAllowlist {
		if strings.HasPrefix(allowed, ".") {
			if strings.HasSuffix(hostname, allowed) {
				return true
			}
		} else if hostname == allowed {
			return true
		}
	}
	return false
}

// validateImageRef menerima data URL gambar base64 atau URL https dari host
// yang diizinkan (storage Supabase). http dan host eksternal ditolak.
func validateImageRef(field, value string, maxChars int) error {
	if len(value) > maxChars {
		return invalid(field, "Ukuran gambar terlalu besar.")
	}
	if strings.HasPrefix(value, "data:") {
		if !imageDataURLRegex.MatchString(value) {
			return invalid(field, "Gambar harus berupa PNG, JPEG, atau WebP.")
		}
		return nil
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" {
		return invalid(field, "URL gambar harus https yang valid.")
	}
	if !imageHostAllowed(parsed.Hostname()) {
		return invalid(field, "Gambar harus diunggah ke penyimpanan Virtualy (Cloudinary/Supabase Storage), bukan URL eksternal.")
	}
	return nil
}

// validatePhotoURL dipakai untuk foto produk dan foto toko: wajib URL https
// dari storage yang diizinkan. Data URL base64 ditolak agar tidak membengkakkan
// database dan respons pencarian (foto bisa jutaan karakter). Tekstur motif dan
// logo tema tetap boleh data URL kecil lewat validateImageRef.
func validatePhotoURL(field, value string) error {
	if strings.HasPrefix(value, "data:") {
		return invalid(field, "Foto harus diunggah dulu ke penyimpanan (Cloudinary/Supabase Storage), bukan dikirim sebagai data base64.")
	}
	return validateImageRef(field, value, maxStoreImageChars)
}

// facadeColorFor memilih warna fasad stabil dari nama toko bila klien tidak mengirimnya.
func facadeColorFor(name string) string {
	var sum uint32
	for _, r := range name {
		sum = sum*31 + uint32(r)
	}
	return FacadeColors[sum%uint32(len(FacadeColors))]
}

// Normalize merapikan dan memvalidasi input toko.
func (in *StoreInput) Normalize() error {
	in.Name = strings.TrimSpace(in.Name)
	in.Address = strings.TrimSpace(in.Address)
	in.FacadeColor = strings.TrimSpace(in.FacadeColor)

	if n := runeLen(in.Name); n < 2 || n > 120 {
		return invalid("name", "Nama toko harus 2 sampai 120 karakter.")
	}
	if n := runeLen(in.Address); n < 1 || n > 300 {
		return invalid("address", "Alamat toko wajib diisi, maksimal 300 karakter.")
	}
	if in.Location.Type != "Point" {
		return invalid("location", `Lokasi harus GeoJSON {"type":"Point","coordinates":[lng, lat]}.`)
	}
	lng, lat := in.Location.Coordinates[0], in.Location.Coordinates[1]
	if !validLngLat(lng, lat) {
		return invalid("location", "Koordinat harus [lng, lat] dengan lng -180..180 dan lat -90..90.")
	}
	// Enam desimal, sama dengan roundCoord di spatial.ts.
	in.Location.Coordinates = [2]float64{math.Round(lng*1e6) / 1e6, math.Round(lat*1e6) / 1e6}

	if in.ImageURL != nil {
		trimmed := strings.TrimSpace(*in.ImageURL)
		if trimmed == "" {
			in.ImageURL = nil
		} else {
			if err := validatePhotoURL("image_url", trimmed); err != nil {
				return err
			}
			in.ImageURL = &trimmed
		}
	}
	if in.FacadeColor == "" {
		in.FacadeColor = facadeColorFor(in.Name)
	} else if !hexColorPattern.MatchString(in.FacadeColor) {
		return invalid("facade_color", "Warna fasad harus format #RRGGBB.")
	}
	in.FacadeColor = strings.ToUpper(in.FacadeColor)
	return nil
}

// Normalize merapikan dan memvalidasi input ulasan.
func (in *ReviewInput) Normalize() error {
	if in.Rating < 1 || in.Rating > 5 {
		return invalid("rating", "Pilih 1 sampai 5 bintang.")
	}
	in.Comment = strings.TrimSpace(in.Comment)
	if runeLen(in.Comment) > maxReviewCommentChars {
		return invalid("comment", "Ulasan maksimal 2000 karakter.")
	}
	return nil
}

// normalizeSizes mengubah "M, L ,XL" menjadi daftar ukuran unik tanpa spasi.
func normalizeSizes(raw string) ([]string, error) {
	sizes := make([]string, 0)
	seen := make(map[string]bool)
	for _, part := range strings.Split(raw, ",") {
		size := strings.TrimSpace(part)
		if size == "" || seen[size] {
			continue
		}
		if runeLen(size) > maxSizeLabelChars {
			return nil, invalid("sizes", "Label ukuran maksimal 20 karakter.")
		}
		seen[size] = true
		sizes = append(sizes, size)
	}
	if len(sizes) > maxSizesEntries {
		return nil, invalid("sizes", "Maksimal 30 ukuran per produk.")
	}
	return sizes, nil
}

// Normalize merapikan dan memvalidasi input produk.
func (in *ProductInput) Normalize() error {
	in.Name = strings.TrimSpace(in.Name)
	if n := runeLen(in.Name); n < 1 || n > 160 {
		return invalid("name", "Nama produk harus 1 sampai 160 karakter.")
	}
	if _, ok := categoryCodes[in.Category]; !ok {
		return invalid("category", "Kategori produk tidak dikenal.")
	}
	if math.IsNaN(in.Price) || in.Price <= 0 || in.Price > maxProductPrice {
		return invalid("price", "Harga harus lebih dari 0.")
	}
	in.Price = math.Round(in.Price*100) / 100
	if in.Stock < 0 || in.Stock > maxProductStock {
		return invalid("stock", "Stok harus 0 sampai 1.000.000.")
	}
	sizes, err := normalizeSizes(in.Sizes)
	if err != nil {
		return err
	}
	if len(sizes) == 0 {
		return invalid("sizes", "Ukuran produk wajib diisi (minimal 1 ukuran, mis. M, L).")
	}
	in.Sizes = strings.Join(sizes, ", ")
	if math.IsNaN(in.DiscountPercent) || in.DiscountPercent < 0 || in.DiscountPercent > 99 {
		return invalid("discountPercent", "Diskon harus 0 sampai 99 persen.")
	}
	in.DiscountPercent = math.Round(in.DiscountPercent*100) / 100
	if in.ColorName != nil {
		name := strings.TrimSpace(*in.ColorName)
		if name == "" {
			in.ColorName = nil
		} else if runeLen(name) > 60 {
			return invalid("colorName", "Nama warna maksimal 60 karakter.")
		} else {
			in.ColorName = &name
		}
	}
	if in.ImageURL != nil {
		photo := strings.TrimSpace(*in.ImageURL)
		if photo == "" {
			in.ImageURL = nil
		} else {
			if err := validatePhotoURL("imageUrl", photo); err != nil {
				return err
			}
			in.ImageURL = &photo
		}
	}

	appearance := &in.Appearance
	if !hexColorPattern.MatchString(appearance.PrimaryColor) {
		return invalid("appearance.primaryColor", "Warna utama harus format #RRGGBB.")
	}
	if !hexColorPattern.MatchString(appearance.SecondaryColor) {
		return invalid("appearance.secondaryColor", "Warna kedua harus format #RRGGBB.")
	}
	appearance.PrimaryColor = strings.ToUpper(appearance.PrimaryColor)
	appearance.SecondaryColor = strings.ToUpper(appearance.SecondaryColor)
	switch appearance.TextureMode {
	case "plain", "pattern", "front":
	default:
		return invalid("appearance.textureMode", "Mode tekstur harus plain, pattern, atau front.")
	}
	if appearance.PatternTexture != nil {
		texture := strings.TrimSpace(*appearance.PatternTexture)
		if texture == "" {
			appearance.PatternTexture = nil
		} else {
			if err := validateImageRef("appearance.patternTexture", texture, maxPatternTextureChars); err != nil {
				return err
			}
			appearance.PatternTexture = &texture
		}
	}
	if appearance.PatternRepeat != nil {
		repeat := *appearance.PatternRepeat
		if math.IsNaN(repeat) || repeat <= 0 || repeat > 50 {
			return invalid("appearance.patternRepeat", "Pengulangan motif harus lebih dari 0 dan maksimal 50.")
		}
	}
	return nil
}
