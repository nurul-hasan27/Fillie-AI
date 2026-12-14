import { describe, expect, it } from 'vitest';
import { Storage } from '../../src/core/storage';
import { Accounts } from '../../src/core/cloud/accounts';
import { CloudClient, SESSION_KEY, type FetchFn } from '../../src/core/cloud/client';
import type { CloudSession } from '../../src/core/cloud/types';

const session = (id: string, expiresAt = Date.now() + 3_600_000): CloudSession => ({
  accessToken: `a-${id}`, refreshToken: `r-${id}`, expiresAt, user: { id, email: `${id}@x.com` },
});
const QUEUE = 'fillie:applications';
const RESUMES = 'fillie:resumes';

/** What a successful sign-in does: replace the session, then adopt it. */
async function signIn(storage: Storage, accounts: Accounts, id: string) {
  const previous = await storage.read<CloudSession>(SESSION_KEY);
  await storage.put(SESSION_KEY, session(id));
  await accounts.adopt(previous);
}

describe('several accounts on one browser', () => {
  it('keeps what was typed before the first sign-in', async () => {
    const storage = new Storage();
    await storage.put(RESUMES, 'typed signed out');
    await signIn(storage, new Accounts(storage), 'a');
    expect(await storage.read(RESUMES)).toBe('typed signed out');
  });

  it('gives each account its own data and brings it back on switching', async () => {
    const storage = new Storage();
    const accounts = new Accounts(storage);
    await signIn(storage, accounts, 'a');
    await storage.put(RESUMES, 'resume of a');
    await storage.put(QUEUE, { rows: ['a row'] });
    await storage.put('fillie:theme', 'dark');

    await signIn(storage, accounts, 'b');
    expect(await storage.read(RESUMES)).toBeUndefined();
    expect(await storage.read(QUEUE)).toBeUndefined();
    expect(await storage.read('fillie:theme')).toBe('dark'); // a device setting
    await storage.put(RESUMES, 'resume of b');

    expect(await accounts.list()).toEqual([
      { id: 'a', email: 'a@x.com', active: false },
      { id: 'b', email: 'b@x.com', active: true },
    ]);
    expect(await accounts.switchTo('a')).toBe(true);
    expect(await storage.read(RESUMES)).toBe('resume of a');
    expect(await storage.read(QUEUE)).toEqual({ rows: ['a row'] });
    expect((await storage.read<CloudSession>(SESSION_KEY))?.user.id).toBe('a');
    await accounts.switchTo('b');
    expect(await storage.read(RESUMES)).toBe('resume of b');
    expect(await accounts.switchTo('nobody')).toBe(false);
  });

  it('signing out the active account hands over to the other one', async () => {
    const storage = new Storage();
    const accounts = new Accounts(storage);
    await signIn(storage, accounts, 'a');
    await storage.put(RESUMES, 'resume of a');
    await signIn(storage, accounts, 'b');
    await storage.put(RESUMES, 'resume of b');
    await accounts.remove('b');
    expect((await storage.read<CloudSession>(SESSION_KEY))?.user.id).toBe('a');
    expect(await storage.read(RESUMES)).toBe('resume of a');
    expect((await accounts.list()).map((x) => x.id)).toEqual(['a']);
  });

  it('never hands one person’s data to the next sign-in, even after their session expired', async () => {
    const storage = new Storage();
    const accounts = new Accounts(storage);
    await signIn(storage, accounts, 'a');
    await storage.put(RESUMES, 'resume of a');
    await storage.drop(SESSION_KEY);
    await signIn(storage, accounts, 'b');
    expect(await storage.read(RESUMES)).toBeUndefined();
    await accounts.switchTo('a');
    expect(await storage.read(RESUMES)).toBe('resume of a');
  });

  it('a token refresh that finishes after a switch does not put the old account back', async () => {
    const storage = new Storage();
    await storage.put(SESSION_KEY, session('a', Date.now() - 1));
    const fetchImpl = (async () => {
      await storage.put(SESSION_KEY, session('b')); // the user switched while the server was answering
      return new Response(JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_in: 3600, user: { id: 'a' } }));
    }) as unknown as FetchFn;
    await new CloudClient(storage, { fetchImpl }).getSession();
    expect((await storage.read<CloudSession>(SESSION_KEY))?.user.id).toBe('b');
  });
});
