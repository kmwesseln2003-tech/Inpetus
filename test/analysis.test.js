import test from 'node:test';
import assert from 'node:assert/strict';
import { angle, dropOutliers, side, smooth } from '../app/js/geometry.js';
import { facing, findEvents, guessHand, guessView } from '../app/js/events.js';
import { measure } from '../app/js/metrics.js';
import { coach, scoreCheck } from '../app/js/coach.js';
import { CHECKS, DRILLS, SOURCES } from '../app/js/rubric.js';
import { slowerThanLife } from '../app/js/speed.js';
import { figure } from './figure.js';

function analyse(options) {
  const { frames, contact, fps } = figure(options);
  const hand = guessHand(frames[contact]);
  const events = findEvents(frames, contact, fps, hand);
  return { frames, events, hand, fps, metrics: measure({ frames, events, hand, fps }) };
}
const near = (actual, expected, tol, label) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${label}: got ${actual}, expected ${expected} ± ${tol}`);

test('angle is 180 for a straight limb and 90 for a right angle', () => {
  near(angle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }), 180, 0.01, 'straight');
  near(angle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }), 90, 0.01, 'right');
});

for (const fps of [30, 60, 120]) {
  test(`finds the moments of the swing at ${fps} fps`, () => {
    const { events } = analyse({ fps });
    near(events.plant / fps, 0.6, 0.05, 'plant');
    near(events.takeoff / fps, 0.83, 0.05, 'takeoff');
    near(events.load / fps, 0.97, 0.05, 'load');
    near(events.landing / fps, 1.4, 0.05, 'landing');
  });
}

for (const dir of [1, -1]) {
  for (const hand of ['right', 'left']) {
    test(`measures known angles, ${hand}-handed, facing ${dir > 0 ? 'right' : 'left'}`, () => {
      const r = analyse({ dir, hand });
      assert.equal(r.hand, hand);
      assert.equal(facing(r.frames, r.events.takeoff), dir);
      assert.equal(guessView(r.frames, r.events.contact), 'side');
      near(r.metrics.kneeBend.value, 95, 3, 'knee');
      near(r.metrics.trunkLean.value, 35, 2, 'lean');
      near(r.metrics.backswing.value, 90, 4, 'backswing');
      near(r.metrics.armLoad.value, 80, 5, 'load');
      near(r.metrics.contactElbow.value, 150, 2, 'elbow');
      near(r.metrics.contactShoulder.value, 130, 2, 'shoulder');
      near(r.metrics.landingKnee.value, 110, 5, 'landing knee');
      near(r.metrics.jumpTiming.value, 0, 3, 'timing');
      assert.ok(r.metrics.contactFront.value > 0);
    });
  }
}

test('a sound swing gives no fixes', () => {
  const { metrics } = analyse({});
  const plan = coach([{ id: 'a', view: 'side', metrics }], 'indoor');
  assert.deepEqual(plan.focus.map((r) => r.check.id), []);
});

for (const [name, options, expected] of [
  ['straight legs', { kneeMin: 150 }, 'kneeBend'],
  ['short backswing', { back: 20 }, 'backswing'],
  ['bent elbow at contact', { contactElbow: 105 }, 'contactElbow'],
  ['low off arm', { offArmHigh: false }, 'offArm'],
  ['stiff landing', { landKnee: 160 }, 'landingKnee'],
  ['one-foot landing', { landGap: 0.18 }, 'landingFeet'],
  ['short follow-through', { followDown: false }, 'followThrough'],
]) {
  test(`${name} is picked as a fix, with drills`, () => {
    const { metrics } = analyse(options);
    const plan = coach([{ id: 'a', view: 'side', metrics }], 'indoor');
    assert.ok(plan.focus.some((r) => r.check.id === expected), `got ${plan.focus.map((r) => r.check.id)}`);
    assert.ok(plan.drills.length >= 2);
    assert.equal(new Set(plan.drills.map((d) => d.id)).size, plan.drills.length);
  });
}

test('an arm hidden behind the head is not scored as too straight', () => {
  const { frames, contact, fps } = figure({ fps: 60 });
  const events = findEvents(frames, contact, fps, 'right');
  assert.ok(measure({ frames, events, hand: 'right', fps }).armLoad);
  for (let i = events.takeoff; i < contact - 3; i++) side(frames[i], 'right', 'Wrist').v = 0.2;
  assert.equal(measure({ frames, events, hand: 'right', fps }).armLoad, null);
});

test('the backswing survives left and right being swapped partway', () => {
  const { frames, contact, fps } = figure({ fps: 60 });
  const events = findEvents(frames, contact, fps, 'right');
  const run = () => measure({ frames, events, hand: 'right', fps }).backswing;
  const { value, at } = run();
  for (const [i, f] of frames.entries()) side(f, i < at + 3 ? 'left' : 'right', 'Elbow').v = 0.1;
  near(run().value, value, 4, 'backswing');
});

test('a clip that starts after the arms peak gives no backswing', () => {
  const { frames, contact, fps } = figure({ fps: 60 });
  const events = findEvents(frames, contact, fps, 'right');
  const cut = measure({ frames, events, hand: 'right', fps }).backswing.at + 2;
  const late = Object.fromEntries(Object.entries(events).map(([k, v]) => [k, typeof v === 'number' ? v - cut : v]));
  assert.equal(measure({ frames: frames.slice(cut), events: late, hand: 'right', fps }).backswing, null);
});

test('an arm the body hides after contact is not a short follow-through', () => {
  const { frames, contact, fps } = figure({ fps: 60 });
  const events = findEvents(frames, contact, fps, 'right');
  const run = () => measure({ frames, events, hand: 'right', fps }).followThrough;
  assert.ok(run());
  for (const f of frames.slice(contact + 4)) side(f, 'right', 'Wrist').v = 0.2;
  assert.equal(run(), null);
});

test('a side-on check taken while facing the camera is never a fix', () => {
  const lean = (turned) => coach([{ id: 'a', view: 'side', metrics: { trunkLean: { value: -5, vis: 1, at: 3, turned } } }], 'indoor');
  assert.equal(lean(false).focus.length, 1);
  assert.equal(lean(true).focus.length, 0);
  assert.equal(lean(true).results.find((r) => r.check.id === 'trunkLean').turned, true);
});

test('the better camera angle wins, and a conflict lowers trust', () => {
  const clip = (id, view, value) => ({ id, view, metrics: { contactShoulder: { value, vis: 0.9, at: 1 } } });
  const plan = coach([clip('s', 'diagonal', 90), clip('b', 'behind', 131)], 'indoor');
  const r = plan.results.find((x) => x.check.id === 'contactShoulder');
  assert.equal(r.clip, 'b');
  assert.equal(r.status, 'good');
  assert.equal(r.disagree, true);
});

test('a check no angle can show says which angle to film', () => {
  const plan = coach([{ id: 'b', view: 'behind', metrics: { kneeBend: { value: 95, vis: 0.9, at: 1 } } }], 'indoor');
  const r = plan.results.find((x) => x.check.id === 'kneeBend');
  assert.equal(r.status, 'unseen');
  assert.equal(r.need, 'side');
});

test('beach is more forgiving on knee bend', () => {
  const check = CHECKS.find((c) => c.id === 'kneeBend');
  assert.ok(scoreCheck(check, 130, 'beach').score > scoreCheck(check, 130, 'indoor').score);
});

test('smoothing bridges short gaps but marks them as uncertain', () => {
  const { frames } = figure();
  const holed = frames.slice(); holed[20] = null;
  assert.ok(smooth(holed)[20][11].v <= 0.2);
});

test('a frame where the tracked body collapses is dropped', () => {
  const { frames } = figure();
  const broken = frames.slice();
  broken[60] = frames[60].map((p) => ({ x: p.x * 0.4, y: p.y * 0.4, v: p.v }));
  const kept = dropOutliers(broken);
  assert.equal(kept[60], null);
  assert.equal(kept.filter((f) => !f).length, 1);
});

test('every check and drill points at a real source', () => {
  for (const c of CHECKS) {
    assert.ok(c.low || c.high, c.id);
    for (const s of c.sources) assert.ok(SOURCES[s], `${c.id}: ${s}`);
    for (const d of c.drills) assert.ok(DRILLS[d], `${c.id}: ${d}`);
  }
  for (const [id, d] of Object.entries(DRILLS)) assert.ok(SOURCES[d.source], id);
});

test('slow motion left unmarked is noticed from how the body falls', () => {
  const { frames, contact } = figure({ fps: 120 });
  assert.equal(slowerThanLife(frames, contact, 120), 1);
  assert.ok(slowerThanLife(frames, contact, 30) >= 2);
});
