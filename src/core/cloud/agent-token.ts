import { sha256 } from './fingerprint';
import type { CloudClient } from './client';

/**
 * A personal access token for the job agent on this computer. It is shown once; only its hash is stored,
 * so nobody (the database included) can read it back.
 */
export async function createAgentToken(client: CloudClient): Promise<string> {
  const session = await client.getSession();
  if (!session) throw new Error('Sign in first.');
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = `fil_${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  await client.json('/rest/v1/agent_tokens', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ token_hash: await sha256(token), user_id: session.user.id }),
  });
  return token;
}

export async function revokeAgentTokens(client: CloudClient): Promise<void> {
  const session = await client.getSession();
  if (!session) throw new Error('Sign in first.');
  await client.json(`/rest/v1/agent_tokens?user_id=eq.${encodeURIComponent(session.user.id)}`, { method: 'DELETE' });
}
