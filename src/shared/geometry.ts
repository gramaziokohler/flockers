export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point];
/** Row-major, top-left origin. The last row is the projective denominator. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];
export type Size = { width: number; height: number };

export const VIEWPORT: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

export function markerCorners({ width, height }: Size): Quad {
  const side = Math.min(width, height) * 0.84;
  const x = (1 - side / width) / 2;
  const y = (1 - side / height) / 2;
  return [{ x, y }, { x: 1 - x, y }, { x: 1 - x, y: 1 - y }, { x, y: 1 - y }];
}

export function project(h: Mat3, { x, y }: Point): Point {
  const w = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
}

export function multiply(a: Mat3, b: Mat3): Mat3 {
  return a.map((_, i) => {
    const row = i - i % 3;
    const col = i % 3;
    return a[row] * b[col] + a[row + 1] * b[col + 3] + a[row + 2] * b[col + 6];
  }) as Mat3;
}

export function convex(quad: Quad): boolean {
  return quad.every((a, i) => {
    const b = quad[(i + 1) % 4];
    const c = quad[(i + 2) % 4];
    return Number.isFinite(a.x) && Number.isFinite(a.y) &&
      (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 1e-9;
  });
}

function normalize(points: Quad) {
  const x = points.reduce((sum, p) => sum + p.x, 0) / 4;
  const y = points.reduce((sum, p) => sum + p.y, 0) / 4;
  const distance = points.reduce((sum, p) => sum + Math.hypot(p.x - x, p.y - y), 0) / 4;
  const scale = Math.SQRT2 / distance;
  const matrix: Mat3 = [scale, 0, -x * scale, 0, scale, -y * scale, 0, 0, 1];
  const inverse: Mat3 = [1 / scale, 0, x, 0, 1 / scale, y, 0, 0, 1];
  return { matrix, inverse, points: points.map(p => project(matrix, p)) };
}

export function solveHomography(source: Quad, destination: Quad): Mat3 | null {
  if (!convex(source) || !convex(destination)) return null;
  const a = normalize(source);
  const b = normalize(destination);
  const rows = a.points.flatMap(({ x, y }, i) => {
    const { x: u, y: v } = b.points[i];
    return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
  });
  for (let i = 0; i < 8; i++) {
    let pivot = i;
    for (let j = i + 1; j < 8; j++) {
      if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j;
    }
    if (Math.abs(rows[pivot][i]) < 1e-10) return null;
    [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
    const divisor = rows[i][i];
    rows[i] = rows[i].map(value => value / divisor);
    for (let j = 0; j < 8; j++) {
      if (j === i) continue;
      const factor = rows[j][i];
      rows[j] = rows[j].map((value, col) => value - factor * rows[i][col]);
    }
  }
  const normalized = [...rows.map(row => row[8]), 1] as Mat3;
  const h = multiply(b.inverse, multiply(normalized, a.matrix));
  return h.every(Number.isFinite) ? h : null;
}

export function screenGeometry(viewport: Size, marker: Quad, image: Size) {
  if (!convex(marker) || marker.some((p, i) => {
    const next = marker[(i + 1) % 4];
    return p.x < 0 || p.x >= image.width || p.y < 0 || p.y >= image.height || Math.hypot(next.x - p.x, next.y - p.y) < 18;
  })) return null;
  const h = solveHomography(markerCorners(viewport), marker);
  if (!h) return null;
  const denominators = VIEWPORT.map(({ x, y }) => h[6] * x + h[7] * y + h[8]);
  if (Math.min(...denominators) < 0.08 * Math.max(...denominators)) return null;
  const quad = VIEWPORT.map(p => project(h, p)) as Quad;
  if (!convex(quad) || quad.some(p => p.x < -image.width || p.x > image.width * 2 || p.y < -image.height || p.y > image.height * 2)) return null;
  return { h, quad };
}

export function worldGeometry(screens: Array<{ h: Mat3; quad: Quad }>) {
  const points = screens.flatMap(screen => screen.quad);
  const x = Math.min(...points.map(p => p.x));
  const y = Math.min(...points.map(p => p.y));
  const width = Math.max(...points.map(p => p.x)) - x;
  const height = Math.max(...points.map(p => p.y)) - y;
  const translation: Mat3 = [1, 0, -x, 0, 1, -y, 0, 0, 1];
  return { width, height, transforms: screens.map(screen => multiply(translation, screen.h)) };
}

export function glMatrix(h: Mat3): Float32Array {
  return new Float32Array([h[0], h[3], h[6], h[1], h[4], h[7], h[2], h[5], h[8]]);
}
