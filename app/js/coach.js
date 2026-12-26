// Combines the camera angles, scores each check and picks what to work on.
import { CHECKS, DRILLS } from './rubric.js';

const MIN_TRUST = 0.35;
const TURNED = 0.4; // trust kept when the hitter faces the camera in a side-on check

export function scoreCheck(check, value, surface) {
  const [low, high] = check.good;
  const soft = check.soft * (surface === 'beach' ? check.beachSoft ?? 1 : 1);
  const miss = value < low ? low - value : value > high ? value - high : 0;
  const side = value < low ? 'low' : value > high ? 'high' : null;
  const score = Math.round(100 * Math.max(0, 1 - miss / soft));
  // A miss with no advice attached is not a fault, such as an elbow that bends extra far.
  if (!side || !check[side]) return { score: 100, side: null, status: 'good' };
  return { score, side, status: score >= 70 ? 'close' : 'work' };
}

/** @param clips [{ id, view, metrics }] */
export function coach(clips, surface) {
  const results = CHECKS.map((check) => {
    const readings = clips.map((clip) => {
      const m = clip.metrics[check.id];
      const trust = m ? (check.views[clip.view] ?? 0) * Math.min(1, m.vis / 0.7) * (m.turned ? TURNED : 1) : 0;
      return { clip: clip.id, view: clip.view, trust, ...(m ?? {}) };
    }).filter((r) => r.trust >= MIN_TRUST).sort((a, b) => b.trust - a.trust);

    if (!readings.length) {
      const best = Object.entries(check.views).sort((a, b) => b[1] - a[1])[0][0];
      const filmed = clips.some((c) => (check.views[c.view] ?? 0) >= MIN_TRUST);
      return { check, status: 'unseen', need: filmed ? null : best };
    }
    const best = readings[0];
    const verdict = scoreCheck(check, best.value, surface);
    // Two angles that lead to different verdicts mean neither should be pressed hard.
    const disagree = readings.slice(1).some((r) =>
      scoreCheck(check, r.value, surface).status !== verdict.status && Math.abs(r.value - best.value) > check.soft * 0.4);
    return { check, ...verdict, value: best.value, clip: best.clip, view: best.view, at: best.at, limb: best.limb, turned: best.turned, trust: best.trust * (disagree ? 0.6 : 1), disagree, readings };
  });

  const focus = results
    .filter((r) => r.status === 'work' || r.status === 'close')
    .map((r) => ({ ...r, priority: (100 - r.score) * r.check.weight * r.trust }))
    // A near miss is within tracking error, so it stays in the list but is not a fix.
    .filter((r) => !r.turned && r.score < 80 && r.priority >= 8)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 2);

  // One drill per focus first, then a second for the main one, never repeated.
  const drills = [];
  const add = (id, r) => { if (!drills.some((d) => d.id === id)) drills.push({ id, ...DRILLS[id], for: r.check }); };
  for (const r of focus) add(r.check.drills.find((id) => !drills.some((d) => d.id === id)) ?? r.check.drills[0], r);
  for (const r of focus) for (const id of r.check.drills) if (drills.length < 3) add(id, r);

  const seen = results.filter((r) => r.status !== 'unseen' && !r.turned);
  return { results, focus, drills, seen: seen.length, onTarget: seen.filter((r) => r.status === 'good').length };
}
