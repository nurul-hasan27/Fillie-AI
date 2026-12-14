import { describe, expect, it } from 'vitest';
import { handleAgent, mergeStatus, sha256Hex, type AgentStore, type StoredRow } from '../../supabase/functions/_shared/agent';
import { ApplicationStore } from '../../src/core/cloud/applications';
import { APPLICATION_STATUSES } from '../../src/core/cloud/types';
import { makeDb } from '../helpers/pg-backend';

const TOKEN = `fil_${'a'.repeat(43)}`;
const PDF = btoa('%PDF-1.4 test');

async function fakeStore() {
  const rows: Array<Record<string, unknown>> = [];
  const files = new Map<string, Uint8Array>();
  const picks: Array<{ external_id: string; data: Record<string, unknown> }> = [];
  const hash = await sha256Hex(TOKEN);
  const store: AgentStore = {
    userFor: async (h) => (h === hash ? 'u1' : null),
    find: async (user, externalId, url) =>
      (rows.find((r) => r.user_id === user && r.external_id === externalId)
        ?? (url ? rows.find((r) => r.user_id === user && r.url === url && !r.external_id) : undefined) ?? null) as StoredRow | null,
    insert: async (row) => void rows.push(row),
    update: async (user, id, patch) => void Object.assign(rows.find((r) => r.user_id === user && r.id === id)!, patch),
    upload: async (path, bytes) => void files.set(path, bytes),
    list: async () => rows,
    saveShortlist: async (_user, items) => void picks.splice(0, picks.length, ...items),
    shortlist: async () => picks,
  };
  return { store, rows, files, picks };
}

const body = (over: Record<string, unknown> = {}) => ({
  external_id: 'greenhouse:acme:1', company: 'Acme', role: 'Firmware Engineer', job_url: 'https://acme.example/1', source: 'greenhouse',
  status: 'drafted', applied_at: '2026-12-13', jd_snapshot: 'C++ on Linux', cover_letter: 'Hello', answers: { Why: 'Because' },
  fit_score: 80, recruiter_email: '', follow_up_at: null, notes: [], ...over,
});
const post = (store: AgentStore, b: unknown, token = TOKEN) => handleAgent({ method: 'POST', path: '/agent/applications', token, body: b }, store);

describe('agent API', () => {
  it('refuses a missing or unknown token', async () => {
    const { store } = await fakeStore();
    expect((await post(store, body(), '')).status).toBe(401);
    expect((await post(store, body(), `fil_${'b'.repeat(43)}`)).status).toBe(401);
  });

  it('is idempotent and never moves a status backwards', async () => {
    const { store, rows, files } = await fakeStore();
    expect((await post(store, body())).status).toBe(201);
    expect((await post(store, body({ status: 'applied', applied_at: '2026-12-14', resume: { name: 'r.pdf', data: PDF } }))).body.status).toBe('applied');
    rows[0].status = 'interview';
    expect((await post(store, body({ status: 'filled', cover_letter: '' }))).body.status).toBe('interview');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ cover_letter: 'Hello', applied_at: '2026-12-14', resume_name: 'r.pdf', jd_snapshot: 'C++ on Linux' });
    expect(files.size).toBe(1);
    expect([...files.keys()][0]).toBe(rows[0].resume_path);
  });

  it('adopts the row the extension made for the same posting', async () => {
    const { store, rows } = await fakeStore();
    rows.push({ id: 'app-1', user_id: 'u1', url: 'https://acme.example/1', status: 'applied', notes: ['mine'], applied_at: '2026-12-01' });
    expect((await post(store, body({ notes: ['agent'] }))).body).toMatchObject({ id: 'app-1', created: false, status: 'applied' });
    expect(rows[0]).toMatchObject({ notes: ['mine', 'agent'], external_id: 'greenhouse:acme:1' });
  });

  it('rejects bad input and ignores a file that is not a PDF', async () => {
    const { store, rows, files } = await fakeStore();
    expect((await post(store, body({ company: '' }))).status).toBe(400);
    expect((await post(store, body({ status: 'hired' }))).status).toBe(400);
    await post(store, body({ job_url: 'javascript:alert(1)', resume: { name: 'x', data: btoa('<html>') } }));
    expect(rows[0].url).toBe('');
    expect(files.size).toBe(0);
    expect(mergeStatus('ghosted', 'interview')).toBe('interview');
    expect(mergeStatus('needs_human', 'filled')).toBe('filled');
    expect(mergeStatus('applied', 'filled')).toBe('applied');
  });
});

describe('agent API: the record, edits and shortlist', () => {
  it('stores the details', async () => {
    const { store, rows } = await fakeStore();
    await post(store, body({ details: { emails: [{ subject: 'Hi' }] } }));
    expect(rows[0].details).toMatchObject({ emails: [{ subject: 'Hi' }] });
  });

  it('takes the shortlist and refuses a request without items', async () => {
    const { store, picks } = await fakeStore();
    const send = (b: unknown) => handleAgent({ method: 'POST', path: '/agent/shortlist', token: TOKEN, body: b }, store);
    expect((await send({})).status).toBe(400);
    expect((await send({ items: [{ id: 'j1', title: 'SDE' }, { title: 'no id' }] })).body).toEqual({ saved: 1 });
    expect(picks[0]).toMatchObject({ external_id: 'j1' });
  });
});

describe('migration 0012', () => {
  it('lets a user choose on their own picks only, and never add or rewrite one', async () => {
    const db = await makeDb();
    const [u1, u2] = ['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222'];
    await db.query('insert into auth.users (id) values ($1), ($2)', [u1, u2]);
    await db.query(`insert into public.shortlist (user_id, external_id) values ($1, 'j1')`, [u1]);
    await db.exec(`set role authenticated; set request.uid = '${u2}';`);
    expect((await db.query('select * from public.shortlist')).rows).toHaveLength(0);
    await db.exec(`set request.uid = '${u1}';`);
    await db.query(`update public.shortlist set choice = 'want'`);
    expect((await db.query('select choice from public.shortlist')).rows).toEqual([{ choice: 'want' }]);
    await expect(db.query(`update public.shortlist set data = '{}'::jsonb`)).rejects.toThrow();
    await expect(db.query(`insert into public.shortlist (user_id, external_id) values ($1, 'j2')`, [u1])).rejects.toThrow();
    await db.exec('reset role');
  });
});

describe('migration 0011', () => {
  it('accepts every status, keeps external ids unique and protects tokens', async () => {
    const db = await makeDb();
    const [u1, u2] = ['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222'];
    await db.query('insert into auth.users (id) values ($1), ($2)', [u1, u2]);
    for (const [i, status] of APPLICATION_STATUSES.entries()) {
      await db.query(`insert into public.applications (id, user_id, company, role, status, applied_at, updated_at, external_id) values ($1,$2,'A','B',$3,current_date,1,$4)`, [`a${i}`, u1, status, `x${i}`]);
    }
    await expect(db.query(`insert into public.applications (id, user_id, company, role, status, applied_at, updated_at, external_id) values ('dup',$1,'A','B','applied',current_date,1,'x0')`, [u1])).rejects.toThrow();
    await db.query('insert into public.agent_tokens (token_hash, user_id) values ($1, $2)', ['f'.repeat(64), u1]);
    await db.exec(`set role authenticated; set request.uid = '${u2}';`);
    expect((await db.query('select * from public.agent_tokens')).rows).toHaveLength(0);
    await expect(db.query('insert into public.agent_tokens (token_hash, user_id) values ($1, $2)', ['e'.repeat(64), u1])).rejects.toThrow();
    await db.exec('reset role');
  });
});

describe('extension and agent rows', () => {
  const memory = () => {
    const data = new Map<string, unknown>();
    return { read: async <T>(k: string) => data.get(k) as T | undefined, put: async (k: string, v: unknown) => void data.set(k, v) };
  };
  const offline = { getSession: async () => null } as never;

  it('marks a prepared application applied once its form is filled by hand', async () => {
    const store = new ApplicationStore(memory() as never, offline);
    await store.track({ company: 'Acme', role: 'SDE', status: 'drafted' });
    const again = await store.track({ company: 'Acme', role: 'SDE' });
    expect(again).toMatchObject({ created: false, app: { status: 'applied' } });
    expect((await store.summary()).total).toBe(1);
  });
});
