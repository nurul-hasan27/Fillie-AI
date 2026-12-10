import { expect, test, PROFILE, runFillieOn, waitForResults } from '../e2e/fixtures';
import type { Application } from '../../src/core/cloud/types';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

/** Not a test of behaviour: it drives the real extension into the states the store listing shows and saves raw pictures. */
const OUT = path.resolve('release/store/raw');
mkdirSync(OUT, { recursive: true });
const shot = (name: string) => path.join(OUT, `${name}.png`);

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const apps: Application[] = [
  { id: 's1', company: 'Northwind', role: 'Backend Engineer', status: 'interview', interviewAt: day(2).slice(0, 16), offerLpa: null, appliedAt: day(-1).slice(0, 10), notes: ['2 year bond', 'Strong mentors', 'Go and Kafka stack'], rating: 4, ratingSource: 'ai', url: 'https://northwind.example/jobs/1', host: 'northwind.example', resumeName: 'Backend resume', offeredCtc: '18-24 LPA', savedAnswers: [
    { id: 'q1', question: 'Why do you want to join Northwind?', answer: 'I like building services that move millions of events a day, and Northwind owns its stack end to end.', savedAt: 1 },
    { id: 'q2', question: 'Describe a project you are proud of.', answer: 'Trailhead: an offline campus wayfinding app used by 4,200 students. I led four people and wrote the routing engine.', savedAt: 2 },
    { id: 'q3', question: 'What is your notice period?', answer: '30 days.', savedAt: 3 },
  ], updatedAt: 5 },
  { id: 's2', company: 'Lumen Health', role: 'Full-stack Developer', status: 'interview', interviewAt: day(5).slice(0, 16), offerLpa: null, appliedAt: day(-3).slice(0, 10), notes: ['Remote friendly', 'Series B'], rating: 5, ratingSource: 'ai', url: 'https://lumen.example/careers', host: 'lumen.example', resumeName: 'Full-stack resume', offeredCtc: '20-28 LPA', savedAnswers: [
    { id: 'q4', question: 'Tell us about a time you worked with a difficult teammate.', answer: 'I paired on the problem first, then wrote our decisions down so we stopped re-arguing them.', savedAt: 1 },
  ], updatedAt: 4 },
  { id: 's3', company: 'Orbit Labs', role: 'Platform Engineer', status: 'offer', interviewAt: null, offerLpa: 26, appliedAt: day(-20).slice(0, 10), notes: ['Equity included', '4 day week'], rating: 5, ratingSource: 'user', url: 'https://orbit.example/jobs', host: 'orbit.example', resumeName: 'Backend resume', offeredCtc: '24-30 LPA', savedAnswers: [], updatedAt: 3 },
  { id: 's4', company: 'Fable Studio', role: 'Frontend Engineer', status: 'applied', interviewAt: null, offerLpa: null, appliedAt: day(-6).slice(0, 10), notes: ['Design-led team'], rating: 3, ratingSource: 'ai', url: 'https://fable.example/jobs', host: 'fable.example', resumeName: 'Full-stack resume', offeredCtc: '', savedAnswers: [], updatedAt: 2 },
  { id: 's5', company: 'Harbor Pay', role: 'Software Engineer II', status: 'rejected', interviewAt: null, offerLpa: null, appliedAt: day(-30).slice(0, 10), notes: ['Needs 5+ years'], rating: 2, ratingSource: 'ai', url: 'https://harbor.example/jobs', host: 'harbor.example', resumeName: 'Backend resume', offeredCtc: '', savedAnswers: [], updatedAt: 1 },
];

async function openApp(fillie: Parameters<Parameters<typeof test>[2]>[0]['fillie'], hash: string) {
  const page = await fillie.context.newPage();
  await page.goto(`chrome-extension://${fillie.extensionId}/pages/app.html${hash}`);
  await page.waitForSelector('.app', { timeout: 20_000 });
  await page.waitForTimeout(900);
  return page;
}

test('capture', async ({ fillie }) => {
  await fillie.seedProfile(PROFILE);
  for (const app of apps) await fillie.sendToWorker({ type: 'fillie:apps-save', app });

  // 1. The form, filled.
  const form = await fillie.open('/basic.html');
  await runFillieOn(form, fillie);
  await waitForResults(form);
  await form.waitForTimeout(900);
  await form.screenshot({ path: shot('fill') });

  // 2. The heart, with its confetti.
  const hearts = form.locator('[data-fillie-panel="true"] .heart-btn');
  if (await hearts.count()) {
    await hearts.first().click();
    await form.waitForTimeout(260);
    await form.screenshot({ path: shot('heart') });
  }

  // 3. The Database and Interview prep.
  const db = await openApp(fillie, '#/database');
  await expect(db.locator('.app-row').first()).toBeVisible();
  await db.addStyleTag({ content: '.banner{display:none!important}' });
  await db.screenshot({ path: shot('database') });
  await db.locator('.app-row', { hasText: 'Northwind' }).locator('.prep-btn').click();
  await db.locator('.prep-q').first().click();
  await db.waitForTimeout(500);
  await db.screenshot({ path: shot('prep') });

  // 4. The profile.
  const profile = await openApp(fillie, '#/profile/personal');
  await profile.screenshot({ path: shot('profile') });

  // 5. The popup, light and dark, as it looks on a job form for a paying user.
  const target = await fillie.control.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.includes('/basic.html'))?.id);
  for (const theme of ['light', 'dark'] as const) {
    await fillie.control.evaluate((t) => chrome.storage.local.set({ 'fillie:theme': t }).then(() => chrome.storage.local.remove('fillie:popup-cache')), theme);
    const popup = await fillie.context.newPage();
    // Tell the popup that the job form is the tab in front, as it is when opened from the toolbar.
    await popup.addInitScript((id) => {
      chrome.tabs.query = (async () => [{ id, url: 'https://careers.northwind.com/apply', active: true }]) as unknown as typeof chrome.tabs.query;
    }, target);
    await popup.setViewportSize({ width: 380, height: 700 });
    await popup.goto(`chrome-extension://${fillie.extensionId}/pages/popup.html`);
    await popup.waitForSelector('.pop-total b', { timeout: 20_000 });
    await popup.waitForTimeout(900);
    await popup.evaluate(async () => {
      const cache = (await chrome.storage.local.get('fillie:popup-cache'))['fillie:popup-cache'];
      cache.status.access = { allowed: true, plan: 'paid', remaining: 3, limit: 3, signedIn: true, email: 'ada@example.com' };
      cache.summary.localOnly = false;
      cache.at = Date.now();
      await chrome.storage.local.set({ 'fillie:popup-cache': cache, 'fillie:popup-dirty': 0 });
    });
    await popup.reload();
    await popup.waitForSelector('.pop-cta:not([disabled])', { timeout: 15_000 });
    await popup.waitForTimeout(900);
    const height = await popup.evaluate(() => Math.ceil(document.querySelector('.popup')!.getBoundingClientRect().height));
    await popup.setViewportSize({ width: 380, height });
    await popup.screenshot({ path: shot(`popup-${theme}`) });
    await popup.close();
  }
  await fillie.control.evaluate(() => chrome.storage.local.set({ 'fillie:theme': 'light' }));

  // 6. The welcome tour.
  const tour = await fillie.context.newPage();
  await fillie.control.evaluate(() => (window as unknown as { chrome: typeof chrome }).chrome.storage.local.set({ 'fillie:tour': { welcome: false, seen: {}, force: true } }));
  await tour.goto(`chrome-extension://${fillie.extensionId}/pages/app.html#/profile/personal?tour=1`);
  await tour.waitForSelector('.ft-card', { timeout: 20_000 });
  await tour.waitForTimeout(1200);
  await tour.screenshot({ path: shot('tour') });
});
