// Turns one tracked clip into numbers. Each measurement returns
// { value, vis, at } or null when the clip does not show it.
import { angle, dist, localTorso, other, side, torso } from './geometry.js';
import { facing, shoulderSpread } from './events.js';

const DEG = 180 / Math.PI;
const visible = (...points) => Math.min(...points.map((p) => p.v));

export function measure(clip) {
  const { frames, events: e, hand, fps } = clip;
  const T = localTorso(frames, e.contact, fps);
  const dir = facing(frames, e.takeoff);
  const off = other(hand);
  const last = frames.length - 1;
  const span = (s) => Math.max(1, Math.round(s * fps));

  const joint = (f, s, a, b, c) => {
    const p = [side(f, s, a), side(f, s, b), side(f, s, c)];
    return { value: angle(...p), vis: visible(...p) };
  };
  const elbow = (f, s) => joint(f, s, 'Shoulder', 'Elbow', 'Wrist');
  const knee = (f, s) => joint(f, s, 'Hip', 'Knee', 'Ankle');

  /** Best frame in a range, by the largest `sign * value`. */
  const extreme = (from, to, sign, fn) => {
    let best = null;
    for (let i = Math.max(0, from); i <= Math.min(last, to); i++) {
      if (!frames[i]) continue;
      const m = fn(frames[i]);
      if (m && m.vis >= 0.5 && (!best || sign * m.value > sign * best.value)) best = { ...m, at: i };
    }
    return best;
  };
  /** True when a measurement could be read in most of a range, not just a lucky frame. */
  const mostly = (from, to, fn) => {
    const range = frames.slice(Math.max(0, from), to + 1);
    return range.filter((f) => f && fn(f).vis >= 0.5).length >= 0.6 * range.length;
  };
  const at = (i, fn) => (frames[i] ? { ...fn(frames[i]), at: i } : null);

  // Angle of the upper arm behind the line of the trunk. 0 hangs down, 90 is straight back.
  const armBehind = (s) => (f) => {
    const sh = side(f, s, 'Shoulder'), el = side(f, s, 'Elbow'), hip = side(f, s, 'Hip');
    const a = { x: (el.x - sh.x) * dir, y: el.y - sh.y };
    const t = { x: (hip.x - sh.x) * dir, y: hip.y - sh.y };
    return { value: Math.atan2(t.x * a.y - t.y * a.x, t.x * a.x + t.y * a.y) * DEG, vis: visible(sh, el, hip), limb: s };
  };

  const out = {};
  const beforePlant = e.plant - span(0.45);

  // Both arms go back together, so in each frame read the one the camera sees best.
  // From the side the tracker can swap left and right, so one arm alone has gaps.
  const swing = (f) => ['left', 'right'].map((s) => armBehind(s)(f)).sort((a, b) => b.vis - a.vis)[0];
  out.backswing = mostly(beforePlant, e.takeoff, swing) ? extreme(beforePlant, e.takeoff, 1, swing) : null;
  // Furthest back on the very first frame means the clip starts after the real peak.
  if (out.backswing?.at === 0) out.backswing = null;
  // No shoulder reaches this far back. The arm is lifting toward or away from the camera.
  if (out.backswing?.value > 140) out.backswing = null;

  out.trunkLean = extreme(beforePlant, e.takeoff, 1, (f) => {
    const t = torso(f);
    return { value: Math.atan2((t.shoulder.x - t.hip.x) * dir, t.hip.y - t.shoulder.y) * DEG, vis: visible(t.shoulder, t.hip) };
  });
  const jumpKnee = (f) => knee(f, hand);
  out.kneeBend = mostly(e.plant - span(0.1), e.takeoff, jumpKnee)
    ? extreme(e.plant - span(0.1), e.takeoff, -1, jumpKnee) : null;

  // Halfway up is when the hitting arm draws back, so the other arm should still
  // be high. Right at take-off both arms are up from the jump itself.
  const midAir = Math.round((e.takeoff + e.contact) / 2);
  out.offArm = extreme(midAir - 1, midAir + 1, 1, (f) => {
    const w = side(f, off, 'Wrist'), s = side(f, off, 'Shoulder');
    return { value: (s.y - w.y) / T, vis: visible(w, s) };
  });
  // The arm is most bent behind the head, where the camera can lose it. Reading only
  // the frames either side would call a well bent arm straight.
  const loading = (f) => elbow(f, hand);
  out.armLoad = mostly(e.takeoff, e.contact - 1, loading) ? extreme(e.takeoff, e.contact - 1, -1, loading) : null;
  // No elbow folds this far. The arm is pointing at the camera, so do not trust it.
  if (out.armLoad?.value < 30) out.armLoad = null;

  // Arms blur at contact. A hitting hand tracked below the shoulder is a misread.
  const atContact = frames[e.contact];
  const armSeen = atContact && side(atContact, hand, 'Wrist').y < side(atContact, hand, 'Shoulder').y;
  if (armSeen) {
    out.contactElbow = at(e.contact, (f) => elbow(f, hand));
    out.contactShoulder = at(e.contact, (f) => joint(f, hand, 'Hip', 'Shoulder', 'Elbow'));
    out.contactFront = at(e.contact, (f) => {
      const w = side(f, hand, 'Wrist'), s = side(f, hand, 'Shoulder');
      return { value: ((w.x - s.x) * dir) / T, vis: visible(w, s) };
    });
  }

  if (frames[e.apex] && frames[e.takeoff] && frames[e.contact]) {
    const y = (i) => torso(frames[i]).hip.y;
    const rise = y(e.takeoff) - y(e.apex);
    if (rise > 0.15 * T) {
      out.jumpTiming = {
        value: ((y(e.contact) - y(e.apex)) / rise) * 100,
        vis: visible(torso(frames[e.contact]).hip, torso(frames[e.apex]).hip), at: e.contact,
      };
    }
  }

  // From behind, the body hides the arm as it finishes. That is not a short swing.
  const finish = (f) => {
    const w = side(f, hand, 'Wrist'), t = torso(f);
    return { value: (w.y - t.shoulder.y) / dist(t.shoulder, t.hip), vis: visible(w, t.shoulder) };
  };
  out.followThrough = mostly(e.contact, e.contact + span(0.45), finish)
    ? extreme(e.contact, e.contact + span(0.45), 1, finish) : null;
  if (last - e.contact < span(0.2)) out.followThrough = null;

  if (e.landing !== null) {
    const absorb = e.landing + span(0.35);
    const deepest = (s) => (mostly(e.landing, absorb, (f) => knee(f, s)) ? extreme(e.landing, absorb, -1, (f) => ({ ...knee(f, s), limb: s })) : null);
    const l = deepest('left'), r = deepest('right');
    // The stiffer knee takes the load, so it is the one to report.
    if (last - e.landing >= span(0.12)) out.landingKnee = l && r ? (l.value > r.value ? l : r) : l ?? r;
    if (e.touch.left !== null && e.touch.right !== null) {
      const f = frames[e.landing];
      out.landingFeet = {
        value: (Math.abs(e.touch.left - e.touch.right) / fps) * 1000,
        vis: visible(side(f, 'left', 'Ankle'), side(f, 'right', 'Ankle')), at: e.landing,
      };
    }
  }
  // These read the body from the side. Turned to face the camera, they are only rough.
  for (const id of ['backswing', 'trunkLean', 'kneeBend']) {
    if (out[id]) out[id].turned = shoulderSpread(frames, out[id].at) >= 0.5;
  }
  return out;
}
