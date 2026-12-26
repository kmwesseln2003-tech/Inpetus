// The dialog where the person marks contact and taps the hitter.
import { $ } from './dom.js';
import { extractFrames, measureFps, openVideo, releaseFrames, seek } from './video.js';
import { trackPlayer } from './pose.js';
import { cameraPath } from './camera.js';

const CONTROLS = ['ed-back', 'ed-next', 'ed-scrub', 'ed-view', 'ed-slow'];

/** Resolves with a tracked clip, or null if the person cancels. */
export async function editClip(file, position) {
  const dialog = $('editor'), video = $('editor-video'), scrub = $('ed-scrub');
  const go = $('ed-go'), status = $('ed-status'), bar = $('ed-progress'), target = $('target');
  const src = URL.createObjectURL(file);
  const stop = new AbortController();
  const { signal } = stop;
  let tap = null, reader = null, fileFps = 30, busy = false, images = null;

  $('editor-title').textContent = position ? `Mark contact, ${position}` : 'Mark contact';
  // The previous clip leaves these locked when it finishes.
  for (const id of CONTROLS) $(id).disabled = false;
  target.hidden = true; go.disabled = true; bar.hidden = true; scrub.value = 0;
  $('ed-view').value = ''; status.textContent = 'Opening the video…';
  dialog.showModal();

  return new Promise((resolve) => {
    const finish = (result) => {
      stop.abort();
      if (!result) releaseFrames(images);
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
        finish({ name: file.name, ...clip, raw, path, tracked, choice: { view: $('ed-view').value } });
      } catch (error) {
        if (signal.aborted) return;
        releaseFrames(images); images = null;
        status.textContent = error.message; bar.hidden = true;
        lock(false);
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
