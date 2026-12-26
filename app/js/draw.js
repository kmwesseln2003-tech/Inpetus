// Draws a still with the tracked body over it.
import { BONES, LM, other } from './geometry.js';

const COLOURS = { hitting: '#ffd42e', other: '#7fe3e8', trunk: '#ffffff' };

function boneColour([a, b], hand) {
  if ((a === 11 && b === 12) || (a === 23 && b === 24) || a + 12 === b) return COLOURS.trunk;
  // Odd landmark numbers are the left side of the body, even are the right.
  return (a % 2 === 1 ? 'left' : 'right') === hand ? COLOURS.hitting : COLOURS.other;
}

/** @param crop { x, y, w, h } part of the picture to show, in picture pixels */
export function drawFrame(canvas, { image, pose, hand, crop, highlight }) {
  const g = canvas.getContext('2d');
  const k = canvas.width / crop.w;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (image) g.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
  if (!pose) return;
  g.setTransform(k, 0, 0, k, -crop.x * k, -crop.y * k);
  g.lineCap = 'round';
  const thick = Math.max(2.5, canvas.width / 170) / k;
  for (const bone of BONES) {
    const [a, b] = bone.map((i) => pose[i]);
    if (Math.min(a.v, b.v) < 0.15) continue;
    const on = !highlight || highlight.some(([p, q]) => bone.includes(p) && bone.includes(q));
    g.globalAlpha = on ? 1 : 0.3;
    for (const [colour, width] of [['#000a', thick * 2], [boneColour(bone, hand), thick]]) {
      g.strokeStyle = colour; g.lineWidth = width;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
  }
  g.globalAlpha = 1;
}

/** Which bones to light up for a check. */
export function bonesFor(id, hand) {
  const L = (h, part) => LM[`${h}${part}`];
  const arm = (h) => [[L(h, 'Shoulder'), L(h, 'Elbow')], [L(h, 'Elbow'), L(h, 'Wrist')]];
  const leg = (h) => [[L(h, 'Hip'), L(h, 'Knee')], [L(h, 'Knee'), L(h, 'Ankle')]];
  const trunk = (h) => [[L(h, 'Shoulder'), L(h, 'Hip')]];
  const off = other(hand);
  return {
    backswing: [...arm(hand), ...arm(off), ...trunk(hand)], trunkLean: [...trunk(hand), ...trunk(off)],
    kneeBend: leg(hand), offArm: arm(off), armLoad: arm(hand), contactElbow: arm(hand),
    contactShoulder: [...arm(hand), ...trunk(hand)], contactFront: arm(hand), followThrough: arm(hand),
    landingKnee: [...leg(hand), ...leg(off)], landingFeet: [...leg(hand), ...leg(off)],
  }[id];
}

/** A portrait crop around the hitter, for the stills beside the advice. */
export function cropAround(pose, width, height, ratio = 3 / 4) {
  const xs = pose.map((p) => p.x), ys = pose.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let h = Math.max((y1 - y0) * 1.25, ((x1 - x0) * 1.25) / ratio);
  h = Math.min(h, height, width / ratio);
  const w = h * ratio;
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  return { x: clamp((x0 + x1) / 2 - w / 2, width - w), y: clamp((y0 + y1) / 2 - h / 2, height - h), w, h };
}
