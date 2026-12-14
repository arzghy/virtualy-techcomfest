package dashboard

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"virtualy/backend/internal/auth"
)

func (f *fakeRepo) SetProductVideo(ctx context.Context, store, id string, videoURL *string) (Product, error) {
	product, err := f.GetProduct(ctx, store, id)
	if err != nil {
		return Product{}, err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	product.VideoURL = videoURL
	f.products[id] = product
	return product, nil
}

type fakeVideoGen struct {
	video  []byte
	err    error
	calls  int
	mime   string
	prompt string
}

func (g *fakeVideoGen) Generate(_ context.Context, image []byte, mimeType, prompt string) ([]byte, error) {
	g.calls++
	g.mime = mimeType
	g.prompt = prompt
	if len(image) == 0 {
		return nil, io.ErrUnexpectedEOF
	}
	return g.video, g.err
}

// newVideoTestServer memasang route video dengan server foto TLS lokal yang
// diizinkan sebagai host storage, lalu mengisi foto produk ke server itu.
func newVideoTestServer(t *testing.T, gen *fakeVideoGen, withPhoto bool) (*httptest.Server, *fakeRepo) {
	t.Helper()
	photos := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/doc.pdf" {
			w.Header().Set("Content-Type", "application/pdf")
		} else {
			w.Header().Set("Content-Type", "image/jpeg")
		}
		_, _ = w.Write([]byte("fake-jpeg-bytes"))
	}))
	t.Cleanup(photos.Close)
	host, _ := url.Parse(photos.URL)
	previous := imageHostAllowlist
	SetImageHostAllowlist(host.Hostname(), ".supabase.co")
	t.Cleanup(func() { imageHostAllowlist = previous })

	repo := newFakeRepo()
	if withPhoto {
		product := repo.products[productID]
		photo := photos.URL + "/kemeja.jpg"
		product.ImageURL = &photo
		repo.products[productID] = product
	}

	middleware, err := auth.NewMiddleware(auth.Config{SupabaseURL: testSupabaseURL, JWTSecret: testJWTSecret})
	if err != nil {
		t.Fatal(err)
	}
	var handlerGen VideoGenerator
	if gen != nil {
		handlerGen = gen
	}
	h := newVideoHandler(repo, handlerGen)
	h.photos.Transport = photos.Client().Transport
	mux := http.NewServeMux()
	h.register(mux, middleware.Handler, middleware.Handler)
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	return server, repo
}

func doVideoRequest(t *testing.T, server *httptest.Server, method, path, user, body string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest(method, server.URL+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if user != "" {
		req.Header.Set("Authorization", "Bearer "+tokenFor(t, user))
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	return resp, string(raw)
}

const videoBase = "/api/v1/stores/" + storeID + "/products/" + productID + "/video"

func TestGenerateProductVideo(t *testing.T) {
	t.Run("disabled without key", func(t *testing.T) {
		server, _ := newVideoTestServer(t, nil, true)
		resp, body := doVideoRequest(t, server, http.MethodPost, videoBase+"/generate", ownerID, "")
		if resp.StatusCode != http.StatusServiceUnavailable || !strings.Contains(body, "video_disabled") {
			t.Fatalf("got %d %s", resp.StatusCode, body)
		}
	})
	t.Run("requires token", func(t *testing.T) {
		server, _ := newVideoTestServer(t, &fakeVideoGen{video: []byte("mp4")}, true)
		resp, _ := doVideoRequest(t, server, http.MethodPost, videoBase+"/generate", "", "")
		if resp.StatusCode != http.StatusUnauthorized {
			t.Fatalf("got %d", resp.StatusCode)
		}
	})
	t.Run("non owner forbidden and model not called", func(t *testing.T) {
		gen := &fakeVideoGen{video: []byte("mp4")}
		server, _ := newVideoTestServer(t, gen, true)
		resp, _ := doVideoRequest(t, server, http.MethodPost, videoBase+"/generate", buyerID, "")
		if resp.StatusCode != http.StatusForbidden || gen.calls != 0 {
			t.Fatalf("got %d calls=%d", resp.StatusCode, gen.calls)
		}
	})
	t.Run("needs product photo", func(t *testing.T) {
		gen := &fakeVideoGen{video: []byte("mp4")}
		server, _ := newVideoTestServer(t, gen, false)
		resp, body := doVideoRequest(t, server, http.MethodPost, videoBase+"/generate", ownerID, "")
		if resp.StatusCode != http.StatusUnprocessableEntity || !strings.Contains(body, "photo_required") || gen.calls != 0 {
			t.Fatalf("got %d %s calls=%d", resp.StatusCode, body, gen.calls)
		}
	})
	t.Run("owner gets mp4", func(t *testing.T) {
		gen := &fakeVideoGen{video: []byte("fake-mp4")}
		server, _ := newVideoTestServer(t, gen, true)
		resp, body := doVideoRequest(t, server, http.MethodPost, videoBase+"/generate", ownerID, "")
		if resp.StatusCode != http.StatusOK || body != "fake-mp4" || resp.Header.Get("Content-Type") != "video/mp4" {
			t.Fatalf("got %d %q %s", resp.StatusCode, body, resp.Header.Get("Content-Type"))
		}
		if gen.mime != "image/jpeg" || !strings.Contains(gen.prompt, "Kemeja kotak") {
			t.Fatalf("mime=%s prompt=%s", gen.mime, gen.prompt)
		}
	})
	t.Run("safety rejection is shown to owner", func(t *testing.T) {
		var parsed omniResponse
		parsed.Error = &struct {
			Code    int    `json:"code"`
			Message string `json:"message"`
			Status  string `json:"status"`
		}{Message: "Input image blocked by safety filters: recognizable person"}
		gen := &fakeVideoGen{err: omniHTTPError(http.StatusBadRequest, parsed)}
		server, _ := newVideoTestServer(t, gen, true)
		resp, body := doVideoRequest(t, server, http.MethodPost, videoBase+"/generate", ownerID, "")
		if resp.StatusCode != http.StatusUnprocessableEntity || !strings.Contains(body, "video_rejected") {
			t.Fatalf("got %d %s", resp.StatusCode, body)
		}
	})
	t.Run("non image photo rejected before model", func(t *testing.T) {
		gen := &fakeVideoGen{video: []byte("mp4")}
		server, repo := newVideoTestServer(t, gen, true)
		product := repo.products[productID]
		pdf := strings.Replace(*product.ImageURL, "/kemeja.jpg", "/doc.pdf", 1)
		product.ImageURL = &pdf
		repo.products[productID] = product
		resp, body := doVideoRequest(t, server, http.MethodPost, videoBase+"/generate", ownerID, "")
		if resp.StatusCode != http.StatusUnprocessableEntity || !strings.Contains(body, "photo_unreadable") || gen.calls != 0 {
			t.Fatalf("got %d %s calls=%d", resp.StatusCode, body, gen.calls)
		}
	})
}

func TestSetProductVideo(t *testing.T) {
	valid := `{"videoUrl":"https://project.supabase.co/storage/v1/object/public/product-videos/` + ownerID + `/kemeja.mp4"}`
	tests := []struct {
		name       string
		user       string
		body       string
		wantStatus int
		wantBody   string
	}{
		{name: "requires token", body: valid, wantStatus: http.StatusUnauthorized},
		{name: "non owner", user: buyerID, body: valid, wantStatus: http.StatusForbidden},
		{name: "owner saves", user: ownerID, body: valid, wantStatus: http.StatusOK, wantBody: `product-videos/` + ownerID + `/kemeja.mp4"`},
		{name: "external host rejected", user: ownerID, body: `{"videoUrl":"https://evil.example/kemeja.mp4"}`, wantStatus: http.StatusUnprocessableEntity, wantBody: `"field":"videoUrl"`},
		{name: "non mp4 rejected", user: ownerID, body: `{"videoUrl":"https://project.supabase.co/x/kemeja.mov"}`, wantStatus: http.StatusUnprocessableEntity},
		{name: "http rejected", user: ownerID, body: `{"videoUrl":"http://project.supabase.co/x/kemeja.mp4"}`, wantStatus: http.StatusUnprocessableEntity},
		{name: "null clears", user: ownerID, body: `{"videoUrl":null}`, wantStatus: http.StatusOK, wantBody: `"videoUrl":null`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			server, _ := newVideoTestServer(t, &fakeVideoGen{}, true)
			resp, body := doVideoRequest(t, server, http.MethodPut, videoBase, tt.user, tt.body)
			if resp.StatusCode != tt.wantStatus || !strings.Contains(body, tt.wantBody) {
				t.Fatalf("got %d %s", resp.StatusCode, body)
			}
		})
	}
}
