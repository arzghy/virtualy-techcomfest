// Package dashboard menyediakan REST API toko, ulasan, dan produk untuk
// dashboard peta serta butik 3D. Bentuk JSON sengaja identik dengan
// frontend/src/dashboard/stores.ts (toko & ulasan) dan
// frontend/src/store3d/storage.ts (produk).
package dashboard

import (
	"context"
	"errors"
	"strings"
	"time"
)

// GeoPoint adalah GeoJSON Point WGS84; urutan koordinat selalu [lng, lat].
type GeoPoint struct {
	Type        string     `json:"type"`
	Coordinates [2]float64 `json:"coordinates"`
}

// Review mengikuti StoreReview di stores.ts.
type Review struct {
	ID         string    `json:"id"`
	StoreID    string    `json:"store_id"`
	UserID     string    `json:"user_id"`
	AuthorName string    `json:"author_name"`
	Rating     int       `json:"rating"`
	Comment    string    `json:"comment"`
	CreatedAt  time.Time `json:"created_at"`
}

// Store mengikuti StoreRecord di stores.ts. DistanceM hanya terisi saat
// daftar toko diminta di sekitar sebuah titik.
type Store struct {
	ID          string    `json:"id"`
	OwnerID     string    `json:"owner_id"`
	Name        string    `json:"name"`
	ImageURL    *string   `json:"image_url"`
	FacadeColor string    `json:"facade_color"`
	Address     string    `json:"address"`
	Latitude    float64   `json:"latitude"`
	Longitude   float64   `json:"longitude"`
	Location    GeoPoint  `json:"location"`
	RatingAvg   float64   `json:"rating_avg"`
	RatingCount int       `json:"rating_count"`
	Reviews     []Review  `json:"reviews"`
	CreatedAt   time.Time `json:"created_at"`
	DistanceM   *float64  `json:"distance_m,omitempty"`
	// Theme nil berarti ruang 3D memakai tampilan bawaan.
	Theme *StoreTheme `json:"theme"`
}

// Appearance mengikuti GarmentAppearance di store3d/catalog.ts.
type Appearance struct {
	PrimaryColor   string   `json:"primaryColor"`
	SecondaryColor string   `json:"secondaryColor"`
	TextureMode    string   `json:"textureMode"`
	PatternTexture *string  `json:"patternTexture"`
	PatternRepeat  *float64 `json:"patternRepeat,omitempty"`
}

// Product mengikuti BoutiqueProduct yang disimpan oleh storage.ts.
type Product struct {
	ID              string  `json:"id"`
	StoreID         string  `json:"storeId"`
	Name            string  `json:"name"`
	Category        string  `json:"category"`
	Price           float64 `json:"price"`
	Stock           int     `json:"stock"`
	Sizes           string  `json:"sizes"`
	DiscountPercent float64 `json:"discountPercent"`
	ColorName       *string `json:"colorName,omitempty"`
	// ImageURL adalah foto produk unggahan penjual (kolom photo_url); warna &
	// motif 3D diturunkan dari foto ini dan foto tampil di panel detail produk.
	ImageURL *string `json:"imageUrl"`
	// VideoURL adalah klip MP4 hasil AI dari foto produk (kolom video_url).
	// Hanya diubah lewat PUT .../video agar edit produk biasa tidak menghapusnya.
	VideoURL   *string    `json:"videoUrl"`
	Appearance Appearance `json:"appearance"`
	CreatedAt  time.Time  `json:"createdAt"`
}

// StoreInput adalah body POST /stores.
type StoreInput struct {
	Name        string   `json:"name"`
	ImageURL    *string  `json:"image_url"`
	FacadeColor string   `json:"facade_color"`
	Address     string   `json:"address"`
	Location    GeoPoint `json:"location"`
}

// StoreUpdateInput adalah body PUT /stores/{storeID}. Field nil berarti tidak
// diubah; ImageURL berisi teks kosong berarti menghapus foto toko.
type StoreUpdateInput struct {
	Name        *string   `json:"name"`
	ImageURL    *string   `json:"image_url"`
	FacadeColor *string   `json:"facade_color"`
	Address     *string   `json:"address"`
	Location    *GeoPoint `json:"location"`
}

// Merge menimpa field toko yang diisi lalu memvalidasi hasilnya dengan aturan
// yang sama seperti pembuatan toko (StoreInput.Normalize).
func (in StoreUpdateInput) Merge(current Store) (StoreInput, error) {
	merged := StoreInput{
		Name:        current.Name,
		ImageURL:    current.ImageURL,
		FacadeColor: current.FacadeColor,
		Address:     current.Address,
		Location:    current.Location,
	}
	if in.Name != nil {
		merged.Name = *in.Name
	}
	if in.ImageURL != nil {
		photo := strings.TrimSpace(*in.ImageURL)
		if photo == "" {
			merged.ImageURL = nil
		} else {
			merged.ImageURL = &photo
		}
	}
	if in.FacadeColor != nil {
		merged.FacadeColor = *in.FacadeColor
	}
	if in.Address != nil {
		merged.Address = *in.Address
	}
	if in.Location != nil {
		merged.Location = *in.Location
	}
	if err := merged.Normalize(); err != nil {
		return StoreInput{}, err
	}
	return merged, nil
}

// ReviewInput adalah body POST /stores/{id}/reviews.
type ReviewInput struct {
	Rating  int    `json:"rating"`
	Comment string `json:"comment"`
}

// ProductInput adalah body POST/PUT produk; bentuknya sama dengan Product
// tanpa id, storeId, dan createdAt.
type ProductInput struct {
	Name            string     `json:"name"`
	Category        string     `json:"category"`
	Price           float64    `json:"price"`
	Stock           int        `json:"stock"`
	Sizes           string     `json:"sizes"`
	DiscountPercent float64    `json:"discountPercent"`
	ColorName       *string    `json:"colorName"`
	ImageURL        *string    `json:"imageUrl"`
	Appearance      Appearance `json:"appearance"`
}

// NearQuery membatasi daftar toko pada radius dari sebuah titik.
type NearQuery struct {
	Lng     float64
	Lat     float64
	RadiusM float64
}

// StoreQuery adalah parameter GET /stores.
type StoreQuery struct {
	Near  *NearQuery
	Limit int
}

var (
	// ErrNotFound berarti toko atau produk tidak ada (atau tidak aktif).
	ErrNotFound = errors.New("not found")
	// ErrUnknownUser berarti pengguna JWT belum tersinkron ke public.users.
	ErrUnknownUser = errors.New("user is not synced to public.users")
	// ErrStoreLimit berarti pengguna sudah memiliki toko aktif (maksimal 1).
	ErrStoreLimit = errors.New("store limit reached")
	// ErrStoreHasOrders berarti toko tidak bisa dihapus permanen karena sudah
	// menerima pesanan. Riwayat transaksi wajib dipertahankan (FK RESTRICT),
	// jadi toko seperti ini hanya boleh dinonaktifkan.
	ErrStoreHasOrders = errors.New("store has orders")
)

// Repository adalah penyimpanan data dashboard. Pemeriksaan kepemilikan
// dilakukan oleh handler sebelum memanggil operasi tulis produk.
type Repository interface {
	ListStores(ctx context.Context, query StoreQuery) ([]Store, error)
	GetStore(ctx context.Context, storeID string) (Store, error)
	CreateStore(ctx context.Context, ownerID string, input StoreInput) (Store, error)
	// UpdateStore mengganti profil toko (nama, foto, fasad, alamat, lokasi).
	UpdateStore(ctx context.Context, storeID string, input StoreInput) (Store, error)
	// DeleteStore menonaktifkan toko (soft delete, sama seperti produk).
	DeleteStore(ctx context.Context, storeID string) error
	// PurgeStore menghapus toko secara PERMANEN. Produk dan ulasan ikut
	// terhapus; ditolak dengan ErrStoreHasOrders bila toko sudah punya pesanan.
	PurgeStore(ctx context.Context, storeID string) error
	StoreOwner(ctx context.Context, storeID string) (string, error)
	// UpdateStoreTheme menyimpan tema ruang 3D; nil mengembalikan ke bawaan.
	UpdateStoreTheme(ctx context.Context, storeID string, theme *StoreTheme) (Store, error)

	ListProducts(ctx context.Context, storeID string) ([]Product, error)
	GetProduct(ctx context.Context, storeID, productID string) (Product, error)
	CreateProduct(ctx context.Context, storeID string, input ProductInput) (Product, error)
	UpdateProduct(ctx context.Context, storeID, productID string, input ProductInput) (Product, error)
	// SetProductVideo mengisi atau mengosongkan (nil) video produk.
	SetProductVideo(ctx context.Context, storeID, productID string, videoURL *string) (Product, error)
	DeleteProduct(ctx context.Context, storeID, productID string) error

	ListReviews(ctx context.Context, storeID string, limit int) ([]Review, error)
	UpsertReview(ctx context.Context, storeID, userID string, input ReviewInput) (Review, error)
}
