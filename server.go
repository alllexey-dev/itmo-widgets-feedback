package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	// Every non-GET request carries this header: browsers cannot add it cross-site without CORS.
	csrfHeader  = "X-Feedback-Csrf"
	voterCookie = "fb_voter"
	// servicePath is where the site serves this service; the proxy strips it, so only cookies need it.
	servicePath = "/ideas/"
)

type server struct {
	cfg     config
	store   *store
	files   *uploads
	submits *rateLimiter
	votes   *rateLimiter
}

func (s *server) routes(static fs.FS) http.Handler {
	public := http.NewServeMux()
	public.HandleFunc("GET /api/me", s.handleMe)
	public.HandleFunc("GET /api/meta", s.handleMeta)
	public.HandleFunc("GET /api/ideas", s.handleIdeas)
	public.HandleFunc("POST /api/ideas/{id}/vote", s.handleVote)
	public.HandleFunc("POST /api/feedback", s.handleSubmit)

	admin := http.NewServeMux()
	admin.HandleFunc("GET /api/admin/me", s.handleAdminMe)
	admin.HandleFunc("GET /api/admin/submissions", s.handleAdminSubmissions)
	admin.HandleFunc("GET /api/admin/submissions/{id}", s.handleAdminSubmission)
	admin.HandleFunc("PATCH /api/admin/submissions/{id}", s.handleAdminUpdateSubmission)
	admin.HandleFunc("DELETE /api/admin/submissions/{id}", s.handleAdminDeleteSubmission)
	admin.HandleFunc("GET /api/admin/attachments/{id}", s.handleAdminAttachment)
	admin.HandleFunc("GET /api/admin/ideas", s.handleAdminIdeas)
	admin.HandleFunc("POST /api/admin/ideas", s.handleAdminCreateIdea)
	admin.HandleFunc("PATCH /api/admin/ideas/{id}", s.handleAdminUpdateIdea)
	admin.HandleFunc("DELETE /api/admin/ideas/{id}", s.handleAdminDeleteIdea)

	root := http.NewServeMux()
	root.Handle("/api/admin/", s.authenticateAdmin(admin))
	root.Handle("/api/", requireCsrf(public))
	root.Handle("/", spaHandler(static))

	outer := http.NewServeMux()
	outer.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })
	outer.Handle("/", s.requireSite(root))
	return securityHeaders(outer)
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		h.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "+
			"media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
		next.ServeHTTP(w, r)
	})
}

func requireCsrf(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Header.Get(csrfHeader) != "1" {
			writeError(w, http.StatusForbidden, "csrf", "missing "+csrfHeader)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// spaHandler serves the built frontend: a file, or index.html for its two pages. Any other address gets the same
// document with a 404, and it draws the not-found page.
func spaHandler(static fs.FS) http.Handler {
	files := http.FileServer(http.FS(static))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/")
		if path != "" {
			if _, err := fs.Stat(static, path); err == nil {
				if strings.HasPrefix(path, "assets/") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				}
				files.ServeHTTP(w, r)
				return
			}
		}
		page, err := fs.ReadFile(static, "index.html")
		if err != nil {
			writeInternal(w, r, err)
			return
		}
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		if path != "" && strings.TrimSuffix(path, "/") != "admin" {
			w.WriteHeader(http.StatusNotFound)
		}
		if r.Method != http.MethodHead {
			_, _ = w.Write(page)
		}
	})
}

// apiError is the body of every failed API response; Code is stable, Message is for logs and developers.
type apiError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Field   string `json:"field,omitempty"`
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, apiError{Code: code, Message: message})
}

func writeFieldError(w http.ResponseWriter, field, message string) {
	writeJSON(w, http.StatusBadRequest, apiError{Code: "invalid", Message: message, Field: field})
}

func writeInternal(w http.ResponseWriter, r *http.Request, err error) {
	log.Printf("%s %s: %v", r.Method, r.URL.Path, err)
	writeError(w, http.StatusInternalServerError, "internal", "internal error")
}

func writeStoreError(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, errNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	writeInternal(w, r, err)
}

func decodeJSON(w http.ResponseWriter, r *http.Request, value any) error {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
	dec.DisallowUnknownFields()
	return dec.Decode(value)
}

func pathID(r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return id, err == nil && id > 0
}

// clientKey is a keyed hash of the caller's address: enough to rate-limit and cap votes per network
// without storing IP addresses. Caddy sets X-Real-IP; the app is never exposed without it.
func (s *server) clientKey(r *http.Request) string {
	ip := strings.TrimSpace(r.Header.Get("X-Real-IP"))
	if ip == "" {
		ip, _, _ = net.SplitHostPort(r.RemoteAddr)
	}
	mac := hmac.New(sha256.New, []byte(s.cfg.secret))
	mac.Write([]byte(ip))
	return hex.EncodeToString(mac.Sum(nil)[:16])
}

// voter returns the browser's anonymous voter id, issuing a new cookie when there is none yet.
func (s *server) voter(w http.ResponseWriter, r *http.Request, issue bool) string {
	if c, err := r.Cookie(voterCookie); err == nil && validID(c.Value) {
		return c.Value
	}
	if !issue {
		return ""
	}
	id, err := randomID()
	if err != nil {
		return ""
	}
	http.SetCookie(w, &http.Cookie{
		Name:     voterCookie,
		Value:    id,
		Path:     servicePath + "api/",
		MaxAge:   int((2 * 365 * 24 * time.Hour).Seconds()),
		HttpOnly: true,
		Secure:   !s.cfg.insecureCookies,
		SameSite: http.SameSiteLaxMode,
	})
	return id
}
