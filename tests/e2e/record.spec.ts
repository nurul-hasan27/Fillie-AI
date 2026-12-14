import { expect, test } from './fixtures';

/** The full record in Fillie: today's picks, unanswered questions, emails. The cloud is faked. */
test('picks can be marked and the whole record read, view only, all in the Database page', async ({ fillie }) => {
  const row: Record<string, unknown> = {
    id: 'agent-1', company: 'Acme Devices', role: 'Firmware Engineer Intern', status: 'drafted', interview_at: null, offer_lpa: null, applied_at: '2026-12-14',
    notes: [], rating: null, rating_source: null, url: 'https://jobs.example/acme', host: 'jobs.example', resume_name: 'Resume.pdf', offered_ctc: '', updated_at: 1,
    external_id: 'post:1', source: 'pasted post', jd_snapshot: 'We build firmware in C++.', cover_letter: 'Dear team, I built an AST2600 test bench.',
    answers: { 'Current location': 'TODO (you): answer this form question', 'Full name': 'Test Person' }, fit_score: 82, recruiter_email: 'hr@example.com',
    follow_up_at: null, resume_path: '',
    details: {
      location: 'Bengaluru', fitVerdict: 'Good match on firmware', pendingSkills: ['GraphQL'],
      emails: [{ direction: 'sent', to: 'hr@example.com', subject: 'Application for Firmware Intern', body: 'Hello, my resume is attached.', at: '2026-12-14T10:00:00Z', attachment: 'Resume.pdf' }],
      timeline: [{ at: '2026-12-14T09:00:00Z', text: 'Drafted with Gemini' }],
    },
  };
  let choice = '';
  await fillie.context.route('https://*.supabase.co/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const reply = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (request.method() === 'OPTIONS') return reply({});
    if (url.pathname === '/auth/v1/token') return reply({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, user: { id: 'u1', email: 'me@example.test' } });
    if (url.pathname === '/rest/v1/entitlements') return reply([{ paid: true }]);
    if (url.pathname === '/rest/v1/shortlist') {
      if (request.method() === 'PATCH') { choice = request.postDataJSON().choice; return reply([]); }
      return reply(choice === 'skip' ? [] : [{ external_id: 'yc-1', choice, data: { company: 'Orbit Labs', title: 'Software Engineer Intern', location: 'Bengaluru', url: 'https://jobs.example/orbit', why: 'C++ and Linux', score: 91, mode: 'fill' } }]);
    }
    if (url.pathname === '/rest/v1/applications') {
      return reply(request.method() === 'GET' ? [row] : []);
    }
    if (url.pathname.startsWith('/functions/')) return reply({ allowed: true, remaining: 3, limit: 3 });
    return reply([]);
  });
  const page = fillie.control;
  const shot = async (name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  const base = `chrome-extension://${fillie.extensionId}/pages/app.html`;
  await page.goto(`${base}#/account`);
  await page.reload();
  await page.locator('#auth-email').fill('me@example.test');
  await page.locator('#auth-password').fill('password-1234');
  await page.locator('#auth-form button[type="submit"]').click();
  await expect(page.locator('[data-card="accounts"]')).toContainText('me@example.test', { timeout: 20_000 });
  await page.goto(`${base}#/database`);

  const pick = page.locator('.pick', { hasText: 'Orbit Labs' });
  await expect(pick).toBeVisible();
  await page.locator('#pick-search').fill('nothing like this');
  await expect(pick).toHaveCount(0);
  await page.locator('#pick-search').fill('orbit');
  await expect(pick.locator('[data-action="pick-applied"]')).toBeVisible();
  await expect(page.locator('.details-btn')).toContainText('2 to answer');
  await shot('fillie-picks');

  await page.locator('.details-btn').click();
  const modal = page.locator('.details-modal');
  await expect(modal).toContainText('Application for Firmware Intern');
  await expect(modal).toContainText('Good match on firmware');
  await expect(modal).toContainText('Not answered yet');
  await expect(modal).toContainText('GraphQL');
  await expect(modal.locator('textarea, input')).toHaveCount(0);
  await shot('fillie-record');
});
