// Runs the measuring steps for one tracked clip. Cheap, so it is repeated
// whenever the person corrects a moment, a hand or a camera angle.
import { dropOutliers, smooth } from './geometry.js';
import { steady } from './camera.js';
import { findEvents, guessHand, guessView } from './events.js';
import { measure } from './metrics.js';

/**
 * @param track { raw, path, fps, contact } from tracking
 * @param choice { view, hand, moments } set by the person, each optional
 */
export function analyse(track, choice = {}) {
  const pixels = smooth(dropOutliers(track.raw));
  const frames = steady(pixels, track.path);
  const contact = choice.moments?.contact ?? track.contact;
  if (!frames[contact]) throw new Error('The hitter could not be followed at contact.');
  const hand = choice.hand || guessHand(frames[contact]);
  const view = choice.view || guessView(frames, contact);
  const events = { ...findEvents(frames, contact, track.fps, hand), ...choice.moments };
  // A take-off or landing the person set by hand can fall out of order; keep it usable.
  events.takeoff = Math.min(events.takeoff, contact - 1);
  events.plant = Math.min(events.plant, events.takeoff);
  return { pixels, hand, view, events, metrics: measure({ frames, events, hand, fps: track.fps }) };
}
