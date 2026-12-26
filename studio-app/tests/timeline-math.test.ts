import test from 'node:test';
import assert from 'node:assert/strict';
import type { AnimationTrack, EasingType } from '../src/types/studio';
import {
  evaluateObjectTransformAtFrame,
  evaluateTrackAtFrame,
  getSegmentBezierControlPoints,
} from '../src/services/rigMath';

function keyframe(
  frame: number,
  value: number | string,
  easing: EasingType = 'linear',
  extra: Partial<Pick<AnimationTrack['keyframes'][number], 'handleIn' | 'handleOut' | 'handlesBroken'>> = {},
): AnimationTrack['keyframes'][number] {
  return { id: `kf-${frame}`, frame, value, easing, ...extra };
}

function track(
  id: string,
  targetKey: string,
  keyframes: AnimationTrack['keyframes'],
  overrides: Partial<AnimationTrack> = {},
): AnimationTrack {
  return {
    id,
    name: id,
    targetType: 'shape',
    targetKey,
    visible: true,
    locked: false,
    color: '#D6B64C',
    keyframes,
    ...overrides,
  };
}

test('track evaluation clamps endpoints, sorts keyframes, and evaluates all preset easing modes', () => {
  assert.equal(evaluateTrackAtFrame([], 5), null);
  assert.equal(evaluateTrackAtFrame([keyframe(0, 0), keyframe(10, 10)], -1), 0);
  assert.equal(evaluateTrackAtFrame([keyframe(0, 0), keyframe(10, 10)], 11), 10);
  assert.equal(evaluateTrackAtFrame([keyframe(10, 10), keyframe(0, 0)], 5), 5);

  const atHalf = (easing: EasingType) => evaluateTrackAtFrame([
    keyframe(0, 0, easing),
    keyframe(10, 10),
  ], 5);

  assert.equal(atHalf('linear'), 5);
  assert.equal(atHalf('easeIn'), 1.25);
  assert.equal(atHalf('easeOut'), 8.75);
  assert.equal(atHalf('easeInOut'), 5);
  assert.equal(atHalf('step'), 0);
});

test('string keyframes remain discrete until the destination frame', () => {
  const keys = [keyframe(1, 'Rest'), keyframe(12, 'Smile')];
  assert.equal(evaluateTrackAtFrame(keys, 11), 'Rest');
  assert.equal(evaluateTrackAtFrame(keys, 12), 'Smile');
});

test('explicit cubic Bezier handles control interpolation and preserve endpoint values', () => {
  const start = keyframe(0, 0, 'bezier', { handleOut: { dt: 0.25, dv: 10 } });
  const end = keyframe(10, 10, 'linear', { handleIn: { dt: -0.25, dv: -10 } });
  assert.deepEqual(getSegmentBezierControlPoints(start, end), {
    t1: 0.25,
    v1: 10,
    t2: 0.75,
    v2: 0,
  });

  assert.equal(evaluateTrackAtFrame([start, end], 0), 0);
  assert.equal(evaluateTrackAtFrame([start, end], 10), 10);
  const curved = evaluateTrackAtFrame([start, end], 2);
  assert.equal(typeof curved, 'number');
  assert.ok((curved as number) > 2, 'the outgoing tangent must visibly change the linear interpolation');
});

test('broken Bézier handles retain independent incoming and outgoing control points', () => {
  const start = keyframe(0, 2, 'bezier', { handleOut: { dt: 0.2, dv: 4 }, handlesBroken: true });
  const end = keyframe(10, 12, 'bezier', { handleIn: { dt: -0.4, dv: -2 }, handlesBroken: true });
  assert.deepEqual(getSegmentBezierControlPoints(start, end), {
    t1: 0.2,
    v1: 6,
    t2: 0.6,
    v2: 10,
  });
});

test('shape preview and baked-frame transform evaluation share visible owner-matched tracks', () => {
  const tracks: AnimationTrack[] = [
    track('x-track', 'shape-a:x', [keyframe(1, 10), keyframe(11, 110)], { ownerId: 'shape-a' }),
    track('y-track', 'shape-a:y', [keyframe(1, 20), keyframe(11, 70)]),
    track('rotation-track', 'shape-a:rotation', [keyframe(1, 0), keyframe(11, 30)]),
    track('hidden-track', 'shape-a:x', [keyframe(1, 900), keyframe(11, 900)], { visible: false }),
    track('other-owner-track', 'shape-b:x', [keyframe(1, 800), keyframe(11, 800)]),
    track('wrong-target-track', 'shape-a:x', [keyframe(1, 700), keyframe(11, 700)], { targetType: 'bone' }),
  ];

  const result = evaluateObjectTransformAtFrame(tracks, 'shape-a', 5, 10, 0, 6);
  assert.deepEqual(result, {
    x: 60,
    y: 45,
    rotation: 15,
    dx: 55,
    dy: 35,
    dRot: 15,
    animated: true,
  });
});
