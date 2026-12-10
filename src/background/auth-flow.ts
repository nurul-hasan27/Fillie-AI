import { createAuthWindow, isSiteSignInRedirect, type WindowsApi } from './popup-window';

export const AUTH_TIMEOUT_MS = 5 * 60 * 1000;
/** A service worker is stopped after about 30 quiet seconds; a sign-in can take longer than that. */
const KEEP_AWAKE_MS = 20_000;

/** The parts of the browser the sign-in window needs. */
export interface AuthBrowser {
  windows: WindowsApi & {
    remove(id: number): Promise<unknown>;
    onRemoved: { addListener(cb: (id: number) => void): void; removeListener(cb: (id: number) => void): void };
  };
  tabs?: {
    onUpdated?: {
      addListener(cb: (tabId: number, change: { url?: string }, tab: { windowId?: number; url?: string }) => void): void;
      removeListener(cb: (tabId: number, change: { url?: string }, tab: { windowId?: number; url?: string }) => void): void;
    };
  };
  runtime?: { getPlatformInfo?: () => Promise<unknown> };
}

interface Pending {
  windowId: number;
  resolve(url: string): void;
  reject(error: Error): void;
}

/**
 * Opens the provider's sign-in page in a small window (not a tab) and resolves with
 * the address that carries the finished sign-in. That is normally the extension's own
 * callback page, which reports back through `resolve`. If Supabase does not have that
 * address on its Redirect URLs it lands on Fillie's website instead; the tokens are in
 * that address too, so it is read from the window directly. Closing the window cancels.
 */
export function createAuthFlow(getBrowser: () => AuthBrowser | undefined, makeError: (message: string) => Error) {
  let pending: Pending | null = null;

  async function open(url: string): Promise<string> {
    const browser = getBrowser();
    if (!browser?.windows) throw makeError('Sign-in is not available here.');
    pending?.reject(makeError('Sign-in was cancelled.'));

    const windowId = await createAuthWindow(browser.windows, url);

    return new Promise<string>((resolve, reject) => {
      const awake = setInterval(() => void browser.runtime?.getPlatformInfo?.().catch(() => undefined), KEEP_AWAKE_MS);
      const finish = () => {
        clearTimeout(timer);
        clearInterval(awake);
        browser.windows.onRemoved.removeListener(onRemoved);
        browser.tabs?.onUpdated?.removeListener(onTab);
        if (pending?.windowId === windowId) pending = null;
      };
      const close = () => void browser.windows.remove(windowId).catch(() => undefined);
      const onRemoved = (id: number) => {
        if (id !== windowId) return;
        finish();
        reject(makeError('Sign-in was cancelled.'));
      };
      const onTab = (_tabId: number, change: { url?: string }, tab: { windowId?: number; url?: string }) => {
        if (tab.windowId !== windowId) return;
        const address = change.url ?? tab.url;
        if (address && isSiteSignInRedirect(address)) pending?.resolve(address);
      };
      const timer = setTimeout(() => {
        finish();
        close();
        reject(makeError('Sign-in timed out. Please try again.'));
      }, AUTH_TIMEOUT_MS);
      browser.windows.onRemoved.addListener(onRemoved);
      browser.tabs?.onUpdated?.addListener(onTab);
      pending = {
        windowId,
        resolve: (redirected) => {
          finish();
          close();
          resolve(redirected);
        },
        reject: (error) => {
          finish();
          close();
          reject(error);
        },
      };
    });
  }

  return {
    open,
    /** The extension's callback page reports the finished address. Returns false when nobody is waiting. */
    resolve(url: string): boolean {
      if (!pending) return false;
      pending.resolve(url);
      return true;
    },
  };
}
