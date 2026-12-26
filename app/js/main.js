import { clipUrl, readJson } from './files.js';
import { $, el, link } from './dom.js';
import { analyse } from './analyse.js';
import { coach } from './coach.js';
import { angleFor, bonesFor, drawFrame, fits, followHitter } from './draw.js';
import { editClip } from './editor.js';
import { EVENTS } from './events.js';
import { PHASES, SOURCES } from './rubric.js';
import { extractFrames, openVideo, releaseFrames } from './video.js';

const VIEWS = { side: 'Side', behind: 'Behind', front: 'Front', diagonal: 'Diagonal' };
const FROM = { side: 'the side', behind: 'behind', front: 'the front', diagonal: 'a diagonal' };
const STORE = 'inpetus.history.v1';
const MAX_CLIPS = 3;

const state = { clips: [], sample: true, plan: null, time: 0, playing: false, adjust: null, fix: 0, shown: null };
const surface = () => document.querySelector('input[name=surface]:checked').value;
const dress = () => { document.documentElement.dataset.surface = surface(); }; // the page wears the surface
const setSurface = (value) => { $(`surface-${value}`).checked = true; dress(); };
let ownSurface = 'indoor'; // what the person chose, apart from what an example sets
const frameAt = (clip, time) =>
  Math.max(0, Math.min(clip.raw.length - 1, clip.result.events.contact + Math.round(time * clip.fps)));
const timeOf = (clip, frame) => (frame - clip.result.events.contact) / clip.fps;

/* ---------- playback ---------- */

function paint() {
  for (const clip of state.clips) {
    const i = frameAt(clip, state.time);
    const pose = clip.result.pixels[i], { hand } = clip.result;
    const { shown } = state; // the check being pointed at, drawn on its own frame only
    const here = shown && shown.clip === clip.id && shown.at === i && pose;
    const angle = here && angleFor(shown.check.id, pose, hand, shown.limb);
    drawFrame(clip.canvas, {
      image: clip.images?.[i], pose, hand,
      crop: $('follow').checked ? clip.follow[i] : { x: 0, y: 0, w: clip.width, h: clip.height },
      highlight: here ? bonesFor(shown.check.id, hand) : null,
      mark: angle && { ...angle, label: shown.check.format(shown.value) },
    });
  }
  $('scrub').value = state.time;
  const { min, max } = $('scrub');
  $('scrub').style.setProperty('--at', `${((state.time - min) / (max - min)) * 100}%`);
  const lead = state.clips[0];
  for (const b of $('moments').querySelectorAll('[data-event]')) {
    const at = lead?.result.events[b.dataset.event];
    b.setAttribute('aria-pressed', at !== null && at !== undefined && frameAt(lead, state.time) === at);
  }
}

function setTime(time) {
  state.time = Math.max(Number($('scrub').min), Math.min(Number($('scrub').max), time));
  paint();
}
function pause() { state.playing = false; $('play').textContent = 'Play'; $('play').className = ''; }
function play() {
  state.playing = true; $('play').textContent = 'Pause'; $('play').className = 'on';
  let last = performance.now();
  const tick = (now) => {
    if (!state.playing) return;
    const next = state.time + ((now - last) / 1000) * Number($('speed').value);
    last = now;
    setTime(next >= Number($('scrub').max) ? Number($('scrub').min) : next); // loops until paused
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Points at a check: moves to its frame and draws the measurement on the video. */
function showCheck(result) {
  pause();
  state.shown = result;
  setTime(timeOf(state.clips.find((c) => c.id === result.clip), result.at));
}

/* ---------- rendering ---------- */

const text = (value) => document.createTextNode(value);

function refresh() {
  for (const clip of state.clips) clip.result = analyse(clip, clip.choice);
  state.plan = coach(state.clips.map((c) => ({ id: c.id, view: c.result.view, metrics: c.result.metrics })), surface());
  state.fix = 0; state.shown = null;
  renderClips(); renderMoments(); renderFocus(); renderDrills(); renderChecks();
  const ends = state.clips.map((c) => [timeOf(c, 0), timeOf(c, c.raw.length - 1)]);
  $('scrub').min = Math.min(...ends.map((e) => e[0]));
  $('scrub').max = Math.max(...ends.map((e) => e[1]));
  $('scrub').step = 1 / Math.max(...state.clips.map((c) => c.fps));
  if (state.plan.focus.length) showCheck(state.plan.focus[0]); else setTime(state.time);
}

function renderClips() {
  $('hand').value = state.clips[0].result.hand;
  const follow = $('follow').checked;
  // Zoomed in, every angle gets the same shape, so the hitter is the same size in each.
  const widest = [1, 3 / 4, 3 / 5][state.clips.length - 1];
  // A tall phone video has no room for a wide crop around a hitter who fills it.
  const shape = [1, 3 / 4, 3 / 5, 9 / 16].find((r) => r <= widest && state.clips.every((c) => fits(c, r))) ?? 9 / 16;
  $('clips').className = `clips n${state.clips.length}${!follow && state.clips.some((c) => c.width > c.height) ? ' wide' : ''}`;
  $('clips').replaceChildren(...state.clips.map((clip) => {
    clip.canvas ??= el('canvas', { role: 'img', 'aria-label': `${clip.name} with the tracked body drawn over it` });
    clip.follow = followHitter(clip.result.pixels, clip, shape);
    const ratio = follow ? shape : clip.width / clip.height;
    clip.canvas.width = Math.round(900 * Math.min(1, ratio)); clip.canvas.height = Math.round(clip.canvas.width / ratio);
    return el('div', { class: 'clip', style: `--ratio:${ratio}` }, clip.canvas,
      el('div', { class: 'tag' },
        el('select', { id: `view-${clip.id}`, 'aria-label': 'Filmed from', onchange: (e) => { clip.choice.view = e.target.value; refresh(); } },
          ...Object.entries(VIEWS).map(([v, name]) => el('option', { value: v, selected: v === clip.result.view }, name))),
        !state.sample && el('button', { type: 'button', onclick: () => removeClip(clip) }, 'Remove')));
  }));
}

function renderMoments() {
  const lead = state.clips[0];
  const buttons = EVENTS.map(([id, name]) => {
    const at = lead.result.events[id];
    return el('button', {
      type: 'button', 'data-event': id, disabled: at === null, title: at === null ? 'Not in this clip' : null,
      onclick: () => { pause(); state.shown = null; setTime(timeOf(lead, at)); },
    }, name);
  });
  const which = el('select', { id: 'adjust-event', 'aria-label': 'Moment to correct' },
    ...EVENTS.map(([id, name]) => el('option', { value: id }, name)));
  const clipPick = state.clips.length > 1 && el('select', { id: 'adjust-clip', 'aria-label': 'Angle to correct' },
    ...state.clips.map((c, i) => el('option', { value: i }, `Angle ${i + 1}, ${VIEWS[c.result.view].toLowerCase()}`)));
  $('moments').replaceChildren(...buttons);
  $('adjust').replaceChildren(el('details', { open: state.adjust },
    el('summary', { onclick: () => { state.adjust = !state.adjust; } }, 'A moment looks wrong'),
    el('div', { class: 'row' }, text('Move to the right frame, then set'), which, clipPick || null,
      el('button', { type: 'button', onclick: () => {
        const clip = state.clips[clipPick ? Number(clipPick.value) : 0];
        const at = frameAt(clip, state.time);
        clip.choice.moments = { ...clip.choice.moments, [which.value]: at };
        if (which.value === 'contact') state.time = 0;
        refresh();
      } }, 'to this frame'))));
}

const goalText = ({ good: [low, high], scale, format }) => {
  if (low <= scale[0]) return `at most ${format(high)}`;
  if (high >= scale[1]) return `at least ${format(low)}`;
  return `${format(low)} to ${format(high)}`;
};
const sourceLinks = (check) => check.sources.flatMap((id, i) => [i ? text(', ') : text(''), link(SOURCES[id])]);

/** The goal range as a bar, with a marker where this swing landed. */
function gauge(result) {
  const { good, scale: [lo, hi] } = result.check;
  const pos = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  return el('span', { class: `gauge ${result.turned ? 'rough' : result.status}`, 'aria-hidden': 'true' },
    el('i', { style: `left:${pos(good[0])}%;width:${pos(good[1]) - pos(good[0])}%` }),
    el('b', { style: `left:${pos(result.value)}%` }));
}

function renderFocus() {
  const { focus, seen } = state.plan;
  $('focus-title').textContent = focus.length ? 'Work on this first' : seen ? 'Nothing to fix here' : 'Not enough to judge';
  if (!focus.length) {
    $('focus').replaceChildren(el('p', {}, seen
      ? 'The checks these angles show look sound. The list below shows what was not seen, and where to film from.'
      : 'Film your whole body from the side, with the phone held still.'));
    return;
  }
  $('focus').replaceChildren(...focus.map((r, n) => {
    const advice = r.check[r.side];
    const open = n === state.fix;
    return el('article', { class: 'fix' },
      el('h3', {}, el('button', {
        type: 'button', 'aria-expanded': String(open), 'aria-controls': `fix-${n}`,
        onclick: () => { state.fix = n; renderFocus(); $('focus').querySelectorAll('h3 button')[n].focus(); showCheck(r); },
      }, advice.issue)),
      el('div', { id: `fix-${n}`, hidden: !open },
        el('p', { class: 'reading' }, el('strong', {}, r.check.format(r.value)), el('span', {}, `Goal: ${goalText(r.check)}`)),
        gauge(r),
        el('p', { class: 'cue' }, `“${advice.cue}”`),
        el('p', {}, advice.why),
        r.disagree && el('p', { class: 'small' }, 'Your camera angles disagree on this one, so check the frame yourself.'),
        el('p', { class: 'small' }, text(`Seen from ${FROM[r.view]}. Based on `), ...sourceLinks(r.check), text('.')),
        el('button', { type: 'button', class: 'see', onclick: () => { showCheck(r); $('clips').scrollIntoView({ block: 'center' }); } }, 'Show it on the video')));
  }));
}

function renderDrills() {
  const { drills } = state.plan;
  $('drills').replaceChildren(...(drills.length ? drills.map((d) => {
    const [sets, reps] = d.dose.match(/\d+/g);
    return el('article', { class: 'drill' },
      el('p', { class: 'dose', 'aria-label': d.dose }, sets, el('i', {}, '×'), reps),
      el('div', {}, el('h3', {}, d.name),
        el('p', { class: 'where' }, `${d.where}. Helps with ${d.for.name.toLowerCase()}.`),
        el('ol', {}, ...d.steps.map((s) => el('li', {}, s))),
        el('p', { class: 'small' }, text(d.own ? 'Our own drill, following advice in ' : 'Adapted from '), link(SOURCES[d.source]), text('. Sets and reps are our suggestion.'))));
  }) : [el('p', {}, 'No fixes this time, so no drills. Keep your usual hitting reps.')]));
}

const WORDS = { good: 'On target', close: 'Close', work: 'Needs work', unseen: 'Not seen' };

function renderChecks() {
  const { results, onTarget, seen } = state.plan;
  $('tally').textContent = seen ? `${onTarget} of the ${seen} checks these angles show clearly are on target.` : 'These angles show none of the checks clearly.';
  $('pips').replaceChildren(...results.map((r) => el('i', { class: r.turned ? 'unseen' : r.status })));
  $('checks').replaceChildren(...PHASES.map(([phase, title]) => el('div', { class: 'phase' }, el('h3', {}, title), el('div', {},
    ...results.filter((r) => r.check.phase === phase).map((r) => {
      const c = r.check;
      const unseen = r.status === 'unseen';
      const look = r.turned ? 'rough' : r.status;
      return el('details', { class: 'check' },
        el('summary', {},
          el('span', { class: 'name' }, c.name),
          unseen ? el('span', { class: 'gauge none', 'aria-hidden': 'true' }) : gauge(r),
          el('span', { class: 'value' }, unseen ? (r.need ? `Film from ${FROM[r.need]}` : '') : c.format(r.value)),
          el('span', { class: `status ${look}` }, r.turned ? 'Rough' : WORDS[r.status])),
        el('div', { class: 'more' },
          el('p', {}, `${c.measures} Goal: ${goalText(c)}.`),
          r.turned && el('p', {}, 'The hitter was turned toward or away from the camera here, so this is not counted.'),
          unseen && el('p', {}, r.need ? `These angles cannot show it. Film from ${FROM[r.need]}.` : 'The camera angle is right, but this was not seen clearly in the clip.'),
          el('p', { class: 'small' }, text(`${c.reference} `),
            c.basis === 'judgement' && text('The exact range is our judgement, not a published cutoff. '),
            surface() === 'beach' && c.beach ? text(`${c.beach} `) : null,
            ...sourceLinks(c),
            ...(surface() === 'beach' && c.beachSource ? [text(', '), link(SOURCES[c.beachSource])] : []), text('.')),
          !unseen && el('button', { type: 'button', onclick: () => { showCheck(r); $('clips').scrollIntoView({ block: 'center' }); } }, 'Show it on the video')));
    })))));
}

/* ---------- history ---------- */

const readHistory = () => {
  try { const h = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(h) ? h : []; } catch { return []; }
};
function writeHistory(list) {
  try { localStorage.setItem(STORE, JSON.stringify(list)); return true; } catch { return false; }
}
function renderHistory() {
  const list = readHistory();
  $('history').replaceChildren(list.length
    ? el('ul', {}, ...list.map((h) => el('li', {}, el('b', { class: 'tally' }, `${h.onTarget}/${h.seen}`),
      el('strong', {}, new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })),
      el('span', {}, `${h.sample ? 'Example swing. ' : ''}${h.surface === 'beach' ? 'Beach' : 'Indoor'}. ${h.focus.length ? `Working on: ${h.focus.join(', ').toLowerCase()}.` : 'No fixes.'}`),
      el('button', { type: 'button', onclick: () => { writeHistory(readHistory().filter((x) => x.at !== h.at)); renderHistory(); } }, 'Delete'))))
    : el('p', {}, 'Nothing saved yet. Results stay in this browser only, so your phone and computer keep separate lists.'));
}

/* ---------- clips in and out ---------- */

function removeClip(clip) {
  pause();
  releaseFrames(clip.images);
  state.clips = state.clips.filter((c) => c !== clip);
  if (state.clips.length) refresh(); else loadSample();
}

async function addFiles(files) {
  pause();
  const list = [...files];
  let skipped = 0;
  for (const [i, file] of list.entries()) {
    if (!state.sample && state.clips.length >= MAX_CLIPS) { skipped = list.length - i; break; }
    const clip = await editClip(file, list.length > 1 ? `video ${i + 1} of ${list.length}` : '');
    if (!clip) continue;
    if (state.sample) {
      loading?.abort();
      state.clips.forEach((c) => releaseFrames(c.images)); state.clips = []; state.sample = false;
      setSurface(ownSurface);
    }
    clip.id = crypto.randomUUID?.() ?? String(Date.now() + i);
    clip.choice.hand = state.clips[0]?.result.hand;
    state.clips.push(clip);
    state.time = 0;
    refresh();
    $('credit').textContent = ''; $('examples').hidden = true;
    $('note').textContent = clip.tracked < 0.6
      ? 'The hitter was lost for part of that clip, so some checks may be missing. A steadier, closer video helps.'
      : 'Your videos stay on this device. Check that the skeleton follows you before trusting the numbers.';
  }
  if (skipped) $('note').textContent = `Up to ${MAX_CLIPS} angles fit at once, so ${skipped} ${skipped === 1 ? 'video was' : 'videos were'} left out.`;
}

const unpack = (sample) => ({
  ...sample, images: null, choice: { ...sample.choice },
  raw: sample.raw.map((f) => f && Array.from({ length: 33 }, (_, i) => ({ x: f[i * 3], y: f[i * 3 + 1], v: f[i * 3 + 2] / 100 }))),
  path: sample.path.map(([x, y]) => ({ x, y })),
});

let samples = null, loading = null;
async function loadSample(id) {
  pause();
  state.sample = true;
  samples ??= await readJson('sample/sample.json');
  if (!state.sample) return;
  // Switching examples stops the pictures still loading for the last one.
  loading?.abort();
  loading = new AbortController();
  const { signal } = loading;
  const sample = samples.find((s) => s.id === id) ?? samples[0];
  state.clips.forEach((c) => releaseFrames(c.images));
  $('examples').hidden = false;
  if (!$('examples').childElementCount) {
    $('examples').append(...samples.map((s) => el('button', { type: 'button', 'data-example': s.id, onclick: () => loadSample(s.id) },
      el('img', { src: s.thumb, alt: '', width: 48, height: 60 }), s.label)));
  }
  for (const b of $('examples').children) b.setAttribute('aria-pressed', b.dataset.example === sample.id);
  state.clips = sample.clips.map(unpack);
  state.time = 0;
  setSurface(sample.surface ?? 'indoor');
  $('note').textContent = `${sample.note} Loading the pictures…`;
  $('credit').replaceChildren(text('Example videos: '), ...sample.clips.flatMap((c, i) =>
    [text(i ? ', ' : ''), el('a', { href: c.page, target: '_blank', rel: 'noopener' }, `“${c.title}” by ${c.author}`)]),
  text(', used under the '), el('a', { href: 'https://www.pexels.com/license/', target: '_blank', rel: 'noopener' }, 'Pexels License'), text('. The players do not endorse this page.'));
  refresh();
  // The numbers come ready-made; the pictures are read from the videos meanwhile.
  const loaded = await Promise.all(state.clips.map(async (clip) => {
    for (let tries = 0; tries < 2 && !signal.aborted; tries++) {
      try {
        const video = await openVideo(clipUrl(clip.file));
        const { images } = await extractFrames(video, { ...clip.read, signal });
        if (!state.clips.includes(clip)) { releaseFrames(images); return false; }
        clip.images = images;
        return true;
      } catch (error) { if (!signal.aborted) console.warn('Example pictures:', error); }
    }
    return false; // the skeleton still plays without the picture
  }));
  if (signal.aborted) return;
  $('note').textContent = loaded.every(Boolean) ? sample.note
    : `${sample.note} Some pictures did not load, so only the tracked body shows. Choose the example again to retry.`;
  paint();
}

/* ---------- wiring ---------- */

$('files').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  await addFiles(files);
});

// On a computer, videos can be dropped anywhere on the page.
const dragging = (e) => e.dataTransfer?.types.includes('Files') && !$('editor').open;
addEventListener('dragover', (e) => { if (dragging(e)) { e.preventDefault(); $('drop').hidden = false; } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').hidden = true; });
addEventListener('drop', (e) => {
  $('drop').hidden = true;
  if (!dragging(e)) return;
  e.preventDefault();
  const videos = [...e.dataTransfer.files].filter((f) => f.type.startsWith('video/'));
  if (videos.length) addFiles(videos); else $('note').textContent = 'That is not a video file.';
});
// Space plays, arrows step, unless a control is using those keys.
addEventListener('keydown', (e) => {
  if ($('editor').open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, select, button, summary, a')) return;
  const act = { ' ': () => (state.playing ? pause() : play()), ArrowLeft: () => nudge(-1), ArrowRight: () => nudge(1) }[e.key];
  if (act) { e.preventDefault(); act(); }
});
$('hand').addEventListener('change', (e) => {
  for (const c of state.clips) c.choice.hand = e.target.value;
  if (state.clips.length) refresh();
});
$('follow').addEventListener('change', () => { if (state.clips.length) { renderClips(); paint(); } });
$('play').addEventListener('click', () => (state.playing ? pause() : play()));
$('scrub').addEventListener('input', (e) => { pause(); setTime(Number(e.target.value)); });
const nudge = (n) => { pause(); setTime(state.time + n * Number($('scrub').step)); };
$('back').addEventListener('click', () => nudge(-1));
$('next').addEventListener('click', () => nudge(1));
$('surface').addEventListener('change', () => { ownSurface = surface(); dress(); if (state.clips.length) refresh(); });
$('save').addEventListener('click', () => {
  if (!state.plan) return;
  const entry = {
    at: new Date().toISOString(), surface: surface(), sample: state.sample, onTarget: state.plan.onTarget, seen: state.plan.seen,
    focus: state.plan.focus.map((r) => r.check.name),
    values: Object.fromEntries(state.plan.results.filter((r) => r.status !== 'unseen').map((r) => [r.check.id, r.value])),
  };
  const ok = writeHistory([entry, ...readHistory()].slice(0, 100));
  $('saved').textContent = ok ? 'Saved.' : 'This browser would not store it.';
  renderHistory();
});
$('sources').replaceChildren(...Object.values(SOURCES).map((s) =>
  el('li', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title), text(`, ${s.by}`))));

renderHistory();
loadSample().catch(() => { $('note').textContent = 'The example did not load. You can still add your own videos.'; });
