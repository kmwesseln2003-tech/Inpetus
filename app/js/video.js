// Pulls still frames out of a video around ball contact. Working from stills
// keeps the overlay exactly in step with the picture, on phones as well.
const LONG_SIDE = 1280;
const MAX_FPS = 50; // real-time frames per second kept for analysis
export const BEFORE = 1.3; // seconds of real time kept before contact
export const AFTER = 0.95; // and after

const once = (target, name, ms, message) => new Promise((resolve, reject) => {
  const done = (fn, arg) => { clearTimeout(timer); target.removeEventListener(name, ok); target.removeEventListener('error', bad); fn(arg); };
  const ok = () => done(resolve);
  const bad = () => done(reject, new Error(message));
  const timer = setTimeout(bad, ms);
  target.addEventListener(name, ok);
  target.addEventListener('error', bad);
});

export async function openVideo(src) {
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto' });
  const ready = once(video, 'loadeddata', 30000,
    'This browser cannot open that video. Try another browser, or save the clip as an MP4 (H.264).');
  video.src = src;
  video.load();
  await ready;
  if (!video.videoWidth) throw new Error('That file has no picture this browser can read. Try saving it as an MP4 (H.264).');
  return video;
}

export async function seek(video, time) {
  const t = Math.min(Math.max(0, time), Math.max(0, video.duration - 0.001));
  if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return;
  const seeked = once(video, 'seeked', 10000, 'The video stopped responding while reading frames.');
  video.currentTime = t;
  await seeked;
}

/** Frames per second stored in the file, measured from a moment of playback. */
export async function measureFps(video) {
  if (!video.requestVideoFrameCallback) return 30;
  const start = video.currentTime;
  const times = [];
  try {
    await video.play();
    await new Promise((resolve) => {
      const stop = setTimeout(resolve, 1500);
      const next = (_, info) => {
        times.push([info.mediaTime, info.presentedFrames]);
        if (times.length < 14 && !video.ended) video.requestVideoFrameCallback(next);
        else { clearTimeout(stop); resolve(); }
      };
      video.requestVideoFrameCallback(next);
    });
  } catch { /* playback refused: fall through to the default */ }
  video.pause();
  await seek(video, start).catch(() => {});
  // presentedFrames counts frames this callback skipped, so slow phones still measure right.
  const [t0, n0] = times[0] ?? [0, 0], [t1, n1] = times.at(-1) ?? [0, 0];
  if (n1 - n0 < 4 || t1 <= t0) return 30;
  const fps = (n1 - n0) / (t1 - t0);
  const usual = [24000 / 1001, 24, 25, 30000 / 1001, 30, 48, 50, 60000 / 1001, 60, 100, 120000 / 1001, 120, 240000 / 1001, 240];
  const nearest = usual.reduce((a, b) => (Math.abs(b - fps) < Math.abs(a - fps) ? b : a));
  return Math.abs(nearest - fps) / fps < 0.04 ? nearest : fps;
}

/**
 * @param slow how many times slower than real life the clip plays
 * @returns { images, width, height, fps, contact } where fps is in real time
 */
export async function extractFrames(video, { contactTime, fileFps, slow = 1, onProgress, signal }) {
  const step = Math.max(1, Math.round((fileFps * slow) / MAX_FPS));
  const contactFrame = Math.floor(contactTime * fileFps + 1e-3);
  const total = Math.max(1, Math.floor(video.duration * fileFps));
  const back = Math.min(Math.floor(contactFrame / step), Math.round((BEFORE * slow * fileFps) / step));
  const ahead = Math.min(Math.floor((total - 1 - contactFrame) / step), Math.round((AFTER * slow * fileFps) / step));

  const scale = Math.min(1, LONG_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d');
  const images = [];
  for (let k = -back; k <= ahead; k++) {
    signal?.throwIfAborted();
    await seek(video, (contactFrame + k * step + 0.5) / fileFps);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    images.push(img);
    onProgress?.(images.length / (back + ahead + 1));
  }
  return { images, width: canvas.width, height: canvas.height, fps: (fileFps * slow) / step, contact: back };
}

export const releaseFrames = (images) => images?.forEach((img) => URL.revokeObjectURL(img.src));
