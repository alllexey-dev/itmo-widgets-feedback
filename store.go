package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

var errNotFound = errors.New("not found")

// Each entry moves the schema one version up; applied entries never change.
var migrations = []string{
	`CREATE TABLE submissions (
		id          INTEGER PRIMARY KEY,
		kind        TEXT NOT NULL CHECK (kind IN ('bug', 'idea', 'other')),
		title       TEXT NOT NULL,
		body        TEXT NOT NULL,
		platform    TEXT NOT NULL DEFAULT '',
		app_version TEXT NOT NULL DEFAULT '',
		device      TEXT NOT NULL DEFAULT '',
		contact     TEXT NOT NULL DEFAULT '',
		status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'done', 'rejected')),
		note        TEXT NOT NULL DEFAULT '',
		client      TEXT NOT NULL DEFAULT '',
		created_at  INTEGER NOT NULL,
		updated_at  INTEGER NOT NULL
	);
	CREATE INDEX submissions_status ON submissions (status, created_at);
	CREATE TABLE attachments (
		id            TEXT PRIMARY KEY,
		submission_id INTEGER NOT NULL REFERENCES submissions (id) ON DELETE CASCADE,
		name          TEXT NOT NULL,
		mime          TEXT NOT NULL,
		size          INTEGER NOT NULL,
		created_at    INTEGER NOT NULL
	);
	CREATE INDEX attachments_submission ON attachments (submission_id);
	CREATE TABLE ideas (
		id            INTEGER PRIMARY KEY,
		submission_id INTEGER REFERENCES submissions (id) ON DELETE SET NULL,
		title         TEXT NOT NULL,
		body          TEXT NOT NULL DEFAULT '',
		status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'planned', 'in_progress', 'done')),
		hidden        INTEGER NOT NULL DEFAULT 0,
		created_at    INTEGER NOT NULL,
		updated_at    INTEGER NOT NULL
	);
	CREATE TABLE votes (
		idea_id    INTEGER NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
		voter      TEXT NOT NULL,
		client     TEXT NOT NULL,
		value      INTEGER NOT NULL CHECK (value IN (-1, 1)),
		created_at INTEGER NOT NULL,
		PRIMARY KEY (idea_id, voter)
	);
	CREATE INDEX votes_client ON votes (idea_id, client);`,
}

type store struct {
	db  *sql.DB
	now func() time.Time
}

func openStore(path string) (*store, error) {
	dsn := "file:" + path + "?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=synchronous(NORMAL)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// One connection: writes are rare and SQLite serializes them anyway; this avoids SQLITE_BUSY.
	db.SetMaxOpenConns(1)
	s := &store{db: db, now: time.Now}
	if err := s.migrate(context.Background()); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

func (s *store) close() error { return s.db.Close() }

func (s *store) migrate(ctx context.Context) error {
	var version int
	if err := s.db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version > len(migrations) {
		return fmt.Errorf("database schema %d is newer than this binary (%d)", version, len(migrations))
	}
	for i := version; i < len(migrations); i++ {
		tx, err := s.db.BeginTx(ctx, nil)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, migrations[i]); err != nil {
			tx.Rollback()
			return fmt.Errorf("migration %d: %w", i+1, err)
		}
		if _, err := tx.ExecContext(ctx, fmt.Sprintf("PRAGMA user_version = %d", i+1)); err != nil {
			tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

type attachment struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Mime string `json:"mime"`
	Size int64  `json:"size"`
}

type submission struct {
	ID          int64        `json:"id"`
	Kind        string       `json:"kind"`
	Title       string       `json:"title"`
	Body        string       `json:"body"`
	Platform    string       `json:"platform"`
	AppVersion  string       `json:"appVersion"`
	Device      string       `json:"device"`
	Contact     string       `json:"contact"`
	Status      string       `json:"status"`
	Note        string       `json:"note"`
	CreatedAt   time.Time    `json:"createdAt"`
	UpdatedAt   time.Time    `json:"updatedAt"`
	Attachments []attachment `json:"attachments"`
	// IdeaID is the public idea published from this submission, if any.
	IdeaID *int64 `json:"ideaId"`
}

func (s *store) createSubmission(ctx context.Context, sub submission, client string) (int64, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	now := s.now().Unix()
	res, err := tx.ExecContext(ctx, `INSERT INTO submissions
		(kind, title, body, platform, app_version, device, contact, client, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		sub.Kind, sub.Title, sub.Body, sub.Platform, sub.AppVersion, sub.Device, sub.Contact, client, now, now)
	if err != nil {
		return 0, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	for _, a := range sub.Attachments {
		if _, err := tx.ExecContext(ctx, `INSERT INTO attachments (id, submission_id, name, mime, size, created_at)
			VALUES (?, ?, ?, ?, ?, ?)`, a.ID, id, a.Name, a.Mime, a.Size, now); err != nil {
			return 0, err
		}
	}
	return id, tx.Commit()
}

type submissionFilter struct {
	Status string
	Kind   string
}

const submissionColumns = `s.id, s.kind, s.title, s.body, s.platform, s.app_version, s.device, s.contact, s.status, s.note,
	s.created_at, s.updated_at, (SELECT i.id FROM ideas i WHERE i.submission_id = s.id ORDER BY i.id LIMIT 1)`

func scanSubmission(row interface{ Scan(...any) error }) (submission, error) {
	var sub submission
	var created, updated int64
	var idea sql.NullInt64
	err := row.Scan(&sub.ID, &sub.Kind, &sub.Title, &sub.Body, &sub.Platform, &sub.AppVersion, &sub.Device, &sub.Contact,
		&sub.Status, &sub.Note, &created, &updated, &idea)
	if err != nil {
		return sub, err
	}
	sub.CreatedAt, sub.UpdatedAt = time.Unix(created, 0).UTC(), time.Unix(updated, 0).UTC()
	if idea.Valid {
		sub.IdeaID = &idea.Int64
	}
	sub.Attachments = []attachment{}
	return sub, nil
}

func (s *store) listSubmissions(ctx context.Context, f submissionFilter) ([]submission, error) {
	var where []string
	var args []any
	if f.Status != "" {
		where, args = append(where, "s.status = ?"), append(args, f.Status)
	}
	if f.Kind != "" {
		where, args = append(where, "s.kind = ?"), append(args, f.Kind)
	}
	query := "SELECT " + submissionColumns + " FROM submissions s"
	if len(where) > 0 {
		query += " WHERE " + strings.Join(where, " AND ")
	}
	query += " ORDER BY s.created_at DESC, s.id DESC LIMIT 500"
	rows, err := s.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []submission{}
	byID := map[int64]int{}
	for rows.Next() {
		sub, err := scanSubmission(rows)
		if err != nil {
			return nil, err
		}
		byID[sub.ID] = len(items)
		items = append(items, sub)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows.Close()
	if len(items) == 0 {
		return items, nil
	}
	files, err := s.db.QueryContext(ctx, `SELECT submission_id, id, name, mime, size FROM attachments ORDER BY created_at, rowid`)
	if err != nil {
		return nil, err
	}
	defer files.Close()
	for files.Next() {
		var owner int64
		var a attachment
		if err := files.Scan(&owner, &a.ID, &a.Name, &a.Mime, &a.Size); err != nil {
			return nil, err
		}
		if i, ok := byID[owner]; ok {
			items[i].Attachments = append(items[i].Attachments, a)
		}
	}
	return items, files.Err()
}

func (s *store) submission(ctx context.Context, id int64) (submission, error) {
	sub, err := scanSubmission(s.db.QueryRowContext(ctx, "SELECT "+submissionColumns+" FROM submissions s WHERE s.id = ?", id))
	if errors.Is(err, sql.ErrNoRows) {
		return sub, errNotFound
	}
	if err != nil {
		return sub, err
	}
	rows, err := s.db.QueryContext(ctx, `SELECT id, name, mime, size FROM attachments WHERE submission_id = ? ORDER BY created_at, rowid`, id)
	if err != nil {
		return sub, err
	}
	defer rows.Close()
	for rows.Next() {
		var a attachment
		if err := rows.Scan(&a.ID, &a.Name, &a.Mime, &a.Size); err != nil {
			return sub, err
		}
		sub.Attachments = append(sub.Attachments, a)
	}
	return sub, rows.Err()
}

// submissionCounts returns the number of submissions per status.
func (s *store) submissionCounts(ctx context.Context) (map[string]int, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT status, COUNT(*) FROM submissions GROUP BY status")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	counts := map[string]int{}
	for rows.Next() {
		var status string
		var n int
		if err := rows.Scan(&status, &n); err != nil {
			return nil, err
		}
		counts[status] = n
	}
	return counts, rows.Err()
}

type submissionUpdate struct {
	Status *string `json:"status"`
	Note   *string `json:"note"`
}

func (s *store) updateSubmission(ctx context.Context, id int64, u submissionUpdate) error {
	res, err := s.db.ExecContext(ctx, `UPDATE submissions SET
		status = COALESCE(?, status), note = COALESCE(?, note), updated_at = ? WHERE id = ?`,
		u.Status, u.Note, s.now().Unix(), id)
	return requireRow(res, err)
}

// deleteSubmission removes the submission and returns its attachment ids so the files can be deleted too.
func (s *store) deleteSubmission(ctx context.Context, id int64) ([]string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	rows, err := tx.QueryContext(ctx, "SELECT id FROM attachments WHERE submission_id = ?", id)
	if err != nil {
		return nil, err
	}
	var files []string
	for rows.Next() {
		var file string
		if err := rows.Scan(&file); err != nil {
			rows.Close()
			return nil, err
		}
		files = append(files, file)
	}
	rows.Close()
	if err := requireRow(tx.ExecContext(ctx, "DELETE FROM submissions WHERE id = ?", id)); err != nil {
		return nil, err
	}
	return files, tx.Commit()
}

func (s *store) attachment(ctx context.Context, id string) (attachment, error) {
	var a attachment
	err := s.db.QueryRowContext(ctx, "SELECT id, name, mime, size FROM attachments WHERE id = ?", id).Scan(&a.ID, &a.Name, &a.Mime, &a.Size)
	if errors.Is(err, sql.ErrNoRows) {
		return a, errNotFound
	}
	return a, err
}

type idea struct {
	ID           int64     `json:"id"`
	Title        string    `json:"title"`
	Body         string    `json:"body"`
	Status       string    `json:"status"`
	Ups          int       `json:"ups"`
	Downs        int       `json:"downs"`
	MyVote       int       `json:"myVote"`
	CreatedAt    time.Time `json:"createdAt"`
	Hidden       bool      `json:"hidden,omitempty"`
	SubmissionID *int64    `json:"submissionId,omitempty"`
}

const ideaColumns = `i.id, i.title, i.body, i.status, i.hidden, i.submission_id, i.created_at,
	COALESCE(SUM(v.value = 1), 0), COALESCE(SUM(v.value = -1), 0), COALESCE(MAX(CASE WHEN v.voter = ? THEN v.value END), 0)`

func scanIdea(row interface{ Scan(...any) error }) (idea, error) {
	var it idea
	var created int64
	var submissionID sql.NullInt64
	if err := row.Scan(&it.ID, &it.Title, &it.Body, &it.Status, &it.Hidden, &submissionID, &created, &it.Ups, &it.Downs, &it.MyVote); err != nil {
		return it, err
	}
	it.CreatedAt = time.Unix(created, 0).UTC()
	if submissionID.Valid {
		it.SubmissionID = &submissionID.Int64
	}
	return it, nil
}

// ideas lists ideas, the most liked first (dislikes never move an idea); myVote is the given voter's vote.
func (s *store) ideas(ctx context.Context, voter string, withHidden bool) ([]idea, error) {
	query := "SELECT " + ideaColumns + " FROM ideas i LEFT JOIN votes v ON v.idea_id = i.id"
	if !withHidden {
		query += " WHERE i.hidden = 0"
	}
	query += " GROUP BY i.id ORDER BY COALESCE(SUM(v.value = 1), 0) DESC, i.created_at DESC, i.id DESC"
	rows, err := s.db.QueryContext(ctx, query, voter)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []idea{}
	for rows.Next() {
		it, err := scanIdea(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	return items, rows.Err()
}

func (s *store) idea(ctx context.Context, id int64, voter string) (idea, error) {
	it, err := scanIdea(s.db.QueryRowContext(ctx,
		"SELECT "+ideaColumns+" FROM ideas i LEFT JOIN votes v ON v.idea_id = i.id WHERE i.id = ? GROUP BY i.id", voter, id))
	if errors.Is(err, sql.ErrNoRows) {
		return it, errNotFound
	}
	return it, err
}

type ideaInput struct {
	Title        string `json:"title"`
	Body         string `json:"body"`
	Status       string `json:"status"`
	Hidden       bool   `json:"hidden"`
	SubmissionID *int64 `json:"submissionId"`
}

func (s *store) createIdea(ctx context.Context, in ideaInput) (int64, error) {
	now := s.now().Unix()
	res, err := s.db.ExecContext(ctx, `INSERT INTO ideas (submission_id, title, body, status, hidden, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)`, in.SubmissionID, in.Title, in.Body, in.Status, in.Hidden, now, now)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

type ideaUpdate struct {
	Title  *string `json:"title"`
	Body   *string `json:"body"`
	Status *string `json:"status"`
	Hidden *bool   `json:"hidden"`
}

func (s *store) updateIdea(ctx context.Context, id int64, u ideaUpdate) error {
	res, err := s.db.ExecContext(ctx, `UPDATE ideas SET
		title = COALESCE(?, title), body = COALESCE(?, body), status = COALESCE(?, status), hidden = COALESCE(?, hidden),
		updated_at = ? WHERE id = ?`, u.Title, u.Body, u.Status, u.Hidden, s.now().Unix(), id)
	return requireRow(res, err)
}

func (s *store) deleteIdea(ctx context.Context, id int64) error {
	return requireRow(s.db.ExecContext(ctx, "DELETE FROM ideas WHERE id = ?", id))
}

var errVoteLimit = errors.New("too many votes from this network")

// vote sets the voter's vote on a visible idea: 1, -1, or 0 to take it back. One network (client) may hold at
// most clientCap votes per idea, which keeps a single address from stuffing the ballot while leaving room
// for shared NATs such as dormitories.
func (s *store) vote(ctx context.Context, ideaID int64, voter, client string, value, clientCap int) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var exists int
	if err := tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM ideas WHERE id = ? AND hidden = 0", ideaID).Scan(&exists); err != nil {
		return err
	}
	if exists == 0 {
		return errNotFound
	}
	if value == 0 {
		if _, err := tx.ExecContext(ctx, "DELETE FROM votes WHERE idea_id = ? AND voter = ?", ideaID, voter); err != nil {
			return err
		}
		return tx.Commit()
	}
	var others int
	if err := tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM votes WHERE idea_id = ? AND client = ? AND voter <> ?",
		ideaID, client, voter).Scan(&others); err != nil {
		return err
	}
	if others >= clientCap {
		return errVoteLimit
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO votes (idea_id, voter, client, value, created_at) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (idea_id, voter) DO UPDATE SET value = excluded.value, client = excluded.client, created_at = excluded.created_at`,
		ideaID, voter, client, value, s.now().Unix()); err != nil {
		return err
	}
	return tx.Commit()
}

func requireRow(res sql.Result, err error) error {
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return errNotFound
	}
	return nil
}
