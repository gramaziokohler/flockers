import { project, screenGeometry, worldGeometry } from './geometry.ts';
import type { Quad, Size } from './geometry.ts';
import { MODES } from './protocol.ts';
import type { Display, Particles, Scan, Scene, SessionState } from './protocol.ts';
import { Physics } from './physics.ts';

export const token = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))]
  .map(value => value.toString(16).padStart(2, '0')).join('');
export const limit = 25;
const revealDelay = 650;
export const record = (value: unknown): Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw Error('Invalid request.');
  return value as Record<string, unknown>;
};
const int = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
const num = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export class Room {
  readonly displays = new Map<string, Display & { peer: string | null; touched: number; seen: number; generation: number }>();
  private nextMarker = 0;
  media: { id: string; bytes: ArrayBuffer } | null = null;
  physics: Physics | null = null;
  state: Omit<SessionState, 'displays'> = {
    version: 0, status: 'calibrating', layout: 0, calibration: 1, revealAt: 0, pausedAt: null,
    world: null, photo: null,
    scene: { mode: 'ambient', revision: 0, startTime: 0, seed: Math.random() * 100, palette: 0, fit: 'cover', media: null },
  };

  get ended() { return this.state.status === 'ended'; }

  snapshot(): SessionState {
    const displays = [...this.displays.values()].map(({ id, marker, viewport, connected, visible, h }) =>
      ({ id, marker, viewport, connected, visible, h }));
    return { ...this.state, displays };
  }

  join(identity: string, peer: string) {
    let display = this.displays.get(identity);
    if (display?.peer && display.peer !== peer) return null;
    if (!display) {
      if (this.displays.size >= limit) {
        const expired = [...this.displays.entries()].find(([, item]) => !item.connected && Date.now() - item.seen > 120_000);
        if (expired) this.displays.delete(expired[0]);
      }
      if (this.displays.size >= limit) throw Error('This session is full.');
      if (this.nextMarker >= 250) throw Error('This session has reached its registration limit.');
      const marker = this.nextMarker++;
      display = { id: token(5), marker, viewport: null, connected: true, visible: true, h: null, peer, touched: 0, seen: Date.now(), generation: 0 };
      this.displays.set(identity, display);
    }
    display.peer = peer;
    display.connected = true;
    display.visible = true;
    return display;
  }

  report(display: NonNullable<ReturnType<Room['join']>>, body: unknown) {
    const { width, height, visible, generation } = record(body);
    if (!num(width, 40, 8192) || !num(height, 40, 8192) || typeof visible !== 'boolean' || !int(generation, 1, 1_000_000)) {
      throw Error('Invalid display viewport.');
    }
    const previous = display.viewport;
    const changed = !previous || generation !== display.generation || Math.abs(previous.width - width) > 0.5 || Math.abs(previous.height - height) > 0.5;
    if (changed) {
      display.generation = generation;
      display.viewport = { width, height, revision: (previous?.revision ?? 0) + 1 };
      display.h = null;
    }
    const visibilityChanged = display.visible !== visible;
    display.visible = visible;
    return { revision: display.viewport!.revision, changed: changed || visibilityChanged };
  }

  begin() {
    this.state.status = 'calibrating';
    this.state.calibration++;
    this.state.revealAt = 0;
    this.state.pausedAt = null;
    this.state.world = null;
    this.physics = null;
    for (const display of this.displays.values()) display.h = null;
    if (this.state.scene.mode === 'video') this.scene({ mode: 'ambient' });
  }

  commit(body: unknown) {
    const { calibration, image, matches } = record(body) as unknown as Scan;
    if (this.state.status !== 'calibrating' || calibration !== this.state.calibration) throw Error('Start a new scan before applying this layout.');
    const { width, height } = record(image);
    if (!int(width, 40, 4096) || !int(height, 40, 4096) || !Array.isArray(matches) || !matches.length || matches.length > limit) {
      throw Error('The scan contains no valid screen layout.');
    }
    const byMarker = new Map([...this.displays.values()].map(display => [display.marker, display]));
    const seen = new Set<number>();
    const screens = matches.map(match => {
      const { marker, revision, corners } = record(match);
      if (!int(marker, 0, 249) || seen.has(marker) || !Array.isArray(corners) || corners.length !== 4) throw Error('Invalid marker in scan.');
      seen.add(marker);
      const display = byMarker.get(marker);
      if (!display?.connected || !display.visible || !display.viewport || display.viewport.revision !== revision) {
        throw Error(`Display ${marker + 1} changed or left. Scan again or exclude it.`);
      }
      const quad = corners.map(corner => {
        const { x, y } = record(corner);
        if (!num(x, 0, width - 1) || !num(y, 0, height - 1)) throw Error('A marker extends outside the scan.');
        return { x, y };
      }) as Quad;
      const geometry = screenGeometry(display.viewport, quad, { width, height });
      if (!geometry) throw Error(`Display ${marker + 1} has an invalid outline.`);
      return { ...geometry, display };
    });
    const world = worldGeometry(screens);
    this.state.world = { width: world.width, height: world.height };
    this.state.layout++;
    this.state.status = 'playing';
    this.state.pausedAt = null;
    this.state.revealAt = Date.now() + revealDelay;
    this.state.scene = { ...this.state.scene, revision: this.state.scene.revision + 1, startTime: this.state.revealAt };
    screens.forEach(({ display }, i) => { display.h = world.transforms[i]; });
    this.resetPhysics();
  }

  scene(body: unknown) {
    const { mode, palette, fit } = record(body);
    if (mode !== undefined && !MODES.includes(mode as Scene['mode'])) throw Error('Unknown scene.');
    if (palette !== undefined && !int(palette, 0, 1)) throw Error('Unknown palette.');
    if (fit !== undefined && fit !== 'cover' && fit !== 'contain') throw Error('Unknown photo fit.');
    const nextMode = (mode ?? this.state.scene.mode) as Scene['mode'];
    if (nextMode === 'image' && !this.media) throw Error('Choose a photograph first.');
    if (nextMode === 'video' && this.state.status !== 'playing') throw Error('Apply a calibration layout before going live.');
    const startTime = this.state.pausedAt ?? (Date.now() + (nextMode === 'image' ? 1100 : revealDelay));
    this.state.scene = {
      ...this.state.scene, mode: nextMode, startTime, revision: this.state.scene.revision + 1,
      palette: (palette ?? this.state.scene.palette) as number, fit: (fit ?? this.state.scene.fit) as Scene['fit'],
      media: nextMode === 'image' ? this.media!.id : null,
    };
    this.resetPhysics();
  }

  resetPhysics() {
    this.physics = this.state.world && this.state.scene.mode === 'physics'
      ? new Physics(this.state.world, this.state.scene.startTime) : null;
  }

  pause() {
    if (this.state.status === 'playing') {
      if (this.state.scene.mode === 'video') this.scene({ mode: 'ambient' });
      this.state.status = 'paused';
      this.state.pausedAt = Math.max(Date.now(), this.state.scene.startTime);
    } else if (this.state.status === 'paused') {
      this.state.scene = { ...this.state.scene, startTime: this.state.scene.startTime + Date.now() - this.state.pausedAt! };
      this.state.status = 'playing';
      this.state.pausedAt = null;
    }
  }

  setPhoto(bytes: ArrayBuffer) {
    this.media = { id: token(10), bytes };
    this.state.photo = this.media.id;
    this.scene({ mode: 'image' });
  }

  clearPhoto() {
    this.media = null;
    this.state.photo = null;
    if (this.state.scene.mode === 'image') this.scene({ mode: 'ambient' });
  }

  touch(display: Display, body: unknown, now: number) {
    const { x, y, layout } = record(body);
    if (!display.h || !display.visible || !this.physics || this.state.status !== 'playing' ||
      now < this.state.scene.startTime || layout !== this.state.layout || !num(x, 0, 1) || !num(y, 0, 1)) return;
    this.physics.spawn(project(display.h, { x, y }));
  }

  particles(now: number): Particles | null {
    if (!this.physics || this.state.status !== 'playing' || now < this.state.scene.startTime) return null;
    return { layout: this.state.layout, scene: this.state.scene.revision, ...this.physics.tick(now) };
  }

  end() {
    this.clearPhoto();
    this.begin();
    this.state.status = 'ended';
  }
}
