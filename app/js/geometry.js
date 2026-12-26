// Landmark indices follow MediaPipe Pose. Points are { x, y, v } in pixels
// (y grows downward), where v is the tracker's visibility from 0 to 1.
export const LM = {
  nose: 0, leftEar: 7, rightEar: 8,
  leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16, leftHip: 23, rightHip: 24,
  leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28,
  leftHeel: 29, rightHeel: 30, leftToe: 31, rightToe: 32,
};

export const BONES = [
  [11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32],
];

const DEG = 180 / Math.PI;

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });

/** Interior angle at b, in degrees. A straight limb is 180. */
export function angle(a, b, c) {
  const ux = a.x - b.x, uy = a.y - b.y, wx = c.x - b.x, wy = c.y - b.y;
  return Math.abs(Math.atan2(ux * wy - uy * wx, ux * wx + uy * wy)) * DEG;
}

export function median(values) {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const side = (frame, hand, part) => frame[LM[`${hand}${part}`]];
export const other = (hand) => (hand === 'right' ? 'left' : 'right');
export const torso = (f) => ({
  shoulder: mid(f[LM.leftShoulder], f[LM.rightShoulder]),
  hip: mid(f[LM.leftHip], f[LM.rightHip]),
});

/** Median shoulder-to-hip length: the ruler that makes every distance comparable. */
export const torsoLength = (frames) =>
  median(frames.filter(Boolean).map((f) => { const t = torso(f); return dist(t.shoulder, t.hip); }));

/** The same ruler, taken near contact, for clips where the hitter runs away from the camera. */
export const localTorso = (frames, contact, fps) =>
  torsoLength(frames.slice(Math.max(0, contact - Math.round(0.6 * fps)), contact + Math.round(0.4 * fps)));

/** Drops frames where the tracked body briefly shrinks, stretches or leaps. */
export function dropOutliers(frames, reach = 7) {
  const facts = frames.map((f) => {
    if (!f) return null;
    const t = torso(f);
    const feet = (f[LM.leftAnkle].y + f[LM.rightAnkle].y) / 2;
    return { length: dist(t.shoulder, t.hip), legs: feet - t.hip.y };
  });
  return frames.map((f, i) => {
    if (!f) return null;
    const near = facts.slice(Math.max(0, i - reach), i + reach + 1).filter(Boolean);
    const T = median(near.map((n) => n.length)), legs = median(near.map((n) => n.legs));
    const ratio = facts[i].length / T;
    return ratio < 0.7 || ratio > 1.45 || Math.abs(facts[i].legs - legs) > 1.1 * T ? null : f;
  });
}

/**
 * Light smoothing across time, weighted by visibility. Missing frames of up to
 * maxGap are bridged with low visibility so nothing downstream trusts them much.
 */
export function smooth(frames, sigma = 0.7, maxGap = 8) {
  const n = frames.length;
  const filled = frames.slice();
  for (let i = 0; i < n; i++) {
    if (filled[i]) continue;
    let j = i;
    while (j < n && !frames[j]) j++;
    if (i > 0 && j < n && j - i <= maxGap) {
      const a = filled[i - 1], b = frames[j];
      for (let k = i; k < j; k++) {
        const t = (k - i + 1) / (j - i + 1);
        filled[k] = a.map((p, l) => ({ x: p.x + (b[l].x - p.x) * t, y: p.y + (b[l].y - p.y) * t, v: 0.2 }));
      }
    }
    i = j;
  }
  const r = Math.ceil(sigma * 2.5);
  return filled.map((f, i) => f && f.map((p, l) => {
    let w = 0, x = 0, y = 0;
    for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) {
      const q = filled[k]?.[l];
      if (!q) continue;
      const g = Math.exp(-((k - i) ** 2) / (2 * sigma * sigma)) * Math.max(q.v, 0.05);
      w += g; x += q.x * g; y += q.y * g;
    }
    return { x: x / w, y: y / w, v: p.v };
  }));
}
