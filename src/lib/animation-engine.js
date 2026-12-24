const EASING = {
  linear: t => t,
  easeIn: t => t * t,
  easeOut: t => 1 - (1 - t) * (1 - t),
  easeInOut: t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  step: t => t < 1 ? 0 : 1
};

const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const clone = value => Array.isArray(value) ? value.map(clone) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k,v]) => [k,clone(v)])) : value;

function interpolateValue(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((value, index) => interpolateValue(value, b[index], t));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const result = {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (key in a && key in b) result[key] = interpolateValue(a[key], b[key], t);
      else result[key] = clone(key in b ? b[key] : a[key]);
    }
    return result;
  }
  return clone(t < 1 ? a : b);
}

export function createAnimationClip({ id, name = 'Untitled clip', duration = 1, loop = false, keyframes = [] } = {}) {
  const safeDuration = clamp(finite(duration) || 1, 0.01, 3600);
  const frames = (Array.isArray(keyframes) ? keyframes : []).slice(0, 10000).map((frame, index) => ({
    time: clamp(finite(frame?.time), 0, safeDuration),
    values: frame?.values && typeof frame.values === 'object' ? clone(frame.values) : {},
    easing: EASING[frame?.easing] ? frame.easing : 'linear',
    order: index
  })).sort((a, b) => a.time - b.time || a.order - b.order).map(({ order, ...frame }) => frame);
  return { id: String(id || 'clip').slice(0, 100), name: String(name).slice(0, 80), duration: safeDuration, loop: Boolean(loop), keyframes: frames };
}

export function sampleAnimationClip(clipInput, timeSeconds) {
  const clip = createAnimationClip(clipInput);
  if (!clip.keyframes.length) return {};
  const time = clip.loop ? ((finite(timeSeconds) % clip.duration) + clip.duration) % clip.duration : clamp(finite(timeSeconds), 0, clip.duration);
  let left = clip.keyframes[0];
  if (time <= left.time) return clone(left.values);
  for (let index = 1; index < clip.keyframes.length; index++) {
    const right = clip.keyframes[index];
    if (time <= right.time) {
      if (right.time === left.time) return clone(right.values);
      const progress = clamp((time - left.time) / (right.time - left.time), 0, 1);
      const eased = EASING[left.easing] || EASING.linear;
      return interpolateValue(left.values, right.values, eased(progress));
    }
    left = right;
  }
  return clone(left.values);
}

export function evaluateAnimationTracks(tracks, timeSeconds) {
  const result = {};
  for (const track of Array.isArray(tracks) ? tracks : []) {
    if (track?.enabled === false || !track?.clip) continue;
    const sampled = sampleAnimationClip(track.clip, finite(timeSeconds) + finite(track.offset));
    const weight = clamp(finite(track.weight ?? 1), 0, 1);
    for (const [channel, value] of Object.entries(sampled)) {
      if (track.blend === 'add' && typeof value === 'number') result[channel] = finite(result[channel]) + value * weight;
      else if (weight === 1 || result[channel] === undefined) result[channel] = clone(value);
      else result[channel] = interpolateValue(result[channel], value, weight);
    }
  }
  return result;
}

export const CHARACTER_POSE_LIBRARY = Object.freeze({
  neutral: Object.freeze({ root:{x:0,y:0,rotation:0}, torso:{rotation:0}, head:{rotation:0}, leftArm:{rotation:0}, rightArm:{rotation:0}, leftLeg:{rotation:0}, rightLeg:{rotation:0} }),
  walk: Object.freeze({ root:{x:0,y:0,rotation:0}, torso:{rotation:0}, head:{rotation:0}, leftArm:{rotation:-28}, rightArm:{rotation:28}, leftLeg:{rotation:28}, rightLeg:{rotation:-28} }),
  run: Object.freeze({ root:{x:0,y:-5,rotation:0}, torso:{rotation:-8}, head:{rotation:4}, leftArm:{rotation:-48}, rightArm:{rotation:48}, leftLeg:{rotation:42}, rightLeg:{rotation:-42} }),
  jump: Object.freeze({ root:{x:0,y:-36,rotation:0}, torso:{rotation:0}, head:{rotation:0}, leftArm:{rotation:-55}, rightArm:{rotation:55}, leftLeg:{rotation:-25}, rightLeg:{rotation:25} }),
  wave: Object.freeze({ root:{x:0,y:0,rotation:0}, torso:{rotation:0}, head:{rotation:4}, leftArm:{rotation:0}, rightArm:{rotation:-105}, leftLeg:{rotation:0}, rightLeg:{rotation:0} })
});

export function createPoseClip(poseName, { id, duration = 0.5 } = {}) {
  const pose = CHARACTER_POSE_LIBRARY[poseName];
  if (!pose) throw new Error('Unknown character pose: ' + poseName);
  return createAnimationClip({ id: id || 'pose-' + poseName, name: poseName, duration, keyframes: [
    { time: 0, values: CHARACTER_POSE_LIBRARY.neutral, easing: 'easeInOut' },
    { time: duration, values: pose, easing: 'easeInOut' }
  ] });
}
