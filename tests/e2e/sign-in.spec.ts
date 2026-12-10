import { expect, test } from './fixtures';

/**
 * Supabase sends the sign-in window to the extension's callback page only when that address is on its
 * Redirect URLs list. When it is not, it lands on Fillie's website with the same tokens in the address.
 * Both must finish the sign-in and close the window.
 */
test('finishes and closes the window when the provider lands on the website instead of the extension', async ({ fillie }) => {
  const site = 'https://www.fillie.app/#access_token=at&refresh_token=rt&expires_in=3600&token_type=bearer';
  // The website itself is not needed, only the address the window ends on.
  await fillie.context.route('https://www.fillie.app/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Fillie</h1>' }));
  const start = `http://127.0.0.1:4321/mock-auth/redirect?delay=1500&to=${encodeURIComponent(site)}`;
  const tabsBefore = fillie.context.pages().length;

  const pending = fillie.sendToWorker<{ ok: boolean; url?: string; error?: string }>({ type: 'fillie:auth-popup', url: start });
  const popup = await fillie.context.waitForEvent('page', { timeout: 15_000 });

  const result = await pending;
  expect(result.ok).toBe(true);
  expect(result.url).toContain('access_token=at');
  await expect.poll(() => popup.isClosed(), { timeout: 15_000 }).toBe(true);
  expect(fillie.context.pages().length).toBe(tabsBefore);
});

test('a look-alike website address does not finish a sign-in', async ({ fillie }) => {
  const fake = 'https://www.fillie.app.evil.example/#access_token=at&refresh_token=rt';
  await fillie.context.route('https://www.fillie.app.evil.example/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'x' }));
  const pending = fillie.sendToWorker<{ ok: boolean; error?: string }>({
    type: 'fillie:auth-popup',
    url: `http://127.0.0.1:4321/mock-auth/redirect?to=${encodeURIComponent(fake)}`,
  });
  const popup = await fillie.context.waitForEvent('page', { timeout: 15_000 });
  await popup.waitForTimeout(1500);
  expect(popup.isClosed()).toBe(false);
  await popup.close();
  expect((await pending).ok).toBe(false);
});

test('an open Fillie page reloads by itself once a sign-in has finished', async ({ fillie }) => {
  await fillie.control.goto(`chrome-extension://${fillie.extensionId}/pages/app.html#/account`);
  await fillie.control.reload();
  await fillie.control.waitForSelector('.app');
  const mark = () => fillie.control.evaluate(() => (window as unknown as { __before?: boolean }).__before);
  await fillie.control.evaluate(() => void ((window as unknown as { __before: boolean }).__before = true));
  // What the background writes at the very end of every successful sign-in.
  await fillie.control.evaluate(() => chrome.storage.local.set({ 'fillie:signed-in-at': Date.now() }));
  await expect.poll(() => mark().catch(() => true), { timeout: 10_000 }).toBeUndefined();
  await expect(fillie.control.locator('.app')).toBeVisible();
  expect(fillie.control.url()).toContain('#/account'); // stays on the same page
  await expect(fillie.control.getByText('Signed in').first()).toBeVisible();
});
