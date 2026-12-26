// Checks the playback speed the person chose. A jumping body falls at a known
// rate, so slow motion left unmarked shows up as a jump that falls too slowly.
import { LM, localTorso } from './geometry.js';

// Free fall in torso lengths per second squared, for a torso of about half a meter.
// Our example jumps measure 12 to 30 at the right speed and under 11 at half speed.
const EXPECTED = 19, SLOWEST = 11, FASTEST = 42;

/** Second derivative of the best-fit parabola through [t, y] points. */
function acceleration(points) {
  const s = [0, 0, 0, 0, 0], r = [0, 0, 0];
  for (const [t, y] of points) {
    for (let i = 0; i < 5; i++) { s[i] += t ** i; if (i < 3) r[i] += t ** i * y; }
  }
  const det = (a, b, c, d, e, f, g, h, i) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const all = det(s[0], s[1], s[2], s[1], s[2], s[3], s[2], s[3], s[4]);
  return (2 * det(s[0], s[1], r[0], s[1], s[2], r[1], s[2], s[3], r[2])) / all;
}

/**
 * @param frames body points with camera movement removed
 * @returns how many times slower than real life the jump looks: 1 when it fits,
 *   2, 4 or 8 when it is too slow, 0.5 or less when too fast, null when unclear
 */
export function slowerThanLife(frames, contact, fps) {
  const reach = Math.max(2, Math.round(0.2 * fps));
  const T = localTorso(frames, contact, fps);
  const points = [];
  for (let i = contact - reach; i <= contact + reach; i++) {
    const f = frames[i];
    if (f) points.push([(i - contact) / fps, (f[LM.leftHip].y + f[LM.rightHip].y + f[LM.leftShoulder].y + f[LM.rightShoulder].y) / 4 / T]);
  }
  if (points.length < Math.max(5, reach * 1.4)) return null;
  const fall = acceleration(points);
  if (!Number.isFinite(fall)) return null;
  if (fall >= SLOWEST && fall <= FASTEST) return 1;
  // Barely moving at all is a standing swing, not a slow jump.
  if (fall < 0.4) return null;
  return 2 ** Math.max(-3, Math.min(3, Math.round(Math.log2(Math.sqrt(EXPECTED / fall)) || 1)));
}
