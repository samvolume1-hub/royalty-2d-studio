import test from 'node:test';
import assert from 'node:assert/strict';
import { clampSceneValue, normalizeSceneObject, scenePerspectiveScale } from '../src/lib/scene-stage.js';

test('scene coordinates are clamped to supported staging ranges', () => {
  assert.equal(clampSceneValue(1500, -1200, 1200), 1200);
  assert.equal(clampSceneValue(-1000, -900, 900), -900);
  assert.equal(clampSceneValue('not-a-number', -10, 10, 4), 4);
});

test('perspective scale responds to real Z depth', () => {
  const background = scenePerspectiveScale(-500);
  const origin = scenePerspectiveScale(0);
  const foreground = scenePerspectiveScale(500);
  assert.ok(background < origin);
  assert.equal(origin, 1);
  assert.ok(foreground > origin);
});

test('scene objects retain X/Y/Z, scale, visibility and image source when normalized', () => {
  const object = normalizeSceneObject({
    id: 'tree-01',
    name: 'Background tree',
    src: 'data:image/png;base64,AA==',
    x: 120,
    y: -45,
    z: -420,
    scale: 0.75,
    visible: false
  }, 2);
  assert.deepEqual(object, {
    id: 'tree-01',
    name: 'Background tree',
    src: 'data:image/png;base64,AA==',
    x: 120,
    y: -45,
    z: -420,
    scale: 0.75,
    visible: false,
    primary: false
  });
});

test('invalid scene values are normalized without losing the object identity', () => {
  const object = normalizeSceneObject({ id: 'hero', x: 9999, y: -9999, z: 9999, scale: 99 }, 0);
  assert.equal(object.id, 'hero');
  assert.equal(object.x, 1200);
  assert.equal(object.y, -900);
  assert.equal(object.z, 650);
  assert.equal(object.scale, 4);
});
