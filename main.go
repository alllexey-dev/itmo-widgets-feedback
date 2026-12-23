// Command feedback collects bug reports and ideas from ITMO.Widgets users (widgets.alllexey.dev/ideas/) and lets
// them vote on the ideas the developer has published. It is a service of the site: the proxy strips /ideas and
// says who moderates; see admin.go for what the server trusts.
package main

import (
	"context"
	"embed"
	"errors"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"
)

//go:embed all:web/dist
var webDist embed.FS

type config struct {
	listen  string
	dataDir string
	// secret keys the hashes of client addresses.
	secret string
	// siteSecret is what the site's proxy adds to every request (X-IW-Secret); empty is for local development
	// only: anyone gets in and moderation is disabled.
	siteSecret string
	// insecureCookies drops the Secure flag for local development over plain HTTP.
	insecureCookies bool
}

func loadConfig() config {
	cfg := config{
		listen:          envOr("FEEDBACK_LISTEN", ":8080"),
		dataDir:         envOr("FEEDBACK_DATA_DIR", "/data"),
		secret:          os.Getenv("FEEDBACK_SECRET"),
		siteSecret:      os.Getenv("FEEDBACK_SITE_SECRET"),
		insecureCookies: os.Getenv("FEEDBACK_INSECURE_COOKIES") == "1",
	}
	if len(cfg.secret) < 32 {
		log.Fatal("FEEDBACK_SECRET must be set (at least 32 characters)")
	}
	if cfg.siteSecret != "" && len(cfg.siteSecret) < 32 {
		log.Fatal("FEEDBACK_SITE_SECRET must be at least 32 characters")
	}
	if cfg.siteSecret == "" {
		log.Print("FEEDBACK_SITE_SECRET is not set: moderation is disabled")
	}
	return cfg
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

// healthcheck is the container healthcheck: the image has no shell or curl.
func healthcheck() int {
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get("http://127.0.0.1" + envOr("FEEDBACK_LISTEN", ":8080") + "/healthz")
	if err != nil {
		return 1
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}

func main() {
	if len(os.Args) > 1 && os.Args[1] == "healthcheck" {
		os.Exit(healthcheck())
	}
	cfg := loadConfig()
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	db, err := openStore(filepath.Join(cfg.dataDir, "feedback.db"))
	if err != nil {
		log.Fatalf("database: %v", err)
	}
	defer db.close()
	files, err := newUploads(filepath.Join(cfg.dataDir, "uploads"))
	if err != nil {
		log.Fatalf("uploads: %v", err)
	}
	static, err := fs.Sub(webDist, "web/dist")
	if err != nil {
		log.Fatal(err)
	}
	api := &server{
		cfg:     cfg,
		store:   db,
		files:   files,
		submits: newRateLimiter(5, 10*time.Minute),
		votes:   newRateLimiter(60, time.Minute),
	}
	go func() {
		tick := time.NewTicker(10 * time.Minute)
		defer tick.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-tick.C:
				api.submits.prune()
				api.votes.prune()
			}
		}
	}()

	srv := &http.Server{
		Addr:              cfg.listen,
		Handler:           api.routes(static),
		ReadHeaderTimeout: 10 * time.Second,
		// Uploads of large screen recordings over mobile networks take a while.
		ReadTimeout:  15 * time.Minute,
		WriteTimeout: 15 * time.Minute,
		IdleTimeout:  2 * time.Minute,
	}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	log.Printf("listening on %s", cfg.listen)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
