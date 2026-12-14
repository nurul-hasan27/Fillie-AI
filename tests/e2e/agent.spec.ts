import { expect, test } from './fixtures';

test('shows what the job agent prepared: statuses, fit, posting, letter and answers', async ({ fillie }) => {
  await fillie.sendToWorker({
    type: 'fillie:apps-save',
    app: {
      id: 'agent-1', company: 'Meesho', role: 'Software Engineer Intern', status: 'drafted', interviewAt: null, offerLpa: null,
      appliedAt: '2026-12-14', notes: [], rating: null, ratingSource: null, url: 'https://jobs.example/1', host: 'jobs.example',
      resumeName: 'Resume.pdf', offeredCtc: '', updatedAt: 1,
      agent: {
        source: 'lever', jdSnapshot: 'Build services in C++ <b>fast</b>.', coverLetter: 'Hello Meesho team', answers: { 'Notice period': 'Immediately' },
        fitScore: 74, recruiterEmail: 'hr@meesho.example', followUpAt: '2026-12-21', resumePath: 'u/abc.pdf',
      },
    },
  });
  const page = fillie.control;
  await page.goto(`chrome-extension://${fillie.extensionId}/pages/app.html#/database`);
  await page.reload();
  const row = page.locator('.app-row').first();
  await expect(row.locator('.tag-drafted')).toHaveText('Drafted', { timeout: 20_000 });
  await expect(row).toContainText('Prepared');
  await expect(page.locator('.db-toolbar .status-chips button')).toHaveCount(10);

  await row.locator('[data-action="open-details"]').click();
  const modal = page.locator('.details-modal');
  await expect(modal).toContainText('Build services in C++ <b>fast</b>.'); // shown as text, never as markup
  await expect(modal).toContainText('Hello Meesho team');
  await expect(modal).toContainText('Immediately');
  await expect(modal).toContainText('74 / 100');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await modal.locator('h2').click();
  await expect(modal).toBeVisible();
  await modal.locator('[data-action="close-details"]').click();
  await expect(modal).toHaveCount(0);
});
