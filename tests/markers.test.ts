import assert from 'node:assert/strict';
import test from 'node:test';
import { detectMarkers, markerSvg } from '../src/client/markers.ts';
import type { Quad } from '../src/shared/geometry.ts';

const width = 600;
const height = 430;
const side = 160;
const markerX = 194;
const markerY = 104;
const square: Quad = [
  { x: markerX, y: markerY }, { x: markerX + side - 1, y: markerY },
  { x: markerX + side - 1, y: markerY + side - 1 }, { x: markerX, y: markerY + side - 1 },
];

function raster(id: number, turns: number) {
  const svg = markerSvg(id);
  assert.match(svg, /viewBox="1 1 8 8"/);
  const white = new Set([...svg.matchAll(/x="(\d+)" y="(\d+)" width="1" height="1" fill="white"/g)].map(([, x, y]) => `${Number(x) - 1},${Number(y) - 1}`));
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (white.has(`${Math.floor(x / 20)},${Math.floor(y / 20)}`)) continue;
      let px = x, py = y;
      for (let i = 0; i < turns; i++) [px, py] = [side - 1 - py, px];
      const index = ((py + markerY) * width + px + markerX) * 4;
      data.fill(0, index, index + 3);
    }
  }
  return { width, height, data };
}

test('detects generated MIP markers and keeps canonical outer-black corner order under rotation', () => {
  for (const id of [0, 18, 249]) {
    for (let turns = 0; turns < 4; turns++) {
      const found = detectMarkers(raster(id, turns));
      assert.equal(found.length, 1, `id ${id}, rotation ${turns * 90}`);
      assert.equal(found[0].id, id);
      found[0].corners.forEach((p, i) => {
        const expected = square[(i + turns) % 4];
        assert.ok(Math.hypot(p.x - expected.x, p.y - expected.y) <= 1.5, `${id}/${turns}/${i}: ${JSON.stringify(p)} ${JSON.stringify(expected)}`);
      });
    }
  }
});
