// Package uploads menandatangani unggahan gambar ke Cloudinary. Browser tidak
// pernah memegang API secret: ia meminta tanda tangan ke backend, lalu mengunggah
// langsung ke Cloudinary dengan tanda tangan itu (signed upload). Bila Cloudinary
// tidak dikonfigurasi, endpoint menjawab enabled=false dan frontend jatuh kembali
// ke Supabase Storage.
package uploads

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"
)

// Cloudinary adalah kredensial unggahan bertanda tangan. Jangan kirim APISecret
// ke klien; ia hanya dipakai untuk menghitung signature di server.
type Cloudinary struct {
	CloudName string
	APIKey    string
	APISecret string
}

// FromEnv membaca konfigurasi Cloudinary. Nil bila ada yang kosong (fitur mati).
func FromEnv() *Cloudinary {
	name := strings.TrimSpace(os.Getenv("CLOUDINARY_CLOUD_NAME"))
	key := strings.TrimSpace(os.Getenv("CLOUDINARY_API_KEY"))
	secret := strings.TrimSpace(os.Getenv("CLOUDINARY_API_SECRET"))
	if name == "" || key == "" || secret == "" {
		return nil
	}
	return &Cloudinary{CloudName: name, APIKey: key, APISecret: secret}
}

// folders membatasi folder tujuan unggahan per jenis gambar, mengikuti bucket
// Supabase yang digantikan. Klien tidak boleh memilih folder bebas.
var folders = map[string]string{
	"store-images":    "virtualy/store-images",
	"product-photos":  "virtualy/product-photos",
	"fabric-textures": "virtualy/fabric-textures",
}

// sign menghitung signature Cloudinary: SHA-1 dari parameter yang diurutkan
// abjad (folder, timestamp) disambung API secret. Parameter file/api_key tidak
// ikut ditandatangani sesuai dokumentasi signed upload Cloudinary.
func (c *Cloudinary) sign(bucket string, now time.Time) (map[string]any, error) {
	folder, ok := folders[bucket]
	if !ok {
		return nil, fmt.Errorf("bucket tidak dikenal")
	}
	timestamp := now.Unix()
	params := fmt.Sprintf("folder=%s&timestamp=%d", folder, timestamp)
	sum := sha1.Sum([]byte(params + c.APISecret))
	return map[string]any{
		"enabled":    true,
		"cloud_name": c.CloudName,
		"api_key":    c.APIKey,
		"timestamp":  timestamp,
		"signature":  hex.EncodeToString(sum[:]),
		"folder":     folder,
	}, nil
}

// Handler menjawab permintaan tanda tangan unggahan. Cloudinary nil = fitur
// mati; jawab enabled=false agar frontend memakai Supabase Storage.
func Handler(c *Cloudinary) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		if c == nil {
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(map[string]bool{"enabled": false})
			return
		}
		var req struct {
			Bucket string `json:"bucket"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]any{"error": map[string]string{
				"code": "invalid_json", "message": "Format permintaan tidak valid.",
			}})
			return
		}
		payload, err := c.sign(strings.TrimSpace(req.Bucket), time.Now())
		if err != nil {
			w.WriteHeader(http.StatusUnprocessableEntity)
			_ = json.NewEncoder(w).Encode(map[string]any{"error": map[string]string{
				"code": "invalid_bucket", "message": "Jenis unggahan tidak dikenal.",
			}})
			return
		}
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(payload)
	})
}