import type { Storage } from '../storage';
import { STORAGE_KEYS } from '../storage';
import { SESSION_KEY } from './client';
import type { CloudSession } from './types';

/**
 * Several signed-in accounts on one browser. One is active. Everything that belongs to a person is set
 * aside under their id when another account takes over, so one account's data can never be shown in,
 * or backed up to, another. Device things (AI keys, theme, the tour, the trial counter) stay shared.
 */
export const ACCOUNTS_KEY = 'fillie:accounts';

const PERSONAL_KEYS = [
  STORAGE_KEYS.profile,
  STORAGE_KEYS.memory,
  STORAGE_KEYS.resumes,
  STORAGE_KEYS.resume,
  STORAGE_KEYS.cache,
  STORAGE_KEYS.stats,
  'fillie:last-session',
  'fillie:applications',
  'fillie:last-backup',
  'fillie:backup-pending',
];

/** Whose data is on the device right now. Outlives the session, so an expired sign-in never leaks it. */
const OWNER_KEY = 'fillie:data-owner';
const shelfKey = (userId: string) => `fillie:account-data:${userId}`;

export interface AccountSummary {
  id: string;
  email: string;
  active: boolean;
}

type Store = Pick<Storage, 'read' | 'put' | 'drop'>;
type Sessions = Record<string, CloudSession>;

export class Accounts {
  constructor(private readonly storage: Store) {}

  private async saved(): Promise<Sessions> {
    return (await this.storage.read<Sessions>(ACCOUNTS_KEY)) ?? {};
  }

  private current(): Promise<CloudSession | undefined> {
    return this.storage.read<CloudSession>(SESSION_KEY);
  }

  async list(): Promise<AccountSummary[]> {
    const [sessions, active] = await Promise.all([this.saved(), this.current()]);
    const all = { ...sessions, ...(active && { [active.user.id]: active }) };
    // A sign-in made before this version has no owner noted yet.
    if (active && !(await this.storage.read(OWNER_KEY))) await this.storage.put(OWNER_KEY, active.user.id);
    return Object.values(all)
      .map((s) => ({ id: s.user.id, email: s.user.email, active: s.user.id === active?.user.id }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }

  /** Keeps the newest tokens of the active account on the list. */
  async remember(): Promise<void> {
    const active = await this.current();
    if (!active) return;
    await this.storage.put(ACCOUNTS_KEY, { ...(await this.saved()), [active.user.id]: active });
    await this.storage.put(OWNER_KEY, active.user.id);
  }

  private owner(): Promise<string | undefined> {
    return this.storage.read<string>(OWNER_KEY);
  }

  private async setAside(userId: string): Promise<void> {
    const shelf: Record<string, unknown> = {};
    for (const key of PERSONAL_KEYS) {
      const value = await this.storage.read<unknown>(key);
      if (value !== undefined) shelf[key] = value;
    }
    await this.storage.put(shelfKey(userId), shelf);
    for (const key of PERSONAL_KEYS) await this.storage.drop(key);
  }

  private async takeOut(userId: string): Promise<void> {
    const shelf = (await this.storage.read<Record<string, unknown>>(shelfKey(userId))) ?? {};
    for (const key of PERSONAL_KEYS) {
      if (shelf[key] === undefined) await this.storage.drop(key);
      else await this.storage.put(key, shelf[key]);
    }
    await this.storage.drop(shelfKey(userId));
  }

  /**
   * Call after a sign-in; `previous` is the session it replaced, if any. A different person than the one
   * whose data is here gets their own data back (or a clean slate). The first sign-in ever keeps what
   * was typed while signed out.
   */
  async adopt(previous: CloudSession | undefined): Promise<void> {
    const active = await this.current();
    if (!active) return;
    if (previous && previous.user.id !== active.user.id) {
      await this.storage.put(ACCOUNTS_KEY, { ...(await this.saved()), [previous.user.id]: previous });
    }
    const owner = previous?.user.id ?? (await this.owner());
    if (owner && owner !== active.user.id) {
      await this.setAside(owner);
      await this.takeOut(active.user.id);
    } else if (await this.storage.read(shelfKey(active.user.id))) {
      await this.takeOut(active.user.id);
    }
    await this.remember();
  }

  /** Makes another signed-in account the active one. False when it is not on this browser. */
  async switchTo(userId: string): Promise<boolean> {
    const target = (await this.saved())[userId];
    const active = await this.current();
    if (active?.user.id === userId) return true;
    if (!target) return false;
    if (active) await this.remember();
    const owner = active?.user.id ?? (await this.owner());
    if (owner !== userId) {
      if (owner) await this.setAside(owner);
      await this.takeOut(userId);
    }
    await this.storage.put(SESSION_KEY, target);
    await this.storage.put(OWNER_KEY, userId);
    return true;
  }

  /** Drops a sign-in that no longer works; the account's data stays for when it signs in again. */
  async forget(userId: string): Promise<void> {
    const sessions = await this.saved();
    delete sessions[userId];
    await this.storage.put(ACCOUNTS_KEY, sessions);
  }

  /** Takes an account off this browser. When it was the active one, the next account takes over. */
  async remove(userId: string): Promise<CloudSession | undefined> {
    const sessions = await this.saved();
    const active = await this.current();
    const removed = active?.user.id === userId ? active : sessions[userId];
    delete sessions[userId];
    await this.storage.put(ACCOUNTS_KEY, sessions);
    if (active?.user.id !== userId) {
      await this.storage.drop(shelfKey(userId));
      return removed;
    }
    const next = Object.keys(sessions)[0];
    // The last account keeps its data on this device, as signing out always has.
    if (!next) {
      await this.storage.drop(SESSION_KEY);
      return removed;
    }
    await this.setAside(userId);
    await this.storage.drop(shelfKey(userId));
    await this.takeOut(next);
    await this.storage.put(SESSION_KEY, sessions[next]);
    await this.storage.put(OWNER_KEY, next);
    return removed;
  }
}
