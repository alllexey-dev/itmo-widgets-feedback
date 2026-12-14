package main

import (
	"errors"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	// votesPerClient caps how many voters behind one address count for one idea.
	votesPerClient = 25
	// minFillMillis: a form filled faster than this was not filled by a person.
	minFillMillis = 2500
	maxFieldBytes = 16 << 10
)

var (
	kinds          = map[string]bool{"bug": true, "idea": true, "other": true}
	platforms      = map[string]bool{"": true, "android": true, "ios": true, "web": true}
	submissionStat = map[string]bool{"new": true, "in_progress": true, "done": true, "rejected": true}
	ideaStatuses   = map[string]bool{"open": true, "planned": true, "in_progress": true, "done": true}
)

type meta struct {
	MaxFiles      int `json:"maxFiles"`
	MaxImageBytes int `json:"maxImageBytes"`
	MaxVideoBytes int `json:"maxVideoBytes"`
}

func (s *server) handleMeta(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, meta{MaxFiles: maxFiles, MaxImageBytes: maxImageBytes, MaxVideoBytes: maxVideoBytes})
}

// publicIdea is what voters see: likes only. Dislikes are a signal for the moderator, so piling them up
// changes nothing on the site.
type publicIdea struct {
	ID        int64     `json:"id"`
	Title     string    `json:"title"`
	Body      string    `json:"body"`
	Status    string    `json:"status"`
	Ups       int       `json:"ups"`
	MyVote    int       `json:"myVote"`
	CreatedAt time.Time `json:"createdAt"`
}

func toPublic(it idea) publicIdea {
	return publicIdea{ID: it.ID, Title: it.Title, Body: it.Body, Status: it.Status, Ups: it.Ups, MyVote: it.MyVote, CreatedAt: it.CreatedAt}
}

func (s *server) handleIdeas(w http.ResponseWriter, r *http.Request) {
	items, err := s.store.ideas(r.Context(), s.voter(w, r, false), false)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	public := make([]publicIdea, len(items))
	for i, it := range items {
		public[i] = toPublic(it)
	}
	writeJSON(w, http.StatusOK, map[string]any{"ideas": public})
}

func (s *server) handleVote(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	var body struct {
		Value int `json:"value"`
	}
	if err := decodeJSON(w, r, &body); err != nil || body.Value < -1 || body.Value > 1 {
		writeError(w, http.StatusBadRequest, "invalid", "value must be -1, 0 or 1")
		return
	}
	client := s.clientKey(r)
	if !s.votes.allow(client) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many votes, try again later")
		return
	}
	voter := s.voter(w, r, true)
	if voter == "" {
		writeInternal(w, r, errors.New("cannot issue a voter id"))
		return
	}
	switch err := s.store.vote(r.Context(), id, voter, client, body.Value, votesPerClient); {
	case errors.Is(err, errVoteLimit):
		writeError(w, http.StatusTooManyRequests, "vote_limit", err.Error())
		return
	case err != nil:
		writeStoreError(w, r, err)
		return
	}
	it, err := s.store.idea(r.Context(), id, voter)
	if err != nil {
		writeStoreError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toPublic(it))
}

// fieldRules: field -> min and max length in characters.
var fieldRules = map[string][2]int{
	"title":      {3, 140},
	"body":       {10, 5000},
	"appVersion": {0, 40},
	"device":     {0, 120},
	"contact":    {0, 200},
}

// handleSubmit takes the form as a multipart stream: text fields are small and read into memory,
// files go straight to disk, so a 100 MB screen recording never sits in RAM.
func (s *server) handleSubmit(w http.ResponseWriter, r *http.Request) {
	client := s.clientKey(r)
	if !s.submits.allow(client) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many submissions, try again later")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBytes)
	reader, err := r.MultipartReader()
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid", "expected multipart/form-data")
		return
	}
	fields := map[string]string{}
	var files []attachment
	keep := false
	defer func() {
		if !keep {
			s.files.remove(attachmentIDs(files)...)
		}
	}()
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			s.writeUploadError(w, r, err)
			return
		}
		if part.FormName() == "files" && part.FileName() != "" {
			if len(files) >= maxFiles {
				writeFieldError(w, "files", "too many files")
				return
			}
			a, err := s.files.save(part.FileName(), part)
			if err != nil {
				s.writeUploadError(w, r, err)
				return
			}
			files = append(files, a)
			continue
		}
		value, err := readField(part)
		if err != nil {
			s.writeUploadError(w, r, err)
			return
		}
		fields[part.FormName()] = value
	}

	// Bots fill the hidden field or submit instantly; they get a normal-looking answer and nothing is stored.
	if fields["website"] != "" || fillMillis(fields["elapsed"]) < minFillMillis {
		writeJSON(w, http.StatusCreated, map[string]int64{"id": 0})
		return
	}
	sub, field, problem := parseSubmission(fields)
	if problem != "" {
		writeFieldError(w, field, problem)
		return
	}
	sub.Attachments = files
	id, err := s.store.createSubmission(r.Context(), sub, client)
	if err != nil {
		writeInternal(w, r, err)
		return
	}
	keep = true
	log.Printf("feedback #%d: %s, %d attachment(s)", id, sub.Kind, len(files))
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

func (s *server) writeUploadError(w http.ResponseWriter, r *http.Request, err error) {
	var tooLarge fileTooLargeError
	var maxBytes *http.MaxBytesError
	switch {
	case errors.As(err, &tooLarge):
		writeJSON(w, http.StatusRequestEntityTooLarge, apiError{Code: "file_too_large", Message: err.Error(), Field: "files"})
	case errors.As(err, &maxBytes):
		writeJSON(w, http.StatusRequestEntityTooLarge, apiError{Code: "too_large", Message: "request is too large", Field: "files"})
	case errors.Is(err, errUnsupportedFile):
		writeJSON(w, http.StatusUnsupportedMediaType, apiError{Code: "unsupported_file", Message: err.Error(), Field: "files"})
	case errors.Is(err, errFieldTooLong):
		writeError(w, http.StatusBadRequest, "invalid", err.Error())
	case errors.Is(err, io.ErrUnexpectedEOF), errors.Is(err, multipart.ErrMessageTooLarge):
		writeError(w, http.StatusBadRequest, "invalid", "broken upload")
	default:
		writeInternal(w, r, err)
	}
}

var errFieldTooLong = errors.New("field is too long")

func readField(part *multipart.Part) (string, error) {
	data, err := io.ReadAll(io.LimitReader(part, maxFieldBytes+1))
	if err != nil {
		return "", err
	}
	if len(data) > maxFieldBytes {
		return "", errFieldTooLong
	}
	return string(data), nil
}

func fillMillis(value string) int {
	n, err := strconv.Atoi(strings.TrimSpace(value))
	if err != nil {
		return 0
	}
	return n
}

// parseSubmission validates the text fields; on failure it returns the field and the reason.
func parseSubmission(fields map[string]string) (submission, string, string) {
	clean := func(name string) string {
		return strings.TrimSpace(strings.ToValidUTF8(fields[name], ""))
	}
	sub := submission{
		Kind:       clean("kind"),
		Title:      clean("title"),
		Body:       clean("body"),
		Platform:   clean("platform"),
		AppVersion: clean("appVersion"),
		Device:     clean("device"),
		Contact:    clean("contact"),
	}
	if !kinds[sub.Kind] {
		return sub, "kind", "unknown kind"
	}
	if !platforms[sub.Platform] {
		return sub, "platform", "unknown platform"
	}
	values := map[string]string{"title": sub.Title, "body": sub.Body, "appVersion": sub.AppVersion, "device": sub.Device, "contact": sub.Contact}
	for _, name := range []string{"title", "body", "appVersion", "device", "contact"} {
		n := utf8.RuneCountInString(values[name])
		if rule := fieldRules[name]; n < rule[0] || n > rule[1] {
			return sub, name, "length must be between " + strconv.Itoa(rule[0]) + " and " + strconv.Itoa(rule[1])
		}
	}
	return sub, "", ""
}

func attachmentIDs(files []attachment) []string {
	ids := make([]string, len(files))
	for i, f := range files {
		ids[i] = f.ID
	}
	return ids
}
