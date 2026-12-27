import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createAppServer } from '../server.mjs';
import { LESSONS, READINGS } from '../data.js';

const PORT = 4185;
const BASE = `http://127.0.0.1:${PORT}`;
const server = createAppServer();
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const routes = ['#/today', '#/path', '#/readings', '#/practice', '#/practice/match', '#/wordbook', '#/progress'];
  for (const l of LESSONS) routes.push(`#/lesson/${l.id}`);
  for (const r of READINGS) routes.push(`#/reading/${r.id}`);
  const hrefs = new Set();
  for (const hash of routes) {
    await page.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
    const found = await page.locator('a[href^="#/"]').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    for (const href of found) hrefs.add(href);
  }
  const bad = [];
  const known = new Set(['#/today', '#/path', '#/readings', '#/practice', '#/practice/match', '#/wordbook', '#/progress']);
  for (const l of LESSONS) known.add(`#/lesson/${l.id}`);
  for (const r of READINGS) known.add(`#/reading/${r.id}`);
  for (const href of hrefs) if (!known.has(href)) bad.push(href);
  console.log(`Routes checked: ${routes.length}; distinct internal links: ${hrefs.size}; unknown links: ${bad.length}`);
  if (bad.length) console.log(bad.join('\n'));
  assert.equal(bad.length, 0);
  console.log('[OK] All internal hash links on every route resolve to a real view.');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
