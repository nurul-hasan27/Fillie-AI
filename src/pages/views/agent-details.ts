import type { AgentDetails, Application, MailRecord } from '../../core/cloud/types';
import { escapeHtml, html, type TemplateResult } from '../../ui/dom';

const EMPTY: AgentDetails = {
  source: '', jdSnapshot: '', coverLetter: '', answers: {}, fitScore: null, recruiterEmail: '', followUpAt: null, resumePath: '',
  details: {},
};

const MAIL_LABEL: Record<MailRecord['direction'], string> = { sent: 'You sent', received: 'They wrote', draft: 'Draft, not sent' };

const when = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

const block = (title: string, body: TemplateResult | string, open = false) =>
  body ? html`<details class="details-block" ${open ? 'open' : ''}><summary>${title}</summary>${body}</details>` : '';

/** The answer text, and whether it still needs the user. */
const todo = (value: string) => /^TODO/.test(value) || !value.trim();

/**
 * Everything about one application, to read before an interview: the posting as it read then, what went out,
 * what came back and what was decided. View only: changes are made in the job agent.
 */
export function detailsModal(app: Application): TemplateResult {
  const a = app.agent ?? EMPTY;
  const d = a.details ?? {};
  const answers = Object.entries(a.answers);
  const missing = answers.filter(([, v]) => todo(String(v))).length;
  const fact = (name: string, value: TemplateResult | string | null | undefined) => (value ? html`<div><dt>${name}</dt><dd>${value}</dd></div>` : '');
  const link = d.applyUrl || app.url;
  return html`
    <div class="modal-backdrop" data-action="close-details">
      <section class="modal details-modal" role="dialog" aria-modal="true" aria-labelledby="details-title" data-id="${escapeHtml(app.id)}">
        <button class="prep-close" type="button" data-action="close-details" aria-label="Close">×</button>
        <header>
          <h2 id="details-title">${escapeHtml(app.company)}</h2>
          <p class="ff-meta">${escapeHtml(app.role)}</p>
        </header>
        <dl class="details-facts">
          ${fact('Source', escapeHtml(a.source))}
          ${fact('Location', escapeHtml(d.location ?? ''))}
          ${fact('Fit', a.fitScore !== null ? `${a.fitScore} / 100${d.fitVerdict ? `: ${escapeHtml(d.fitVerdict)}` : ''}` : '')}
          ${fact('Gaps', escapeHtml((d.gaps ?? []).join('; ')))}
          ${fact('Sent on', d.submittedAt ? escapeHtml(when(d.submittedAt)) : '')}
          ${fact('Recruiter', escapeHtml(a.recruiterEmail))}
          ${fact('Follow up', escapeHtml(a.followUpAt ?? ''))}
          ${fact('Apply page', link ? html`<a href="${escapeHtml(link)}" target="_blank" rel="noreferrer">Open</a>` : '')}
          ${fact('Resume used', a.resumePath
            ? html`<button class="ff-btn ff-btn-secondary ff-btn-sm" type="button" data-action="open-resume" data-id="${escapeHtml(app.id)}">Open ${escapeHtml(app.resumeName || 'resume')}</button>`
            : escapeHtml(`${app.resumeName}${d.resumeTrack ? ` (${d.resumeTrack})` : ''}`))}
        </dl>

        ${(d.pendingSkills ?? []).length ? html`<p class="details-note">Waiting for your yes or no in the job agent: ${escapeHtml(d.pendingSkills!.join(', '))}</p>` : ''}

        ${(d.warnings ?? []).length ? block('Warnings to check', html`<ul>${d.warnings!.map((w) => html`<li>${escapeHtml(w)}</li>`)}</ul>`, true) : ''}

        ${block(
          missing ? `Answers (${missing} still needed)` : 'Answers',
          answers.length
            ? html`${answers.map(([q, v]) => html`<div class="details-qa"><b>${escapeHtml(q)}</b><p>${todo(String(v)) ? html`<em>Not answered yet</em>` : escapeHtml(String(v))}</p></div>`)}`
            : '',
          true,
        )}
        ${block('Cover letter', a.coverLetter ? html`<pre class="details-text">${escapeHtml(a.coverLetter)}</pre>` : '', !answers.length)}
        ${block(
          `Emails (${d.emails?.length ?? 0})`,
          d.emails?.length
            ? html`${d.emails.map(
                (m) => html`<article class="details-mail"><p><b>${MAIL_LABEL[m.direction]}</b> <span class="ff-meta">${escapeHtml(when(m.at))}</span></p><p class="ff-meta">${escapeHtml(m.to ? `To ${m.to}` : `From ${m.from ?? ''}`)}${m.attachment ? escapeHtml(` · ${m.attachment}`) : ''}</p><p><b>${escapeHtml(m.subject)}</b></p><pre class="details-text">${escapeHtml(m.body)}</pre></article>`,
              )}`
            : '',
          true,
        )}
        ${block('What was typed into the form', d.filled?.length ? html`${d.filled.map((f) => html`<div class="details-qa"><b>${escapeHtml(f.label)}</b><p>${escapeHtml(f.value)}</p></div>`)}${d.blanks?.length ? html`<p class="ff-meta">Left empty: ${escapeHtml(d.blanks.join(', '))}</p>` : ''}` : '')}
        ${block('Decisions you made', d.decisions?.length ? html`<ul>${d.decisions.map((x) => html`<li>${escapeHtml(x.what)}: <b>${escapeHtml(x.answer)}</b></li>`)}</ul>` : '')}
        ${block('Timeline', d.timeline?.length ? html`<ul>${d.timeline.map((e) => html`<li><span class="ff-meta">${escapeHtml(when(e.at))}</span> ${escapeHtml(e.text)}</li>`)}</ul>` : '')}
        ${block('Job description', a.jdSnapshot ? html`<pre class="details-text">${escapeHtml(a.jdSnapshot)}</pre>` : '')}
        ${block('Resume text', d.resumeText ? html`<pre class="details-text">${escapeHtml(d.resumeText)}</pre>` : '')}
      </section>
    </div>
  `;
}

/** The token card on the Account page. The token is shown only right after it is made. */
export function agentTokenCard(token: string): TemplateResult {
  return html`
    <section class="ff-card">
      <div class="card-pad-lg stack-md">
        <h2 class="ff-title">Job agent</h2>
        <p class="ff-body ff-secondary">A token lets the job agent on your computer add applications to this tracker.</p>
        ${token
          ? html`<p class="ff-hint">Copy it now into ~/.openapply/.env as FILLIE_TOKEN. It is not shown again.</p>
              <code class="agent-token">${escapeHtml(token)}</code>
              <div class="row-wrap"><button class="ff-btn ff-btn-primary" type="button" data-action="copy-agent-token">Copy token</button></div>`
          : ''}
        <div class="row-wrap">
          <button class="ff-btn ff-btn-secondary" type="button" data-action="create-agent-token">Create token</button>
          <button class="ff-btn ff-btn-ghost" type="button" data-action="revoke-agent-tokens">Revoke all tokens</button>
        </div>
      </div>
    </section>
  `;
}
