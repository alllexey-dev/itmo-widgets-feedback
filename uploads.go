package main

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"
)

// Limits of one submission's attachments; the frontend gets them from /api/meta.
const (
	maxFiles      = 6
	maxImageBytes = 15 << 20
	maxVideoBytes = 100 << 20
	// maxRequestBytes bounds the whole multipart body: every file at its limit would not fit, on purpose.
	maxRequestBytes = 220 << 20
)

var errUnsupportedFile = errors.New("unsupported file type")

// fileTooLargeError names the file that went over its limit.
type fileTooLargeError struct{ name string }

func (e fileTooLargeError) Error() string { return fmt.Sprintf("%s is too large", e.name) }

// uploads keeps attachment files on disk under random ids; metadata lives in the database.
type uploads struct{ dir string }

func newUploads(dir string) (*uploads, error) {
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return nil, err
	}
	return &uploads{dir: dir}, nil
}

func (u *uploads) path(id string) string { return filepath.Join(u.dir, id) }

// save streams one file to disk, checking its real type from the content and its size against the
// limit for that type. Partial files are removed on failure.
func (u *uploads) save(name string, r io.Reader) (attachment, error) {
	head := make([]byte, 512)
	n, err := io.ReadFull(r, head)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) && !errors.Is(err, io.EOF) {
		return attachment{}, err
	}
	head = head[:n]
	mime := sniffMedia(head)
	if mime == "" {
		return attachment{}, errUnsupportedFile
	}
	limit := int64(maxImageBytes)
	if strings.HasPrefix(mime, "video/") {
		limit = maxVideoBytes
	}
	id, err := randomID()
	if err != nil {
		return attachment{}, err
	}
	f, err := os.OpenFile(u.path(id), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o640)
	if err != nil {
		return attachment{}, err
	}
	written, err := io.Copy(f, io.LimitReader(io.MultiReader(bytes.NewReader(head), r), limit+1))
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err == nil && written > limit {
		err = fileTooLargeError{name: cleanFileName(name)}
	}
	if err == nil && written == 0 {
		err = errUnsupportedFile
	}
	if err != nil {
		os.Remove(u.path(id))
		return attachment{}, err
	}
	return attachment{ID: id, Name: cleanFileName(name), Mime: mime, Size: written}, nil
}

func (u *uploads) remove(ids ...string) {
	for _, id := range ids {
		if validID(id) {
			os.Remove(u.path(id))
		}
	}
}

// sniffMedia recognises the screenshots and screen recordings phones and browsers produce.
// Anything else (including SVG and HTML) is refused, so stored files can never run as a page.
func sniffMedia(head []byte) string {
	if len(head) >= 12 && string(head[4:8]) == "ftyp" {
		switch brand := string(head[8:12]); {
		case brand == "qt  ":
			return "video/quicktime"
		case brand == "heic" || brand == "heix" || brand == "mif1" || brand == "msf1" || brand == "hevc":
			return "image/heic"
		case brand == "avif" || brand == "avis":
			return "image/avif"
		case brand == "isom" || brand == "iso2" || brand == "iso5" || brand == "iso6" || brand == "mp41" || brand == "mp42" ||
			brand == "avc1" || brand == "M4V " || brand == "dash" || strings.HasPrefix(brand, "3gp"):
			return "video/mp4"
		}
		return ""
	}
	switch mime := http.DetectContentType(head); mime {
	case "image/png", "image/jpeg", "image/gif", "image/webp", "video/webm":
		return mime
	}
	return ""
}

var unsafeNameChars = regexp.MustCompile(`[\x00-\x1f\x7f/\\"<>:|?*]+`)

func cleanFileName(name string) string {
	name = filepath.Base(strings.ReplaceAll(name, "\\", "/"))
	name = strings.TrimSpace(unsafeNameChars.ReplaceAllString(name, "_"))
	if name == "" || name == "." {
		return "file"
	}
	for utf8.RuneCountInString(name) > 120 {
		_, size := utf8.DecodeLastRuneInString(name)
		name = name[:len(name)-size]
	}
	return name
}

func randomID() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func validID(id string) bool {
	if len(id) != 32 {
		return false
	}
	_, err := hex.DecodeString(id)
	return err == nil
}
