// Draws a still with the tracked body over it.
import { BONES, LM, mid, other, side } from './geometry.js';

const COLOURS = { hitting: '#ffd42e', other: '#7fe3e8', trunk: '#ffffff' };

function boneColour([a, b], hand) {
  if ((a === 11 && b === 12) || (a === 23 && b === 24) || a + 12 === b) return COLOURS.trunk;
  // Odd landmark numbers are the left side of the body, even are the right.
  return (a % 2 === 1 ? 'left' : 'right') === hand ? COLOURS.hitting : COLOURS.other;
}

/**
 * @param crop { x, y, w, h } part of the picture to show, in picture pixels
 * @param mark { from, at, to, label } an angle to draw at a joint
 */
export function drawFrame(canvas, { image, pose, hand, crop, highlight, mark }) {
  const g = canvas.getContext('2d');
  const k = canvas.width / crop.w;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (image) g.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
  if (!pose) return;
  g.setTransform(k, 0, 0, k, -crop.x * k, -crop.y * k);
  g.lineCap = 'round';
  const thick = Math.max(3, canvas.width / 120) / k;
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
  if (mark) drawAngle(g, mark, canvas.width / 420 / k);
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

/** Whether a crop of this shape can hold the hitter's whole body, and the ball above it, in every frame. */
export function fits(clip, ratio) {
  const tallest = Math.max(...clip.result.pixels.filter(Boolean).map((pose) => {
    const ys = pose.map((p) => p.y);
    return Math.max(...ys) - Math.min(...ys);
  }));
  return tallest * 1.25 <= Math.min(clip.height, clip.width / ratio);
}

/**
 * A crop for every frame that keeps the hitter large. It trails the hitter rather
 * than locking on, so the jump still shows as a jump.
 */
export function followHitter(poses, { width, height, fps }, ratio) {
  const boxes = poses.map((pose) => {
    if (!pose) return null;
    const xs = pose.map((p) => p.x), ys = pose.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(y1 - y0, (x1 - x0) / ratio)];
  });
  const reach = Math.max(1, Math.round(0.4 * fps));
  return boxes.map((_, i) => {
    let total = 0;
    const sum = [0, 0, 0];
    for (let k = Math.max(0, i - 3 * reach); k <= Math.min(boxes.length - 1, i + 3 * reach); k++) {
      if (!boxes[k]) continue;
      const weight = Math.exp(-2 * ((k - i) / reach) ** 2);
      total += weight;
      boxes[k].forEach((v, n) => { sum[n] += v * weight; });
    }
    const [cx, cy, size] = total ? sum.map((v) => v / total) : [width / 2, height / 2, height];
    const own = boxes[i];
    // Widen when an arm or a leg would be cut off, and leave room above for the ball.
    const need = own ? 2 * Math.max(Math.abs(own[1] - cy) + own[2] / 2, 0) : size;
    const h = Math.min(height, width / ratio, Math.max(size * 1.45, need * 1.15));
    const w = h * ratio;
    const clamp = (v, max) => Math.max(0, Math.min(max, v));
    return { x: clamp(cx - w / 2, width - w), y: clamp(cy - h * 0.54, height - h), w, h };
  });
}

/** The angle a check measured, as { from, at, to } points, or null when it is not an angle. */
export function angleFor(id, pose, hand, limb) {
  const joint = (s, a, b, c) => ({ from: side(pose, s, a), at: side(pose, s, b), to: side(pose, s, c) });
  switch (id) {
    case 'backswing': return joint(limb, 'Hip', 'Shoulder', 'Elbow');
    case 'kneeBend': return joint(hand, 'Hip', 'Knee', 'Ankle');
    case 'landingKnee': return joint(limb, 'Hip', 'Knee', 'Ankle');
    case 'armLoad': case 'contactElbow': return joint(hand, 'Shoulder', 'Elbow', 'Wrist');
    case 'contactShoulder': return joint(hand, 'Hip', 'Shoulder', 'Elbow');
    case 'trunkLean': {
      const at = mid(side(pose, 'left', 'Hip'), side(pose, 'right', 'Hip'));
      return { from: { x: at.x, y: at.y - 1 }, at, to: mid(side(pose, 'left', 'Shoulder'), side(pose, 'right', 'Shoulder')) };
    }
    default: return null;
  }
}

/** @param px size of one canvas pixel in picture pixels */
function drawAngle(g, { from, at, to, label }, px) {
  const start = Math.atan2(from.y - at.y, from.x - at.x);
  let sweep = Math.atan2(to.y - at.y, to.x - at.x) - start;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep < -Math.PI) sweep += 2 * Math.PI;
  const radius = 46 * px;
  g.beginPath(); g.moveTo(at.x, at.y); g.arc(at.x, at.y, radius, start, start + sweep, sweep < 0); g.closePath();
  g.fillStyle = '#ffffff66'; g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 3 * px; g.stroke();
  const middle = start + sweep / 2, size = 30 * px;
  g.font = `700 ${size}px Archivo, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const x = at.x + Math.cos(middle) * radius * 1.85, y = at.y + Math.sin(middle) * radius * 1.85;
  const w = g.measureText(label).width + 16 * px, h = size * 1.25;
  g.fillStyle = '#10201f'; g.fillRect(x - w / 2, y - h / 2, w, h);
  g.fillStyle = '#fff'; g.fillText(label, x, y + 2 * px);
}
