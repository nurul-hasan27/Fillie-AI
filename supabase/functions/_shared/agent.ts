// What the `agent` function does, kept free of Deno and Supabase so it can be unit tested.

export const AGENT_STATUSES = ['drafted', 'filled', 'needs_human', 'applied', 'interview', 'offer', 'rejected', 'ghosted', 'withdrawn'] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export interface StoredRow {
  id: string;
  status: AgentStatus;
  url: string;
  notes: string[];
  applied_at: string;
}

export interface AgentStore {
  userFor(tokenHash: string): Promise<string | null>;
  find(userId: string, externalId: string, url: string): Promise<StoredRow | null>;
  insert(row: Record<string, unknown>): Promise<void>;
  update(userId: string, id: string, patch: Record<string, unknown>): Promise<void>;
  upload(path: string, bytes: Uint8Array): Promise<void>;
  list(userId: string, limit: number): Promise<unknown[]>;
  /** Replaces the shortlist, keeping what the user already chose. */
  saveShortlist(userId: string, items: Array<{ external_id: string; data: Record<string, unknown> }>): Promise<void>;
  shortlist(userId: string): Promise<unknown[]>;
}

export interface AgentResult {
  status: number;
  body: Record<string, unknown>;
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const MAX_PDF = 6 * 1024 * 1024;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

// A later step is never undone by the agent: the user may have moved the row on by hand.
const RANK: Record<AgentStatus, number> = {
  drafted: 0, filled: 1, needs_human: 2, applied: 3, ghosted: 4, interview: 5, rejected: 6, withdrawn: 6, offer: 7,
};

export function mergeStatus(current: AgentStatus, incoming: AgentStatus): AgentStatus {
  // "Needs you" is a snag, not a step: once the agent drafts or fills again, it is over.
  if (current === 'needs_human' && (incoming === 'drafted' || incoming === 'filled')) return incoming;
  // Silence was only a guess: a real reply replaces it.
  return RANK[incoming] >= RANK[current] ? incoming : current;
}

async function fields(userId: string, body: Record<string, unknown>, store: AgentStore): Promise<Record<string, unknown>> {
  const answers = body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers) ? body.answers : {};
  const fit = Number(body.fit_score);
  const out: Record<string, unknown> = {
    source: text(body.source, 40),
    jd_snapshot: text(body.jd_snapshot, 60_000),
    cover_letter: text(body.cover_letter, 10_000),
    answers: JSON.stringify(answers).length < 100_000 ? answers : {},
    fit_score: body.fit_score !== null && Number.isFinite(fit) ? Math.max(0, Math.min(100, Math.round(fit))) : null,
    recruiter_email: text(body.recruiter_email, 200),
    follow_up_at: day(body.follow_up_at),
  };
  // The full record: emails, timeline, decisions, what was typed into the form.
  if (body.details && typeof body.details === 'object' && !Array.isArray(body.details) && JSON.stringify(body.details).length < 300_000) {
    out.details = body.details;
  }
  const resume = body.resume as { name?: unknown; data?: unknown } | undefined;
  if (resume && typeof resume.data === 'string' && resume.data.length < MAX_PDF * 1.4) {
    const bytes = Uint8Array.from(atob(resume.data), (c) => c.charCodeAt(0));
    if (bytes.length <= MAX_PDF && String.fromCharCode(...bytes.slice(0, 4)) === '%PDF') {
      // The hash is computed here, from the bytes actually stored.
      const hash = await sha256Hex(bytes);
      const path = `${userId}/${hash}.pdf`;
      await store.upload(path, bytes);
      Object.assign(out, { resume_path: path, resume_sha256: hash, resume_name: text(resume.name, 80) });
    }
  }
  return out;
}

export async function handleAgent(
  request: { method: string; path: string; token: string; body: unknown },
  store: AgentStore,
  now: () => number = Date.now,
): Promise<AgentResult> {
  if (!/^fil_[A-Za-z0-9_-]{30,}$/.test(request.token)) return { status: 401, body: { error: 'bad token' } };
  const userId = await store.userFor(await sha256Hex(request.token));
  if (!userId) return { status: 401, body: { error: 'unknown token' } };
  if (request.path.endsWith('/shortlist')) {
    if (request.method === 'GET') return { status: 200, body: { shortlist: await store.shortlist(userId) } };
    if (request.method !== 'POST') return { status: 405, body: { error: 'method not allowed' } };
    const raw = (request.body as { items?: unknown } | null)?.items;
    if (!Array.isArray(raw)) return { status: 400, body: { error: 'items are required' } };
    const items = raw.slice(0, 500).flatMap((item) => {
      const data = (item ?? {}) as Record<string, unknown>;
      const id = text(data.id, 200);
      return id && JSON.stringify(data).length < 4000 ? [{ external_id: id, data }] : [];
    });
    await store.saveShortlist(userId, items);
    return { status: 200, body: { saved: items.length } };
  }
  if (!request.path.endsWith('/applications')) return { status: 404, body: { error: 'not found' } };
  if (request.method === 'GET') return { status: 200, body: { applications: await store.list(userId, 200) } };
  if (request.method !== 'POST') return { status: 405, body: { error: 'method not allowed' } };

  const body = (request.body ?? {}) as Record<string, unknown>;
  const externalId = text(body.external_id, 200);
  const company = text(body.company, 120).trim();
  const role = text(body.role, 160).trim();
  const status = body.status as AgentStatus;
  if (!externalId || !company || !role) return { status: 400, body: { error: 'external_id, company and role are required' } };
  if (!AGENT_STATUSES.includes(status)) return { status: 400, body: { error: `unknown status ${String(body.status)}` } };
  const url = /^https?:\/\//.test(String(body.job_url)) ? text(body.job_url, 2000) : '';
  const notes = (Array.isArray(body.notes) ? body.notes : []).map((n) => text(n, 300).trim()).filter(Boolean);

  const extra = await fields(userId, body, store);
  const existing = await store.find(userId, externalId, url);
  if (existing) {
    const next = mergeStatus(existing.status, status);
    const patch: Record<string, unknown> = {
      external_id: externalId,
      status: next,
      notes: [...new Set([...(existing.notes ?? []), ...notes])].slice(-8),
      updated_at: now(),
      // Empty values never erase what is already there.
      ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== '' && v !== null && JSON.stringify(v) !== '{}')),
    };
    // The date becomes the day it was sent.
    if (existing.status !== next && next === 'applied' && day(body.applied_at)) patch.applied_at = body.applied_at;
    await store.update(userId, existing.id, patch);
    return { status: 200, body: { id: existing.id, status: next, created: false } };
  }
  const id = `agent-${(await sha256Hex(`${userId}|${externalId}`)).slice(0, 24)}`;
  await store.insert({
    id, user_id: userId, external_id: externalId, company, role, status, url,
    host: url ? new URL(url).hostname : '', notes: notes.slice(-8),
    applied_at: day(body.applied_at) ?? new Date(now()).toISOString().slice(0, 10),
    updated_at: now(), ...extra,
  });
  return { status: 201, body: { id, status, created: true } };
}
