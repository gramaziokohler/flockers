import { createIdentity } from './identity.ts';
import { token } from '../shared/session.ts';
import type { PeerConnection } from './peers.ts';

export const params = new URLSearchParams(location.search);
export const session = params.get('s');
export const publicKey = params.get('k');
export const control = new URLSearchParams(location.hash.slice(1)).get('control');

export function sessionUrl(id: string, key: string, privateKey?: string) {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ s: id, k: key }).toString();
  url.hash = privateKey ? new URLSearchParams({ control: privateKey }).toString() : '';
  return url.href;
}

export async function createSession() {
  if (!crypto.subtle) throw Error('Open FLOCKERS over HTTPS to create a session.');
  const { publicKey: key, privateKey } = await createIdentity();
  return sessionUrl(token(12), key, privateKey);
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
