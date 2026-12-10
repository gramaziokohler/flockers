import type { Mat3, Quad, Size } from './geometry.ts';

export const MODES = ['ambient', 'grid', 'image', 'physics', 'video'] as const;
export type Mode = typeof MODES[number];
export type Fit = 'cover' | 'contain';
export type Viewport = Size & { revision: number };
export type Display = {
  id: string;
  marker: number;
  viewport: Viewport | null;
  connected: boolean;
  visible: boolean;
  h: Mat3 | null;
};
export type Scene = {
  mode: Mode;
  revision: number;
  startTime: number;
  seed: number;
  palette: number;
  fit: Fit;
  media: string | null;
};
export type SessionState = {
  version: number;
  status: 'calibrating' | 'playing' | 'paused' | 'ended';
  layout: number;
  calibration: number;
  revealAt: number;
  pausedAt: number | null;
  world: Size | null;
  scene: Scene;
  photo: string | null;
  displays: Display[];
};
export type Scan = {
  calibration: number;
  image: Size;
  matches: Array<{ marker: number; revision: number; corners: Quad }>;
};
export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };
export type Particle = { id: number; x: number; y: number; radius: number; color: number };
export type Particles = { layout: number; scene: number; time: number; particles: Particle[] };
