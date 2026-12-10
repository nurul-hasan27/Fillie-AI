import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_TIMEOUT_MS, createAuthFlow, type AuthBrowser } from '../../src/background/auth-flow';

function fakeBrowser() {
  const removedListeners = new Set<(id: number) => void>();
  const tabListeners = new Set<(tabId: number, change: { url?: string }, tab: { windowId?: number; url?: string }) => void>();
  const removed: number[] = [];
  const browser: AuthBrowser = {
    windows: {
      getLastFocused: async () => ({ left: 0, top: 0, width: 1400, height: 900 }),
      create: async () => ({ id: 5 }),
      remove: async (id) => void removed.push(id),
      onRemoved: { addListener: (cb) => void removedListeners.add(cb), removeListener: (cb) => void removedListeners.delete(cb) },
    },
    tabs: { onUpdated: { addListener: (cb) => void tabListeners.add(cb), removeListener: (cb) => void tabListeners.delete(cb) } },
    runtime: { getPlatformInfo: async () => ({}) },
  };
  return {
    browser,
    removed,
    closeWindow: (id: number) => removedListeners.forEach((cb) => cb(id)),
    navigate: (windowId: number, url: string) => tabListeners.forEach((cb) => cb(1, { url }, { windowId, url })),
    listeners: () => removedListeners.size + tabListeners.size,
  };
}

const TOKENS = '#access_token=a&refresh_token=b&expires_in=3600';

describe('sign-in window flow', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('finishes when the extension callback page reports back, and closes the window', async () => {
    const fake = fakeBrowser();
    const flow = createAuthFlow(() => fake.browser, (m) => new Error(m));
    const promise = flow.open('https://provider');
    await vi.advanceTimersByTimeAsync(0);
    expect(flow.resolve(`chrome-extension://x/pages/auth-callback.html${TOKENS}`)).toBe(true);
    await expect(promise).resolves.toContain('access_token=a');
    expect(fake.removed).toEqual([5]);
    expect(fake.listeners()).toBe(0);
  });

  it('finishes when the window ends up on the Fillie website with the tokens', async () => {
    const fake = fakeBrowser();
    const flow = createAuthFlow(() => fake.browser, (m) => new Error(m));
    const promise = flow.open('https://provider');
    await vi.advanceTimersByTimeAsync(0);
    fake.navigate(5, 'https://accounts.google.com/signin');
    fake.navigate(9, `https://www.fillie.app/${TOKENS}`); // another window: ignored
    fake.navigate(5, `https://www.fillie.app/${TOKENS}`);
    await expect(promise).resolves.toContain('access_token=a');
    expect(fake.removed).toEqual([5]);
  });

  it('ignores look-alike sites', async () => {
    const fake = fakeBrowser();
    const flow = createAuthFlow(() => fake.browser, (m) => new Error(m));
    const promise = flow.open('https://provider');
    const settled = vi.fn();
    promise.then(settled, settled);
    await vi.advanceTimersByTimeAsync(0);
    fake.navigate(5, `https://www.fillie.app.evil.example/${TOKENS}`);
    await vi.advanceTimersByTimeAsync(10);
    expect(settled).not.toHaveBeenCalled();
    fake.closeWindow(5);
    await expect(promise).rejects.toThrow(/cancelled/);
  });

  it('is cancelled when the user closes the window, and times out after five minutes', async () => {
    const fake = fakeBrowser();
    const flow = createAuthFlow(() => fake.browser, (m) => new Error(m));
    const closed = flow.open('https://provider');
    const caught = closed.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(0);
    fake.closeWindow(5);
    expect(await caught).toMatch(/cancelled/);

    const slow = flow.open('https://provider');
    const slowCaught = slow.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(AUTH_TIMEOUT_MS + 10);
    expect(await slowCaught).toMatch(/timed out/);
    expect(fake.listeners()).toBe(0);
  });

  it('keeps the browser worker awake while waiting', async () => {
    const fake = fakeBrowser();
    let pings = 0;
    fake.browser.runtime!.getPlatformInfo = async () => void pings++;
    const flow = createAuthFlow(() => fake.browser, (m) => new Error(m));
    const promise = flow.open('https://provider');
    promise.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(65_000);
    expect(pings).toBeGreaterThanOrEqual(3);
    flow.resolve('x');
    await promise.catch(() => undefined);
  });

  it('says nothing is waiting when a callback arrives unasked', () => {
    const fake = fakeBrowser();
    expect(createAuthFlow(() => fake.browser, (m) => new Error(m)).resolve('x')).toBe(false);
  });
});
