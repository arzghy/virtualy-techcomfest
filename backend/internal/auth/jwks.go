package auth

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"sync"
	"time"
)

const maxJWKSResponseBytes = 1 << 20

type jwkDocument struct {
	Keys []jwk `json:"keys"`
}

type jwk struct {
	KeyID     string `json:"kid"`
	KeyType   string `json:"kty"`
	Use       string `json:"use"`
	Algorithm string `json:"alg"`
	Modulus   string `json:"n"`
	Exponent  string `json:"e"`
	Curve     string `json:"crv"`
	X         string `json:"x"`
	Y         string `json:"y"`
}

type cachedJWK struct {
	publicKey any
	algorithm string
}

type jwksCache struct {
	url      string
	client   *http.Client
	ttl      time.Duration
	cooldown time.Duration
	now      func() time.Time

	mu           sync.RWMutex
	keys         map[string]cachedJWK
	fetchedAt    time.Time
	lastFetchTry time.Time
	refreshMu    sync.Mutex
}

func newJWKSCache(url string, client *http.Client, ttl, cooldown time.Duration, now func() time.Time) *jwksCache {
	return &jwksCache{
		url:      url,
		client:   client,
		ttl:      ttl,
		cooldown: cooldown,
		now:      now,
		keys:     make(map[string]cachedJWK),
	}
}

func (c *jwksCache) key(ctx context.Context, kid, algorithm string) (any, error) {
	if key, ok := c.cached(kid, true); ok {
		return keyForAlgorithm(key, algorithm)
	}
	return c.refreshAndGet(ctx, kid, algorithm)
}

func (c *jwksCache) cached(kid string, requireFresh bool) (cachedJWK, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()

	key, ok := c.keys[kid]
	if !ok {
		return cachedJWK{}, false
	}
	if requireFresh && c.now().Sub(c.fetchedAt) >= c.ttl {
		return cachedJWK{}, false
	}
	return key, true
}

func (c *jwksCache) refreshAndGet(ctx context.Context, kid, algorithm string) (any, error) {
	c.refreshMu.Lock()
	defer c.refreshMu.Unlock()

	// Another request may have refreshed the key set while this one waited.
	if key, ok := c.cached(kid, true); ok {
		return keyForAlgorithm(key, algorithm)
	}

	c.mu.RLock()
	lastTry := c.lastFetchTry
	c.mu.RUnlock()
	if !lastTry.IsZero() && c.now().Sub(lastTry) < c.cooldown {
		return nil, errors.New("JWKS refresh is cooling down or the key is unknown")
	}

	c.mu.Lock()
	c.lastFetchTry = c.now()
	c.mu.Unlock()

	keys, err := c.fetch(ctx)
	if err != nil {
		return nil, err
	}

	c.mu.Lock()
	c.keys = keys
	c.fetchedAt = c.now()
	c.mu.Unlock()

	key, ok := keys[kid]
	if !ok {
		return nil, errors.New("JWKS does not contain the token kid")
	}
	return keyForAlgorithm(key, algorithm)
}

func (c *jwksCache) fetch(ctx context.Context) (map[string]cachedJWK, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url, nil)
	if err != nil {
		return nil, fmt.Errorf("create JWKS request: %w", err)
	}
	req.Header.Set("Accept", "application/json")

	resp, err := c.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch JWKS: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		return nil, fmt.Errorf("JWKS endpoint returned HTTP %d", resp.StatusCode)
	}
	if resp.ContentLength > maxJWKSResponseBytes {
		return nil, errors.New("JWKS response is too large")
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxJWKSResponseBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read JWKS response: %w", err)
	}
	if len(body) > maxJWKSResponseBytes {
		return nil, errors.New("JWKS response is too large")
	}

	var document jwkDocument
	if err := json.Unmarshal(body, &document); err != nil {
		return nil, fmt.Errorf("decode JWKS response: %w", err)
	}

	keys := make(map[string]cachedJWK)
	for _, candidate := range document.Keys {
		if candidate.KeyID == "" || (candidate.Use != "" && candidate.Use != "sig") {
			continue
		}
		publicKey, err := candidate.publicKey()
		if err != nil {
			continue
		}
		keys[candidate.KeyID] = cachedJWK{publicKey: publicKey, algorithm: candidate.Algorithm}
	}
	if len(keys) == 0 {
		return nil, errors.New("JWKS contains no supported signing keys")
	}
	return keys, nil
}

func (k jwk) publicKey() (any, error) {
	switch k.KeyType {
	case "RSA":
		if k.Algorithm != "" && k.Algorithm != "RS256" {
			return nil, errors.New("unsupported RSA algorithm")
		}
		return k.rsaPublicKey()
	case "EC":
		if k.Algorithm != "" && k.Algorithm != "ES256" {
			return nil, errors.New("unsupported EC algorithm")
		}
		return k.ecdsaPublicKey()
	default:
		return nil, errors.New("unsupported JWK key type")
	}
}

func (k jwk) rsaPublicKey() (*rsa.PublicKey, error) {
	modulusBytes, err := base64.RawURLEncoding.DecodeString(k.Modulus)
	if err != nil || len(modulusBytes) == 0 {
		return nil, errors.New("invalid RSA modulus")
	}
	exponentBytes, err := base64.RawURLEncoding.DecodeString(k.Exponent)
	if err != nil || len(exponentBytes) == 0 || len(exponentBytes) > 4 {
		return nil, errors.New("invalid RSA exponent")
	}

	modulus := new(big.Int).SetBytes(modulusBytes)
	if modulus.Sign() <= 0 || modulus.BitLen() < 2048 {
		return nil, errors.New("RSA modulus is too small")
	}
	exponentBig := new(big.Int).SetBytes(exponentBytes)
	if !exponentBig.IsInt64() {
		return nil, errors.New("RSA exponent is too large")
	}
	exponent := exponentBig.Int64()
	if exponent < 3 || exponent > 1<<31-1 || exponent%2 == 0 {
		return nil, errors.New("invalid RSA exponent")
	}
	return &rsa.PublicKey{N: modulus, E: int(exponent)}, nil
}

func (k jwk) ecdsaPublicKey() (*ecdsa.PublicKey, error) {
	if k.Curve != "P-256" {
		return nil, errors.New("ES256 requires the P-256 curve")
	}
	xBytes, err := base64.RawURLEncoding.DecodeString(k.X)
	if err != nil || len(xBytes) != 32 {
		return nil, errors.New("invalid P-256 x coordinate")
	}
	yBytes, err := base64.RawURLEncoding.DecodeString(k.Y)
	if err != nil || len(yBytes) != 32 {
		return nil, errors.New("invalid P-256 y coordinate")
	}

	curve := elliptic.P256()
	x := new(big.Int).SetBytes(xBytes)
	y := new(big.Int).SetBytes(yBytes)
	if !curve.IsOnCurve(x, y) {
		return nil, errors.New("EC point is not on P-256")
	}
	return &ecdsa.PublicKey{Curve: curve, X: x, Y: y}, nil
}

func keyForAlgorithm(key cachedJWK, algorithm string) (any, error) {
	if key.algorithm != "" && key.algorithm != algorithm {
		return nil, errors.New("JWK algorithm does not match token")
	}

	switch algorithm {
	case "RS256":
		publicKey, ok := key.publicKey.(*rsa.PublicKey)
		if !ok {
			return nil, errors.New("JWK is not an RSA public key")
		}
		return publicKey, nil
	case "ES256":
		publicKey, ok := key.publicKey.(*ecdsa.PublicKey)
		if !ok {
			return nil, errors.New("JWK is not an ECDSA public key")
		}
		return publicKey, nil
	default:
		return nil, errors.New("unsupported JWKS algorithm")
	}
}
