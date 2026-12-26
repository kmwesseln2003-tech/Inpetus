// A side-view stick figure hitter with known angles, so each measurement can be
// checked against the number that went in.
import { LM } from '../app/js/geometry.js';

const RAD = Math.PI / 180;
const T = 100; // torso length in pixels
const lerp = (keys, t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i], [t0, v0] = keys[i - 1];
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return keys.at(-1)[1];
};

// Seconds: plant 0.6, take-off 0.8, contact 1.1, landing 1.4
export const defaults = {
  fps: 60, dir: 1, hand: 'right', kneeMin: 95, lean: 35, back: 90, load: 80, contactElbow: 150,
  contactArm: 130, offArmHigh: true, landKnee: 110, landGap: 0, followDown: true,
};

export function figure(options = {}) {
  const o = { ...defaults, ...options };
  const frames = [];
  for (let i = 0; i < Math.round(1.9 * o.fps); i++) frames.push(pose(i / o.fps, o));
  return { frames, contact: Math.round(1.1 * o.fps), fps: o.fps };
}

function pose(t, o) {
  const f = Array.from({ length: 33 }, () => ({ x: 0, y: 0, v: 0.95 }));
  const put = (i, x, y) => { f[i] = { x: 500 + x * o.dir, y, v: 0.95 }; };
  const air = t > 0.8 && t < 1.4 ? 80 * (1 - ((t - 1.1) / 0.3) ** 2) : 0;
  const knee = lerp([[0.2, 150], [0.6, o.kneeMin], [0.8, 170], [1.3, 165], [1.4, 160], [1.55, o.landKnee], [1.9, 160]], t);
  const lean = lerp([[0.2, 10], [0.6, o.lean], [0.8, 5], [1.1, 5], [1.9, 5]], t) * RAD;
  const L = 90;
  const half = (knee / 2) * RAD;
  const hipY = 600 - air - 2 * L * Math.sin(half);
  const legs = (s, delay) => {
    const lift = delay && t > 1.2 && t < 1.4 + delay ? Math.min(40, (1.4 + delay - t) * 400) : 0;
    put(LM[`${s}Hip`], 0, hipY);
    put(LM[`${s}Knee`], L * Math.cos(half), hipY + L * Math.sin(half) - lift / 2);
    put(LM[`${s}Ankle`], 0, 600 - air - lift);
    put(LM[`${s}Heel`], -8, 606 - air - lift);
    put(LM[`${s}Toe`], 25, 606 - air - lift);
  };
  legs('left', 0); legs('right', o.landGap);
  const sx = T * Math.sin(lean), sy = hipY - T * Math.cos(lean);
  put(LM.leftShoulder, sx, sy); put(LM.rightShoulder, sx, sy); put(LM.nose, sx + 10, sy - 40);

  // Upper arm angle from the trunk line, positive to the front, then elbow bend.
  const arm = (s, upper, elbow) => {
    const a = -lean + upper * RAD;
    const ex = sx + 55 * Math.sin(a), ey = sy + 55 * Math.cos(a);
    const b = a + (180 - elbow) * RAD;
    put(LM[`${s}Elbow`], ex, ey);
    put(LM[`${s}Wrist`], ex + 50 * Math.sin(b), ey + 50 * Math.cos(b));
  };
  const off = o.hand === 'right' ? 'left' : 'right';
  arm(o.hand,
    lerp([[0.2, 0], [0.55, -o.back], [0.8, 60], [0.95, 100], [1.1, o.contactArm], [1.35, o.followDown ? 20 : 110]], t),
    lerp([[0.2, 170], [0.8, 150], [0.97, o.load], [1.1, o.contactElbow], [1.4, 165]], t));
  arm(off,
    lerp([[0.2, 0], [0.55, -o.back], [0.8, 60], [0.95, o.offArmHigh ? 150 : 20], [1.15, 30]], t), 170);
  return f;
}
