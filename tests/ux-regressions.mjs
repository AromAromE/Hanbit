import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

import { createAppServer } from '../server.mjs';
import { getAllQuestions } from '../data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4182;
const BASE = `http://127.0.0.1:${PORT}`;
const QUESTIONS = new Map(getAllQuestions().map((q) => [q.id, q]));
const errors = [];

function attachErrors(page, label) {
  page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${label} console: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`${label} HTTP ${res.status()}: ${res.url()}`);
  });
}

async function assertNoOverflow(page, label) {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    sizes.scrollWidth <= sizes.clientWidth + 1,
    `Horizontal overflow at ${label}: ${sizes.scrollWidth} > ${sizes.clientWidth}`
  );
}

async function setProgress(page, partial = {}) {
  const baseState = {
    version: 1,
    completedLessons: [],
    completedReadings: [],
    knownWords: [],
    questionStats: {},
    mistakes: [],
    dailyActivity: {},
    practiceSessionsCompleted: 0,
    matchRoundsCompleted: 0,
    lastVisitedRoute: '#/today',
  };
  await page.evaluate((value) => {
    localStorage.setItem('hanbit.study.v1', JSON.stringify(value));
  }, { ...baseState, ...partial });
  await page.reload({ waitUntil: 'networkidle' });
}

async function runDesktop(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  attachErrors(page, 'desktop');

  // 1. Skip link: keyboard focus should jump to main without changing the route.
  await page.goto(`${BASE}/#/today`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.today-hero');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.className), 'skip-link');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => location.hash), '#/today');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'app');
  assert.match(await page.locator('h1').first().innerText(), /Begin with zero Korean/);

  // 2. Keyboard quiz flow + focus survives the re-rendered option list.
  await page.goto(`${BASE}/#/lesson/l01`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-question-card="l01-q1"]');
  const qCard = page.locator('[data-question-card="l01-q1"]');
  await qCard.locator('label.quiz-option').nth(0).click();
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'inline-l01-q1-opt-0');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'inline-l01-q1-opt-1');
  assert.equal(await page.locator('#inline-l01-q1-opt-1').isChecked(), true);
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'inline-l01-q1-opt-0');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-action')), 'check-inline-question');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-question-card="l01-q1"] .quiz-feedback');
  assert.match(await qCard.locator('.quiz-feedback').innerText(), /Spot on!/);
  assert.match(await page.evaluate(() => document.activeElement?.className || ''), /quiz-feedback/);

  // 3. Sentence practice must stay gated until the sentence foundations are met.
  await setProgress(page, { completedLessons: ['l01', 'l02', 'l03', 'l04', 'l05', 'l06'] });
  await page.goto(`${BASE}/#/practice`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-action="start-practice"][data-mode="sentences"]');
  await page.locator('[data-action="start-practice"][data-mode="sentences"]').click();
  await page.waitForSelector('.guard-card');
  assert.match(await page.locator('.guard-card').innerText(), /Sentences unlock smoothly after Unit 3/);
  await page.locator('[data-action="start-practice-force"][data-mode="sentences"]').click();
  await page.waitForSelector('[data-question-card]');
  assert.equal(await page.locator('[data-question-card]').count(), 1);
  await page.locator('[data-action="practice-back-hub"]').click();
  await page.waitForSelector('.practice-hero-card');
  await page.locator('[data-action="start-practice"][data-mode="reading"]').click();
  await page.waitForSelector('[data-question-card]');
  await page.locator('[data-action="practice-back-hub"]').click();
  await page.waitForSelector('.practice-hero-card');

  await setProgress(page, { completedLessons: ['l01', 'l02', 'l03', 'l04', 'l05', 'l06', 'l07', 'l08', 'l09'] });
  await page.goto(`${BASE}/#/practice`, { waitUntil: 'networkidle' });
  await page.locator('[data-action="start-practice"][data-mode="sentences"]').click();
  await page.waitForSelector('[data-question-card]');
  assert.equal(await page.locator('.guard-card').count(), 0);
  await page.locator('[data-action="practice-back-hub"]').click();
  await page.waitForSelector('.practice-hero-card');

  // A fresh course state is used for the rest of the desktop flows.
  await setProgress(page);
  await page.goto(`${BASE}/#/practice`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.practice-hero-card');

  // 4. Practice Studio navigation resets live practice views to the hub.
  await page.locator('[data-action="start-match"]').first().click();
  await page.waitForSelector('.match-board-card');
  await page.locator('.side-nav a[href="#/practice"]').click();
  await page.waitForSelector('.practice-hero-card');
  assert.equal(await page.locator('.match-board-card').count(), 0);
  await page.locator('[data-action="start-practice"][data-mode="smart"]').click();
  await page.waitForSelector('[data-question-card]');
  await page.locator('.side-nav a[href="#/practice"]').click();
  await page.waitForSelector('.practice-hero-card');
  assert.equal(await page.locator('[data-question-card]').count(), 0);

  // 5. Wordbook: empty state, filter recovery, and a full flashcard round.
  await page.goto(`${BASE}/#/wordbook`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#wordbook-search');
  await page.fill('#wordbook-search', 'zzzz-no-such-word');
  await page.waitForSelector('.empty-state-card');
  assert.match(await page.locator('#wordbook-count').innerText(), /Showing 0 of 70/);
  await page.locator('[data-action="clear-wordbook-filters"]').click();
  await page.waitForSelector('.vocab-card');
  assert.equal(await page.locator('.vocab-card').count(), 70);

  await page.locator('[data-action="start-flashcards"]').first().click();
  await page.waitForSelector('[data-action="flashcard-reveal"]');
  let reviewed = 0;
  for (let i = 0; i < 12; i += 1) {
    if (await page.locator('.flashcard-done-card').count()) break;
    await page.locator('[data-action="flashcard-reveal"]').click();
    await page.waitForSelector('[data-action="flashcard-mark"][data-known="true"]');
    await page.locator('[data-action="flashcard-mark"][data-known="true"]').click();
    reviewed += 1;
  }
  assert.equal(reviewed, 12, 'Expected to complete a full 12-card flashcard round');
  await page.waitForSelector('.flashcard-done-card');
  assert.match(await page.locator('.flashcard-done-card').innerText(), /Reviewed 12 cards/);
  await page.reload({ waitUntil: 'networkidle' });
  await page.goto(`${BASE}/#/wordbook`, { waitUntil: 'networkidle' });
  await page.locator('[data-action="wordbook-status"][data-status="known"]').click();
  assert.equal(await page.locator('.vocab-card').count(), 12);
  assert.match(await page.locator('.wordbook-controls').innerText(), /Showing 12 of 70/);

  // 6. Corrupted local data should recover to a clean zero state without crashing.
  await page.evaluate(() => localStorage.setItem('hanbit.study.v1', '{not valid json'));
  await page.goto(`${BASE}/#/today`, { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.today-hero');
  assert.match(await page.locator('.glance-strip').innerText(), /0\s*\/\s*12/);
  assert.equal(await page.locator('.today-hero').count(), 1);

  // 7. Unknown hash routes show a helpful page and a working route back.
  await page.goto(`${BASE}/#/this-route-does-not-exist`, { waitUntil: 'networkidle' });
  assert.match(await page.locator('h1').first().innerText(), /couldn’t find/i);
  await page.locator('#app a[href="#/today"]').first().click();
  await page.waitForSelector('.today-hero');

  await context.close();
}

async function runMobile(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  attachErrors(page, 'mobile');

  // A viewport screenshot that shows the real fixed navigation (no full-page stitching artefact).
  await page.goto(`${BASE}/#/today`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.today-hero');
  const navPosition = await page.evaluate(() => {
    const nav = document.querySelector('.mobile-nav').getBoundingClientRect();
    return { bottom: nav.bottom, height: window.innerHeight };
  });
  assert.ok(Math.abs(navPosition.bottom - navPosition.height) <= 2, 'Mobile nav should be pinned to the bottom');
  await page.screenshot({ path: path.join(SHOTS, 'mobile-today-viewport.png') });

  // Complete an entire 8-question session on a phone viewport.
  await page.goto(`${BASE}/#/practice`, { waitUntil: 'networkidle' });
  await page.locator('[data-action="start-practice"][data-mode="smart"]').click();
  await page.waitForSelector('[data-question-card]');
  for (let step = 0; step < 8; step += 1) {
    const card = page.locator('[data-question-card]');
    const qId = await card.getAttribute('data-question-card');
    const question = QUESTIONS.get(qId);
    assert.ok(question, `Unknown mobile question: ${qId}`);
    await card.locator('label.quiz-option').nth(question.answerIndex).click();
    await card.locator('[data-action="check-session-question"]').click();
    await page.waitForSelector('.quiz-feedback');
    await assertNoOverflow(page, `mobile-question-${step + 1}`);
    await card.locator('[data-action="next-session-question"]').click();
  }
  await page.waitForSelector('.results-card');
  assert.match(await page.locator('.results-card').innerText(), /8 \/ 8 correct/);
  await assertNoOverflow(page, 'mobile-practice-results');
  await page.screenshot({ path: path.join(SHOTS, 'mobile-practice-results.png'), fullPage: true });

  // A small 360px viewport still has no horizontal overflow during and after the session.
  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator('[data-action="practice-back-hub"]').click();
  await page.waitForSelector('.practice-hero-card');
  await page.locator('[data-action="start-practice"][data-mode="smart"]').click();
  await page.waitForSelector('[data-question-card]');
  await assertNoOverflow(page, 'mobile-360-question');
  await page.goto(`${BASE}/#/reading/r06`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.reading-hero');
  await assertNoOverflow(page, 'mobile-360-reading-r06');

  await context.close();
}

async function main() {
  await fs.mkdir(SHOTS, { recursive: true });
  const server = createAppServer();
  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  try {
    await runDesktop(browser);
    await runMobile(browser);
    assert.equal(errors.length, 0, `Browser errors occurred:\n${errors.join('\n')}`);
    console.log('[OK] Independent UX regressions passed: skip link, keyboard quiz, readiness guards, practice navigation, flashcards, corrupt storage, 404, and mobile session.');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
