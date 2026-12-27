# Antigravity CLI Build Test — Hanbit (한빛)

- **Tested on:** 2026-12-28 (Asia/Bangkok)
- **Scope:** Google Antigravity **CLI (`agy`) print mode**, not the Antigravity editor UI.
- **Request:** “make me a korean reading practice site for total beginner with total detail in and a way to practice and learning path in site format.”

## How the test was run

1. I wrote the product and quality brief in [`BRIEF.md`](BRIEF.md).
2. A short smoke prompt (`Reply with exactly: AGY_READY`) returned `AGY_READY` using model `gemini-4-hydrogen-high`.
3. The real build ran with **`agy` 1.5.25**, model **`gemini-4-hydrogen-xhigh`**, effort **xhigh**, mode `accept-edits`, permissions auto-approved, print timeout disabled.
4. The run started at **05:13:35** and exited with code **0** at **05:25:13** local time — about **11 min 38 s**, including Antigravity's own Playwright testing and fixes.
5. I then reviewed the code and content, independently tested it in Chrome, fixed what I found, and reran everything.

The public run evidence is in [`evidence/agy-run-output.log`](evidence/agy-run-output.log) and [`evidence/final-test-output.log`](evidence/final-test-output.log). The verbose internal `agy-debug.log` is kept locally out of the repository.

## What Antigravity delivered

A complete static app built from an empty folder, using plain HTML, CSS and ES-module JavaScript with a small Node server:

- **12 lessons in 4 units** — from six vowels through 받침, everyday words, sentence particles and a guided first reading.
- **9 graded readings** across 3 levels with per-sentence audio controls, English and romanization toggles, clickable phrase glosses, key expressions and comprehension questions.
- **70 vocabulary entries** with romanization, meaning, notes, example phrases, audio, search, filters, known-word state and flashcards.
- **169-question pool** — 8-question Smart Mix, skill drills, mistake review, a 6-pair matching game and a persistent mistake queue.
- **Progress dashboard** computed from real localStorage data: completion, accuracy, streak, 14-day activity and per-skill accuracy.
- A distinctive editorial “paper study journal” visual language, responsive mobile navigation, accessible focus states, inline SVG icons, and its own Playwright test suite and screenshots.

The first pass was visually strong and already functional. It was not flawless, though, and its own passing test suite did not catch the issues below.

## Independent QA — what the Antigravity tests missed

| Area | Issue found by independent QA | Resolution |
|---|---|---|
| Accessibility | The “Skip to main content” link changed the hash to `#app`, which the router treated as a missing page. | The skip link now focuses `#app` without changing the route. |
| Practice navigation | Clicking “Practice studio” while in the word-matching game or quiz left the game/quiz on screen because only the hash changed. | Hash navigation and same-hash nav clicks now reset the live practice view to the hub. |
| Readiness logic | Sentence practice unlocked after **any six lessons**, despite copy promising Unit 3; it also served a Lesson 10 question to someone who had only finished Unit 2. | The guard now requires Unit 3 (Lessons 7–9) or a later sentence lesson. The preview button still lets a curious learner look ahead. |
| Keyboard use | Re-rendering after a radio selection, filter or check dropped focus to the page body. | Focus is restored to equivalent controls after re-render; checking an answer focuses the feedback, and starting/advancing practice focuses the next question. |
| WCAG contrast | axe-core reported 10 serious color-contrast failures. The coral eyebrow text was 3.89:1 and soft ink was 4.28:1 on the cream cards. | Darkened coral (`#b44c33`) and soft ink (`#5f6f66`). The final axe run reports **0 violations** across all audited views. |
| Accessible name | The “Hear 한빛” button had the accessible name “Listen to 한빛,” which did not include its visible label. | Accessible name now matches the visible label. |
| Korean accuracy | ㅎ was grouped with the four aspirated consonants; ㅢ was called a w-blend; the -아요/-어요 rule used a false “drop -다 and attach” shortcut; `창밖을` had coda `k` in two places. | Reworded ㅎ as an airy “h” alongside the four aspirated partners; ㅢ is now a compound vowel; the conjugation paragraph shows contractions honestly; `창밖을` is now `chang-ba-kkeul` in both places. |
| Korean examples / keys | The ㅝ tile used a ㅘ example; `도서관` was noted as using ㅝ; `개` and `사과` notes conflated homonyms; one reading sentence was unnatural; `r06-q3`, `r05-q2` and `p31` asked for facts the text did not actually state. | Replaced the ㅝ example with 뭐, corrected the notes, rewrote two sentences, corrected the three question stems/keys, and fixed related translations and explanations. |
| English polish | “today morning,” “a unhurried,” “grandfather owner,” “one warm bread,” and a mistranslated -지만 example. | Corrected all of them. |
| Screenshot quality | Fixed mobile navigation was stitched halfway down full-page mobile screenshots. | Test screenshots now switch the mobile chrome to normal flow for the full-page capture only; added real viewport and mobile-results screenshots. |

The Korean review was cross-checked with an independent second-pass audit. It confirmed the core content is otherwise solid, all 70 generated vocabulary questions have valid keys, and answer-choice uniqueness/bounds hold.

## Final verification

`npm test` now runs four suites in sequence and exits with code 0:

1. **Antigravity's original end-to-end suite** — data invariants, server MIME/path-traversal checks, desktop and mobile Chrome journeys:
   `4 units, 12 lessons, 9 readings, 70 vocab words, 169 questions`, **0 console/page/HTTP errors**.
2. **Independent UX regressions** — skip link, keyboard quiz flow, readiness guard, practice navigation, full 12-card flashcard round, corrupt-storage recovery, unknown route, and a complete 8-question mobile session at 390/360 px.
3. **Accessibility audit** — axe-core WCAG 2.1 A/AA on Today, Path, Lesson, Reading Room, Reader, Practice hub, mid-session quiz, Wordbook and Progress: **0 violations**.
4. **Link crawl** — 28 routes checked, 27 distinct internal links, **0 dead links**.

The suite also confirms zero horizontal overflow at 360 px on key views and regenerates 17 screenshots in [`screenshots/`](screenshots/).

## Honest limitations

- **Audio needs a Korean TTS voice.** Headless Chrome on this machine has no Korean voice installed, so tests verified button state, play-all/stop behaviour, cancellation and graceful fallback notices — not audible pronunciation quality. Real users need a browser/OS Korean voice for sound.
- **Local-only progress.** No account, backend or cross-device sync. Clearing browser storage resets progress.
- **Beginner foundations, not fluency.** The path gets a complete beginner reading short passages; it is not a comprehensive TOPIK or conversation course.
- **Chrome on Windows only was tested.** The app uses standard web APIs and should work in current Edge/Firefox/Safari, but those browsers were not exercised here.

## Verdict

Antigravity CLI produced a strong, complete first draft in under 12 minutes, with good visual direction, generous content and working interactions. It needed a human-quality review pass before publishing: the independent checks found one accessibility blocker, two navigation/logic bugs, ten serious contrast failures and several content-accuracy issues. After those fixes, the site passes all functional, regression, accessibility and link checks.

**It is a useful test pass — not a “one prompt, no review needed” result.**
