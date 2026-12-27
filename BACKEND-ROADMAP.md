# Hanbit Backend Learning Roadmap

This is my backend learning plan for Hanbit. The starting point is a complete, tested static Korean reading app. The goal is to grow it into a **multi-user adaptive reading platform** while learning the backend skills that matter in a real engineering role.

## Baseline already in the repository

- [x] Complete beginner curriculum: 4 units, 12 lessons, 9 graded readings, 70 words, 169 questions
- [x] Working static frontend with practice sessions, matching game, wordbook, flashcards, and progress views
- [x] Browser-only persistence in `localStorage`
- [x] Playwright end-to-end tests, UX regressions, axe-core accessibility audit, and link crawl
- [x] QA and Antigravity run records in [`QA-REPORT.md`](QA-REPORT.md) and [`evidence/`](evidence/)

## What I am going to learn

- HTTP and API design; validation; useful error responses
- Relational data modelling with PostgreSQL: keys, constraints, indexes, joins, transactions
- Authentication and session security
- Server-side scoring and safe concurrent answer submission
- Mastery-based adaptive practice and spaced repetition
- Integration testing against a real database
- Migrations, CI, structured logging, rate limiting, deployment, and operations
- Writing ideas down clearly through ADRs and a short learning log

## Target stack

| Layer | Choice |
|---|---|
| Language | TypeScript on Node.js |
| HTTP | Fastify |
| Database | PostgreSQL (Docker Compose locally) |
| Data access | Drizzle ORM + SQL migrations |
| Validation | Zod |
| Auth | Email/password, Argon2id hashing, opaque server-side sessions in secure `HttpOnly` cookies |
| Testing | Vitest, Fastify `inject`, integration tests against real Postgres |
| API docs | OpenAPI |
| Deploy | Railway, Fly.io, or Render with managed Postgres |
| Frontend | Existing Hanbit UI, switched from `localStorage` to the API for signed-in users |

## Non-goals for the first backend version

- No new lesson content or game modes
- No native mobile app
- No microservices, Kubernetes, or premature Redis caching
- No AI features unless there is a real evaluated use case
- No rewrite of the frontend; keep the product usable during the transition

## Draft domain model

- `users`, `sessions`
- `units`, `lessons`, `readings`, `vocabulary_items`, `questions`
- `practice_sessions`, `practice_session_questions`, `attempts`
- `lesson_progress`, `reading_progress`, `word_progress`
- `question_mastery` — attempts, correct count, last answer, next review time, mastery level
- `daily_activity` or a query-derived view of attempts and completions

Important constraints to enforce in the database:

- A session belongs to one user and can only be answered once per question.
- An answer option is checked on the server; the browser is never trusted.
- `(user_id, lesson_id)`, `(user_id, question_id)`, and similar pairs are unique where appropriate.
- Submitting the same answer twice must not double-count progress.

## API sketch

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/auth/register` | Create account |
| `POST` | `/auth/login` | Start a session |
| `POST` | `/auth/logout` | End the session |
| `GET` | `/me` | Current learner |
| `GET` | `/content/curriculum` | Units, lessons, readings, and questions |
| `POST` | `/practice/sessions` | Create an adaptive 8-question session |
| `GET` | `/practice/sessions/:id` | Resume a session |
| `POST` | `/practice/sessions/:id/answers` | Submit one answer and update mastery |
| `POST` | `/practice/sessions/:id/finish` | Close the session |
| `GET` | `/progress/summary` | Completions, accuracy, streak, skill mastery, due reviews |
| `GET` | `/wordbook` | Vocabulary with per-user learning state |
| `POST` | `/progress/import` | Optional merge of guest progress after signup |

## Milestones

### Milestone 1 — Foundation

- [ ] Create the backend folder and TypeScript/Fastify app
- [ ] Add Docker Compose for PostgreSQL and a `.env.example`
- [ ] Write the first migrations: users, content, sessions
- [ ] Import existing Hanbit content from `data.js` into Postgres
- [ ] Add `/health` and a seed command
- [ ] Add the first API tests
- **Proof:** `docker compose up -d`, migrate, seed, test, and fetch the curriculum from the API.

### Milestone 2 — Accounts and sessions

- [ ] Register, login, logout, and `GET /me`
- [ ] Password hashing and secure cookie settings
- [ ] Session table, expiry, and revocation
- [ ] Validation, error format, and auth rate limiting
- [ ] Integration tests for happy paths and failures
- **Proof:** a test account can log in, reload, and log out; API rejects invalid or expired sessions.

### Milestone 3 — Practice and progress

- [ ] Create practice sessions and return questions without leaking answers
- [ ] Submit answers transactionally; reject duplicates and foreign-session questions
- [ ] Update attempts, accuracy, mistakes, completions, word state, and daily activity
- [ ] Progress summary endpoint
- [ ] Idempotency key for answer submission
- **Proof:** concurrent duplicate submissions produce exactly one attempt; progress totals are correct.

### Milestone 4 — Adaptive practice

- [ ] Mastery and spacing rules for questions and words
- [ ] Due-review queue
- [ ] Weighted selection: due reviews, weak skills, unseen questions, recent mistakes
- [ ] Deterministic tests for the selection rules
- [ ] Read the query plans for progress and review-selection queries; add necessary indexes
- **Proof:** seeded learner histories produce the expected next questions and review dates.

### Milestone 5 — Product integration and release

- [ ] Frontend login/signup flow and API client
- [ ] Replace browser-only progress with server progress for signed-in users
- [ ] Keep a guest mode, or merge guest progress after signup
- [ ] OpenAPI documentation, structured logs, health checks, and CI migrations
- [ ] Deploy the API, database, and frontend; publish a demo URL
- [ ] Run a small usability test with real beginners and record the results
- **Proof:** a new learner can register, practise, reload on another device, and see the same progress.

### Stretch (only after the core loop works)

- [ ] Redis-backed rate limiting where the measured load calls for it
- [ ] Background job for review reminders
- [ ] OpenTelemetry traces
- [ ] k6 load test with a written summary

## Definition of done

- A public, working demo URL
- API contract and OpenAPI page
- Schema diagram and migrations
- Automated unit and integration tests in CI
- Secrets kept in environment variables; no credentials in git
- A short architecture note explaining the important trade-offs
- A measured improvement in learning or reliability, described honestly in the README

## Learning log

Add one short entry after each milestone: what I built, what broke, what I learned, and what I would do differently.

- _No backend milestones completed yet._
