package virty

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Kebijakan penggunaan Nominatim (OpenStreetMap): maksimal 1 request/detik,
// User-Agent yang mengidentifikasi aplikasi, dan hasil sebaiknya di-cache.
// Karena itu lookup di-throttle global dan hasilnya disimpan sementara —
// alamat yang sama tidak dikirim berulang ke pihak ketiga.
const (
	geocodeMinInterval = 1100 * time.Millisecond
	geocodeCacheTTL    = 24 * time.Hour
	geocodeMissTTL     = 5 * time.Minute
	geocodeCacheMax    = 1000
)

type geocodeEntry struct {
	lat, lng float64
	err      string // tidak kosong = kegagalan yang di-cache singkat
	expires  time.Time
}

var geocodeState = struct {
	mu    sync.Mutex
	last  time.Time
	cache map[string]geocodeEntry
}{cache: map[string]geocodeEntry{}}

// GeocodeAddress mengubah alamat menjadi koordinat memakai Nominatim
// (OpenStreetMap, gratis). Dipakai saat pengguna membuat/memindahkan toko
// tanpa menyalakan lokasi. Hasil dibatasi ke Indonesia agar tidak nyasar.
// Hasil sukses di-cache 24 jam; kegagalan 5 menit agar alamat salah yang
// sama tidak terus-menerus ditembakkan ke Nominatim.
func GeocodeAddress(ctx context.Context, address string) (float64, float64, error) {
	key := strings.ToLower(strings.TrimSpace(address))
	if key == "" {
		return 0, 0, errors.New("alamat kosong")
	}
	geocodeState.mu.Lock()
	defer geocodeState.mu.Unlock()
	now := time.Now()
	if entry, ok := geocodeState.cache[key]; ok && now.Before(entry.expires) {
		if entry.err != "" {
			return 0, 0, errors.New(entry.err)
		}
		return entry.lat, entry.lng, nil
	}
	// Jaga jarak minimal antar-request ke Nominatim (kebijakan 1 req/detik).
	if wait := geocodeMinInterval - now.Sub(geocodeState.last); wait > 0 {
		time.Sleep(wait)
	}
	geocodeState.last = time.Now()
	lat, lng, err := nominatimLookup(ctx, address)
	entry := geocodeEntry{lat: lat, lng: lng, expires: time.Now().Add(geocodeCacheTTL)}
	if err != nil {
		entry.err = err.Error()
		entry.expires = time.Now().Add(geocodeMissTTL)
	}
	// Bila cache penuh, buang entri kedaluwarsa; bila masih penuh, lewati
	// penyimpanan entri baru daripada memori tumbuh tanpa batas.
	if len(geocodeState.cache) >= geocodeCacheMax {
		for k, v := range geocodeState.cache {
			if !time.Now().Before(v.expires) {
				delete(geocodeState.cache, k)
			}
		}
	}
	if len(geocodeState.cache) < geocodeCacheMax {
		geocodeState.cache[key] = entry
	}
	return lat, lng, err
}

func nominatimLookup(ctx context.Context, address string) (float64, float64, error) {
	ctx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	endpoint := "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=id&q=" +
		url.QueryEscape(address)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return 0, 0, err
	}
	// Nominatim mewajibkan User-Agent yang identifies aplikasi.
	req.Header.Set("User-Agent", "Virtualy/1.0 (asisten Virty; pembuatan toko UMKM)")
	req.Header.Set("Accept-Language", "id")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return 0, 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 0, 0, fmt.Errorf("geocode HTTP %d", resp.StatusCode)
	}
	var results []struct {
		Lat string `json:"lat"`
		Lon string `json:"lon"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&results); err != nil {
		return 0, 0, err
	}
	if len(results) == 0 {
		return 0, 0, fmt.Errorf("alamat tidak ditemukan")
	}
	lat, err := strconv.ParseFloat(results[0].Lat, 64)
	if err != nil {
		return 0, 0, err
	}
	lng, err := strconv.ParseFloat(results[0].Lon, 64)
	if err != nil {
		return 0, 0, err
	}
	if lat < -90 || lat > 90 || lng < -180 || lng > 180 {
		return 0, 0, fmt.Errorf("koordinat geocode di luar jangkauan")
	}
	return lat, lng, nil
}