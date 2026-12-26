// Finds the moments of a swing. The person marks ball contact, which is the
// moment a body tracker cannot see for itself. Everything else is found from it.
import { LM, angle, localTorso, median, side, torso, torsoLength } from './geometry.js';

export const EVENTS = [
  ['plant', 'Plant'], ['takeoff', 'Take-off'], ['load', 'Arm load'],
  ['contact', 'Contact'], ['landing', 'Landing'],
];

const FEET = {
  left: [LM.leftAnkle, LM.leftHeel, LM.leftToe],
  right: [LM.rightAnkle, LM.rightHeel, LM.rightToe],
};
export const footY = (frame, foot) => Math.max(...FEET[foot].map((i) => frame[i].y));

function argBest(from, to, value) {
  let best = null, at = null;
  for (let i = from; i <= to; i++) {
    const v = value(i);
    if (Number.isFinite(v) && (best === null || v > best)) { best = v; at = i; }
  }
  return at;
}

/** The hand that is higher at contact is the hitting hand. */
export function guessHand(frame) {
  return frame[LM.leftWrist].y < frame[LM.rightWrist].y ? 'left' : 'right';
}

/** How wide the shoulders look around a frame, in torso lengths. Near 0 from the side, about 0.7 face on. */
export function shoulderSpread(frames, i) {
  const near = frames.slice(Math.max(0, i - 2), i + 3).filter(Boolean);
  const T = torsoLength(near);
  return Math.abs(median(near.map((f) => (f[LM.rightShoulder].x - f[LM.leftShoulder].x) / T)));
}

/**
 * Camera angle, from how wide the shoulders look around contact. Hitters often
 * plant turned toward one sideline, but square up to the net as they hit.
 */
export function guessView(frames, contact) {
  const near = frames.slice(Math.max(0, contact - 2), contact + 5).filter(Boolean);
  const T = torsoLength(near);
  const spread = median(near.map((f) => (f[LM.rightShoulder].x - f[LM.leftShoulder].x) / T));
  if (Math.abs(spread) < 0.3) return 'side';
  if (Math.abs(spread) < 0.4) return 'diagonal';
  return spread > 0 ? 'behind' : 'front';
}

/** +1 when the hitter faces right in the picture, -1 when they face left. */
export function facing(frames, upTo) {
  const toes = frames.slice(0, upTo + 1).filter(Boolean).map((f) =>
    (f[LM.leftToe].x - f[LM.leftHeel].x + f[LM.rightToe].x - f[LM.rightHeel].x) / 2);
  return median(toes) < 0 ? -1 : 1;
}

/** @param fps frames per second of real time, so slow motion is already removed. */
export function findEvents(frames, contact, fps, hand) {
  const has = (i) => i >= 0 && i < frames.length && !!frames[i];
  const T = localTorso(frames, contact, fps);
  const span = (seconds) => Math.max(1, Math.round(seconds * fps));
  const hipY = (i) => (has(i) ? torso(frames[i]).hip.y : NaN);

  // The top of the jump, then the lowest the hips get on the way into it.
  const apex = argBest(Math.max(0, contact - span(0.2)), Math.min(frames.length - 1, contact + span(0.2)), (i) => -hipY(i)) ?? contact;
  const from = Math.max(0, apex - span(0.85));
  const plant = argBest(from, Math.max(from, apex - span(0.25)), hipY) ?? from;

  // Feet have left the floor once both are clearly above the lowest they reached.
  let takeoff = null;
  const floor = { left: -Infinity, right: -Infinity };
  for (let i = plant; i < contact && takeoff === null; i++) {
    if (!has(i)) continue;
    for (const s of ['left', 'right']) floor[s] = Math.max(floor[s], footY(frames[i], s));
    if (floor.left - footY(frames[i], 'left') > 0.12 * T && floor.right - footY(frames[i], 'right') > 0.12 * T) takeoff = i;
  }
  takeoff ??= Math.max(plant, apex - span(0.3));

  // The load is where the hitting elbow is most bent on the way to contact.
  const load = argBest(Math.min(takeoff, contact - 1), contact - 1, (i) => (has(i)
    ? -angle(side(frames[i], hand, 'Shoulder'), side(frames[i], hand, 'Elbow'), side(frames[i], hand, 'Wrist'))
    : NaN)) ?? Math.max(0, contact - 1);

  const touch = {
    left: touchdown(frames, 'left', Math.max(apex, contact), fps, T),
    right: touchdown(frames, 'right', Math.max(apex, contact), fps, T),
  };
  const downs = [touch.left, touch.right].filter((i) => i !== null);
  return { plant, takeoff, load, contact, apex, landing: downs.length ? Math.min(...downs) : null, touch };
}

/** First frame after the peak where a falling foot stops falling, at floor level. */
function touchdown(frames, foot, from, fps, T) {
  let peak = 0, top = Infinity;
  for (let i = from + 1; i < frames.length; i++) {
    if (!frames[i] || !frames[i - 1]) continue;
    const y = footY(frames[i], foot);
    top = Math.min(top, footY(frames[i - 1], foot));
    const speed = ((y - footY(frames[i - 1], foot)) * fps) / T; // torso lengths per second
    peak = Math.max(peak, speed);
    if (peak > 2 && speed < peak * 0.3 && y - top > 0.25 * T) {
      // A trailing foot can hover while the body has already landed. The floor
      // is wherever this foot ends up shortly afterwards.
      const next = frames.slice(i, i + Math.round(0.3 * fps) + 1).filter(Boolean).map((f) => footY(f, foot));
      if (Math.max(...next) - y < 0.12 * T) return i;
    }
  }
  return null;
}
