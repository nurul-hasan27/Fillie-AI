import { expect, test } from './fixtures';

/** Two accounts on one browser. The cloud is faked, so no real account is touched. */
test('adds a second account on the Account page and switches from the popup, keeping data apart', async ({ fillie }) => {
  const users: Record<string, string> = { 'first@example.test': 'u-first', 'second@example.test': 'u-second' };
  await fillie.context.route('https://*.supabase.co/**', async (route) => {
    const url = new URL(route.request().url());
    const reply = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (route.request().method() === 'OPTIONS') return reply({});
    if (url.pathname === '/auth/v1/token') {
      const { email } = route.request().postDataJSON() as { email: string };
      return reply({ access_token: `at-${users[email]}`, refresh_token: 'rt', expires_in: 3600, user: { id: users[email], email } });
    }
    if (url.pathname === '/rest/v1/entitlements') return reply([{ paid: true }]);
    if (url.pathname.startsWith('/functions/')) return reply({ allowed: true, remaining: 3, limit: 3 });
    return reply([]);
  });
  const shot = async (name: string, target = page) => {
    if (process.env.SHOTS) await target.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  };
  const storedName = () => page.evaluate(async () => ((await chrome.storage.local.get('fillie:profile'))['fillie:profile'] as { personal?: { fullName?: string } } | undefined)?.personal?.fullName ?? '');

  const page = fillie.control;
  const account = `chrome-extension://${fillie.extensionId}/pages/app.html#/account`;
  await page.goto(account);
  await page.reload();
  await page.locator('#auth-email').fill('first@example.test');
  await page.locator('#auth-password').fill('password-1234');
  await page.locator('#auth-form button[type="submit"]').click();
  const card = page.locator('[data-card="accounts"]');
  await expect(card).toContainText('first@example.test · active', { timeout: 20_000 });
  const firstName = await storedName();
  expect(firstName).not.toBe('');

  await card.locator('[data-action="add-account"]').click();
  await page.locator('#auth-email').fill('second@example.test');
  await page.locator('#auth-password').fill('password-1234');
  await page.locator('#auth-form button[type="submit"]').click();
  await expect(card).toContainText('second@example.test · active', { timeout: 20_000 });
  await expect(card).toContainText('first@example.test');
  expect(await storedName()).toBe(''); // the second account does not inherit the first one's profile
  await card.scrollIntoViewIfNeeded();
  await shot('fillie-accounts-page');

  const popup = await fillie.context.newPage();
  await popup.setViewportSize({ width: 380, height: 600 });
  await popup.goto(`chrome-extension://${fillie.extensionId}/pages/popup.html`);
  await popup.locator('.pop-user').click();
  const menu = popup.locator('.pop-accounts');
  await expect(menu).toBeVisible();
  await expect(menu.locator('[data-action="switch-account"]')).toHaveCount(2);
  await shot('fillie-popup-switcher', popup);
  await menu.locator('[data-action="switch-account"]', { hasText: 'first@example.test' }).click();
  await expect(popup.locator('.pop-user')).toHaveAttribute('title', 'first@example.test', { timeout: 20_000 });
  await expect.poll(storedName).toBe(firstName);

  await page.goto(account);
  await page.reload();
  await expect(card).toContainText('first@example.test · active');
  await expect(card).toContainText('second@example.test'); // still signed in
});
