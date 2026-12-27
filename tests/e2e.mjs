import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

import { createAppServer } from '../server.mjs';
import { UNITS, LESSONS, READINGS, VOCAB, getAllQuestions } from '../data.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.join(ROOT_DIR, 'screenshots');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TEST_PORT = 4179;

function runDataInvariantChecks() {
  assert.equal(UNITS.length, 4, 'Expected 4 units');
  assert.equal(LESSONS.length, 12, 'Expected 12 lessons');
  assert.equal(READINGS.length, 9, 'Expected 9 graded readings');
  assert.ok(VOCAB.length >= 60, `Expected >= 60 vocabulary entries, got ${VOCAB.length}`);

  for (const unit of UNITS) {
    assert.equal(unit.lessonIds.length, 3, `Unit ${unit.id} should have 3 lessons`);
  }
  for (const lesson of LESSONS) {
    assert.ok(lesson.sections.length >= 3, `Lesson ${lesson.id} should have multi-step teaching sections`);
    assert.equal(lesson.checks.length, 3, `Lesson ${lesson.id} should have 3 quick checks`);
  }

  for (const level of [1, 2, 3]) {
    const count = READINGS.filter((r) => r.level === level).length;
    assert.equal(count, 3, `Expected 3 readings at level ${level}, got ${count}`);
  }

  for (const reading of READINGS) {
    assert.ok(reading.questions.length >= 3, `Reading ${reading.id} needs >= 3 questions`);
    const joinedSentences = reading.sentences.map((s) => s.ko).join(' ');
    for (const gloss of reading.glosses) {
      assert.ok(
        joinedSentences.includes(gloss.phrase),
        `Reading ${reading.id} gloss "${gloss.phrase}" did not appear in sentences`
      );
    }
  }

  const questions = getAllQuestions();
  assert.ok(questions.length >= 100, `Expected >= 100 questions in pool, got ${questions.length}`);
  const seenIds = new Set();
  for (const q of questions) {
    assert.ok(!seenIds.has(q.id), `Duplicate question ID: ${q.id}`);
    seenIds.add(q.id);
    assert.equal(q.choices.length, 4, `Question ${q.id} should have 4 choices`);
    assert.equal(new Set(q.choices).size, 4, `Question ${q.id} has duplicate choices`);
    assert.ok(
      Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < 4,
      `Question ${q.id} has invalid answerIndex`
    );
    assert.ok(q.explanation && q.explanation.length > 8, `Question ${q.id} missing explanation`);
  }

  console.log(
    `[OK] Data invariants verified: ${UNITS.length} units, ${LESSONS.length} lessons, ${READINGS.length} readings, ${VOCAB.length} vocab words, ${questions.length} questions.`
  );
}

async function runServerSecurityChecks(baseUrl) {
  const rootRes = await fetch(`${baseUrl}/`);
  assert.equal(rootRes.status, 200);
  assert.match(rootRes.headers.get('content-type') || '', /text\/html/);

  const cssRes = await fetch(`${baseUrl}/styles.css`);
  assert.equal(cssRes.status, 200);
  assert.match(cssRes.headers.get('content-type') || '', /text\/css/);

  const jsRes = await fetch(`${baseUrl}/app.js`);
  assert.equal(jsRes.status, 200);
  assert.match(jsRes.headers.get('content-type') || '', /javascript/);

  const traversalRes = await fetch(`${baseUrl}/%2e%2e/package.json`);
  assert.equal(traversalRes.status, 404, 'Path traversal should return 404');

  const blockedRes = await fetch(`${baseUrl}/package.json`);
  assert.equal(blockedRes.status, 404, 'Non-public package.json should return 404');

  console.log('[OK] Server MIME types and traversal protection verified.');
}

async function assertNoOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    dims.scrollWidth <= dims.clientWidth + 1,
    `Horizontal overflow at ${label}: scrollWidth=${dims.scrollWidth}, clientWidth=${dims.clientWidth}`
  );
}

async function withScreenshotChromeMode(page, callback) {
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 'screenshot-chrome-mode';
    style.textContent = '.mobile-header, .mobile-nav { position: static !important; }';
    document.head.appendChild(style);
  });
  try {
    await callback();
  } finally {
    await page.evaluate(() => document.getElementById('screenshot-chrome-mode')?.remove());
  }
}

async function runBrowserTests(baseUrl) {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const errors = [];
  const attachErrorListeners = (page) => {
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()} on ${res.url()}`);
    });
  };

  try {
    // ======================== DESKTOP FLOWS (1440x1000) ========================
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await desktopCtx.newPage();
    attachErrorListeners(page);

    // 1. Fresh Home / Today starts at 0
    await page.goto(`${baseUrl}/#/today`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.today-hero');
    await assertNoOverflow(page, 'desktop-today-fresh');
    const glanceText = await page.locator('.glance-strip').innerText();
    assert.match(glanceText, /0\s*\/\s*12/);
    assert.match(glanceText, /0\s*\/\s*9/);
    assert.match(glanceText, /0\s*\/\s*70/);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-today-fresh.png'), fullPage: true });

    // 2. Learning Path (4 units, 12 lessons, none hard-locked)
    await page.locator('.side-nav a[href="#/path"]').click();
    await page.waitForSelector('.lesson-path-card');
    await assertNoOverflow(page, 'desktop-path');
    assert.equal(await page.locator('.unit-block').count(), 4);
    assert.equal(await page.locator('.lesson-path-card').count(), 12);
    assert.match(await page.locator('.lesson-path-card').first().innerText(), /Up next/);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-path.png'), fullPage: true });

    // 3. Lesson 1 Reader — Audio, Quiz Wrong->Retry->Right, Completion Persistence
    await page.locator('.lesson-path-card a[href="#/lesson/l01"]').click();
    await page.waitForSelector('.lesson-hero');
    await assertNoOverflow(page, 'desktop-lesson-l01');

    // Click audio button on first Hangul tile (handles missing ko-KR voice cleanly)
    await page.locator('.hangul-tile .icon-audio-btn').first().click();

    // Answer Q1 wrong first (pick option index 1: 어)
    const q1Card = page.locator('[data-question-card="l01-q1"]');
    await q1Card.locator('label.quiz-option').nth(1).click();
    await q1Card.locator('[data-action="check-inline-question"]').click();
    assert.match(await q1Card.locator('.quiz-feedback').innerText(), /Not quite/);
    await q1Card.locator('[data-action="retry-inline-question"]').click();

    // Now pick option 0 (아) and verify correct feedback
    await q1Card.locator('label.quiz-option').nth(0).click();
    await q1Card.locator('[data-action="check-inline-question"]').click();
    assert.match(await q1Card.locator('.quiz-feedback').innerText(), /Spot on!/);

    // Mark Lesson 1 complete and verify persistence across reload
    await page.locator('[data-action="toggle-lesson-complete"]').first().click();
    await page.waitForFunction(
      () => document.querySelector('[data-action="toggle-lesson-complete"]')?.getAttribute('aria-pressed') === 'true'
    );
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-lesson.png'), fullPage: true });

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-action="toggle-lesson-complete"]');
    assert.equal(
      await page.locator('[data-action="toggle-lesson-complete"]').first().getAttribute('aria-pressed'),
      'true',
      'Lesson 1 completion did not persist after reload'
    );

    // Deep-link Lesson 6 (받침 & silent vs -ng ㅇ) and Lesson 12 (guided reading), then test browser back
    await page.goto(`${baseUrl}/#/lesson/l06`, { waitUntil: 'networkidle' });
    assert.match(await page.locator('#app').innerText(), /Two Faces of ㅇ/);
    await page.goto(`${baseUrl}/#/lesson/l12`, { waitUntil: 'networkidle' });
    assert.match(await page.locator('#app').innerText(), /오늘 아침/);
    await page.goBack({ waitUntil: 'networkidle' });
    assert.match(page.url(), /#\/lesson\/l06/);

    // Verify Today CTA now points to Lesson 2
    await page.locator('.side-nav a[href="#/today"]').click();
    await page.waitForSelector('.today-hero');
    assert.match(await page.locator('.today-hero').innerText(), /Lesson 2/);

    // 4. Reading Room & Passage Reader
    await page.locator('.side-nav a[href="#/readings"]').click();
    await page.waitForSelector('.reading-card');
    assert.equal(await page.locator('.reading-card').count(), 9);
    await page.locator('[data-action="filter-reading-level"][data-level="2"]').click();
    assert.equal(await page.locator('.reading-card').count(), 3);
    await page.locator('[data-action="filter-reading-level"][data-level="all"]').click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-readings.png'), fullPage: true });

    await page.locator('a[href="#/reading/r01"]').click();
    await page.waitForSelector('.reading-hero');
    await assertNoOverflow(page, 'desktop-reading-r01');

    // Click gloss token
    await page.locator('.gloss-token', { hasText: '카페예요' }).first().click();
    assert.match(await page.locator('.gloss-inspector').innerText(), /is a cafe/);

    // Toggle English translation
    await page.locator('[data-action="toggle-reading-english"]').click();
    assert.match(await page.locator('.sentences-list').innerText(), /This is a small cafe\./);

    // Play-all and stop cleanly
    await page.locator('[data-action="play-all-reading"]').click();
    assert.equal(await page.locator('[data-action="play-all-reading"]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-action="play-all-reading"]').click();
    assert.equal(await page.locator('[data-action="play-all-reading"]').getAttribute('aria-pressed'), 'false');

    // Answer a reading question & finish reading -> reload check
    const r1q1 = page.locator('[data-question-card="r01-q1"]');
    await r1q1.locator('label.quiz-option').nth(1).click();
    await r1q1.locator('[data-action="check-inline-question"]').click();
    assert.match(await r1q1.locator('.quiz-feedback').innerText(), /Spot on!/);

    await page.locator('[data-action="toggle-reading-complete"]').click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-reading-detail.png'), fullPage: true });
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(
      await page.locator('[data-action="toggle-reading-complete"]').getAttribute('aria-pressed'),
      'true'
    );

    // 5. Practice Studio: Guard check, 8-Q Smart Mix, Results, Mistakes Queue, Word Match
    await page.locator('.side-nav a[href="#/practice"]').click();
    await page.waitForSelector('.practice-hero-card');

    // Beginner guard on Sentences when only 1 lesson completed
    await page.locator('[data-action="start-practice"][data-mode="sentences"]').click();
    assert.match(await page.locator('.guard-card').innerText(), /Sentences unlock smoothly after Unit 3/);
    await page.locator('[data-action="practice-back-hub"]').click();

    // Smart Mixed 8-question session (answer Q1 intentionally wrong to queue mistake, Q2-Q8 right)
    const questionLookup = new Map(getAllQuestions().map((q) => [q.id, q]));
    await page.locator('[data-action="start-practice"][data-mode="smart"]').click();
    for (let step = 0; step < 8; step += 1) {
      const card = page.locator('[data-question-card]');
      const qId = await card.getAttribute('data-question-card');
      const qObj = questionLookup.get(qId);
      assert.ok(qObj, `Unknown question id rendered: ${qId}`);
      const pickIndex = step === 0 ? (qObj.answerIndex + 1) % 4 : qObj.answerIndex;
      await card.locator('label.quiz-option').nth(pickIndex).click();
      await card.locator('[data-action="check-session-question"]').click();
      if (step === 0) {
        assert.equal(await card.locator('.quiz-option.is-wrong-choice').count(), 1);
        assert.equal(await card.locator('.quiz-option.is-correct-choice').count(), 1);
      }
      await card.locator('[data-action="next-session-question"]').click();
    }

    await page.waitForSelector('.results-card');
    assert.match(await page.locator('.results-card').innerText(), /7 \/ 8 correct/);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-practice-results.png'), fullPage: true });

    // Review mistakes queue -> answer correctly to clear it
    await page.locator('.results-actions [data-action="start-practice"][data-mode="mistakes"]').click();
    const mCard = page.locator('[data-question-card]');
    const mQId = await mCard.getAttribute('data-question-card');
    const mQObj = questionLookup.get(mQId);
    await mCard.locator('label.quiz-option').nth(mQObj.answerIndex).click();
    await mCard.locator('[data-action="check-session-question"]').click();
    await mCard.locator('[data-action="next-session-question"]').click();
    await page.waitForSelector('.results-card');
    await page.locator('[data-action="practice-back-hub"]').click();
    assert.match(await page.locator('.mistakes-banner-card').innerText(), /Review my mistakes \(0\)/);

    // Korean <-> English Word Match (6 pairs)
    await page.locator('[data-action="start-match"]').click();
    await page.waitForSelector('.match-board-card');
    assert.equal(await page.locator('.match-ko').count(), 6);
    assert.equal(await page.locator('.match-en').count(), 6);
    const koIds = await page.locator('.match-ko').evaluateAll((els) => els.map((e) => e.getAttribute('data-word-id')));
    for (const wordId of koIds) {
      await page.locator(`.match-ko[data-word-id="${wordId}"]`).click();
      await page.locator(`.match-en[data-word-id="${wordId}"]`).click();
    }
    assert.match(await page.locator('.match-complete-bar').innerText(), /Matched all 6 pairs/);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-match.png'), fullPage: true });

    // 6. Wordbook search, category filter, "I know this" persistence, Flashcards
    await page.locator('.side-nav a[href="#/wordbook"]').click();
    await page.waitForSelector('#wordbook-search');
    assert.equal(await page.locator('.vocab-card').count(), 70);

    await page.fill('#wordbook-search', 'coffee');
    assert.equal(await page.locator('.vocab-card').count(), 1);
    assert.match(await page.locator('#wordbook-count').innerText(), /Showing 1 of 70/);

    await page.fill('#wordbook-search', '');
    await page.locator('[data-action="wordbook-category"][data-category="people"]').click();
    const peopleCount = await page.locator('.vocab-card').count();
    assert.ok(peopleCount >= 8 && peopleCount < 70, `Expected filtered people count, got ${peopleCount}`);
    await page.locator('[data-action="wordbook-category"][data-category="all"]').click();

    await page.locator('[data-action="toggle-word-known"][data-word-id="w01"]').click();
    assert.equal(
      await page.locator('[data-action="toggle-word-known"][data-word-id="w01"]').getAttribute('aria-pressed'),
      'true'
    );
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-wordbook.png'), fullPage: true });

    // Reload and verify known word persisted
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(
      await page.locator('[data-action="toggle-word-known"][data-word-id="w01"]').getAttribute('aria-pressed'),
      'true'
    );

    // Flashcard mode
    await page.locator('[data-action="start-flashcards"]').click();
    await page.waitForSelector('.flashcard');
    await page.locator('[data-action="flashcard-reveal"]').click();
    await page.waitForSelector('.flashcard-back');
    await page.locator('[data-action="flashcard-mark"][data-known="true"]').click();

    // 7. Progress page + Safe Reset confirmation
    await page.locator('.side-nav a[href="#/progress"]').click();
    await page.waitForSelector('.stats-grid');
    await assertNoOverflow(page, 'desktop-progress');
    const statsText = await page.locator('.stats-grid').innerText();
    assert.match(statsText, /1\s*\/\s*12/);
    assert.match(statsText, /1\s*\/\s*9/);
    assert.match(statsText, /1\s*day/);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-progress.png'), fullPage: true });

    // Open reset modal -> Cancel first -> Confirm reset
    await page.locator('[data-action="open-reset-modal"]').click();
    await page.waitForSelector('.modal-dialog');
    await page.locator('#modal-cancel-btn').click();
    assert.equal(await page.locator('.modal-dialog').count(), 0);
    assert.match(await page.locator('.stats-grid').innerText(), /1\s*\/\s*12/);

    await page.locator('[data-action="open-reset-modal"]').click();
    await page.locator('#modal-confirm-btn').click();
    await page.waitForFunction(() => !document.querySelector('.modal-dialog'));
    const resetText = await page.locator('.stats-grid').innerText();
    assert.match(resetText, /0\s*\/\s*12/);
    assert.match(resetText, /0\s*\/\s*9/);
    assert.match(resetText, /Accuracy:\s*—/);

    await desktopCtx.close();

    // ======================== MOBILE LAYOUT (390x844) ========================
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mobileCtx.newPage();
    attachErrorListeners(mPage);

    const mobileRoutes = [
      { hash: '#/today', shot: 'mobile-today.png', waitFor: '.today-hero' },
      { hash: '#/path', shot: null, waitFor: '.lesson-path-card' },
      { hash: '#/lesson/l06', shot: 'mobile-lesson.png', waitFor: '.lesson-hero' },
      { hash: '#/readings', shot: null, waitFor: '.reading-card' },
      { hash: '#/reading/r01', shot: 'mobile-reading.png', waitFor: '.reading-hero' },
      { hash: '#/practice', shot: 'mobile-practice.png', waitFor: '.practice-hero-card' },
      { hash: '#/wordbook', shot: 'mobile-wordbook.png', waitFor: '.vocab-card' },
      { hash: '#/progress', shot: 'mobile-progress.png', waitFor: '.stats-grid' },
    ];

    for (const r of mobileRoutes) {
      await mPage.goto(`${baseUrl}/${r.hash}`, { waitUntil: 'networkidle' });
      await mPage.waitForSelector(r.waitFor);
      await assertNoOverflow(mPage, `mobile-${r.hash}`);

      // Verify bottom nav visible and sidebar hidden on mobile
      assert.equal(await mPage.locator('.mobile-nav').isVisible(), true);
      assert.equal(await mPage.locator('.sidebar').isVisible(), false);

      if (r.shot) {
        // Fixed mobile bars would otherwise be stitched into the middle of a
        // full-page screenshot. Keep them in normal flow for the capture only.
        await withScreenshotChromeMode(mPage, async () => {
          await mPage.screenshot({ path: path.join(SCREENSHOT_DIR, r.shot), fullPage: true });
        });
      }
    }

    // Check touch target height >= 44px on mobile bottom nav items
    const minNavHeight = await mPage.locator('.mnav-item').evaluateAll((els) =>
      Math.min(...els.map((el) => el.getBoundingClientRect().height))
    );
    assert.ok(minNavHeight >= 44, `Mobile bottom nav touch target too small: ${minNavHeight}px`);

    // Verify 360px minimum viewport has zero horizontal overflow across key routes
    await mPage.setViewportSize({ width: 360, height: 800 });
    for (const r of mobileRoutes) {
      await mPage.goto(`${baseUrl}/${r.hash}`, { waitUntil: 'networkidle' });
      await mPage.waitForSelector(r.waitFor);
      await assertNoOverflow(mPage, `mobile-360-${r.hash}`);
    }

    await mobileCtx.close();

    assert.equal(errors.length, 0, `Browser errors occurred:\n${errors.join('\n')}`);
    console.log('[OK] All desktop (1440x1000) & mobile (390x844) browser tests passed with 0 errors!');
  } finally {
    await browser.close();
  }
}

async function main() {
  runDataInvariantChecks();
  const server = createAppServer();
  await new Promise((resolve) => server.listen(TEST_PORT, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${TEST_PORT}`;

  try {
    await runServerSecurityChecks(baseUrl);
    await runBrowserTests(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
