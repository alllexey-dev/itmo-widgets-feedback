package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

const (
	testSecret      = "test-secret-test-secret-test-secret"
	testProxySecret = "proxy-secret-proxy-secret-proxy-secret"
)

type harness struct {
	t       *testing.T
	srv     *server
	handler http.Handler
	dataDir string
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	dir := t.TempDir()
	db, err := openStore(filepath.Join(dir, "feedback.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.close() })
	files, err := newUploads(filepath.Join(dir, "uploads"))
	if err != nil {
		t.Fatal(err)
	}
	srv := &server{
		cfg:     config{secret: testSecret, proxySecret: testProxySecret},
		store:   db,
		files:   files,
		submits: newRateLimiter(100, time.Minute),
		votes:   newRateLimiter(100, time.Minute),
	}
	static := fstest.MapFS{"index.html": {Data: []byte("<!doctype html>app")}}
	return &harness{t: t, srv: srv, handler: srv.routes(static), dataDir: dir}
}

type request struct {
	method, path string
	body         io.Reader
	contentType  string
	headers      map[string]string
	cookies      []*http.Cookie
}

func (h *harness) do(req request) *httptest.ResponseRecorder {
	h.t.Helper()
	r := httptest.NewRequest(req.method, req.path, req.body)
	if req.contentType != "" {
		r.Header.Set("Content-Type", req.contentType)
	}
	if req.method != http.MethodGet {
		r.Header.Set(csrfHeader, "1")
	}
	r.Header.Set("X-Real-IP", "198.51.100.7")
	for k, v := range req.headers {
		r.Header.Set(k, v)
	}
	for _, c := range req.cookies {
		r.AddCookie(c)
	}
	w := httptest.NewRecorder()
	h.handler.ServeHTTP(w, r)
	return w
}

func adminHeaders() map[string]string {
	return map[string]string{proxySecretHeader: testProxySecret, "Remote-User": "alllexey", "Remote-Groups": "admins"}
}

func (h *harness) admin(method, path string, body any) *httptest.ResponseRecorder {
	h.t.Helper()
	var reader io.Reader
	if body != nil {
		data, _ := json.Marshal(body)
		reader = bytes.NewReader(data)
	}
	return h.do(request{method: method, path: path, body: reader, contentType: "application/json", headers: adminHeaders()})
}

type formFile struct {
	name string
	data []byte
}

func multipartBody(t *testing.T, fields map[string]string, files ...formFile) (io.Reader, string) {
	t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	for k, v := range fields {
		if err := mw.WriteField(k, v); err != nil {
			t.Fatal(err)
		}
	}
	for _, f := range files {
		part, err := mw.CreateFormFile("files", f.name)
		if err != nil {
			t.Fatal(err)
		}
		part.Write(f.data)
	}
	mw.Close()
	return &buf, mw.FormDataContentType()
}

func validFields() map[string]string {
	return map[string]string{
		"kind":       "bug",
		"title":      "Виджет расписания пустой",
		"body":       "После обновления виджет показывает пустой экран.",
		"platform":   "android",
		"appVersion": "2.3.0",
		"elapsed":    "15000",
	}
}

func pngBytes(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	img.Set(0, 0, color.RGBA{R: 255, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func (h *harness) submit(fields map[string]string, files ...formFile) *httptest.ResponseRecorder {
	h.t.Helper()
	body, ct := multipartBody(h.t, fields, files...)
	return h.do(request{method: http.MethodPost, path: "/api/feedback", body: body, contentType: ct})
}

func decode[T any](t *testing.T, w *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil {
		t.Fatalf("decode %q: %v", w.Body.String(), err)
	}
	return v
}

func (h *harness) publishIdea(title string) idea {
	h.t.Helper()
	w := h.admin(http.MethodPost, "/api/admin/ideas", map[string]any{"title": title, "body": "Описание"})
	if w.Code != http.StatusCreated {
		h.t.Fatalf("publish: %d %s", w.Code, w.Body)
	}
	return decode[idea](h.t, w)
}

func (h *harness) vote(id int64, value int, cookies []*http.Cookie, ip string) *httptest.ResponseRecorder {
	h.t.Helper()
	return h.do(request{
		method: http.MethodPost, path: fmt.Sprintf("/api/ideas/%d/vote", id),
		body: strings.NewReader(fmt.Sprintf(`{"value":%d}`, value)), contentType: "application/json",
		cookies: cookies, headers: map[string]string{"X-Real-IP": ip},
	})
}

func TestSubmitStoresSubmissionWithAttachment(t *testing.T) {
	h := newHarness(t)

	w := h.submit(validFields(), formFile{name: "screen.png", data: pngBytes(t)})

	if w.Code != http.StatusCreated {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
	id := decode[map[string]int64](t, w)["id"]
	sub := decode[submission](t, h.admin(http.MethodGet, fmt.Sprintf("/api/admin/submissions/%d", id), nil))
	if sub.Title != "Виджет расписания пустой" || sub.Status != "new" || len(sub.Attachments) != 1 {
		t.Fatalf("unexpected submission: %+v", sub)
	}
	if sub.Attachments[0].Mime != "image/png" || sub.Attachments[0].Name != "screen.png" {
		t.Fatalf("unexpected attachment: %+v", sub.Attachments[0])
	}
}

func TestSubmitRejectsShortTitleAtTheField(t *testing.T) {
	h := newHarness(t)
	fields := validFields()
	fields["title"] = "a"

	w := h.submit(fields)

	if w.Code != http.StatusBadRequest || decode[apiError](t, w).Field != "title" {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
}

func TestSubmitRejectsFilesThatAreNotMedia(t *testing.T) {
	h := newHarness(t)

	w := h.submit(validFields(), formFile{name: "page.png", data: []byte("<html><script>alert(1)</script></html>")})

	if w.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
	entries, _ := os.ReadDir(filepath.Join(h.dataDir, "uploads"))
	if len(entries) != 0 {
		t.Fatalf("rejected upload left %d file(s) on disk", len(entries))
	}
}

func TestSubmitDropsBotsSilently(t *testing.T) {
	h := newHarness(t)
	fields := validFields()
	fields["website"] = "https://spam.example"

	w := h.submit(fields)

	if w.Code != http.StatusCreated || decode[map[string]int64](t, w)["id"] != 0 {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
	list := decode[struct{ Submissions []submission }](t, h.admin(http.MethodGet, "/api/admin/submissions", nil))
	if len(list.Submissions) != 0 {
		t.Fatalf("bot submission was stored")
	}
}

func TestPublicPostWithoutCsrfHeaderIsRefused(t *testing.T) {
	h := newHarness(t)
	r := httptest.NewRequest(http.MethodPost, "/api/ideas/1/vote", strings.NewReader(`{"value":1}`))
	w := httptest.NewRecorder()

	h.handler.ServeHTTP(w, r)

	if w.Code != http.StatusForbidden {
		t.Fatalf("status %d", w.Code)
	}
}

func TestVoteIsCountedOncePerVoterAndCanBeChanged(t *testing.T) {
	h := newHarness(t)
	it := h.publishIdea("Тёмная тема виджетов")

	first := h.vote(it.ID, 1, nil, "198.51.100.7")
	cookies := first.Result().Cookies()
	h.vote(it.ID, 1, cookies, "198.51.100.7")
	h.vote(it.ID, -1, cookies, "198.51.100.7")

	admin := decode[struct{ Ideas []idea }](t, h.admin(http.MethodGet, "/api/admin/ideas", nil))
	if got := admin.Ideas[0]; got.Ups != 0 || got.Downs != 1 {
		t.Fatalf("unexpected tally: %+v", got)
	}
}

func TestVoteResponseShowsOwnVoteWithoutDislikes(t *testing.T) {
	h := newHarness(t)
	it := h.publishIdea("Виджет дедлайнов")

	w := h.vote(it.ID, -1, nil, "198.51.100.7")

	if strings.Contains(w.Body.String(), "downs") || decode[idea](t, w).MyVote != -1 {
		t.Fatalf("unexpected vote response: %s", w.Body)
	}
}

func TestPublicIdeasShowLikesOnlyAndRankByThem(t *testing.T) {
	h := newHarness(t)
	disliked := h.publishIdea("Идея с дизлайками")
	liked := h.publishIdea("Идея с лайком")
	for i := 0; i < 3; i++ {
		h.vote(disliked.ID, -1, nil, fmt.Sprintf("203.0.113.%d", i))
	}
	h.vote(liked.ID, 1, nil, "203.0.113.9")

	w := h.do(request{method: http.MethodGet, path: "/api/ideas"})

	if strings.Contains(w.Body.String(), "downs") {
		t.Fatalf("public list exposes dislikes: %s", w.Body)
	}
	list := decode[struct{ Ideas []idea }](t, w)
	if len(list.Ideas) != 2 || list.Ideas[0].ID != liked.ID {
		t.Fatalf("liked idea is not first: %+v", list.Ideas)
	}
	admin := decode[struct{ Ideas []idea }](t, h.admin(http.MethodGet, "/api/admin/ideas", nil))
	if admin.Ideas[1].Downs != 3 {
		t.Fatalf("moderator does not see dislikes: %+v", admin.Ideas)
	}
}

func TestVotesFromOneNetworkAreCapped(t *testing.T) {
	h := newHarness(t)
	it := h.publishIdea("Виджет очереди на физру")
	for i := 0; i < votesPerClient; i++ {
		if w := h.vote(it.ID, 1, nil, "203.0.113.5"); w.Code != http.StatusOK {
			t.Fatalf("vote %d: %d %s", i, w.Code, w.Body)
		}
	}

	w := h.vote(it.ID, 1, nil, "203.0.113.5")

	if w.Code != http.StatusTooManyRequests || decode[apiError](t, w).Code != "vote_limit" {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
}

func TestHiddenIdeasAreNotListedOrVotable(t *testing.T) {
	h := newHarness(t)
	it := h.publishIdea("Скрытая идея")
	h.admin(http.MethodPatch, fmt.Sprintf("/api/admin/ideas/%d", it.ID), map[string]any{"hidden": true})

	list := decode[struct{ Ideas []idea }](t, h.do(request{method: http.MethodGet, path: "/api/ideas"}))
	w := h.vote(it.ID, 1, nil, "198.51.100.7")

	if len(list.Ideas) != 0 || w.Code != http.StatusNotFound {
		t.Fatalf("hidden idea leaked: %d ideas, vote status %d", len(list.Ideas), w.Code)
	}
}

func TestAdminRequiresProxySecretAndAdminsGroup(t *testing.T) {
	h := newHarness(t)
	cases := map[string]map[string]string{
		"no secret":    {"Remote-User": "alllexey", "Remote-Groups": "admins"},
		"wrong secret": {proxySecretHeader: "nope", "Remote-User": "alllexey", "Remote-Groups": "admins"},
		"not an admin": {proxySecretHeader: testProxySecret, "Remote-User": "guest", "Remote-Groups": "users"},
	}
	for name, headers := range cases {
		t.Run(name, func(t *testing.T) {
			w := h.do(request{method: http.MethodGet, path: "/api/admin/submissions", headers: headers})

			if w.Code != http.StatusForbidden {
				t.Fatalf("status %d", w.Code)
			}
		})
	}
}

func TestAttachmentIsServedSandboxedAndDeletedWithSubmission(t *testing.T) {
	h := newHarness(t)
	id := decode[map[string]int64](t, h.submit(validFields(), formFile{name: "screen.png", data: pngBytes(t)}))["id"]
	sub := decode[submission](t, h.admin(http.MethodGet, fmt.Sprintf("/api/admin/submissions/%d", id), nil))
	path := "/api/admin/attachments/" + sub.Attachments[0].ID

	served := h.admin(http.MethodGet, path, nil)
	h.admin(http.MethodDelete, fmt.Sprintf("/api/admin/submissions/%d", id), nil)
	gone := h.admin(http.MethodGet, path, nil)

	if served.Code != http.StatusOK || served.Header().Get("Content-Type") != "image/png" ||
		!strings.HasPrefix(served.Header().Get("Content-Security-Policy"), "sandbox") {
		t.Fatalf("served: %d %v", served.Code, served.Header())
	}
	if _, err := os.Stat(filepath.Join(h.dataDir, "uploads", sub.Attachments[0].ID)); !os.IsNotExist(err) || gone.Code != http.StatusNotFound {
		t.Fatalf("attachment survived deletion: stat %v, status %d", err, gone.Code)
	}
}

func TestPublishedIdeaKeepsLinkToSubmission(t *testing.T) {
	h := newHarness(t)
	fields := validFields()
	fields["kind"] = "idea"
	id := decode[map[string]int64](t, h.submit(fields))["id"]

	w := h.admin(http.MethodPost, "/api/admin/ideas", map[string]any{"title": "Виджет на экран блокировки", "submissionId": id})
	sub := decode[submission](t, h.admin(http.MethodGet, fmt.Sprintf("/api/admin/submissions/%d", id), nil))

	if w.Code != http.StatusCreated || sub.IdeaID == nil || *sub.IdeaID != decode[idea](t, w).ID {
		t.Fatalf("status %d, submission idea %v", w.Code, sub.IdeaID)
	}
}

func TestSniffMediaAcceptsPhoneFormatsOnly(t *testing.T) {
	ftyp := func(brand string) []byte {
		return append([]byte{0, 0, 0, 24}, []byte("ftyp"+brand+"\x00\x00\x00\x00")...)
	}
	cases := map[string]struct {
		head []byte
		want string
	}{
		"iPhone screen recording":  {ftyp("qt  "), "video/quicktime"},
		"Android screen recording": {ftyp("isom"), "video/mp4"},
		"iPhone photo":             {ftyp("heic"), "image/heic"},
		"svg":                      {[]byte(`<svg xmlns="http://www.w3.org/2000/svg"></svg>`), ""},
		"plain text":               {[]byte("hello"), ""},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			if got := sniffMedia(c.head); got != c.want {
				t.Fatalf("got %q, want %q", got, c.want)
			}
		})
	}
}
