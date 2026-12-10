import { io, type Socket } from 'socket.io-client';
import type { Result } from '../shared/protocol.ts';

export const params = new URLSearchParams(location.search);
export const session = params.get('s');
export const control = new URLSearchParams(location.hash.slice(1)).get('control');

export function backend(value = params.get('api') || import.meta.env.VITE_API_URL || location.origin) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) {
    throw Error('Enter an HTTPS service address without a path.');
  }
  return url.origin;
}

export function sessionUrl(id: string, api: string, token?: string) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('s', id);
  if (api !== location.origin && api !== import.meta.env.VITE_API_URL) url.searchParams.set('api', api);
  if (token) url.hash = new URLSearchParams({ control: token }).toString();
  return url.href;
}

export function connect(api: string, auth: Record<string, unknown>) {
  return io(api, { auth, transports: ['websocket', 'polling'], tryAllTransports: true, autoConnect: false });
}

export async function request<T>(socket: Socket, name: string, value?: unknown): Promise<T> {
  if (!socket.connected) throw Error('Reconnecting to the session.');
  const reply: Result<T> = await socket.timeout(4500).emitWithAck(name, value ?? null);
  if (!reply.ok) throw Error(reply.error);
  return reply.value;
}

export async function fetchResult<T>(url: string, options: RequestInit): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 12_000);
  try {
    const response = await fetch(url, { ...options, signal: abort.signal });
    const reply: Result<T> = await response.json();
    if (!reply.ok) throw Error(reply.error);
    return reply.value;
  } finally { clearTimeout(timer); }
}

export class Clock {
  #offset = Date.now() - performance.now();
  #samples: Array<{ rtt: number; offset: number }> = [];
  #last = 0;
  ready = false;

  constructor(socket: Socket) {
    const sample = async () => {
      const start = performance.now();
      try {
        const remote = await request<number>(socket, 'clock:ping');
        const end = performance.now();
        this.#samples.push({ rtt: end - start, offset: remote - (end + start) / 2 });
        if (this.#samples.length > 9) this.#samples.shift();
        this.#offset = this.#samples.reduce((best, item) => item.rtt < best.rtt ? item : best).offset;
        this.ready = true;
      } catch { /* The next successful sample will refresh the estimate. */ }
    };
    socket.on('connect', () => {
      this.#samples = [];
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
