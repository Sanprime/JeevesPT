import test from 'node:test';
import assert from 'node:assert/strict';
import { findMarkers, markerAngle } from '../public/hip-markers.js';

function frame(points) {
  const width = 100, height = 80;
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [cx, cy] of points) {
    for (let x = cx - 2; x <= cx + 2; x++) {
      for (let y = cy - 2; y <= cy + 2; y++) data[(y * width + x) * 4 + 1] = 200;
    }
  }
  return { width, height, data };
}

test('measures level and sloping pairs in image coordinates', () => {
  for (const offset of [0, 8, -8]) {
    const pair = findMarkers(frame([[20, 30], [70, 30 - offset]]));
    assert.equal(Math.round(markerAngle(pair)), Math.round(Math.atan2(offset, 50) * 180 / Math.PI));
  }
});

test('withholds a reading for missing, crowded or ambiguous markers', () => {
  for (const points of [[], [[15, 20]], [[15, 20], [22, 20]], [[15, 20], [55, 20], [85, 20]]]) {
    assert.equal(findMarkers(frame(points)), null);
  }
});
