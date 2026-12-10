export function inside<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
  return root.querySelector<T>(selector)!;
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

export async function copyLink(url: string, field: HTMLInputElement) {
  try { await navigator.clipboard.writeText(url); }
  catch { field.focus(); field.select(); document.execCommand('copy'); }
}

export function lockScreen() {
  let lock: WakeLockSentinel | undefined;
  let requesting = false;
  async function acquire() {
    if (document.hidden || (lock && !lock.released) || !navigator.wakeLock || requesting) return;
    requesting = true;
    try { lock = await navigator.wakeLock.request('screen'); }
    catch { /* The browser or operating system may decline the request. */ }
    finally { requesting = false; }
  }
  document.addEventListener('visibilitychange', () => void acquire());
  void acquire();
}
