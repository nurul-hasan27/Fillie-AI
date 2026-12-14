// The job agent's API. Its caller is a script, not a signed-in browser, so it carries its own token.
// Deploy with: supabase functions deploy agent --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleAgent, type AgentStore, type StoredRow } from '../_shared/agent.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const COLUMNS = 'id,status,url,notes,applied_at';

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

const store: AgentStore = {
  async userFor(tokenHash) {
    const row = check(await admin.from('agent_tokens').select('user_id').eq('token_hash', tokenHash).maybeSingle());
    if (row) await admin.from('agent_tokens').update({ last_used_at: new Date().toISOString() }).eq('token_hash', tokenHash);
    return row?.user_id ?? null;
  },
  async find(userId, externalId, url) {
    const mine = () => admin.from('applications').select(COLUMNS).eq('user_id', userId);
    const byId = check(await mine().eq('external_id', externalId).limit(1));
    if (byId?.length) return byId[0] as StoredRow;
    // The extension may already have recorded this posting while filling it.
    if (!url) return null;
    const byUrl = check(await mine().eq('url', url).is('external_id', null).limit(1));
    return (byUrl?.[0] as StoredRow) ?? null;
  },
  async insert(row) {
    check(await admin.from('applications').insert(row));
    // Once it is an application it is no longer a pick waiting for a decision.
    await admin.from('shortlist').delete().eq('user_id', row.user_id as string).eq('external_id', row.external_id as string);
  },
  async update(userId, id, patch) {
    check(await admin.from('applications').update(patch).eq('user_id', userId).eq('id', id));
  },
  async upload(path, bytes) {
    check(await admin.storage.from('agent-resumes').upload(path, bytes, { contentType: 'application/pdf', upsert: true }));
  },
  async list(userId, limit) {
    return check(await admin.from('applications').select('id,external_id,company,role,status,source,url,applied_at,follow_up_at')
      .eq('user_id', userId).order('applied_at', { ascending: false }).limit(limit)) ?? [];
  },
  async saveShortlist(userId, items) {
    const today = new Date().toISOString().slice(0, 10);
    // Older, undecided picks make room for today's.
    check(await admin.from('shortlist').delete().eq('user_id', userId).eq('choice', ''));
    if (items.length) check(await admin.from('shortlist').upsert(items.map((item) => ({ user_id: userId, day: today, ...item })), { onConflict: 'user_id,external_id' }));
  },
  async shortlist(userId) {
    return check(await admin.from('shortlist').select('external_id,choice,day').eq('user_id', userId).limit(300)) ?? [];
  },
};

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  try {
    const body = req.method === 'POST' ? await req.json().catch(() => null) : null;
    const result = await handleAgent(
      { method: req.method, path: new URL(req.url).pathname, token: req.headers.get('x-agent-token') ?? '', body },
      store,
    );
    return reply(result.body, result.status);
  } catch (error) {
    console.log(JSON.stringify({ event: 'agent_error', message: (error as Error).message }));
    return reply({ error: 'server error' }, 500);
  }
});
