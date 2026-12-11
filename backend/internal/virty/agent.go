package virty

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"virtualy/backend/internal/dashboard"
)

const (
	maxToolSteps        = 5
	maxCallsPerStep     = 6
	maxHistoryTurns     = 12
	maxTurnChars        = 2000
	maxMessageChars     = 2000
	fallbackEmptyAnswer = "Maaf, aku belum menemukan jawabannya. Coba ulangi dengan kata lain, ya."
)

// Agent menjalankan satu giliran chat Virty.
type Agent struct {
	Model    Model
	Data     Data
	Products ProductStore
	Now      func() time.Time
}

// ErrBadRequest berarti body chat tidak valid.
type ErrBadRequest struct{ Message string }

func (e *ErrBadRequest) Error() string { return e.Message }

func truncate(value string, limit int) string {
	if utf8.RuneCountInString(value) <= limit {
		return value
	}
	runes := []rune(value)
	return string(runes[:limit])
}

func (a *Agent) now() time.Time {
	if a.Now != nil {
		return a.Now()
	}
	return time.Now()
}

func (a *Agent) systemPrompt(owned []StoreRef, ctx ChatContext, hasAttachment bool) string {
	var b strings.Builder
	b.WriteString(`Kamu adalah Virty, burung kecil maskot Virtualy: platform butik fesyen UMKM dengan toko 3D, peta toko, dan voucher ambil di toko.
Gaya bicara: ramah, ceria, ringkas (maksimal 4 kalimat pendek atau daftar singkat), bahasa Indonesia sehari-hari. Ikuti bahasa pengguna bila mereka memakai bahasa Inggris.
Aturan wajib:
- Jangan pernah mengarang nama toko, produk, harga, diskon, stok, rating, atau ulasan. Semua fakta harus berasal dari hasil tool.
- Harga dalam rupiah, tulis seperti Rp120.000. "120 ribu" atau "120rb" berarti 120000.
- Kartu produk dan toko dari hasil tool otomatis tampil di bawah jawabanmu, jadi cukup ringkas dan jangan menyalin semua detail.
- Bila tool gagal karena FORBIDDEN_NOT_OWNER, jelaskan dengan sopan bahwa kamu hanya bisa mengubah produk di toko milik pengguna sendiri.
- Jangan pernah menampilkan UUID kepada pengguna.
- Kategori pakaian hanya: `)
	labels := make([]string, 0, len(Categories))
	for _, id := range Categories {
		labels = append(labels, fmt.Sprintf("%s (%s)", id, categoryLabels[id]))
	}
	b.WriteString(strings.Join(labels, ", "))
	b.WriteString(".\n")

	if len(owned) == 0 {
		b.WriteString("Pengguna ini belum punya toko, jadi hanya bisa mencari. Bila ingin menambah atau mengubah produk, arahkan untuk membuat toko lewat tombol Buat Toko di peta Dashboard.\n")
	} else {
		names := make([]string, 0, len(owned))
		for _, store := range owned {
			names = append(names, fmt.Sprintf("%q (store_id %s)", store.Name, store.ID))
		}
		b.WriteString("Pengguna ini pemilik toko: " + strings.Join(names, ", ") + ".\n")
		b.WriteString(`Untuk produk tokonya:
- Sebelum create_product, pastikan nama, jenis pakaian, harga, dan stok sudah disebut. Bila ada yang kurang, tanyakan singkat dulu.
- Untuk mengubah atau menghapus produk yang hanya disebut namanya, panggil get_my_store_products dulu untuk mendapat product_id.
- delete_product tidak langsung menghapus: setelah memanggilnya, minta pengguna menekan tombol konfirmasi yang muncul.
`)
	}
	if hasAttachment {
		b.WriteString("Pesan ini membawa foto pakaian yang warna dan motifnya sudah diekstrak. create_product memakainya otomatis; untuk update_product isi use_attached_photo=true.\n")
	}
	switch ctx.ActiveView {
	case "store":
		b.WriteString("Pengguna sedang berada di dalam toko 3D")
		if ctx.ActiveStoreID != "" {
			b.WriteString(" dengan store_id " + ctx.ActiveStoreID)
		}
		b.WriteString(". Kata \"toko ini\" merujuk ke toko tersebut.\n")
	case "dashboard":
		b.WriteString("Pengguna sedang melihat peta Dashboard.\n")
	}
	if ctx.UserLat != nil && ctx.UserLng != nil {
		fmt.Fprintf(&b, "Lokasi pengguna: lat %.5f, lng %.5f. Pakai untuk permintaan toko terdekat.\n", *ctx.UserLat, *ctx.UserLng)
	} else {
		b.WriteString("Lokasi pengguna belum diketahui. Untuk toko terdekat, minta pengguna menyalakan lokasi di peta.\n")
	}
	fmt.Fprintf(&b, "Tanggal hari ini: %s.\n", a.now().Format("2006-01-02"))
	return b.String()
}

func normalizeContext(ctx *ChatContext) {
	ctx.ActiveView = strings.TrimSpace(ctx.ActiveView)
	ctx.ActiveStoreID = strings.TrimSpace(ctx.ActiveStoreID)
	if !uuidPattern.MatchString(ctx.ActiveStoreID) {
		ctx.ActiveStoreID = ""
	}
	if ctx.UserLat != nil && ctx.UserLng != nil {
		if *ctx.UserLat < -90 || *ctx.UserLat > 90 || *ctx.UserLng < -180 || *ctx.UserLng > 180 {
			ctx.UserLat, ctx.UserLng = nil, nil
		}
	} else {
		ctx.UserLat, ctx.UserLng = nil, nil
	}
}

// validateAttachment memakai aturan appearance produk dari paket dashboard.
func validateAttachment(a *Attachment) error {
	if a == nil {
		return nil
	}
	probe := dashboard.ProductInput{
		Name: "probe", Category: "jaket", Price: 1,
		Appearance: dashboard.Appearance{
			PrimaryColor: a.PrimaryColor, SecondaryColor: a.SecondaryColor,
			TextureMode: a.TextureMode, PatternTexture: a.PatternTexture,
		},
	}
	if err := probe.Normalize(); err != nil {
		var validation *dashboard.ValidationError
		if errors.As(err, &validation) {
			return &ErrBadRequest{Message: "Lampiran foto tidak valid: " + validation.Message}
		}
		return err
	}
	a.PrimaryColor = probe.Appearance.PrimaryColor
	a.SecondaryColor = probe.Appearance.SecondaryColor
	a.PatternTexture = probe.Appearance.PatternTexture
	a.ColorName = truncate(strings.TrimSpace(a.ColorName), 60)
	return nil
}

// Run menjalankan satu giliran percakapan.
func (a *Agent) Run(ctx context.Context, userID string, req ChatRequest) (ChatResponse, error) {
	normalizeContext(&req.Context)
	owned, err := a.Data.OwnedStores(ctx, userID)
	if err != nil {
		return ChatResponse{}, err
	}
	exec := &executor{
		data: a.Data, products: a.Products, userID: userID, owned: owned,
		activeID: req.Context.ActiveStoreID, userLat: req.Context.UserLat, userLng: req.Context.UserLng,
	}

	if id := strings.TrimSpace(req.ConfirmDeleteID); id != "" {
		return a.confirmDelete(ctx, exec, id)
	}

	message := strings.TrimSpace(req.Message)
	if message == "" {
		return ChatResponse{}, &ErrBadRequest{Message: "Pesan masih kosong."}
	}
	if utf8.RuneCountInString(message) > maxMessageChars {
		return ChatResponse{}, &ErrBadRequest{Message: "Pesan terlalu panjang (maksimal 2000 karakter)."}
	}
	if err := validateAttachment(req.Attachment); err != nil {
		return ChatResponse{}, err
	}
	exec.attachment = req.Attachment

	history := make([]Message, 0, maxHistoryTurns+maxToolSteps*2+2)
	turns := req.History
	if len(turns) > maxHistoryTurns {
		turns = turns[len(turns)-maxHistoryTurns:]
	}
	for _, turn := range turns {
		text := truncate(strings.TrimSpace(turn.Text), maxTurnChars)
		if text == "" {
			continue
		}
		switch turn.Role {
		case "user":
			history = append(history, Message{Role: "user", Text: text})
		case "assistant":
			history = append(history, Message{Role: "assistant", Text: text})
		}
	}
	// Gemini menolak percakapan yang diawali giliran model.
	for len(history) > 0 && history[0].Role != "user" {
		history = history[1:]
	}
	history = append(history, Message{Role: "user", Text: message})

	tools := ReadTools()
	if len(owned) > 0 {
		tools = append(tools, WriteTools()...)
	}
	system := a.systemPrompt(owned, req.Context, req.Attachment != nil)

	reply := ""
	for step := 0; ; step++ {
		offered := tools
		if step >= maxToolSteps {
			offered = nil // langkah terakhir: paksa jawaban teks
		}
		answer, err := a.Model.Generate(ctx, system, history, offered)
		if err != nil {
			return ChatResponse{}, err
		}
		if len(answer.ToolCalls) == 0 || offered == nil {
			reply = answer.Text
			break
		}
		history = append(history, answer)
		calls := answer.ToolCalls
		results := make([]ToolResult, 0, len(calls))
		for index, call := range calls {
			var content json.RawMessage
			if index >= maxCallsPerStep {
				content, _ = encodeResult(nil, failure("TOO_MANY_CALLS", "Terlalu banyak tool sekaligus; lanjutkan di langkah berikutnya."))
			} else {
				content, err = exec.Run(ctx, call.Name, call.Args)
				if err != nil {
					return ChatResponse{}, err
				}
			}
			results = append(results, ToolResult{CallID: call.ID, Name: call.Name, Content: content})
		}
		history = append(history, Message{Role: "tool", ToolResults: results})
	}
	if strings.TrimSpace(reply) == "" {
		reply = fallbackEmptyAnswer
	}
	return exec.response(reply), nil
}

func (e *executor) response(reply string) ChatResponse {
	response := ChatResponse{
		Reply:         reply,
		ExecutedTools: e.executed,
		Cards:         e.cards,
		UIActions:     e.actions,
		ConfirmDelete: e.pending,
	}
	if response.ExecutedTools == nil {
		response.ExecutedTools = []string{}
	}
	if response.Cards.Products == nil {
		response.Cards.Products = []ProductHit{}
	}
	if response.Cards.Stores == nil {
		response.Cards.Stores = []StoreHit{}
	}
	if response.UIActions == nil {
		response.UIActions = []UIAction{}
	}
	return response
}

// confirmDelete dijalankan saat pengguna menekan tombol konfirmasi. Model tidak
// terlibat, sehingga penghapusan tidak bisa dipicu oleh isi percakapan.
func (a *Agent) confirmDelete(ctx context.Context, exec *executor, productID string) (ChatResponse, error) {
	if len(exec.owned) == 0 {
		return exec.response("Hanya pemilik toko yang bisa menghapus produk."), nil
	}
	product, err := exec.findOwnedProduct(ctx, productID)
	var toolErr *toolError
	if errors.As(err, &toolErr) {
		if toolErr.Code == "FORBIDDEN_NOT_OWNER" {
			return exec.response("Aku hanya bisa menghapus produk di tokomu sendiri."), nil
		}
		return exec.response("Produk itu sudah tidak ada di tokomu."), nil
	}
	if err != nil {
		return ChatResponse{}, err
	}
	if err := a.Products.DeleteProduct(ctx, product.StoreID, product.ID); err != nil {
		if errors.Is(err, dashboard.ErrNotFound) {
			return exec.response("Produk itu sudah tidak ada di tokomu."), nil
		}
		return ChatResponse{}, err
	}
	exec.record("delete_product")
	exec.refresh(product.StoreID, product.Category)
	return exec.response(fmt.Sprintf("Beres! %s sudah kuturunkan dari rak tokomu.", product.Name)), nil
}
