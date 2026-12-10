import { expect, test, PROFILE } from '../e2e/fixtures';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

/** Popup counters with 1 to 6 digit numbers, both themes. */
const OUT = path.resolve('release/audit/numbers');
mkdirSync(OUT, { recursive: true });

const CASES: Record<string, [number, number, number, number, number]> = {
  small: [4, 0, 3, 0, 1],
  three: [999, 245, 318, 128, 308],
  four: [8888, 2450, 3180, 1280, 1978],
  huge: [1234567, 99999, 123456, 10000, 1001112],
};

test('popup counters with large numbers', async ({ fillie }) => {
  await fillie.seedProfile(PROFILE);
  for (const theme of ['light', 'dark'] as const) {
    await fillie.control.evaluate((t) => chrome.storage.local.set({ 'fillie:theme': t }).then(() => chrome.storage.local.remove('fillie:popup-cache')), theme);
    const popup = await fillie.context.newPage();
    await popup.setViewportSize({ width: 380, height: 640 });
    await popup.goto(`chrome-extension://${fillie.extensionId}/pages/popup.html`);
    await popup.waitForSelector('.pop-total b');
    await popup.waitForTimeout(900);
    for (const [name, [total, applied, interview, offer, rejected]] of Object.entries(CASES)) {
      await popup.evaluate(async (data) => {
        const cache = (await chrome.storage.local.get('fillie:popup-cache'))['fillie:popup-cache'];
        cache.summary = { total: data.total, counts: data.counts, upcoming: [], localOnly: false };
        cache.at = Date.now();
        await chrome.storage.local.set({ 'fillie:popup-cache': cache, 'fillie:popup-dirty': 0 });
      }, { total, counts: { applied, interview, offer, rejected } });
      await popup.reload();
      await popup.waitForSelector('.pop-total b');
      await popup.waitForTimeout(500);
      const layout = await popup.evaluate(() => {
        const box = (el: Element) => el.getBoundingClientRect();
        const chips = [...document.querySelectorAll<HTMLElement>('.pop-chip')];
        return {
          tops: chips.map((c) => Math.round(box(c).top)),
          widths: chips.map((c) => Math.round(box(c).width)),
          spill: chips.map((c) => c.scrollWidth - c.clientWidth),
          right: Math.round(box(chips.at(-1)!).right),
          hero: [Math.round(box(document.querySelector('.pop-viewall')!).right), Math.round(box(document.querySelector('.pop-hero-top')!).right)],
          page: document.documentElement.scrollWidth,
        };
      });
      console.log(theme, name, JSON.stringify(layout));
      await popup.screenshot({ path: path.join(OUT, `${theme}-${name}.png`), clip: { x: 0, y: 0, width: 380, height: 290 } });
      expect.soft(new Set(layout.tops).size, `${name}: one row`).toBe(1);
      expect.soft(Math.max(...layout.widths) - Math.min(...layout.widths), `${name}: equal tiles`).toBeLessThanOrEqual(1);
      expect.soft(Math.max(...layout.spill), `${name}: nothing spills`).toBeLessThanOrEqual(0);
      expect.soft(layout.right).toBeLessThanOrEqual(364);
      expect.soft(layout.page).toBeLessThanOrEqual(380);
    }
    await popup.close();
  }
});
