import test from 'node:test';
import assert from 'node:assert/strict';
import { shiftBetween } from '../app/js/camera.js';

test('finds how far the background moved, and ignores the player', () => {
  const w = 96, h = 64;
  const scene = (x, y) => 128 + 60 * Math.sin(x * 0.31 + y * 0.12) + 50 * Math.cos(y * 0.23 - x * 0.07);
  const draw = (ox, oy, px) => Float32Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = Math.floor(i / w);
    return x > px && x < px + 14 && y > 20 && y < 50 ? 10 : scene(x - ox, y - oy);
  });
  const s = shiftBetween(draw(0, 0, 40), draw(3, -5, 41), w, h, { x0: 38, x1: 58, y0: 18, y1: 52 });
  assert.ok(Math.abs(s.x - 3) < 0.3 && Math.abs(s.y + 5) < 0.3, JSON.stringify(s));
});
