package dashboard

import (
	"errors"
	"strings"
	"testing"
)

func ptr[T any](value T) *T { return &value }

func validationField(err error) string {
	var validation *ValidationError
	if errors.As(err, &validation) {
		return validation.Field
	}
	return ""
}

func TestStoreInputNormalize(t *testing.T) {
	valid := func() StoreInput {
		return StoreInput{
			Name:     "  Tenun Dago ",
			Address:  " Jl. Ir. H. Juanda 142 ",
			Location: GeoPoint{Type: "Point", Coordinates: [2]float64{107.6136249, -6.8853151}},
		}
	}
	tests := []struct {
		name      string
		mutate    func(*StoreInput)
		wantField string
		check     func(*testing.T, StoreInput)
	}{
		{name: "trims and rounds to six decimals", check: func(t *testing.T, in StoreInput) {
			if in.Name != "Tenun Dago" || in.Address != "Jl. Ir. H. Juanda 142" {
				t.Fatalf("not trimmed: %+v", in)
			}
			if in.Location.Coordinates != [2]float64{107.613625, -6.885315} {
				t.Fatalf("coordinates = %v", in.Location.Coordinates)
			}
		}},
		{name: "default facade color is from palette", check: func(t *testing.T, in StoreInput) {
			for _, color := range FacadeColors {
				if in.FacadeColor == color {
					return
				}
			}
			t.Fatalf("facade color %q is not in palette", in.FacadeColor)
		}},
		{name: "custom facade color is uppercased", mutate: func(in *StoreInput) { in.FacadeColor = "#a0522d" }, check: func(t *testing.T, in StoreInput) {
			if in.FacadeColor != "#A0522D" {
				t.Fatalf("facade color = %q", in.FacadeColor)
			}
		}},
		{name: "blank image becomes null", mutate: func(in *StoreInput) { in.ImageURL = ptr("  ") }, check: func(t *testing.T, in StoreInput) {
			if in.ImageURL != nil {
				t.Fatalf("image = %v", *in.ImageURL)
			}
		}},
		{name: "photo data url rejected", mutate: func(in *StoreInput) { in.ImageURL = ptr("data:image/jpeg;base64,/9j/4AAQ") }, wantField: "image_url"},
		{name: "supabase storage https accepted", mutate: func(in *StoreInput) {
			in.ImageURL = ptr("https://project.supabase.co/storage/v1/object/public/store-images/toko.jpg")
		}},
		{name: "cloudinary https accepted", mutate: func(in *StoreInput) {
			in.ImageURL = ptr("https://res.cloudinary.com/demo/image/upload/v1/virtualy/store-images/toko.jpg")
		}},
		{name: "external https host rejected", mutate: func(in *StoreInput) { in.ImageURL = ptr("https://cdn.example.com/toko.jpg") }, wantField: "image_url"},
		{name: "http rejected even on supabase", mutate: func(in *StoreInput) { in.ImageURL = ptr("http://project.supabase.co/toko.jpg") }, wantField: "image_url"},
		{name: "lookalike host rejected", mutate: func(in *StoreInput) { in.ImageURL = ptr("https://supabase.co.evil.com/toko.jpg") }, wantField: "image_url"},
		{name: "svg data url rejected", mutate: func(in *StoreInput) { in.ImageURL = ptr("data:image/svg+xml;base64,PHN2Zz4=") }, wantField: "image_url"},
		{name: "javascript url rejected", mutate: func(in *StoreInput) { in.ImageURL = ptr("javascript:alert(1)") }, wantField: "image_url"},
		{name: "oversized image rejected", mutate: func(in *StoreInput) {
			in.ImageURL = ptr("data:image/png;base64," + strings.Repeat("A", maxStoreImageChars))
		}, wantField: "image_url"},
		{name: "name too short", mutate: func(in *StoreInput) { in.Name = " A " }, wantField: "name"},
		{name: "name too long", mutate: func(in *StoreInput) { in.Name = strings.Repeat("a", 121) }, wantField: "name"},
		{name: "missing address", mutate: func(in *StoreInput) { in.Address = "  " }, wantField: "address"},
		{name: "not a point", mutate: func(in *StoreInput) { in.Location.Type = "Polygon" }, wantField: "location"},
		{name: "longitude out of range", mutate: func(in *StoreInput) { in.Location.Coordinates[0] = 181 }, wantField: "location"},
		{name: "latitude out of range", mutate: func(in *StoreInput) { in.Location.Coordinates[1] = -90.5 }, wantField: "location"},
		{name: "bad facade color", mutate: func(in *StoreInput) { in.FacadeColor = "navy" }, wantField: "facade_color"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			input := valid()
			if test.mutate != nil {
				test.mutate(&input)
			}
			err := input.Normalize()
			if field := validationField(err); field != test.wantField {
				t.Fatalf("validation field = %q (err %v), want %q", field, err, test.wantField)
			}
			if test.wantField == "" && test.check != nil {
				test.check(t, input)
			}
		})
	}
}

func TestProductInputNormalize(t *testing.T) {
	valid := func() ProductInput {
		return ProductInput{
			Name: " Kemeja tenun ", Category: "kemeja_panjang", Price: 345000, Stock: 8,
			Sizes: " M, L ,, M, XL ", DiscountPercent: 15, ColorName: ptr(" Biru royal "),
			Appearance: Appearance{PrimaryColor: "#4169e1", SecondaryColor: "#1D3557", TextureMode: "plain"},
		}
	}
	tests := []struct {
		name      string
		mutate    func(*ProductInput)
		wantField string
		check     func(*testing.T, ProductInput)
	}{
		{name: "normalizes text, sizes and colors", check: func(t *testing.T, in ProductInput) {
			if in.Name != "Kemeja tenun" || in.Sizes != "M, L, XL" || *in.ColorName != "Biru royal" {
				t.Fatalf("not normalized: %+v", in)
			}
			if in.Appearance.PrimaryColor != "#4169E1" {
				t.Fatalf("primary color = %q", in.Appearance.PrimaryColor)
			}
		}},
		{name: "discount 0 allowed", mutate: func(in *ProductInput) { in.DiscountPercent = 0 }},
		{name: "discount 99 allowed", mutate: func(in *ProductInput) { in.DiscountPercent = 99 }},
		{name: "discount 100 rejected", mutate: func(in *ProductInput) { in.DiscountPercent = 100 }, wantField: "discountPercent"},
		{name: "negative discount rejected", mutate: func(in *ProductInput) { in.DiscountPercent = -1 }, wantField: "discountPercent"},
		{name: "blank color name becomes null", mutate: func(in *ProductInput) { in.ColorName = ptr(" ") }, check: func(t *testing.T, in ProductInput) {
			if in.ColorName != nil {
				t.Fatalf("color name = %q", *in.ColorName)
			}
		}},
		{name: "color name too long", mutate: func(in *ProductInput) { in.ColorName = ptr(strings.Repeat("b", 61)) }, wantField: "colorName"},
		{name: "unknown category", mutate: func(in *ProductInput) { in.Category = "topi" }, wantField: "category"},
		{name: "zero price", mutate: func(in *ProductInput) { in.Price = 0 }, wantField: "price"},
		{name: "negative stock", mutate: func(in *ProductInput) { in.Stock = -1 }, wantField: "stock"},
		{name: "missing name", mutate: func(in *ProductInput) { in.Name = "" }, wantField: "name"},
		{name: "missing sizes", mutate: func(in *ProductInput) { in.Sizes = " , " }, wantField: "sizes"},
		{name: "size label too long", mutate: func(in *ProductInput) { in.Sizes = strings.Repeat("X", 21) }, wantField: "sizes"},
		{name: "bad primary color", mutate: func(in *ProductInput) { in.Appearance.PrimaryColor = "blue" }, wantField: "appearance.primaryColor"},
		{name: "bad secondary color", mutate: func(in *ProductInput) { in.Appearance.SecondaryColor = "#12345" }, wantField: "appearance.secondaryColor"},
		{name: "bad texture mode", mutate: func(in *ProductInput) { in.Appearance.TextureMode = "glossy" }, wantField: "appearance.textureMode"},
		{name: "png pattern texture accepted", mutate: func(in *ProductInput) {
			in.Appearance.TextureMode = "pattern"
			in.Appearance.PatternTexture = ptr("data:image/png;base64,iVBORw0KGgo=")
			in.Appearance.PatternRepeat = ptr(4.0)
		}},
		{name: "pattern repeat out of range", mutate: func(in *ProductInput) { in.Appearance.PatternRepeat = ptr(0.0) }, wantField: "appearance.patternRepeat"},
		{name: "photo data url rejected", mutate: func(in *ProductInput) { in.ImageURL = ptr("data:image/jpeg;base64,/9j/4AAQ") }, wantField: "imageUrl"},
		{name: "photo cloudinary accepted", mutate: func(in *ProductInput) {
			in.ImageURL = ptr("https://res.cloudinary.com/demo/image/upload/v1/virtualy/product-photos/foto.jpg")
		}},
		{name: "photo external host rejected", mutate: func(in *ProductInput) { in.ImageURL = ptr("https://evil.example.com/foto.jpg") }, wantField: "imageUrl"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			input := valid()
			if test.mutate != nil {
				test.mutate(&input)
			}
			err := input.Normalize()
			if field := validationField(err); field != test.wantField {
				t.Fatalf("validation field = %q (err %v), want %q", field, err, test.wantField)
			}
			if test.wantField == "" && test.check != nil {
				test.check(t, input)
			}
		})
	}
}

func TestReviewInputNormalize(t *testing.T) {
	tests := []struct {
		name        string
		input       ReviewInput
		wantField   string
		wantComment string
	}{
		{name: "one star", input: ReviewInput{Rating: 1}},
		{name: "five stars trims comment", input: ReviewInput{Rating: 5, Comment: "  Rapi \n"}, wantComment: "Rapi"},
		{name: "zero stars", input: ReviewInput{Rating: 0}, wantField: "rating"},
		{name: "six stars", input: ReviewInput{Rating: 6}, wantField: "rating"},
		{name: "comment too long", input: ReviewInput{Rating: 3, Comment: strings.Repeat("é", 2001)}, wantField: "comment"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			input := test.input
			err := input.Normalize()
			if field := validationField(err); field != test.wantField {
				t.Fatalf("validation field = %q (err %v), want %q", field, err, test.wantField)
			}
			if test.wantField == "" && input.Comment != test.wantComment {
				t.Fatalf("comment = %q, want %q", input.Comment, test.wantComment)
			}
		})
	}
}

func TestCategoryMappingRoundTrips(t *testing.T) {
	if len(categoryCodes) != 10 || len(categoryIDs) != 10 {
		t.Fatalf("expected 10 categories, got %d/%d", len(categoryCodes), len(categoryIDs))
	}
	for id, code := range categoryCodes {
		if categoryIDs[code] != id {
			t.Fatalf("category %q (%d) does not round-trip", id, code)
		}
	}
}
