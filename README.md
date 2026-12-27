# Hanbit (한빛) — Korean Reading Practice & My Backend Learning Project

**Hanbit (한빛)** — meaning *"a gleam of light"* — is a calm, self-contained editorial Korean study journal designed to take an absolute beginner from zero knowledge of Hangeul to reading short Korean passages with confidence.

## Why this repository exists

**This is my backend learning repository.** I am starting from a working Korean reading product and using it as the base for learning backend engineering in public — API design, PostgreSQL data modelling, authentication, transactional answer handling, adaptive practice, testing, and deployment.

The long-term goal is to turn Hanbit from a browser-only app into a **multi-user adaptive reading platform**, with the backend as the core engineering challenge. The plan targets **Go + Gin + PostgreSQL** (with pgx, sqlc, and Goose); follow it in [`BACKEND-ROADMAP.md`](BACKEND-ROADMAP.md).

**Current status:** the complete frontend, curriculum, tests, and QA from the initial build are available. The Go + Gin backend is the next phase and is **not implemented yet** — progress is still stored in the browser only.

The current site is built with plain HTML, CSS, and ES-module JavaScript (no framework or build step), served by a lightweight Node static server.

### How the starting point was built

The initial static frontend and its test harness were generated with Google Antigravity CLI (`agy`) from the brief in [`BRIEF.md`](BRIEF.md), then independently reviewed and corrected with AI-assisted QA. The findings and fixes are documented in [`QA-REPORT.md`](QA-REPORT.md). I am not presenting the initial frontend as hand-written work — the backend phase is where my own learning work begins, and I will document what I build, test, and learn at each milestone.

## Quick Start

### Requirements
- Node.js 18+ (verified on Node v22.14.0)
- Modern browser (Chrome/Edge/Firefox/Safari)

### Run locally
```bash
npm start
```
Then open `http://127.0.0.1:4173/#/today` in your browser.

Custom port options:
```bash
node server.mjs --port 5000
# or
PORT=5000 npm start
```

### Run automated browser & data tests
```bash
npm install   # installs playwright-core and axe-core if not already installed
npm test
```
`npm test` runs four checks in sequence:

- `npm run test:e2e` — curriculum data invariants, HTTP server MIME/path-traversal protection, and the original desktop/mobile Chrome end-to-end journey. It also saves the full-page screenshots in `screenshots/`.
- `npm run test:ux` — independent regression checks for the skip link, keyboard quiz focus, practice readiness guards, Practice Studio navigation, a full flashcard round, corrupted-storage recovery, unknown routes, and a complete mobile practice session.
- `npm run test:a11y` — an axe-core automated WCAG 2.1 A/AA audit across all main views (0 violations at the final check).
- `node tests/link-audit.mjs` — crawls all 28 lesson, reading, and tool routes and verifies every internal hash link resolves.

The browser checks use the installed Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) at desktop (`1440×1000`), mobile (`390×844`), and small mobile (`360×800`) viewports.

## Learning Path (4 Units · 12 Lessons)

1. **Unit 1 — First Shapes & Sounds (`첫 소리와 글자`)**
   - **Lesson 1:** Six Starter Vowels (`ㅏ ㅓ ㅗ ㅜ ㅡ ㅣ`) and silent placeholder `ㅇ`
   - **Lesson 2:** First Five Consonants (`ㄱ ㄴ ㅁ ㅅ ㅇ`) and first real words
   - **Lesson 3:** Building Syllable Blocks (side-by-side vs. stacked layouts)
2. **Unit 2 — Completing Hangeul (`한글 완성하기`)**
   - **Lesson 4:** Remaining Consonants (`ㄷ ㄹ ㅂ ㅈ`), Aspirated Partners (`ㅋ ㅌ ㅍ ㅊ`), and `ㅎ`
   - **Lesson 5:** Y-Vowels (`ㅑ ㅕ ㅛ ㅠ`), `ㅐ/ㅔ`, and Common Compound Vowels (`ㅘ ㅝ ㅢ`)
   - **Lesson 6:** `받침` (Batchim) — 7 representative final sounds & silent-`ㅇ` vs. final-`-ng` `ㅇ`
3. **Unit 3 — Everyday Words & Actions (`사람, 사물, 그리고 행동`)**
   - **Lesson 7:** People & Warm Greetings (`안녕하세요`, `감사합니다`, family & roles)
   - **Lesson 8:** Everyday Things, Food & Places (`책`, `우산`, `도서관`, `공원`)
   - **Lesson 9:** Action Words & Polite `-아요 / -어요`
4. **Unit 4 — Sentences & Your First Reading (`문장 만들기와 첫 읽기`)**
   - **Lesson 10:** Topic & Subject Markers — `은/는` and `이/가`
   - **Lesson 11:** Naming & Existing — `이에요/예요` and `있어요/없어요`
   - **Lesson 12:** Guided First Reading — *오늘 아침 (This Morning)*

## Graded Reading Room (9 Original Passages)

- **Level 1 · First words:** *카페에서 (At the Cafe)*, *제 가방 안에 (Inside My Bag)*, *우리 가족 (My Family)*
- **Level 2 · Short reads:** *도서관의 오후 (An Afternoon at the Library)*, *공원 산책 (A Walk in the Park)*, *저녁 시장에서 (At the Evening Market)*
- **Level 3 · Little stories:** *비 오는 날의 우산 (An Umbrella on a Rainy Day)*, *첫 한국어 편지 (A First Korean Letter)*, *새벽 빵집의 불빛 (The Light of the Dawn Bakery)*

Each passage offers sentence-by-sentence display, **Play all** and per-sentence audio (`ko-KR` Web Speech API at slow beginner pace, with graceful fallback messaging if a Korean voice is unavailable), clickable phrase glosses, key words to notice, 3–4 comprehension questions, and natural English / romanization toggles.

## Practice Studio, Wordbook & Progress

- **Practice Studio (`#/practice`):** 169-question pool with stable IDs across Hangeul, Words, Sentences, and Reading; adaptive 8-question Smart Mix; skill-specific drills with beginner-friendly readiness guidance; a **Review my mistakes** queue; and a **6-pair Korean ↔ English matching game**.
- **Wordbook (`#/wordbook`):** 70 core words encountered across lessons with live search, category/status filters, `"I know this"` tracking, and an interactive flashcard review mode.
- **Progress (`#/progress`):** Lessons, readings, questions answered, accuracy percentage, consecutive-day streak, 14-day activity chart, skill mastery bars, and an in-app confirmed **Reset all progress** option.

## Where Progress Is Stored

The current static build needs no account or database. All learner state is stored locally in the browser under the `localStorage` key below. Moving signed-in progress to the server is the first major backend milestone.

- **`hanbit.study.v1`** (schema version `1`) — stores `completedLessons`, `completedReadings`, `knownWords`, per-question `questionStats`, active `mistakes`, calendar `dailyActivity`, session/match round counts, and `lastVisitedRoute`. Fresh visitors start at zero across every metric.

## Project Structure

- `index.html` — Responsive editorial shell (forest-green desktop sidebar, mobile header & bottom nav)
- `styles.css` — Warm archival paper styling, manuscript-grid tiles, accessible focus & `>= 44px` touch targets
- `data.js` — Single source of truth for units, lessons, readings, vocabulary, and question pool
- `app.js` — Hash router, defensive `localStorage` state layer, Web Speech audio controller, and interactive views
- `server.mjs` — Static HTTP server with strict path-containment and MIME types
- `tests/e2e.mjs` — Data invariant checks, server security checks, and desktop/mobile Chrome Playwright tests
- `tests/ux-regressions.mjs` — Independent regression, keyboard, recovery, and mobile-session tests
- `tests/accessibility.mjs` — axe-core WCAG 2.1 A/AA automated audit
- `tests/link-audit.mjs` — Internal hash-link crawl across every view
- `screenshots/` — Desktop, mobile, and viewport screenshots captured by the test suite
- `QA-REPORT.md` — What Antigravity built, what independent QA found, and how it was resolved
- `evidence/` — Public Antigravity run output and the final passing test output
- `BRIEF.md` — The complete build brief given to Antigravity CLI
- `BACKEND-ROADMAP.md` — The backend learning plan, target architecture, milestones, and definition of done
