// Follows one player through the stills with MediaPipe Pose. It starts from the
// player the person tapped at contact and works outward in both directions,
// zooming in on them each time so other players are ignored.
import { dist, torso } from './geometry.js';

const vendor = new URL('../vendor/', import.meta.url);
let landmarker;

async function load() {
  const { PoseLandmarker } = await import(new URL('vision_bundle.mjs', vendor));
  const files = {
    wasmLoaderPath: new URL('vision_wasm_internal.js', vendor).href,
    wasmBinaryPath: new URL('vision_wasm_internal.wasm', vendor).href,
  };
  const res = await fetch(new URL('pose_landmarker_full.json', vendor));
  if (!res.ok) throw new Error('The body-tracking model did not load. Check your connection and try again.');
  const model = Uint8Array.from(atob((await res.json()).base64), (c) => c.charCodeAt(0));
  const create = (delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model.slice(), delegate },
    runningMode: 'IMAGE', numPoses: 3,
    minPoseDetectionConfidence: 0.35, minPosePresenceConfidence: 0.35,
  });
  return softwareGraphics() ? create('CPU') : create('GPU').catch(() => create('CPU'));
}

/** Without a real graphics chip, the processor is faster than pretending to have one. */
function softwareGraphics() {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'none';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software|none/i.test(name);
}

export const loadTracker = () => (landmarker ??= load().catch((e) => { landmarker = null; throw e; }));

const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');

function detect(tracker, img, box) {
  const size = Math.min(640, Math.round(Math.max(box.w, box.h) * 1.5));
  const k = size / Math.max(box.w, box.h);
  canvas.width = Math.round(box.w * k);
  canvas.height = Math.round(box.h * k);
  canvas.getContext('2d').drawImage(img, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
  return tracker.detect(canvas).landmarks.map((points) => points.map((p) => ({
    x: box.x + p.x * box.w, y: box.y + p.y * box.h, v: p.visibility ?? 0,
  })));
}

function boxAround(pose, img, grow) {
  const xs = pose.map((p) => p.x), ys = pose.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const s = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * grow;
  return clampBox(cx, cy, s, img);
}

function clampBox(cx, cy, s, img) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const x = Math.max(0, cx - s / 2), y = Math.max(0, cy - s / 2);
  return { x, y, w: Math.max(32, Math.min(W, cx + s / 2) - x), h: Math.max(32, Math.min(H, cy + s / 2) - y) };
}

/** Average shirt colour, so the tracker does not jump to another player. */
const swatch = typeof document === 'undefined' ? null : document.createElement('canvas');
function shirt(img, pose) {
  const t = torso(pose), T = dist(t.shoulder, t.hip);
  swatch.width = swatch.height = 4;
  const g = swatch.getContext('2d', { willReadFrequently: true });
  const x = (t.shoulder.x + t.hip.x) / 2, y = (t.shoulder.y + t.hip.y) / 2;
  g.drawImage(img, x - T * 0.15, y - T * 0.3, T * 0.3, T * 0.5, 0, 0, 4, 4);
  const d = g.getImageData(0, 0, 4, 4).data;
  const rgb = [0, 0, 0];
  for (let i = 0; i < d.length; i++) if (i % 4 < 3) rgb[i % 4] += d[i] / 16 / 255;
  return rgb;
}

const PAIRS = [];
for (let i = 1; i <= 3; i++) PAIRS.push([i, i + 3]);
for (let i = 7; i < 33; i += 2) PAIRS.push([i, i + 1]);
const BODY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

/** Trackers sometimes swap a player's left and right between frames. Undo that. */
export function keepSides(pose, previous) {
  const swapped = pose.slice();
  for (const [a, b] of PAIRS) { swapped[a] = pose[b]; swapped[b] = pose[a]; }
  const cost = (p) => BODY.reduce((sum, i) => sum + dist(p[i], previous[i]), 0);
  return cost(swapped) < cost(pose) * 0.6 ? swapped : pose;
}

/** Average move of the joints relative to the hips, in torso lengths. */
function shapeChange(pose, last, T) {
  const a = torso(pose).hip, b = torso(last).hip;
  const total = (p) => BODY.reduce((sum, i) =>
    sum + Math.hypot(p[i].x - a.x - last[i].x + b.x, p[i].y - a.y - last[i].y + b.y), 0);
  return total(keepSides(pose, last)) / BODY.length / T;
}

/** @param tap { x, y } on the player, as fractions of the picture */
export async function trackPlayer({ images, contact }, tap, { onProgress, signal } = {}) {
  const tracker = await loadTracker();
  const first = images[contact];
  const W = first.naturalWidth, H = first.naturalHeight;
  const point = { x: tap.x * W, y: tap.y * H };

  let seed = null, best = Infinity;
  for (const s of [Math.max(W, H) * 2, H * 0.9, H * 0.55]) {
    for (const pose of detect(tracker, first, clampBox(point.x, point.y, s, first))) {
      const t = torso(pose);
      const centre = { x: (t.shoulder.x + t.hip.x) / 2, y: (t.shoulder.y + t.hip.y) / 2 };
      const d = dist(centre, point) / Math.max(20, dist(t.shoulder, t.hip));
      if (d < best) { best = d; seed = pose; }
    }
  }
  if (!seed || best > 1.8) throw new Error('No player was found where you tapped. Tap the middle of the hitter\'s body at contact and try again.');

  const frames = new Array(images.length).fill(null);
  frames[contact] = seed;
  const colour = shirt(first, seed);
  let done = 1;
  for (const dir of [-1, 1]) {
    let last = seed, move = { x: 0, y: 0 }, missed = 0;
    for (let i = contact + dir; i >= 0 && i < images.length; i += dir) {
      signal?.throwIfAborted();
      const t = torso(last), T = dist(t.shoulder, t.hip);
      const guess = { x: t.hip.x + move.x * (missed + 1), y: t.hip.y + move.y * (missed + 1) };
      const limit = 1.1 + missed * 0.12;
      let found = null, foundAt = limit;
      // A clean match is quick. A doubtful one gets a second look at other zooms.
      for (const zoom of [1.5, 2.1, 1.25]) {
        if (foundAt < 0.4) break;
        for (const pose of detect(tracker, images[i], boxAround(last, images[i], zoom + missed * 0.2))) {
          const p = torso(pose);
          const cost = dist(p.hip, guess) / T
            + Math.abs(Math.log(dist(p.shoulder, p.hip) / T)) * 1.2
            + shapeChange(pose, last, T) * 0.6
            + Math.hypot(...shirt(images[i], pose).map((c, k) => c - colour[k])) * 2.5;
          if (cost < foundAt) { foundAt = cost; found = pose; }
        }
      }
      if (found) {
        found = keepSides(found, last);
        const h = torso(found).hip;
        const steps = missed + 1;
        move = { x: move.x * 0.5 + ((h.x - t.hip.x) / steps) * 0.5, y: move.y * 0.5 + ((h.y - t.hip.y) / steps) * 0.5 };
        frames[i] = found; last = found; missed = 0;
      } else if (++missed > 6) {
        done += dir < 0 ? i : images.length - 1 - i;
        break;
      }
      onProgress?.(Math.min(1, ++done / images.length));
      await new Promise((r) => setTimeout(r)); // keep the page responsive
    }
  }
  // Points outside the picture are the tracker's guesses, so do not trust them.
  for (const f of frames) f?.forEach((p) => { if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) p.v = Math.min(p.v, 0.1); });
  return frames;
}
