import assert from 'node:assert/strict';
import test from 'node:test';
import { Room } from '../src/server/sessions.ts';
import { markerCorners, project } from '../src/shared/geometry.ts';
import type { Mat3, Quad } from '../src/shared/geometry.ts';

const viewport = { width: 390, height: 844, visible: true, generation: 1 };
const image = { width: 1200, height: 800 };
const target = (h: Mat3) => markerCorners(viewport).map(p => project(h, p)) as Quad;

test('a stale match does not partially apply a layout and unrecognized displays stay in calibration', () => {
  const room = new Room();
  const first = room.join('first', 'one')!;
  const second = room.join('second', 'two')!;
  assert.notEqual(first.marker, second.marker);
  assert.equal(room.join('first', 'duplicate'), null);
  room.report(first, viewport);
  room.report(second, viewport);
  const matches = [
    { marker: first.marker, revision: 1, corners: target([180, 5, 80, 4, 410, 40, 0, 0, 1]) },
    { marker: second.marker, revision: 1, corners: target([0, -300, 740, 160, 10, 210, 0, 0, 1]) },
  ];
  room.report(second, { ...viewport, width: 410, generation: 2 });
  assert.throws(() => room.commit({ calibration: 1, image, matches }), /changed or left/);
  assert.equal(first.h, null);
  assert.equal(room.state.layout, 0);
  room.commit({ calibration: 1, image, matches: [matches[0]] });
  assert.equal(room.state.status, 'playing');
  assert.equal(room.state.scene.startTime, room.state.revealAt);
  assert.ok(first.h);
  assert.equal(second.h, null);
  const bounds = room.state.world;
  first.connected = false;
  first.socket = null;
  const rejoined = room.join('first', 'new socket')!;
  room.report(rejoined, viewport);
  assert.ok(rejoined.h);
  assert.deepEqual(room.state.world, bounds);
  room.report(rejoined, { ...viewport, generation: 3 });
  assert.equal(rejoined.h, null);
  assert.deepEqual(room.state.world, bounds);
});

test('particle input on a rotated display uses the authoritative world transform', () => {
  const room = new Room();
  const display = room.join('first', 'one')!;
  room.report(display, viewport);
  room.scene({ mode: 'physics' });
  room.commit({ calibration: 1, image, matches: [{
    marker: display.marker, revision: 1, corners: target([0, -340, 740, 160, 0, 210, 0, 0, 1]),
  }] });
  const now = room.state.scene.startTime;
  const point = { x: .23, y: .62 };
  const layout = room.state.layout;
  const previous = room.particles(now)!.particles;
  room.touch(display, { ...point, layout: layout - 1 }, now);
  assert.deepEqual(room.particles(now)!.particles, previous);
  room.touch(display, { ...point, layout }, now);
  const after = room.particles(now)!.particles;
  assert.equal(after.length, previous.length + 1);
  const expected = project(display.h!, point);
  assert.equal(after.at(-1)!.x, expected.x);
  assert.equal(after.at(-1)!.y, expected.y);
});
