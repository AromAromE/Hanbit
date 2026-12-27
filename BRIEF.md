# Brief — Korean reading practice site for absolute beginners

## Why this exists
The user wants to test Google Antigravity CLI (`agy`) by having it build a genuinely useful site, not a demo or a landing-page mockup. The finished product should let someone who knows **zero Korean** go from “I don't know what these shapes are” to reading a short Korean passage, with clear explanations, practice and a sense of progress.

Working name: **Hanbit (한빛)** — “a gleam of light”. It can be refined, but keep the tone warm, calm and encouraging.

## What to build
A complete, self-contained, responsive **static web app** with hash-based routes. Plain HTML, CSS and JavaScript are preferred; no framework or build step is needed. Provide a small Node static server and `npm start` / `npm test` scripts. No login. Save progress in `localStorage`.

### Core pages
1. **Home / Today** — welcoming hero, personalized “continue” CTA, progress at a glance, next recommended step, small preview of the path and site features. Should feel like a useful dashboard for a returning learner, not just marketing.
2. **Learning path** — 4 units with 3 lessons each, objectives, time estimates, recommended order and current position. Do not hard-lock lessons, but make the next step obvious.
3. **Lesson reader** — each lesson has a real teaching sequence (not one paragraph), Hangul examples with romanization and meaning, audio buttons, helpful tips, and 3 quick checks with explanations. Mark complete.
4. **Reading room + reader** — at least 9 original graded passages across 3 levels (3 per level). Each passage needs: Korean text presented by sentence, a natural English translation toggle, a play-all button and per-sentence audio, useful clickable word/phrase glosses, a “words to notice” list, 3+ comprehension questions, and a finish/read-again state. The last beginner lesson should include a short guided passage as well.
5. **Practice studio** — a smart 8-question session that adapts to the learner's progress, skill-specific sessions (Hangeul / words / sentences / reading), immediate answer feedback with explanations, end-of-session results, and a “review my mistakes” queue. Also include a small Korean↔English matching game (at least 6 pairs per round) as a different way to practice. Pool should contain 100+ questions overall.
6. **Wordbook** — a searchable/filterable vocabulary library (at least 60 useful words encountered in lessons), Korean + romanization + English + audio + “I know this” toggle, and a short flashcard review flow.
7. **Progress** — lessons/readings completed, questions answered, accuracy, day streak, last-14-days activity, skill mastery, and a safe reset-progress action. Everything computed from real local state, never fake sample progress. A fresh visitor starts at 0.

### Content expectations
- **4 units × 3 lessons = 12 lessons.** Suggested arc: six starter vowels → first consonants → building syllable blocks → remaining common consonants → y-vowels and ㅐ/ㅔ → 받침 (final consonants and the seven representative final sounds) → people words → everyday things → action words → 은/는 and 이/가 → 이에요/예요 and 있어요/없어요 → guided first reading. You may improve the sequence; keep it genuinely beginner-friendly.
- **9 original readings**, graded Level 1 “First words”, Level 2 “Short reads”, Level 3 “Little stories”; roughly 2–5 minutes each, increasing length and complexity.
- **60 vocabulary entries** from the lessons/readings.
- Korean must be natural and accurate; every romanization, translation and answer key must match. Explain grammar in plain English, not jargon. Avoid misleading absolutes about pronunciation. Include the silent-ㅇ vs final-ㅇ distinction clearly.
- Tone: like a kind, precise tutor. No condescension, no filler, no fake “native speaker” claims. Use consistent romanization (Revised Romanization style, simplified for beginners).

### Interaction details that must actually work
- Hash routing between all pages and detail views; browser back works; deep links load; active navigation is marked.
- Quiz choice → check → feedback/explanation → try again (in lessons) or next (in practice). Use buttons/radios, keyboard accessible. Record attempts and update progress.
- Lesson complete / reading complete toggles persist after reload. “Up next”/“Continue” reflects completion.
- Practice sessions are 8 questions, one at a time, with a visible progress bar; wrong and correct options are distinguishable after checking. Results screen includes accuracy and a way to retry/review mistakes. Skill-specific pools are sensible for a beginner; if a pool is too advanced or empty, explain kindly and suggest the right next step. Smart mixed practice should use material near the learner's current lesson and unlocked reading checks.
- Word matching: 6 pairs per round, shuffled; selecting one Korean + one English validates the match, shows feedback, tracks completed pairs/attempts, and offers a replay.
- Wordbook search and filters actually filter; “I know this” persists; flashcards reveal the answer and update known state.
- Progress screen updates after any completion/attempt and reset asks for confirmation.
- Audio: use Web Speech API (`ko-KR`, slow rate). Handle unsupported browsers/voice-missing gracefully with a message. Play-all must stop previous speech and not overlap. Buttons have accessible labels.
- No dead buttons, no console errors, no broken links. Empty states must be intentional.

## Look and feel
Aim for a distinctive, polished **editorial Korean study journal**: warm paper background, deep forest-green ink, restrained coral/saffron/clay accents, generous typography, gentle rounded shapes, fine rules, and a little handmade paper/tape/syllable-block character. Deep green sidebar on desktop, light top bar + bottom navigation on mobile.

- Use an expressive serif for display headings (with Korean coverage) and a clean sans for UI/body. Use system font stacks or self-hosted fonts; avoid making the site dependent on a network font.
- Do not use stock AI-site clichés: purple gradients, generic three-card hero, emoji-as-icons, huge empty sections, lorem ipsum. Inline SVG icons only. CSS/SVG illustration is preferred over stock photos.
- Content must earn the space: real lesson explanations and real examples, not just pretty cards with titles.
- Responsive from 360px to 1440px; touch targets ≥ 44px; focus-visible states; semantic headings/landmarks; respect `prefers-reduced-motion`; readable contrast. Use `<button>` for actions and real `<a href="#/...">` for navigation.
- Add pleasing micro-motion and state transitions, but keep it calm. Styling should feel intentionally art-directed, not a default UI kit.

## Technical guidance
- Working folder: the repository root. Everything lives here.
- Suggested files: `index.html`, `styles.css`, `data.js`, `app.js`, `server.mjs`, `package.json`, `README.md`, `tests/` and `screenshots/`.
- A robust state layer with schema versioning and defensive `localStorage` parsing. One small source of truth for units, lessons, readings, vocabulary and questions. Stable IDs for questions (including auto-generated vocabulary questions).
- Escape user-visible strings and any dynamic content carefully. Avoid inline event handlers. Event delegation is fine.
- `server.mjs`: static server with correct MIME types and safe path handling. Default port 4173, honour `process.env.PORT` or `--port`. No directory traversal. Hash routes always serve `index.html`.
- Install only dev dependencies needed for testing, e.g. `playwright-core` (do not download bundled browsers). Chrome is installed at `C:\Program Files\Google\Chrome\Application\chrome.exe`.
- Write automated checks and actually run them: `npm test` should launch the app on a test port, exercise the main user journeys in Chrome and assert the key requirements. Take real full-page screenshots at desktop (~1440×1000) and mobile (~390×844) widths into `screenshots/`. Check desktop + mobile layout, all routes, a lesson completion surviving reload, quiz feedback, practice result, word match, wordbook search/flashcard, reset progress, and zero page/console errors. Clean up your own servers/processes when done.
- Run a final review of the screenshots yourself and fix visible layout/overflow issues. Make sure all files are saved in the workspace before finishing.

## Definition of done
`npm start` serves the finished site; `npm test` passes; the screenshots show a coherent, high-quality desktop and mobile design; README explains how to run, test, the learning path, and where progress is stored. The final response should list what was built, what was tested, and anything the user should know. Be honest about any limitation.
