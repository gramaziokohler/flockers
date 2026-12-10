import type { Point, Size } from '../shared/geometry.ts';
import type { Particle } from '../shared/protocol.ts';

type Body = Particle & { vx: number; vy: number };
export const PARTICLE_LIMIT = 24;

export class Physics {
  #bodies: Body[] = [];
  #nextId = 0;
  #simulatedAt: number;

  constructor(world: Size, start: number) {
    this.world = world;
    this.#simulatedAt = start;
    for (let i = 0; i < 14; i++) {
      this.spawn({ x: Math.random() * this.world.width, y: Math.random() * this.world.height });
    }
  }

  private readonly world: Size;

  spawn(point: Point) {
    const scale = Math.min(this.world.width, this.world.height);
    const radius = scale * (0.017 + Math.random() * 0.014);
    const angle = Math.random() * Math.PI * 2;
    const speed = scale * (0.12 + Math.random() * 0.19);
    if (this.#bodies.length >= PARTICLE_LIMIT) this.#bodies.shift();
    const id = this.#nextId++;
    this.#bodies.push({
      id, radius, color: id % 3,
      x: Math.max(radius, Math.min(this.world.width - radius, point.x)),
      y: Math.max(radius, Math.min(this.world.height - radius, point.y)),
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    });
  }

  tick(now: number) {
    const step = 1000 / 60;
    this.#simulatedAt = Math.max(this.#simulatedAt, now - 100);
    while (this.#simulatedAt + step <= now) {
      this.#simulatedAt += step;
      for (const body of this.#bodies) {
        body.x += body.vx / 60;
        body.y += body.vy / 60;
        if (body.x < body.radius || body.x > this.world.width - body.radius) {
          body.x = Math.max(body.radius, Math.min(this.world.width - body.radius, body.x));
          body.vx = body.x <= body.radius ? Math.abs(body.vx) : -Math.abs(body.vx);
        }
        if (body.y < body.radius || body.y > this.world.height - body.radius) {
          body.y = Math.max(body.radius, Math.min(this.world.height - body.radius, body.y));
          body.vy = body.y <= body.radius ? Math.abs(body.vy) : -Math.abs(body.vy);
        }
      }
    }
    return { time: this.#simulatedAt, particles: this.#bodies.map(({ id, x, y, radius, color }) => ({ id, x, y, radius, color })) };
  }
}
