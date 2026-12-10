import { test, PROFILE } from '../e2e/fixtures';
import type { Application } from '../../src/core/cloud/types';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

/** Popup in every state and both themes, saved to release/audit/popup for a visual check. */
const OUT = path.resolve('release/audit/popup');
mkdirSync(OUT, { recursive: true });
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const apps: Application[] = [
  { id: 'a', company: 'Augle AI', role: 'AI Engineer Intern', status: 'interview', interviewAt: day(7).slice(0, 16), offerLpa: null, appliedAt: day(-2).slice(0, 10), notes: [], rating: 4, ratingSource: 'ai', url: '', host: '', resumeName: '', offeredCtc: '', updatedAt: 4 },
  { id: 'b', company: 'Northwind', role: 'Backend Engineer', status: 'interview', interviewAt: day(1).slice(0, 16), offerLpa: null, appliedAt: day(-3).slice(0, 10), notes: [], rating: 4, ratingSource: 'ai', url: '', host: '', resumeName: '', offeredCtc: '', updatedAt: 3 },
  { id: 'c', company: 'Lumen Health', role: 'Full-stack Developer', status: 'interview', interviewAt: day(4).slice(0, 16), offerLpa: null, appliedAt: day(-5).slice(0, 10), notes: [], rating: 4, ratingSource: 'ai', url: '', host: '', resumeName: '', offeredCtc: '', updatedAt: 2 },
  { id: 'd', company: 'Harbor Pay', role: 'Software Engineer II', status: 'rejected', interviewAt: null, offerLpa: null, appliedAt: day(-30).slice(0, 10), notes: [], rating: 2, ratingSource: 'ai', url: '', host: '', resumeName: '', offeredCtc: '', updatedAt: 1 },
];

async function popupOf(fillie: Parameters<Parameters<typeof test>[2]>[0]['fillie'], theme: 'light' | 'dark', plan: 'paid' | 'trial' | 'out') {
  await fillie.control.evaluate((t) => chrome.storage.local.set({ 'fillie:theme': t }).then(() => chrome.storage.local.remove(['fillie:popup-cache'])), theme);
  const popup = await fillie.context.newPage();
  await popup.setViewportSize({ width: 380, height: 760 });
  await popup.goto(`chrome-extension://${fillie.extensionId}/pages/popup.html`);
  await popup.waitForSelector('.pop-head', { timeout: 20_000 });
  await popup.waitForTimeout(800);
  if (plan !== 'out') {
    await popup.evaluate(async (p) => {
      const cache = (await chrome.storage.local.get('fillie:popup-cache'))['fillie:popup-cache'];
      if (!cache) return;
      cache.status.access = { allowed: true, plan: p, remaining: 2, limit: 3, signedIn: true, email: 'mdnurulhasan361@gmail.com' };
      cache.at = Date.now();
      await chrome.storage.local.set({ 'fillie:popup-cache': cache, 'fillie:popup-dirty': 0 });
    }, plan);
    await popup.reload();
    await popup.waitForSelector('.pop-head');
    await popup.waitForTimeout(800);
  }
  return popup;
}
const fit = async (popup: import('@playwright/test').Page, file: string) => {
  const h = await popup.evaluate(() => Math.ceil(document.querySelector('.popup')!.getBoundingClientRect().height));
  await popup.setViewportSize({ width: 380, height: h });
  await popup.screenshot({ path: path.join(OUT, file) });
};

test('popup states', async ({ fillie }) => {
  // First run: no profile.
  await fillie.sendToWorker({ type: 'fillie:save-profile', profile: { version: 1, updatedAt: 0 } });
  for (const theme of ['light', 'dark'] as const) {
    const p = await popupOf(fillie, theme, 'out');
    await fit(p, `${theme}-1-first-run.png`);
    await p.close();
  }

  // With data.
  await fillie.seedProfile(PROFILE);
  for (const a of apps) await fillie.sendToWorker({ type: 'fillie:apps-save', app: a });
  for (const theme of ['light', 'dark'] as const) {
    const paid = await popupOf(fillie, theme, 'paid');
    await fit(paid, `${theme}-2-paid.png`);
    await paid.evaluate(() => document.querySelector('.pop-cta')?.removeAttribute('disabled'));
    await fit(paid, `${theme}-3-form-ready.png`);
    await paid.close();
    const free = await popupOf(fillie, theme, 'trial');
    await fit(free, `${theme}-4-free-signed-in.png`);
    await free.close();
    const out = await popupOf(fillie, theme, 'out');
    await fit(out, `${theme}-5-signed-out.png`);
    await out.close();
  }
  // No interviews.
  for (const a of apps.filter((x) => x.status === 'interview')) await fillie.sendToWorker({ type: 'fillie:apps-delete', id: a.id });
  const none = await popupOf(fillie, 'light', 'paid');
  await fit(none, 'light-6-no-interviews.png');
});
