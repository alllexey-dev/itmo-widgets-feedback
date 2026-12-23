package main

import (
	"context"
	"crypto/subtle"
	"errors"
	"log"
	"mime"
	"net/http"
	"os"
	"strings"
	"unicode/utf8"
)

// The site's proxy removes every X-IW-* header a visitor sends, asks Backend who came and adds the answer
// together with the service's secret (ITMO.Widgets ADR 0052). Without the secret a request came from elsewhere
// on the docker network and none of its headers can be trusted.
const (
	siteSecretHeader = "X-IW-Secret"
	siteUserHeader   = "X-IW-User"
	siteRoleHeader   = "X-IW-Role"
	moderatorRole    = "moderator"
)

// moderator is a person with the service's role, by ISU number.
type moderator struct {
	User string `json:"user"`
}

type moderatorKey struct{}

// requireSite lets in only what came through the site's proxy.
func (s *server) requireSite(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.cfg.siteSecret != "" && !s.fromSite(r) {
			writeError(w, http.StatusForbidden, "forbidden", "forbidden")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *server) fromSite(r *http.Request) bool {
	return s.cfg.siteSecret != "" &&
		subtle.ConstantTimeCompare([]byte(r.Header.Get(siteSecretHeader)), []byte(s.cfg.siteSecret)) == 1
}

// moderatorOf is the moderator behind a request, if the site named one.
func (s *server) moderatorOf(r *http.Request) (moderator, bool) {
	m := moderator{User: r.Header.Get(siteUserHeader)}
	return m, s.fromSite(r) && m.User != "" && r.Header.Get(siteRoleHeader) == moderatorRole
}

// handleMe tells the public page whether to show the way to moderation.
func (s *server) handleMe(w http.ResponseWriter, r *http.Request) {
	_, ok := s.moderatorOf(r)
	writeJSON(w, http.StatusOK, map[string]bool{"moderator": ok})
}

func (s *server) authenticateAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		m, ok := s.moderatorOf(r)
		if !ok {
			writeError(w, http.StatusForbidden, "forbidden", "forbidden")
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Header.Get(csrfHeader) != "1" {
			writeError(w, http.StatusForbidden, "csrf", "missing "+csrfHeader)
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), moderatorKey{}, m)))
	})
}

func moderatorFrom(ctx context.Context) moderator {
	m, _ := ctx.Value(moderatorKey{}).(moderator)
	return m
}

func (s *server) handleAdminMe(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, moderatorFrom(r.Context()))
}

func (s *server) handleAdminSubmissions(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	filter := submissionFilter{Status: q.Get("status"), Kind: q.Get("kind")}
	if (filter.Status != "" && !submissionStat[filter.Status]) || (filter.Kind != "" && !kinds[filter.Kind]) {
		writeError(w, http.StatusBadRequest, "invalid", "unknown status or kind")
		return
	}
	items, err := s.store.listSubmissions(r.Context(), filter)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	counts, err := s.store.submissionCounts(r.Context())
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"submissions": items, "counts": counts})
}

func (s *server) handleAdminSubmission(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	sub, err := s.store.submission(r.Context(), id)
	if err != nil {
		writeStoreError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, sub)
}

func (s *server) handleAdminUpdateSubmission(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	var u submissionUpdate
	if err := decodeJSON(w, r, &u); err != nil {
		writeError(w, http.StatusBadRequest, "invalid", "bad JSON")
		return
	}
	if u.Status != nil && !submissionStat[*u.Status] {
		writeFieldError(w, "status", "unknown status")
		return
	}
	if u.Note != nil && utf8.RuneCountInString(*u.Note) > 5000 {
		writeFieldError(w, "note", "note is too long")
		return
	}
	if err := s.store.updateSubmission(r.Context(), id, u); err != nil {
		writeStoreError(w, r, err)
		return
	}
	s.handleAdminSubmission(w, r)
}

func (s *server) handleAdminDeleteSubmission(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	files, err := s.store.deleteSubmission(r.Context(), id)
	if err != nil {
		writeStoreError(w, r, err)
		return
	}
	s.files.remove(files...)
	log.Printf("feedback #%d deleted by %s", id, moderatorFrom(r.Context()).User)
	w.WriteHeader(http.StatusNoContent)
}

// handleAdminAttachment serves an uploaded file with the type sniffed at upload time. The sandbox CSP
// keeps even a misdetected file from running script in the site's origin.
func (s *server) handleAdminAttachment(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	a, err := s.store.attachment(r.Context(), id)
	if err != nil {
		writeStoreError(w, r, err)
		return
	}
	f, err := os.Open(s.files.path(a.ID))
	if errors.Is(err, os.ErrNotExist) {
		writeError(w, http.StatusNotFound, "not_found", "file is missing")
		return
	}
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	defer f.Close()
	stat, err := f.Stat()
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	disposition := "inline"
	if r.URL.Query().Get("download") == "1" {
		disposition = "attachment"
	}
	h := w.Header()
	h.Set("Content-Type", a.Mime)
	h.Set("Content-Disposition", mime.FormatMediaType(disposition, map[string]string{"filename": a.Name}))
	h.Set("Content-Security-Policy", "sandbox; default-src 'none'; img-src 'self'; media-src 'self'")
	h.Set("Cache-Control", "private, max-age=86400")
	http.ServeContent(w, r, "", stat.ModTime(), f)
}

func (s *server) handleAdminIdeas(w http.ResponseWriter, r *http.Request) {
	items, err := s.store.ideas(r.Context(), "", true)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ideas": items})
}

func validIdeaText(title, body string) (string, string) {
	if n := utf8.RuneCountInString(title); n < 3 || n > 140 {
		return "title", "title must be 3 to 140 characters"
	}
	if utf8.RuneCountInString(body) > 2000 {
		return "body", "body must be at most 2000 characters"
	}
	return "", ""
}

func (s *server) handleAdminCreateIdea(w http.ResponseWriter, r *http.Request) {
	var in ideaInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid", "bad JSON")
		return
	}
	in.Title, in.Body = strings.TrimSpace(in.Title), strings.TrimSpace(in.Body)
	if in.Status == "" {
		in.Status = "open"
	}
	if field, problem := validIdeaText(in.Title, in.Body); problem != "" {
		writeFieldError(w, field, problem)
		return
	}
	if !ideaStatuses[in.Status] {
		writeFieldError(w, "status", "unknown status")
		return
	}
	if in.SubmissionID != nil {
		if _, err := s.store.submission(r.Context(), *in.SubmissionID); err != nil {
			writeStoreError(w, r, err)
			return
		}
	}
	id, err := s.store.createIdea(r.Context(), in)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	it, err := s.store.idea(r.Context(), id, "")
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, it)
}

func (s *server) handleAdminUpdateIdea(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	var u ideaUpdate
	if err := decodeJSON(w, r, &u); err != nil {
		writeError(w, http.StatusBadRequest, "invalid", "bad JSON")
		return
	}
	if u.Title != nil || u.Body != nil {
		current, err := s.store.idea(r.Context(), id, "")
		if err != nil {
			writeStoreError(w, r, err)
			return
		}
		title, body := current.Title, current.Body
		if u.Title != nil {
			title = strings.TrimSpace(*u.Title)
			u.Title = &title
		}
		if u.Body != nil {
			body = strings.TrimSpace(*u.Body)
			u.Body = &body
		}
		if field, problem := validIdeaText(title, body); problem != "" {
			writeFieldError(w, field, problem)
			return
		}
	}
	if u.Status != nil && !ideaStatuses[*u.Status] {
		writeFieldError(w, "status", "unknown status")
		return
	}
	if err := s.store.updateIdea(r.Context(), id, u); err != nil {
		writeStoreError(w, r, err)
		return
	}
	it, err := s.store.idea(r.Context(), id, "")
	if err != nil {
		writeStoreError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, it)
}

func (s *server) handleAdminDeleteIdea(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	if err := s.store.deleteIdea(r.Context(), id); err != nil {
		writeStoreError(w, r, err)
		return
	}
	log.Printf("idea #%d deleted by %s", id, moderatorFrom(r.Context()).User)
	w.WriteHeader(http.StatusNoContent)
}
