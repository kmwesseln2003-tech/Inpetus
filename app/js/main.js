import { $, el, link } from './dom.js';
import { analyse } from './analyse.js';
import { coach } from './coach.js';
import { bonesFor, cropAround, drawFrame } from './draw.js';
import { editClip } from './editor.js';
import { EVENTS } from './events.js';
import { PHASES, SOURCES } from './rubric.js';
import { extractFrames, openVideo, releaseFrames } from './video.js';

const VIEWS = { side: 'Side', behind: 'Behind', front: 'Front', diagonal: 'Diagonal' };
const FROM = { side: 'the side', behind: 'behind', front: 'the front', diagonal: 'a diagonal' };
const STORE = 'inpetus.history.v1';
const MAX_CLIPS = 3;

const state = { clips: [], sample: true, plan: null, time: 0, playing: false, adjust: null };
const surface = () => document.querySelector('input[name=surface]:checked').value;
const frameAt = (clip, time) =>
  Math.max(0, Math.min(clip.raw.length - 1, clip.result.events.contact + Math.round(time * clip.fps)));
const timeOf = (clip, frame) => (frame - clip.result.events.contact) / clip.fps;

/* ---------- playback ---------- */

function paint() {
  for (const clip of state.clips) {
    const i = frameAt(clip, state.time);
    drawFrame(clip.canvas, {
      image: clip.images?.[i], pose: clip.result.pixels[i], hand: clip.result.hand,
      crop: { x: 0, y: 0, w: clip.width, h: clip.height },
    });
  }
  $('scrub').value = state.time;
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
function pause() { state.playing = false; $('play').textContent = 'Play'; }
function play() {
  state.playing = true; $('play').textContent = 'Pause';
  if (state.time >= Number($('scrub').max) - 0.01) state.time = Number($('scrub').min);
  let last = performance.now();
  const tick = (now) => {
    if (!state.playing) return;
    const next = state.time + ((now - last) / 1000) * Number($('speed').value);
    last = now;
    if (next >= Number($('scrub').max)) { setTime(next); pause(); return; }
    setTime(next);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- rendering ---------- */

const text = (value) => document.createTextNode(value);

function refresh() {
  for (const clip of state.clips) clip.result = analyse(clip, clip.choice);
  state.plan = coach(state.clips.map((c) => ({ id: c.id, view: c.result.view, metrics: c.result.metrics })), surface());
  renderClips(); renderMoments(); renderFocus(); renderDrills(); renderChecks();
  const ends = state.clips.map((c) => [timeOf(c, 0), timeOf(c, c.raw.length - 1)]);
  $('scrub').min = Math.min(...ends.map((e) => e[0]));
  $('scrub').max = Math.max(...ends.map((e) => e[1]));
  $('scrub').step = 1 / Math.max(...state.clips.map((c) => c.fps));
  setTime(state.time);
}

function renderClips() {
  $('hand').value = state.clips[0].result.hand;
  const wide = state.clips.some((c) => c.width > c.height);
  $('clips').className = `clips${wide && state.clips.length > 1 ? ' stack' : ''}`;
  $('clips').replaceChildren(...state.clips.map((clip) => {
    clip.canvas ??= el('canvas', { role: 'img', 'aria-label': `${clip.name} with the tracked body drawn over it` });
    const scale = Math.min(1, 900 / Math.max(clip.width, clip.height));
    if (!clip.canvas.dataset.sized) {
      clip.canvas.width = clip.width * scale; clip.canvas.height = clip.height * scale; clip.canvas.dataset.sized = 1;
    }
    const pick = (label, id, options, value, set) => el('label', { class: 'pick' }, text(label),
      el('select', { id, onchange: (e) => { set(e.target.value); refresh(); } },
        ...Object.entries(options).map(([v, name]) => el('option', { value: v, selected: v === value }, name))));
    return el('div', { class: 'clip', style: `--ratio:${clip.width / clip.height}` },
      el('header', {},
        pick('From', `view-${clip.id}`, VIEWS, clip.result.view, (v) => { clip.choice.view = v; }),
        !state.sample && el('button', { type: 'button', onclick: () => removeClip(clip) }, 'Remove')),
      clip.canvas);
  }));
}

function renderMoments() {
  const lead = state.clips[0];
  const buttons = EVENTS.map(([id, name]) => {
    const at = lead.result.events[id];
    return el('button', {
      type: 'button', 'data-event': id, disabled: at === null, title: at === null ? 'Not in this clip' : null,
      onclick: () => { pause(); setTime(timeOf(lead, at)); },
    }, name);
  });
  const which = el('select', { id: 'adjust-event', 'aria-label': 'Moment to correct' },
    ...EVENTS.map(([id, name]) => el('option', { value: id }, name)));
  const clipPick = state.clips.length > 1 && el('select', { id: 'adjust-clip', 'aria-label': 'Angle to correct' },
    ...state.clips.map((c, i) => el('option', { value: i }, `Angle ${i + 1}, ${VIEWS[c.result.view].toLowerCase()}`)));
  $('moments').replaceChildren(...buttons, el('details', { class: 'adjust', open: state.adjust },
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

function still(result) {
  const clip = state.clips.find((c) => c.id === result.clip);
  const pose = clip.result.pixels[result.at];
  const canvas = el('canvas', { width: 420, height: 560, role: 'img', 'aria-label': `${result.check.name}, your frame` });
  if (pose) {
    drawFrame(canvas, {
      image: clip.images?.[result.at], pose, hand: clip.result.hand,
      crop: cropAround(pose, clip.width, clip.height), highlight: bonesFor(result.check.id, clip.result.hand),
    });
  }
  return canvas;
}

const goalText = ({ good: [low, high], scale, format }) => {
  if (low <= scale[0]) return `at most ${format(high)}`;
  if (high >= scale[1]) return `at least ${format(low)}`;
  return `${format(low)} to ${format(high)}`;
};
const sourceLinks = (check) => check.sources.flatMap((id, i) => [i ? text(', ') : text(''), link(SOURCES[id])]);

function renderFocus() {
  const { focus, seen } = state.plan;
  if (!focus.length) {
    $('focus').replaceChildren(el('p', {}, seen
      ? 'Nothing stood out in what these angles show. Check the list below for anything not seen, and film the angle it asks for.'
      : 'These angles did not show enough to judge. Film your whole body from the side, with the phone held still.'));
    return;
  }
  $('focus').replaceChildren(...focus.map((r) => {
    const advice = r.check[r.side];
    return el('article', { class: 'card' }, still(r), el('div', {},
      el('h3', {}, advice.issue),
      el('p', { class: 'cue' }, `“${advice.cue}”`),
      el('p', {}, advice.why),
      el('p', {}, el('strong', {}, `You: ${r.check.format(r.value)}. `), text(`Goal: ${goalText(r.check)}.`)),
      r.disagree && el('p', { class: 'small' }, 'Your camera angles disagree on this one, so check the frame yourself.'),
      el('p', { class: 'small' }, text(`Seen from ${FROM[r.view]}. Based on `), ...sourceLinks(r.check), text('.'))));
  }));
}

function renderDrills() {
  const { drills } = state.plan;
  $('drills').replaceChildren(...(drills.length ? drills.map((d) => el('article', { class: 'drill' },
    el('h3', {}, d.name),
    el('p', { class: 'dose' }, `${d.dose} · ${d.where}`),
    el('ol', {}, ...d.steps.map((s) => el('li', {}, s))),
    el('p', { class: 'small' }, text(`Helps with: ${d.for.name.toLowerCase()}. ${d.own ? 'Our own drill, following advice in ' : 'Adapted from '}`),
      link(SOURCES[d.source]), text('. Sets and reps are our suggestion.'))))
    : [el('p', {}, 'No fixes this time, so no drills. Keep your usual hitting reps.')]));
}

function renderChecks() {
  const { results, onTarget, seen } = state.plan;
  $('tally').textContent = `${onTarget} of the ${seen} checks these angles could show are on target.`;
  const words = { good: 'On target', close: 'Close', work: 'Needs work' };
  $('checks').replaceChildren(...PHASES.flatMap(([phase, title]) => [
    el('h3', { class: 'phase' }, title),
    ...results.filter((r) => r.check.phase === phase).map((r) => {
      const c = r.check;
      const [lo, hi] = c.scale;
      const pos = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
      const right = r.status === 'unseen'
        ? el('p', {}, r.need ? `Not visible from these angles. Film from ${FROM[r.need]}.` : 'Not seen clearly in this clip.')
        : el('div', {},
          el('span', { class: 'value' }, `${c.format(r.value)} `),
          el('span', { class: `value ${r.status}` }, words[r.status]),
          el('div', { class: 'meter', 'aria-hidden': 'true' },
            el('i', { style: `left:${pos(c.good[0])}%;width:${pos(c.good[1]) - pos(c.good[0])}%` }),
            el('b', { style: `left:${pos(r.value)}%` })),
          el('button', { type: 'button', onclick: () => {
            pause(); setTime(timeOf(state.clips.find((k) => k.id === r.clip), r.at));
            $('clips').scrollIntoView({ block: 'start' });
          } }, 'Show the frame'));
      return el('div', { class: 'check' },
        el('div', {}, el('h4', {}, c.name), el('p', {}, c.measures),
          el('details', {}, el('summary', {}, 'Where the goal comes from'),
            el('p', { class: 'small' }, text(`Goal: ${goalText(c)}. ${c.reference} `),
              c.basis === 'judgement' && text('The exact range is our judgement, not a published cutoff. '),
              surface() === 'beach' && c.beach ? text(`${c.beach} `) : null,
              ...sourceLinks(c),
              ...(surface() === 'beach' && c.beachSource ? [text(', '), link(SOURCES[c.beachSource])] : []), text('.')))),
        right);
    }),
  ]));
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
    ? el('ul', {}, ...list.map((h) => el('li', {},
      el('strong', {}, new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })),
      el('span', {}, `${h.surface === 'beach' ? 'Beach' : 'Indoor'}, ${h.onTarget} of ${h.seen} on target. ${h.focus.length ? `Working on: ${h.focus.join(', ').toLowerCase()}.` : 'No fixes.'}`),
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
    if (state.sample) { state.clips.forEach((c) => releaseFrames(c.images)); state.clips = []; state.sample = false; }
    clip.id = crypto.randomUUID?.() ?? String(Date.now() + i);
    clip.choice.hand = state.clips[0]?.result.hand;
    state.clips.push(clip);
    state.time = 0;
    refresh();
    $('credit').textContent = ''; $('example-pick').hidden = true;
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

let samples = null;
async function loadSample(id) {
  pause();
  state.sample = true;
  if (!samples) {
    const res = await fetch('sample/sample.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    samples = await res.json();
  }
  if (!state.sample) return;
  const sample = samples.find((s) => s.id === id) ?? samples[0];
  state.clips.forEach((c) => releaseFrames(c.images));
  $('example').replaceChildren(...samples.map((s) => el('option', { value: s.id, selected: s === sample }, s.label)));
  $('example-pick').hidden = false;
  state.clips = sample.clips.map(unpack);
  state.time = 0;
  $(sample.surface === 'beach' ? 'surface-beach' : 'surface-indoor').checked = true;
  $('note').textContent = `${sample.note} Loading the pictures…`;
  $('credit').replaceChildren(text('Example videos: '), ...sample.clips.flatMap((c, i) =>
    [text(i ? ', ' : ''), el('a', { href: c.page, target: '_blank', rel: 'noopener' }, `“${c.title}” by ${c.author}`)]),
  text(', used under the '), el('a', { href: 'https://www.pexels.com/license/', target: '_blank', rel: 'noopener' }, 'Pexels License'), text('. The players do not endorse this page.'));
  refresh();
  // The numbers come ready-made; the pictures are read from the videos meanwhile.
  await Promise.all(state.clips.map(async (clip) => {
    const type = document.createElement('video').canPlayType('video/webm; codecs="vp9"') ? 'webm' : 'mp4';
    try {
      const video = await openVideo(`sample/${clip.file}.${type}`);
      const { images } = await extractFrames(video, clip.read);
      if (state.clips.includes(clip)) clip.images = images; else releaseFrames(images);
    } catch { /* the skeleton still plays without the picture */ }
  }));
  if (state.sample && state.clips[0]?.id === sample.clips[0].id) $('note').textContent = sample.note;
  renderFocus(); paint();
}

/* ---------- wiring ---------- */

$('files').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  await addFiles(files);
});
$('example').addEventListener('change', (e) => loadSample(e.target.value));
$('hand').addEventListener('change', (e) => {
  for (const c of state.clips) c.choice.hand = e.target.value;
  if (state.clips.length) refresh();
});
$('play').addEventListener('click', () => (state.playing ? pause() : play()));
$('scrub').addEventListener('input', (e) => { pause(); setTime(Number(e.target.value)); });
const nudge = (n) => { pause(); setTime(state.time + n * Number($('scrub').step)); };
$('back').addEventListener('click', () => nudge(-1));
$('next').addEventListener('click', () => nudge(1));
$('surface').addEventListener('change', () => { if (state.clips.length) refresh(); });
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
