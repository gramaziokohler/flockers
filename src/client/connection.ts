import { codeSession, createIdentity, normalizeCode, sessionCode } from './identity.ts';
import type { PeerConnection } from './peers.ts';

export const params = new URLSearchParams(location.search);
export let session = params.get('s');
// A short join link carries only the code; the session is derived from it.
export const code = params.has('c') ? normalizeCode(params.get('c')!) : null;
// A photo drop link joins the same session without becoming a display.
export const drop = params.has('drop');
export const publicKey = params.get('k');
export const control = new URLSearchParams(location.hash.slice(1)).get('control');

export function sessionUrl(id: string, key: string, privateKey?: string) {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ s: id, k: key }).toString();
  url.hash = privateKey ? new URLSearchParams({ control: privateKey }).toString() : '';
  return url.href;
}

export async function resolveCode() {
  if (params.has('c') && !code) throw Error('That join code is not valid. Check it with the organizer.');
  if (!code) return;
  if (!crypto.subtle) throw Error('Open FLOCKERS over HTTPS to join a session.');
  session = await codeSession(code);
}

export function joinUrl(joinCode: string, role?: 'drop') {
  const url = new URL(location.href);
  url.search = `?c=${encodeURIComponent(joinCode)}${role === 'drop' ? '&drop' : ''}`;
  url.hash = '';
  return url.href;
}

export async function createSession() {
  if (!crypto.subtle) throw Error('Open FLOCKERS over HTTPS to create a session.');
  const { publicKey: key, privateKey } = await createIdentity();
  return sessionUrl(await codeSession(await sessionCode(key)), key, privateKey);
}

export class Clock {
  #offset = Date.now() - performance.now();
  #samples: Array<{ rtt: number; offset: number }> = [];
  #last = 0;
  ready = false;

  constructor(connection: PeerConnection) {
    const sample = async () => {
      if (!connection.connected) return;
      const start = performance.now();
      try {
        const remote = await connection.request('clock:ping');
        if (remote === undefined) return;
        const end = performance.now();
        this.#samples.push({ rtt: end - start, offset: remote - (end + start) / 2 });
        if (this.#samples.length > 9) this.#samples.shift();
        this.#offset = this.#samples.reduce((best, item) => item.rtt < best.rtt ? item : best).offset;
        this.ready = true;
      } catch { /* The next successful sample will refresh the estimate. */ }
    };
    connection.on('connect', () => {
      this.#samples = [];
      this.#last = 0;
      this.ready = false;
      for (const delay of [0, 180, 400, 950]) setTimeout(() => void sample(), delay);
    });
    setInterval(() => void sample(), 4000);
  }

  now() {
    if (!this.ready) return Date.now();
    this.#last = Math.max(this.#last, performance.now() + this.#offset);
    return this.#last;
  }
}
