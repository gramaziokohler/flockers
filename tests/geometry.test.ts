import assert from 'node:assert/strict';
import test from 'node:test';
import { glMatrix, markerCorners, project, screenGeometry, solveHomography, VIEWPORT, worldGeometry } from '../src/shared/geometry.ts';
import type { Mat3, Point, Quad } from '../src/shared/geometry.ts';

const viewport = { width: 390, height: 844 };
const image = { width: 1600, height: 1100 };
const source = markerCorners(viewport);
const transform: Mat3 = [298, 11, 40, 54, 462, 65, .06, -.04, 1];
const mapped = (h: Mat3, quad: Quad): Quad => quad.map(p => project(h, p)) as Quad;
const close = (actual: Point, expected: Point, tolerance = 1e-7) =>
  assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < tolerance, `${JSON.stringify(actual)} differs from ${JSON.stringify(expected)}`);

test('the black square uses 84% of the shorter edge in either orientation', () => {
  for (const { width, height } of [viewport, { width: 844, height: 390 }]) {
    const [a, b, c] = markerCorners({ width, height });
    assert.ok(Math.abs((b.x - a.x) * width - 327.6) < 1e-9);
    assert.ok(Math.abs((c.y - b.y) * height - 327.6) < 1e-9);
    assert.equal(a.x + c.x, 1);
    assert.equal(a.y + c.y, 1);
  }
});

test('solves affine and projective mappings and extrapolates to the viewport', () => {
  const transforms: Mat3[] = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [1, 0, 240, 0, 1, 30, 0, 0, 1], [0, -320, 480, 150, 0, 140, 0, 0, 1], transform];
  for (const expected of transforms) {
    const solved = solveHomography(source, mapped(expected, source));
    assert.ok(solved);
    for (const p of [...VIEWPORT, { x: .13, y: .79 }]) close(project(solved, p), project(expected, p));
  }
  const screen = screenGeometry(viewport, mapped(transform, source), image);
  assert.ok(screen);
  screen.quad.forEach((p, i) => close(p, project(transform, VIEWPORT[i])));
});

test('rejects reflections, collinear corners and a projective pole outside the marker but within the viewport', () => {
  const reflected = [...source].reverse() as Quad;
  const flat = [0, 1, 2, 3].map(x => ({ x, y: 0 })) as Quad;
  assert.equal(solveHomography(source, reflected), null);
  assert.equal(solveHomography(source, flat), null);
  const pole: Mat3 = [-40, 0, 300, -90, 210, 40, -1, 0, 1];
  assert.equal(screenGeometry(viewport, mapped(pole, source), image), null);
});

test('shared world translation and GLSL layout preserve asymmetric points', () => {
  const other: Mat3 = [-230, 0, 640, 0, -350, 580, 0, 0, 1];
  const world = worldGeometry([transform, other].map(h => ({ h, quad: mapped(h, VIEWPORT) })));
  const p = { x: .31, y: .78 };
  for (const h of world.transforms) {
    const a = glMatrix(h);
    const w = a[2] * p.x + a[5] * p.y + a[8];
    close({ x: (a[0] * p.x + a[3] * p.y + a[6]) / w, y: (a[1] * p.x + a[4] * p.y + a[7]) / w }, project(h, p), 1e-4);
  }
  close(project(world.transforms[0], { x: 0, y: 0 }), { x: 0, y: 0 });
});
