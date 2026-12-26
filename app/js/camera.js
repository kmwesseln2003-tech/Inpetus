// Handheld phones move. This estimates how far the picture shifted between
// stills by matching the background, so a camera tilt is not mistaken for a jump.
const WIDE = 128;

export function shiftBetween(a, b, w, h, skip, reach = 9) {
  const step = 2;
  const cost = (dx, dy) => {
    let sum = 0, n = 0;
    for (let y = reach + 1; y < h - reach - 1; y += step) {
      for (let x = reach + 1; x < w - reach - 1; x += step) {
        if (x > skip.x0 && x < skip.x1 && y > skip.y0 && y < skip.y1) continue;
        // Clipping keeps one moving player from outvoting the background.
        sum += Math.min(40, Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx])); n++;
      }
    }
    return n > 60 ? sum / n : Infinity;
  };
  let best = { dx: 0, dy: 0, c: cost(0, 0) };
  if (!Number.isFinite(best.c)) return { x: 0, y: 0 };
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const c = cost(dx, dy);
      if (c < best.c) best = { dx, dy, c };
    }
  }
  // A parabola through the neighbours gives the part of a pixel in between.
  const fine = (lo, mid, hi) => {
    const d = lo - 2 * mid + hi;
    return Number.isFinite(d) && d > 1e-6 ? Math.max(-0.5, Math.min(0.5, (lo - hi) / (2 * d))) : 0;
  };
  const edge = (v) => Math.abs(v) >= reach;
  return {
    x: best.dx + (edge(best.dx) ? 0 : fine(cost(best.dx - 1, best.dy), best.c, cost(best.dx + 1, best.dy))),
    y: best.dy + (edge(best.dy) ? 0 : fine(cost(best.dx, best.dy - 1), best.c, cost(best.dx, best.dy + 1))),
  };
}

/** Position of the background in each still, in picture pixels, relative to the first. */
export async function cameraPath(images, frames) {
  const W = images[0].naturalWidth, H = images[0].naturalHeight;
  const k = WIDE / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const path = [{ x: 0, y: 0 }];
  let previous = null, box = { x0: 0, x1: 0, y0: 0, y1: 0 };
  for (let i = 0; i < images.length; i++) {
    g.drawImage(images[i], 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const gray = new Float32Array(w * h);
    for (let p = 0; p < gray.length; p++) gray[p] = d[p * 4] * 0.3 + d[p * 4 + 1] * 0.59 + d[p * 4 + 2] * 0.11;
    if (frames[i]) {
      const xs = frames[i].map((p) => p.x * k), ys = frames[i].map((p) => p.y * k);
      box = { x0: Math.min(...xs) - 4, x1: Math.max(...xs) + 4, y0: Math.min(...ys) - 4, y1: Math.max(...ys) + 4 };
    }
    if (previous) {
      const s = shiftBetween(previous, gray, w, h, box);
      path.push({ x: path[i - 1].x + s.x / k, y: path[i - 1].y + s.y / k });
    }
    previous = gray;
    if (i % 10 === 9) await new Promise((r) => setTimeout(r));
  }
  return path;
}

/** The same body points with the camera's own movement taken out. */
export const steady = (frames, path) => frames.map((f, i) =>
  f && f.map((p) => ({ x: p.x - path[i].x, y: p.y - path[i].y, v: p.v })));
