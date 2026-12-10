import { test, PROFILE } from '../e2e/fixtures';
import type { Application } from '../../src/core/cloud/types';
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

/** Visits every page of the extension in both themes: screenshots plus quick checks (console errors, sideways overflow). */
const OUT = path.resolve('release/audit/app');
mkdirSync(OUT, { recursive: true });
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const app = (id: string, company: string, role: string, status: Application['status'], extra: Partial<Application> = {}): Application => ({
  id, company, role, status, interviewAt: null, offerLpa: null, appliedAt: day(-3).slice(0, 10), notes: ['Good mentors', '2 year bond'], rating: 4, ratingSource: 'ai', url: 'https://example.com/job', host: 'example.com', resumeName: 'Backend resume', offeredCtc: '12-18 LPA', updatedAt: 1, ...extra,
});

test.setTimeout(240_000);
test('audit every page', async ({ fillie }) => {
  const report: string[] = [];
  await fillie.seedProfile(PROFILE);
  for (const a of [
    app('1', 'Augle AI', 'AI Engineer Intern', 'interview', { interviewAt: day(7).slice(0, 16) }),
    app('2', 'Northwind', 'Backend Engineer', 'applied', { savedAnswers: [{ id: 'q', question: 'Why Northwind?', answer: 'I like the stack.', savedAt: 1 }] }),
    app('3', 'Orbit Labs', 'Platform Engineer', 'offer', { offerLpa: 24 }),
    app('4', 'Harbor Pay', 'Engineer II', 'rejected'),
  ]) await fillie.sendToWorker({ type: 'fillie:apps-save', app: a });

  const page = await fillie.context.newPage();
  await page.setViewportSize({ width: 1280, height: 860 });
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  for (const theme of ['light', 'dark'] as const) {
    await fillie.control.evaluate((t) => chrome.storage.local.set({ 'fillie:theme': t }), theme);
    await page.goto(`chrome-extension://${fillie.extensionId}/pages/app.html#/profile/personal`);
    await page.evaluate((t) => localStorage.setItem('fillie:theme', t), theme);
    await page.reload();
    await page.waitForSelector('.app');
    const navs = await page.$$eval('button[data-nav]', (els) => els.map((e) => e.getAttribute('data-nav') as string));
    for (const nav of [...new Set(navs)]) {
      await page.evaluate((n) => { location.hash = n; }, nav);
      await page.waitForTimeout(500);
      const name = nav.replace(/[#/]+/g, '-').replace(/^-/, '');
      await page.screenshot({ path: path.join(OUT, `${theme}-${name}.png`) });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 0) report.push(`${theme} ${nav}: sideways overflow ${overflow}px`);
    }
  }
  report.push(...errors.map((e) => `console: ${e.slice(0, 200)}`));
  writeFileSync(path.join(OUT, 'report.txt'), report.join('\n') || 'no issues found by the automatic checks');
  console.log(report.join('\n') || 'clean');
});
