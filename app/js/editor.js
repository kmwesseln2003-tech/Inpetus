// The dialog where the person marks contact and taps the hitter.
import { $ } from './dom.js';
import { extractFrames, measureFps, openVideo, releaseFrames, seek } from './video.js';
import { trackPlayer } from './pose.js';
import { cameraPath, steady } from './camera.js';
import { dropOutliers, smooth } from './geometry.js';
import { slowerThanLife } from './speed.js';

const SPEEDS = [1, 2, 4, 8];
const CONTROLS = ['ed-back', 'ed-next', 'ed-scrub', 'ed-view', 'ed-slow'];

/** Resolves with a tracked clip, or null if the person cancels. */
export async function editClip(file, position) {
  const dialog = $('editor'), video = $('editor-video'), scrub = $('ed-scrub');
  const go = $('ed-go'), status = $('ed-status'), bar = $('ed-progress'), target = $('target'), keep = $('ed-keep');
  const src = URL.createObjectURL(file);
  const stop = new AbortController();
  const { signal } = stop;
  let tap = null, reader = null, fileFps = 30, busy = false, images = null, held = null;
  const tried = new Set(); // speeds already analyzed for this video

  $('editor-title').textContent = position ? `Mark contact, ${position}` : 'Mark contact';
  // The previous clip leaves these locked when it finishes.
  for (const id of CONTROLS) $(id).disabled = false;
  target.hidden = true; go.disabled = true; bar.hidden = true; keep.hidden = true; scrub.value = 0;
  $('ed-view').value = ''; $('ed-slow').value = '1'; status.textContent = 'Opening the video…';
  dialog.showModal();

  return new Promise((resolve) => {
    const finish = (result) => {
      stop.abort();
      if (!result) { releaseFrames(images); releaseFrames(held?.images); }
      video.removeAttribute('src'); video.load();
      reader?.removeAttribute('src'); reader?.load();
      URL.revokeObjectURL(src);
      if (dialog.open) dialog.close();
      resolve(result);
    };
    const on = (node, type, fn) => node.addEventListener(type, fn, { signal });
    const lock = (value) => {
      busy = value;
      for (const id of CONTROLS) $(id).disabled = value;
      go.disabled = value || !tap;
    };
    const show = (time) => {
      const t = Math.max(0, Math.min(video.duration - 0.001, time));
      video.currentTime = t; scrub.value = t;
    };
    const stepFrame = (n) => show((Math.floor(Number(scrub.value) * fileFps + 1e-3) + n + 0.5) / fileFps);

    on(keep, 'click', () => finish(held));
    on($('ed-cancel'), 'click', () => finish(null));
    on(dialog, 'cancel', (e) => { e.preventDefault(); finish(null); });
    on(scrub, 'input', () => show(Number(scrub.value)));
    on($('ed-back'), 'click', () => stepFrame(-1));
    on($('ed-next'), 'click', () => stepFrame(1));
    on(video, 'click', (e) => {
      if (busy) return;
      const r = video.getBoundingClientRect();
      tap = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      target.style.left = `${tap.x * 100}%`; target.style.top = `${tap.y * 100}%`;
      target.hidden = false; go.disabled = false;
      status.textContent = 'Hitter marked. Check that this is the contact frame, then analyze.';
    });
    on(go, 'click', async () => {
      lock(true); bar.hidden = false; bar.value = 0;
      releaseFrames(held?.images); held = null; keep.hidden = true;
      try {
        const slow = Number($('ed-slow').value);
        status.textContent = 'Reading frames…';
        const clip = await extractFrames(reader, {
          contactTime: Number(scrub.value), fileFps, slow, signal,
          onProgress: (p) => { bar.value = p * 0.3; },
        });
        images = clip.images;
        status.textContent = 'Following the hitter. The first time also loads the body tracker…';
        const raw = await trackPlayer(clip, tap, { signal, onProgress: (p) => { bar.value = 0.3 + p * 0.65; } });
        status.textContent = 'Steadying the camera…';
        const path = await cameraPath(clip.images, raw);
        const tracked = raw.filter(Boolean).length / raw.length;
        const result = { name: file.name, ...clip, raw, path, tracked, choice: { view: $('ed-view').value } };
        // Ask when the jump does not fall like a real one, but never suggest a speed twice.
        tried.add(slow);
        const ratio = slowerThanLife(steady(smooth(dropOutliers(raw)), path), clip.contact, clip.fps);
        const likely = ratio && SPEEDS.reduce((a, b) => (Math.abs(Math.log2(b / (slow * ratio))) < Math.abs(Math.log2(a / (slow * ratio))) ? b : a));
        if (!likely || tried.has(likely)) { finish(result); return; }
        held = result; images = null;
        const name = (s) => (s === 1 ? 'normal speed' : `${s}× slow motion`);
        status.textContent = `This jump falls too ${ratio > 1 ? 'slowly' : 'fast'} for ${name(slow)}. It looks more like ${name(likely)}, so that is now selected. Analyze again, or keep this result.`;
        $('ed-slow').value = String(likely); keep.hidden = false; bar.hidden = true;
        lock(false);
        status.scrollIntoView({ block: 'end' });
      } catch (error) {
        if (signal.aborted) return;
        releaseFrames(images); images = null;
        status.textContent = error.message; bar.hidden = true;
        lock(false);
        status.scrollIntoView({ block: 'end' });
      }
    });

    (async () => {
      try {
        reader = await openVideo(src);
        if (signal.aborted) return;
        fileFps = await measureFps(reader);
        if (signal.aborted) return;
        video.src = src; video.load();
        await new Promise((ok) => { if (video.readyState >= 2) ok(); else video.addEventListener('loadeddata', ok, { once: true }); });
        scrub.max = video.duration;
        scrub.value = video.duration / 2;
        await seek(video, video.duration / 2);
        status.textContent = fileFps < 50 && $('ed-slow').value === '1'
          ? `This video has ${Math.round(fileFps)} frames per second. Timing and fast arm angles are rougher below 60.` : '';
      } catch (error) {
        if (!signal.aborted) status.textContent = error.message;
      }
    })();
  });
}
