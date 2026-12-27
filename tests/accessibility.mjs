import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

import { createAppServer } from '../server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4183;
const BASE = `http://127.0.0.1:${PORT}`;

const routes = [
  ['today', '#/today', '.today-hero'],
  ['path', '#/path', '.lesson-path-card'],
  ['lesson', '#/lesson/l01', '.lesson-hero'],
  ['readings', '#/readings', '.reading-card'],
  ['reading', '#/reading/r01', '.reading-hero'],
  ['practice', '#/practice', '.practice-hero-card'],
  ['wordbook', '#/wordbook', '.vocab-card'],
  ['progress', '#/progress', '.stats-grid'],
];

const server = createAppServer();
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/#/today`, { waitUntil: 'networkidle' });
  await page.addScriptTag({ path: path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js') });

  let seriousCount = 0;
  for (const [name, hash, waitFor] of routes) {
    await page.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(waitFor);
    const results = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      });
      return result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
      }));
    });
    const serious = results.filter((v) => ['serious', 'critical'].includes(v.impact));
    seriousCount += serious.length;
    console.log(`\n[${name}] ${results.length} axe rule(s) flagged, ${serious.length} serious/critical`);
    for (const v of results) {
      console.log(`  - ${v.impact || 'unknown'} | ${v.id}: ${v.help}`);
      for (const n of v.nodes.slice(0, 4)) console.log(`      ${n.target.join(' ')} — ${n.summary?.split('\n')[0] || ''}`);
    }
  }

  // A mid-session practice view is a different DOM state from the hub.
  await page.goto(`${BASE}/#/practice`, { waitUntil: 'networkidle' });
  await page.locator('[data-action="start-practice"][data-mode="smart"]').click();
  await page.waitForSelector('[data-question-card]');
  const quizResults = await page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help }));
  });
  console.log(`\n[practice-quiz] ${quizResults.length} axe rule(s) flagged`);
  for (const v of quizResults) console.log(`  - ${v.impact || 'unknown'} | ${v.id}: ${v.help} (${v.nodes} node(s))`);
  seriousCount += quizResults.filter((v) => ['serious', 'critical'].includes(v.impact)).length;

  console.log(`\nSERIOUS_OR_CRITICAL_TOTAL=${seriousCount}`);
  assert.equal(seriousCount, 0, 'Serious or critical accessibility violations were found.');
  console.log('[OK] axe-core WCAG 2.1 A/AA automated audit passed on all audited views.');
  await context.close();
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
