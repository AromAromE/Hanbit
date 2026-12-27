# Hanbit Backend Learning Roadmap — Go + Gin

This is my backend learning plan for Hanbit. The starting point is a complete, tested static Korean reading app. The goal is to grow it into a **multi-user adaptive reading platform** while practising backend engineering with the stack I already use: **Go, Gin, and PostgreSQL**.

The point of Hanbit is not another infrastructure service. It is a product backend where the hard parts are data modelling, authentication, transactions, progress consistency, and adaptive practice.

## Baseline already in the repository

- [x] Complete beginner curriculum: 4 units, 12 lessons, 9 graded readings, 70 words, 169 questions
- [x] Working static frontend with practice sessions, matching game, wordbook, flashcards, and progress views
- [x] Browser-only persistence in `localStorage`
- [x] Playwright end-to-end tests, UX regressions, axe-core accessibility audit, and link crawl
- [x] QA and Antigravity run records in [`QA-REPORT.md`](QA-REPORT.md) and [`evidence/`](evidence/)

## Why Go + Gin for this project

- Go, Gin, PostgreSQL, Docker, and Nginx are already part of my backend toolkit, so I can spend my learning time on backend design rather than a new language.
- PVE-Pulse already shows a single-admin telemetry service with caching and graceful upstream failure. Hanbit is the next step: a **multi-user application backend** with domain state and real write traffic.
- FoodHub already shows microservices, RabbitMQ, Redis, and observability. Hanbit should go deeper on SQL, transactions, idempotency, and auth instead of repeating those pieces.
- The frontend is existing JavaScript; it does not need to be rewritten for a Go backend. It will call a versioned JSON API and serve the API through the same origin in production.

## Target stack

| Area | Choice |
|---|---|
| Language | Go (local toolchain: Go 1.27.4) |
| HTTP framework | Gin — `github.com/gin-gonic/gin` |
| Database | PostgreSQL — Docker Compose locally; managed Postgres in production |
| Queries | `pgx/v5` + `sqlc` (SQL-first, typed Go code) |
| Migrations | Goose — `github.com/pressly/goose/v3` |
| Validation | Gin binding + `go-playground/validator`; business rules in a service layer |
| Auth | Email/password, Argon2id hashing, opaque server-side sessions; only a hash of each session token is stored; cookie is `HttpOnly`, `Secure`, `SameSite=Lax` with CSRF protection on state-changing requests |
| Testing | Standard `testing`, `net/http/httptest`, and `testcontainers-go` integration tests against real Postgres |
| Logging | Standard `log/slog` JSON logs with request IDs |
| Config | Environment variables validated at startup; `.env.example` committed, real secrets never committed |
| API docs | OpenAPI 3 specification + Swagger UI |
| Deployment | Docker image + managed Postgres behind Nginx/Caddy as a same-origin reverse proxy |
| Frontend | Existing Hanbit UI; add login and an API client, keep guest mode until sign-in |

## Planned repository layout

```text
backend/
  cmd/api/main.go            # Gin server, graceful shutdown
  cmd/seed/main.go           # idempotent curriculum importer
  internal/config/           # env loading and validation
  internal/httpapi/          # routes, handlers, middleware, error responses
  internal/auth/             # password hashing, sessions, cookies
  internal/content/          # curriculum and reading queries
  internal/practice/         # sessions, answer submission, adaptive selection
  internal/store/            # sqlc-generated code and repository helpers
  db/migrations/             # Goose SQL migrations
  db/queries/                # sqlc query files
  db/seed/                   # exported content JSON
  docs/openapi.yaml          # API contract
  Dockerfile
scripts/
  export-content.mjs         # export data.js to seed JSON for the Go importer
docker-compose.yml           # Postgres (+ API when containerised)
.env.example
```

This layout is a target, not a claim that the backend already exists. It is created during Milestone 1.

## Go + Gin readiness checklist

- [x] Backend direction selected: Go + Gin + PostgreSQL
- [x] Local Go toolchain confirmed (`go1.27.4`)
- [ ] Create `backend/go.mod` with module `github.com/AromAromE/Hanbit/backend`
- [ ] Add Gin, pgx, Goose, validator, and Argon2 dependencies
- [ ] Install `sqlc` and `goose` command-line tools
- [ ] Add `docker-compose.yml` with a Postgres service and healthcheck
- [ ] Add `.env.example`
- [ ] Serve `GET /healthz` from a Gin server on `:8080`
- [ ] Make `go test ./...` and `go vet ./...` pass

First commands for Milestone 1 (run from the repository root):

```bash
mkdir backend
cd backend
go mod init github.com/AromAromE/Hanbit/backend
go get github.com/gin-gonic/gin github.com/jackc/pgx/v5 github.com/pressly/goose/v3 github.com/go-playground/validator/v10 golang.org/x/crypto/argon2 github.com/testcontainers/testcontainers-go
go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest
go install github.com/pressly/goose/v3/cmd/goose@latest
```

## Non-goals for the first backend version

- No new lesson content or game modes
- No native mobile app
- No microservices, Kubernetes, or premature Redis caching
- No RabbitMQ or Prometheus/Grafana wiring in the first version — those are already demonstrated in other projects and would distract from the core data-integrity work
- No AI features unless there is a real evaluated use case
- No rewrite of the frontend; keep the product usable during the transition

## Draft domain model

- `users`, `sessions`
- `units`, `lessons`, `readings`, `vocabulary_items`, `questions`
- `practice_sessions`, `practice_session_questions`, `attempts`
- `lesson_progress`, `reading_progress`, `word_progress`
- `question_mastery` — attempts, correct count, last answer, next review time, mastery level
- `daily_activity` or a query-derived view of attempts and completions
- `idempotency_keys` if answer submissions need replay protection beyond the per-question uniqueness constraint

Important constraints to enforce in the database:

- A session belongs to one user and can only be answered once per question: unique `(session_id, question_id)`.
- An answer is checked on the server; the browser never receives answer keys before submission.
- `(user_id, lesson_id)`, `(user_id, question_id)`, and similar pairs are unique where appropriate.
- Submitting the same answer twice must not double-count progress.
- Deleting a user or session must not leave orphaned attempts or progress rows.

## API sketch

All routes are under `/api/v1` except `/healthz`.

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/healthz` | Liveness check (public) |
| `POST` | `/api/v1/auth/register` | Create account |
| `POST` | `/api/v1/auth/login` | Start a session |
| `POST` | `/api/v1/auth/logout` | End the session |
| `GET` | `/api/v1/me` | Current learner |
| `GET` | `/api/v1/content/curriculum` | Units, lessons, readings, and questions without answer keys |
| `POST` | `/api/v1/practice/sessions` | Create an adaptive 8-question session |
| `GET` | `/api/v1/practice/sessions/:id` | Resume a session |
| `POST` | `/api/v1/practice/sessions/:id/answers` | Submit one answer and update mastery |
| `POST` | `/api/v1/practice/sessions/:id/finish` | Close the session |
| `GET` | `/api/v1/progress/summary` | Completions, accuracy, streak, skill mastery, due reviews |
| `GET` | `/api/v1/wordbook` | Vocabulary with per-user learning state |
| `POST` | `/api/v1/progress/import` | Optional merge of guest progress after signup |

## Milestones

### Milestone 1 — Go/Gin foundation

- [ ] Create `backend/` and initialise the Go module `github.com/AromAromE/Hanbit/backend`
- [ ] Serve `GET /healthz` from a Gin router in `cmd/api/main.go`; add graceful shutdown and env-based config
- [ ] Add Docker Compose for PostgreSQL with a healthcheck and a committed `.env.example`
- [ ] Write the first Goose migrations: users, sessions, content, and practice tables
- [ ] Add `sqlc.yaml` and generate initial typed queries with `sqlc generate`
- [ ] Export `data.js` to JSON with `scripts/export-content.mjs`
- [ ] Build `cmd/seed` to import the exported curriculum transactionally and idempotently
- [ ] Add `go test ./...` smoke tests for the health route and importer
- **Proof:** `docker compose up -d postgres`, run the migrations and seed, start the Gin API, then `curl http://localhost:8080/healthz` and `go test ./...` both succeed.

### Milestone 2 — Accounts and sessions

- [ ] Register, login, logout, and `GET /api/v1/me`
- [ ] Argon2id password hashing with per-password salts
- [ ] Session table, expiry, cleanup, and revocation; store only token hashes
- [ ] Cookie settings (`HttpOnly`, `Secure`, `SameSite=Lax`) plus CSRF protection for state-changing requests
- [ ] Validation, consistent JSON error responses, and login rate limiting
- [ ] Integration tests for happy paths and failure cases using a real Postgres database
- **Proof:** a test account can log in, reload, and log out; the API rejects invalid, expired, or revoked sessions.

### Milestone 3 — Practice and progress

- [ ] Create practice sessions and return questions without leaking answer keys
- [ ] Submit answers inside `pgx.Tx`; reject duplicates, foreign-session questions, and finished sessions
- [ ] Add a database uniqueness constraint on `(session_id, question_id)` and an idempotent retry path
- [ ] Update attempts, accuracy, mistakes, completions, word state, and daily activity in the same transaction
- [ ] Add the progress summary endpoint
- [ ] Test concurrent duplicate submissions with goroutines and verify exactly one attempt is stored
- **Proof:** concurrent duplicate submissions produce exactly one attempt; progress totals are correct after retries and failures.

### Milestone 4 — Adaptive practice

- [ ] Mastery and spacing rules for questions and words (start with a small documented rule set)
- [ ] Due-review queue using `next_review_at`
- [ ] Weighted selection: due reviews, weak skills, unseen questions, recent mistakes
- [ ] Deterministic tests for selection rules with seeded learner histories
- [ ] Read `EXPLAIN (ANALYZE, BUFFERS)` for progress and review-selection queries; add the indexes they justify
- **Proof:** seeded learner histories produce the expected next questions and review dates.

### Milestone 5 — Product integration and release

- [ ] Add the frontend login/signup flow and an API client
- [ ] Replace browser-only progress with server progress for signed-in users
- [ ] Keep guest mode, then merge guest progress after signup through `/api/v1/progress/import`
- [ ] Serve the frontend and proxy `/api` through the same origin with Nginx or Caddy
- [ ] Add structured `slog` logs with request IDs, `/healthz`, and CI checks (`go vet`, `go test`, migrations)
- [ ] Deploy the API, Postgres, and frontend; publish a demo URL
- [ ] Run a small usability test with real beginners and record the results honestly
- **Proof:** a new learner can register, practise, reload on another device, and see the same progress.

### Stretch (only after the core loop works)

- [ ] Redis-backed rate limiting where measured load calls for it
- [ ] Prometheus `/metrics` and a small Grafana dashboard after the core API is stable
- [ ] Background worker for review reminders
- [ ] k6 load test with a written summary
- [ ] OpenTelemetry traces

## Definition of done

- A public, working demo URL
- API contract and Swagger UI page
- Schema diagram and Goose migrations
- `go vet ./...` and `go test ./...` passing in CI, including Postgres integration tests
- Secrets kept in environment variables; no credentials in git
- A short architecture note explaining the important trade-offs
- A measured improvement in learning or reliability, described honestly in the README

## Learning log

Add one short entry after each milestone: what I built, what broke, what I learned, and what I would do differently.

- _No backend milestones completed yet._
