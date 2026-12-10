import { joinRoom, type JsonValue, type MessageAction, type RequestAction, type Room as Transport, type RoomError } from '@trystero-p2p/nostr';
import type { Particles, SessionState } from '../shared/protocol.ts';
import { record, Room } from '../shared/session.ts';
import { challenge, importPrivateKey, importPublicKey, sessionCode, sign, verify } from './identity.ts';

const appId = 'gramaziokohler.github.io/flockers/v1';
const photoLimit = 2 * 1024 * 1024;
const videoLimit = 40 * 1024;
// Two tabs on one machine connect over local addresses, but phones on mobile data
// or on Wi-Fi with client isolation (eduroam, venue guest networks) need a TURN relay.
// Values are baked into the public bundle, so use restricted or short-lived credentials.
const turnUrls = (import.meta.env.VITE_TURN_URLS ?? '').split(/[\s,]+/).filter(Boolean);
const turnConfig = turnUrls.length ? [{
  urls: turnUrls,
  username: import.meta.env.VITE_TURN_USERNAME || undefined,
  credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
}] : undefined;
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Request failed.';
const jpeg = (bytes: ArrayBuffer, limit: number) => {
  const data = new Uint8Array(bytes);
  return data.length > 4 && data.length <= limit && data[0] === 0xff && data[1] === 0xd8 && data.at(-2) === 0xff && data.at(-1) === 0xd9;
};

// Displays know the controller's key from a long link, or only the short code it hashes to.
// A guest is a display, or with role 'drop', someone who only sends photographs to the controller.
type Options = { session: string } & ({ publicKey: string; privateKey: string } | { identity: string; publicKey?: string; code?: string; role?: 'drop' });
type Assignment = { id: string; marker: number };
type Hello = { identity: string; nonce: string; role?: 'drop' };
type Welcome = { proof: string; publicKey?: string; dropper?: boolean; assignment?: Assignment; state?: SessionState; duplicate?: boolean; error?: string };
type ViewportRequest = { name: string; body: JsonValue };
type Touch = { x: number; y: number; layout: number };
type VideoFrame = { scene: number; sequence: number; bytes: ArrayBuffer };
type Registered = NonNullable<ReturnType<Room['join']>>;
type Events = {
  connect: [];
  'session:error': [message: string];
  'session:state': [state: SessionState];
  'display:assigned': [assignment: Assignment];
  'display:duplicate': [];
  'physics:state': [snapshot: Particles];
  'video:frame': [frame: VideoFrame];
  'photo:dropped': [photo: Blob];
};

export class PeerConnection {
  #events = new EventTarget();
  #transport: Transport | null = null;
  #options: Options;
  #public: CryptoKey | null = null;
  #private: CryptoKey | null = null;
  #room: Room | null = null;
  #host: string | null = null;
  #peerId = '';
  #starting = false;
  #closed = false;
  #guests = new Map<string, Registered>();
  // Peers registered to drop photographs, with the time of their last accepted drop.
  #droppers = new Map<string, number>();
  #pendingHosts = new Set<string>();
  #nextFrame = 0;
  #lastWarning = 0;
  #timer: ReturnType<typeof setInterval> | null = null;
  #sendingState = false;
  #stateChanged = false;
  #sendingPhysics = false;
  #sendingVideo = false;
  #register: RequestAction<Hello, Welcome> | null = null;
  #state: MessageAction<SessionState> | null = null;
  #rpc: RequestAction<ViewportRequest, number> | null = null;
  #touch: MessageAction<Touch> | null = null;
  #photo: RequestAction<string, ArrayBuffer> | null = null;
  #particles: MessageAction<Particles> | null = null;
  #video: MessageAction<ArrayBuffer> | null = null;
  #drop: RequestAction<ArrayBuffer, string> | null = null;

  constructor(options: Options) {
    this.#options = options;
    if ('privateKey' in options) this.#room = new Room();
    window.addEventListener('pagehide', () => this.close(), { once: true });
  }

  get connected() { return Boolean(this.#transport && !this.#starting && (this.#room || this.#host)); }
  get active() { return !this.#closed; }

  on<K extends keyof Events>(name: K, listener: (...args: Events[K]) => void) {
    this.#events.addEventListener(name, event => listener(...(event as CustomEvent<Events[K]>).detail));
  }

  #emit<K extends keyof Events>(name: K, ...detail: Events[K]) {
    this.#events.dispatchEvent(new CustomEvent(name, { detail }));
  }

  async connect() {
    if (this.#starting || this.#transport || this.#closed) return;
    this.#starting = true;
    try {
      if (this.#options.publicKey) this.#public = await importPublicKey(this.#options.publicKey);
      if ('privateKey' in this.#options) {
        this.#private = await importPrivateKey(this.#options.privateKey);
        const check = challenge(this.#options.session, 'controller', 'controller', 'key check');
        if (!await verify(this.#public!, await sign(this.#private, check), check)) throw Error('This controller link is invalid.');
      }
      if (this.#closed) return;
      const transport = joinRoom({ appId, password: this.#options.session, turnConfig }, this.#options.session);
      this.#transport = transport;
      transport.onError(error => this.#transportError(error));
      this.#peerId = (await transport.getSelf()).peerId;
      if (this.#closed) return;
      this.#register = transport.makeAction<Hello, Welcome>('register', { kind: 'request' });
      this.#state = transport.makeAction<SessionState>('session');
      this.#rpc = transport.makeAction<ViewportRequest, number>('display-rpc', { kind: 'request' });
      this.#touch = transport.makeAction<Touch>('touch');
      this.#photo = transport.makeAction<string, ArrayBuffer>('photograph', { kind: 'request' });
      this.#particles = transport.makeAction<Particles>('particles');
      this.#video = transport.makeAction<ArrayBuffer>('video-frame');
      this.#drop = transport.makeAction<ArrayBuffer, string>('photo-drop', { kind: 'request' });
      if (this.#room) this.#receiveDisplayActions(this.#room);
      else this.#receiveHostActions();
      transport.onPeerJoin(({ peerId }) => void this.#tryHost(peerId));
      transport.onPeerLeave(({ peerId }) => this.#peerLeft(peerId));
      this.#starting = false;
      if (this.#room) {
        this.#timer = setInterval(() => this.#sendParticles(), 50);
        this.#emit('connect');
        this.#publish();
      } else {
        this.#timer = setInterval(() => this.#findHost(), 3500);
        this.#findHost();
      }
    } catch (error) {
      this.close();
      this.#emit('session:error', error instanceof DOMException ? 'This session link is invalid. Ask for a new join link.' : errorText(error));
    } finally { this.#starting = false; }
  }

  close() {
    this.#closed = true;
    if (this.#timer) clearInterval(this.#timer);
    void this.#transport?.leave().catch(() => undefined);
    this.#transport = null;
    this.#host = null;
    this.#guests.clear();
  }

  // Connection failures are otherwise silent and leave displays on "Looking for the controller".
  #transportError(error: RoomError) {
    console.warn('[flockers]', error.code, error.message);
    const now = Date.now();
    if (now - this.#lastWarning < 10_000) return;
    if (error.code === 'relay-failed') {
      this.#lastWarning = now;
      this.#emit('session:error', 'Cannot reach the signalling relays. Check the internet connection, or turn off content blockers and Private Relay.');
    } else if (error.code === 'peer-connect-failed' && !this.#host) {
      this.#lastWarning = now;
      this.#emit('session:error', this.#room
        ? 'A display found this session but could not connect directly. Put it on the same Wi-Fi as this controller, or configure a TURN relay.'
        : error.turnConfigured
          ? 'Found the session, but the relay connection failed. Try another network.'
          : 'Found the session, but this network blocks direct connections. Join the same Wi-Fi as the controller, or switch both to mobile data.');
    }
  }

  #receiveDisplayActions(room: Room) {
    this.#register?.onRequest(async (input, { peerId }) => {
      const { identity, nonce, role } = record(input);
      if (typeof identity !== 'string' || !/^[a-f0-9-]{36}$/i.test(identity) ||
        typeof nonce !== 'string' || !/^[a-f0-9-]{36}$/i.test(nonce)) throw Error('Invalid display registration.');
      const proof = await sign(this.#private!, challenge(this.#options.session, peerId, this.#peerId, nonce));
      const welcome = { proof, publicKey: this.#options.publicKey! };
      try {
        if (room.ended) throw Error('This session has ended.');
        if (!this.#transport?.getPeers()[peerId]) throw Error('Display disconnected.');
        if (role === 'drop') {
          if (!this.#droppers.has(peerId)) this.#droppers.set(peerId, 0);
          return { ...welcome, dropper: true };
        }
        const existing = this.#guests.get(peerId);
        const guest = existing ?? room.join(identity, peerId);
        if (!guest) return { ...welcome, duplicate: true };
        if (!existing) {
          this.#guests.set(peerId, guest);
          this.#publish();
        }
        return { ...welcome, assignment: { id: guest.id, marker: guest.marker }, state: room.snapshot() };
      } catch (error) { return { ...welcome, error: errorText(error) }; }
    });
    this.#rpc?.onRequest((input, { peerId }) => {
      const guest = this.#guests.get(peerId);
      if (!guest || room.ended) throw Error('Display access required.');
      const { name, body } = record(input);
      if (name === 'clock:ping') return Date.now();
      if (name !== 'display:viewport') throw Error('Display request is unavailable.');
      const report = room.report(guest, body);
      if (report.changed) this.#publish();
      return report.revision;
    });
    this.#touch?.onMessage((touch, { peerId }) => {
      const guest = this.#guests.get(peerId);
      const now = Date.now();
      if (!guest || now - guest.touched < 120) return;
      guest.touched = now;
      try { room.touch(guest, touch, now); } catch { /* Ignore malformed transient input. */ }
    });
    this.#drop?.onReceive(({ peerId, byteLength }) => this.#droppers.has(peerId) && byteLength <= photoLimit);
    this.#drop?.onRequest((payload: unknown, { peerId }) => {
      const last = this.#droppers.get(peerId);
      const now = Date.now();
      if (last === undefined || room.ended) throw Error('This session is not taking photographs.');
      if (now - last < 4000) throw Error('One photograph at a time. Wait a few seconds and send again.');
      // Request payloads can arrive as a view over the received bytes rather than a bare buffer.
      const bytes = payload instanceof ArrayBuffer ? payload
        : ArrayBuffer.isView(payload) ? new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength).slice().buffer : null;
      if (!bytes || !jpeg(bytes, photoLimit)) throw Error('That photograph could not be read.');
      this.#droppers.set(peerId, now);
      this.#emit('photo:dropped', new Blob([bytes], { type: 'image/jpeg' }));
      return 'received';
    });
    this.#photo?.onRequest((id, { peerId }) => {
      if (!this.#guests.has(peerId) || !room.media || room.media.id !== id) throw Error('Photograph is unavailable.');
      return room.media.bytes;
    });
  }

  #receiveHostActions() {
    this.#state?.onMessage((state, { peerId }) => { if (peerId === this.#host) this.#emit('session:state', state); });
    this.#particles?.onMessage((snapshot, { peerId }) => {
      if (peerId === this.#host) this.#emit('physics:state', snapshot);
    });
    this.#photo?.onReceive(({ peerId, byteLength }) => peerId === this.#host && byteLength <= photoLimit);
    this.#video?.onReceive(({ peerId, byteLength }) => peerId === this.#host && byteLength <= videoLimit);
    this.#video?.onMessage((bytes, { peerId, metadata }) => {
      if (peerId !== this.#host || !jpeg(bytes, videoLimit)) return;
      const { scene, sequence } = record(metadata);
      if (typeof scene === 'number' && typeof sequence === 'number') this.#emit('video:frame', { scene, sequence, bytes });
    });
  }

  #findHost() {
    if (this.#room || this.#host || !this.#transport || this.#closed) return;
    for (const peer of Object.keys(this.#transport.getPeers())) void this.#tryHost(peer);
  }

  async #tryHost(peer: string) {
    if (!('identity' in this.#options) || this.#host || this.#closed || this.#pendingHosts.has(peer) || !this.#register) return;
    this.#pendingHosts.add(peer);
    const nonce = crypto.randomUUID();
    try {
      const reply = await this.#register.request({ nonce, identity: this.#options.identity, ...(this.#options.role ? { role: this.#options.role } : {}) }, { target: peer, timeoutMs: 3500 });
      const key = await this.#hostKey(reply.publicKey);
      if (!key || !await verify(key, reply.proof, challenge(this.#options.session, this.#peerId, peer, nonce)) ||
        this.#host || !this.#transport?.getPeers()[peer]) return;
      this.#public = key;
      if (reply.duplicate) { this.#emit('display:duplicate'); return; }
      if (reply.error) { this.close(); this.#emit('session:error', reply.error); return; }
      if (this.#options.role === 'drop') {
        if (!reply.dropper) return;
        this.#host = peer;
        this.#emit('connect');
        return;
      }
      if (!reply.assignment || !reply.state) return;
      this.#host = peer;
      this.#emit('connect');
      this.#emit('display:assigned', reply.assignment);
      this.#emit('session:state', reply.state);
    } catch { /* Other displays cannot answer with a valid controller proof. */ }
    finally { this.#pendingHosts.delete(peer); }
  }

  // Without a key from the link, accept only a key whose hash is the join code.
  async #hostKey(offered: unknown) {
    if (this.#public) return this.#public;
    if (!('identity' in this.#options) || !this.#options.code || typeof offered !== 'string' || !/^[a-z0-9_-]{87}$/i.test(offered)) return null;
    if (await sessionCode(offered) !== this.#options.code) return null;
    return importPublicKey(offered);
  }

  retryIdentity(identity: string) {
    if ('identity' in this.#options) this.#options.identity = identity;
  }

  // Send a photograph to the controller; it decides when it reaches the table.
  async dropPhoto(blob: Blob) {
    if (!this.#host || !this.#drop) throw Error('Waiting for the controller connection.');
    if (blob.size > photoLimit) throw Error('This photograph is too large. Choose a smaller image.');
    const bytes = await blob.arrayBuffer();
    if (!jpeg(bytes, photoLimit)) throw Error('Could not read the photograph.');
    try { await this.#drop.request(bytes, { target: this.#host, timeoutMs: 20_000 }); }
    catch (error) {
      const message = error instanceof Error ? error.message.replace(/^Trystero:\s*/, '') : '';
      throw Error(message && !/timeout|timed out|disconnect/i.test(message) ? message : 'The photograph did not arrive. Check the connection and try again.');
    }
  }

  #peerLeft(peer: string) {
    this.#droppers.delete(peer);
    if (this.#host === peer) {
      this.#host = null;
      this.#findHost();
    }
    const guest = this.#guests.get(peer);
    if (guest && guest.peer === peer) {
      guest.peer = null;
      guest.connected = false;
      guest.visible = false;
      guest.seen = Date.now();
      this.#guests.delete(peer);
      this.#publish();
    }
  }

  #publish() {
    const room = this.#room;
    if (!room) return;
    room.state.version++;
    this.#emit('session:state', room.snapshot());
    this.#stateChanged = true;
    this.#flushState();
  }

  #flushState() {
    if (!this.#room || !this.#state || this.#sendingState || !this.#stateChanged || !this.#guests.size) return;
    this.#stateChanged = false;
    this.#sendingState = true;
    void this.#state.send(this.#room.snapshot(), { target: [...this.#guests.keys()] }).catch(() => undefined).finally(() => {
      this.#sendingState = false;
      this.#flushState();
    });
  }

  async request(name: string, body?: unknown): Promise<number | undefined> {
    if (!this.connected) throw Error('Waiting for the controller connection.');
    if (!this.#room) return this.#rpc!.request({ name, body: (body ?? null) as JsonValue }, { target: this.#host!, timeoutMs: 4500 });
    if (this.#room.ended) throw Error('This session has ended.');
    switch (name) {
      case 'calibration:begin': this.#room.begin(); break;
      case 'calibration:commit': this.#room.commit(body); break;
      case 'scene:set': this.#room.scene(body); break;
      case 'scene:pause': this.#room.pause(); break;
      case 'photo:clear': this.#room.clearPhoto(); break;
      case 'session:end': this.#room.end(); break;
      default: throw Error('Controller request is unavailable.');
    }
    this.#publish();
  }

  async setPhoto(blob: Blob) {
    if (!this.#room || this.#room.ended) throw Error('Controller access required.');
    if (blob.size > photoLimit) throw Error('This photograph is too large. Choose a smaller image.');
    const bytes = await blob.arrayBuffer();
    if (!jpeg(bytes, photoLimit)) throw Error('Could not read the photograph.');
    if (this.#room.ended) return;
    this.#room.setPhoto(bytes);
    this.#publish();
  }

  async photo(id: string) {
    if (!this.#host || !this.#photo) throw Error('Waiting for the controller connection.');
    const bytes = await this.#photo.request(id, { target: this.#host, timeoutMs: 12_000 });
    if (!jpeg(bytes, photoLimit)) throw Error('The photograph could not be read.');
    return new Blob([bytes], { type: 'image/jpeg' });
  }

  touch(touch: Touch) {
    if (this.#host) void this.#touch?.send(touch, { target: this.#host }).catch(() => undefined);
  }

  #calibratedPeers() {
    return [...this.#guests].filter(([, display]) => display.h && display.visible).map(([peer]) => peer);
  }

  #sendParticles() {
    if (!this.#room || !this.#particles || this.#sendingPhysics) return;
    const target = this.#calibratedPeers();
    const snapshot = this.#room.particles(Date.now());
    if (!snapshot || !target.length) return;
    this.#sendingPhysics = true;
    void this.#particles.send(snapshot, { target }).catch(() => undefined).finally(() => { this.#sendingPhysics = false; });
  }

  video(bytes: ArrayBuffer) {
    if (!this.#room || !this.#video || this.#sendingVideo || this.#room.state.status !== 'playing' ||
      this.#room.state.scene.mode !== 'video' || !jpeg(bytes, videoLimit)) return;
    const target = this.#calibratedPeers();
    if (!target.length) return;
    this.#sendingVideo = true;
    const metadata = { scene: this.#room.state.scene.revision, sequence: ++this.#nextFrame };
    void this.#video.send(bytes, { target, metadata }).catch(() => undefined).finally(() => { this.#sendingVideo = false; });
  }
}
