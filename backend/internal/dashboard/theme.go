package dashboard

import (
	"strings"
	"unicode"
)

// StoreTheme adalah tampilan ruang 3D milik satu toko. Disimpan di stores.theme
// (jsonb). Nilai nil di Store berarti toko memakai tampilan bawaan.
type StoreTheme struct {
	Preset      string  `json:"preset"`
	WallColor   string  `json:"wall_color"`
	FloorStyle  string  `json:"floor_style"`
	FloorColor  string  `json:"floor_color"`
	AccentColor string  `json:"accent_color"`
	RackColor   string  `json:"rack_color"`
	Lighting    string  `json:"lighting"`
	WindowView  string  `json:"window_view"`
	LogoURL     *string `json:"logo_url"`
	Tagline     string  `json:"tagline"`
}

// Pilihan yang dipahami frontend (frontend/src/store3d/store-theme.ts).
var (
	ThemePresets     = []string{"butik", "sport", "minimalis", "streetwear", "nusantara"}
	ThemeFloorStyles = []string{"kayu", "beton", "marmer", "karpet"}
	ThemeLighting    = []string{"hangat", "netral", "dingin"}
	ThemeWindowViews = []string{"alam", "kota"}
)

const (
	maxThemeTaglineRunes = 60
	// Logo boleh data URL kecil; foto besar sebaiknya diunggah ke Storage dulu.
	maxThemeLogoChars = 1_500_000
)

func oneOf(value string, options []string) bool {
	for _, option := range options {
		if value == option {
			return true
		}
	}
	return false
}

// Normalize merapikan dan memvalidasi tema. Semua kolom wajib terisi agar
// tampilan toko tidak bergantung pada nilai bawaan yang bisa berubah.
func (t *StoreTheme) Normalize() error {
	t.Preset = strings.ToLower(strings.TrimSpace(t.Preset))
	if !oneOf(t.Preset, ThemePresets) {
		return invalid("preset", "Preset tema tidak dikenal.")
	}
	colors := []struct {
		field string
		value *string
	}{
		{"wall_color", &t.WallColor},
		{"floor_color", &t.FloorColor},
		{"accent_color", &t.AccentColor},
		{"rack_color", &t.RackColor},
	}
	for _, color := range colors {
		*color.value = strings.ToUpper(strings.TrimSpace(*color.value))
		if !hexColorPattern.MatchString(*color.value) {
			return invalid(color.field, "Warna harus format hex, contoh #4169E1.")
		}
	}
	t.FloorStyle = strings.ToLower(strings.TrimSpace(t.FloorStyle))
	if !oneOf(t.FloorStyle, ThemeFloorStyles) {
		return invalid("floor_style", "Jenis lantai harus kayu, beton, marmer, atau karpet.")
	}
	t.Lighting = strings.ToLower(strings.TrimSpace(t.Lighting))
	if !oneOf(t.Lighting, ThemeLighting) {
		return invalid("lighting", "Suasana lampu harus hangat, netral, atau dingin.")
	}
	t.WindowView = strings.ToLower(strings.TrimSpace(t.WindowView))
	if !oneOf(t.WindowView, ThemeWindowViews) {
		return invalid("window_view", "Pemandangan jendela harus alam atau kota.")
	}
	if t.LogoURL != nil {
		logo := strings.TrimSpace(*t.LogoURL)
		if logo == "" {
			t.LogoURL = nil
		} else {
			if err := validateImageRef("logo_url", logo, maxThemeLogoChars); err != nil {
				return err
			}
			t.LogoURL = &logo
		}
	}
	t.Tagline = strings.Join(strings.Fields(t.Tagline), " ")
	if runeLen(t.Tagline) > maxThemeTaglineRunes {
		return invalid("tagline", "Tagline maksimal 60 karakter.")
	}
	for _, r := range t.Tagline {
		if unicode.IsControl(r) {
			return invalid("tagline", "Tagline berisi karakter yang tidak didukung.")
		}
	}
	return nil
}
