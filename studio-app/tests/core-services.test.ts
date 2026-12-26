import test from 'node:test';
import assert from 'node:assert/strict';
import type { AnimationTrack, AssetRecord, StudioProject, VectorPoint, VectorShape } from '../src/types/studio';
import {
  buildPathFromPoints,
  insertPointOnSegment,
  makeRectPoints,
  parsePathDataToPoints,
  togglePointSmooth,
} from '../src/services/vectorNodes';
import { applyEasing, applySkinWeightToRotation, computeCustomBoneSegments, normalizeSkinWeights, resolveParentFollowOffset, smoothSkinWeights, solveTwoBoneIK, type TransformableRef } from '../src/services/rigMath';
import { createDefaultProject } from '../src/data/presets';
import { evaluateCharacterAtFrame, evaluateSceneCharactersAtFrame, serializeProjectForExport } from '../src/services/exporter';
import { evaluateBehaviorTransform, inferBehaviorForAsset } from '../src/services/libraryBehaviors';
import { buildGroundedSceneProp, detectAssetCategory, convertAssetToSmartComponent, getGroundedPropCenterY } from '../src/services/smartComponent';
import { collectRetainedMediaReferences, deleteObjectsAndAnimationsFromProject } from '../src/services/projectMutations';
import { cloneSceneCharacter, deleteSceneCharacterFromProject, updateSceneCharacterById } from '../src/services/sceneCharacters';
import { getProjectSyncDecision, serializeProjectForStorage, validateProjectImport, withProjectCloudSaveLock, preserveCloudMediaReferences } from '../src/services/storage';

function asset(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1', name: 'Oak tree', category: 'props', subcategory: 'nature',
    kind: 'imported_svg', source: 'test', license: 'CC0', tags: ['tree'],
    favorite: false, collections: [], dimensions: { width: 120, height: 180 },
    rigReady: false, views: ['front'], fileFormat: 'SVG', createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function shape(id: string, layerId = 'layer-a', links: Partial<VectorShape> = {}): VectorShape {
  return {
    id, type: 'path', name: id, layerId, x: 0, y: 0, width: 20, height: 20,
    rotation: 0, fill: 'none', stroke: '#000', strokeWidth: 1, opacity: 1,
    visible: true, locked: false, ...links,
  };
}

function track(id: string, targetKey: string, ownerId?: string, targetType: AnimationTrack['targetType'] = 'shape') {
  return {
    id, name: id, targetType, targetKey, ownerId,
    visible: true, locked: false, color: '#fff',
    keyframes: [
      { id: id + '-0', frame: 0, easing: 'linear' as const, value: 0 },
      { id: id + '-1', frame: 10, easing: 'linear' as const, value: 10 },
    ],
  };
}

function projectFixture(): StudioProject {
  return {
    id: 'project-1', schemaVersion: 1, name: 'Fixture',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    settings: {} as StudioProject['settings'],
    character: {} as StudioProject['character'],
    layers: [
      { id: 'layer-a', name: 'A', visible: true, locked: false, opacity: 1, blendMode: 'normal', order: 0, kind: 'vector' },
      { id: 'layer-b', name: 'B', visible: true, locked: false, opacity: 1, blendMode: 'normal', order: 1, kind: 'vector' },
    ],
    shapes: [
      shape('shape-a'),
      shape('shape-child', 'layer-b', { parentId: 'shape-a', followGoalId: 'shape-a' }),
      shape('shape-other', 'layer-b'),
    ],
    tracks: [track('track-a', 'shape-a:position', 'shape-a'), track('track-child', 'shape-child:rotation'), track('track-other', 'shape-other:position')],
    scene: { props: [] } as unknown as StudioProject['scene'],
    audio: { fileName: null, samplePeaks: [], durationSec: 0 } as unknown as StudioProject['audio'],
    mediaItems: [],
  };
}

test('vector geometry creates, inserts, smooths and parses editable points', () => {
  const points = makeRectPoints(10, 20, 40, 30);
  assert.equal(points.length, 4);
  assert.ok(buildPathFromPoints(points, true).startsWith('M 10.0 20.0'));
  const inserted = insertPointOnSegment(points, 0, true);
  assert.equal(inserted.length, 5);
  const smooth = togglePointSmooth(inserted, 1, true);
  assert.ok(smooth[1].cx1 !== undefined && smooth[1].cx2 !== undefined);
  const parsed = parsePathDataToPoints(buildPathFromPoints(smooth, true));
  assert.ok(parsed.points.length >= 4);
  assert.equal(parsed.closed, true);
});

test('rig math solves reachable two-bone targets and clamps easing deterministically', () => {
  const solved = solveTwoBoneIK(0, 0, 20, 20, 30, 30, 1);
  assert.ok(Number.isFinite(solved.upperDeg));
  assert.ok(Number.isFinite(solved.lowerDeg));
  assert.equal(applyEasing(0.5, 'easeIn'), 0.125);
  assert.equal(applyEasing(2, 'linear'), 1);
  assert.deepEqual(normalizeSkinWeights({ root: 2, arm: -1, forearm: 0.4 }), { root: 1, arm: 0, forearm: 0.4 });
});

test('baked character frame evaluation applies enabled Smart Bone drivers', () => {
  const project = createDefaultProject();
  project.tracks = [];
  project.audio.markers = [];
  project.character.pose.headRot = 22.5;
  project.character.smartBoneDrivers = [
    {
      id: 'driver-enabled',
      name: 'Head turn to smile',
      sourceBoneKey: 'headRot',
      triggerMinDeg: 0,
      triggerMaxDeg: 45,
      targetMorphKey: 'smile',
      targetValue: 0.8,
      enabled: true,
    },
    {
      id: 'driver-disabled',
      name: 'Head turn to brow',
      sourceBoneKey: 'headRot',
      triggerMinDeg: 0,
      triggerMaxDeg: 45,
      targetMorphKey: 'browRaise',
      targetValue: 0.9,
      enabled: false,
    },
  ];

  const frame = evaluateCharacterAtFrame(project, 1);
  assert.equal(frame.morphs.smile, 0.4);
  assert.equal(frame.morphs.browRaise, project.character.morphs.browRaise);
});


test('scene characters evaluate only their own character-scoped bone and morph tracks', () => {
  const project = createDefaultProject();
  project.audio.markers = [];
  const primaryId = project.character.id;
  const extra = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extra.id = 'character-extra-a';
  extra.name = 'Extra A';
  extra.pose.torsoRot = 3;
  extra.morphs.smile = -0.2;
  project.scene.extraCharacters = [extra];

  const scopedTrack = (id: string, characterId: string, targetType: 'bone' | 'morph', targetKey: string, value: number): AnimationTrack => ({
    id,
    name: id,
    targetType,
    targetKey,
    characterId,
    visible: true,
    locked: false,
    color: '#D6B64C',
    keyframes: [{ id: id + '-kf', frame: 10, easing: 'linear', value }],
  });

  project.tracks = [
    // Old unscoped tracks must continue to affect only the primary character.
    { ...scopedTrack('legacy-primary-bone', primaryId, 'bone', 'torsoRot', 11), characterId: undefined },
    scopedTrack('primary-morph', primaryId, 'morph', 'smile', 0.6),
    scopedTrack('extra-bone', extra.id, 'bone', 'torsoRot', 37),
    scopedTrack('extra-morph', extra.id, 'morph', 'smile', 0.85),
  ];

  const primaryFrame = evaluateCharacterAtFrame(project, 10);
  const extraFrame = evaluateCharacterAtFrame(project, 10, extra.id);

  assert.equal(primaryFrame.pose.torsoRot, 11);
  assert.equal(primaryFrame.morphs.smile, 0.6);
  assert.equal(extraFrame.pose.torsoRot, 37);
  assert.equal(extraFrame.morphs.smile, 0.85);
  assert.equal(project.character.pose.torsoRot, 0, 'baking must not mutate the primary character');
  assert.equal(project.scene.extraCharacters[0].pose.torsoRot, 3, 'baking must not mutate the extra character');
});

test('project audio markers stay with the primary character and extra characters use their own viseme tracks', () => {
  const project = createDefaultProject();
  const extra = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extra.id = 'character-extra-lipsync';
  extra.viseme = 'Rest';
  project.scene.extraCharacters = [extra];
  project.tracks = [];
  project.audio.markers = [{ id: 'primary-audio-marker', timeSec: 0.2, frame: 5, viseme: 'AI', label: 'AI' }];

  assert.equal(evaluateCharacterAtFrame(project, 5).viseme, 'AI');
  assert.equal(evaluateCharacterAtFrame(project, 5, extra.id).viseme, 'Rest');

  project.tracks.push({
    id: 'extra-viseme',
    name: 'Extra character viseme',
    targetType: 'viseme',
    targetKey: 'viseme',
    characterId: extra.id,
    visible: true,
    locked: false,
    color: '#E07A5F',
    keyframes: [{ id: 'extra-viseme-kf', frame: 5, easing: 'linear', value: 'O' }],
  });
  assert.equal(evaluateCharacterAtFrame(project, 5, extra.id).viseme, 'O');
});


test('per-character audio source bindings isolate automatic project lip-sync', () => {
  const project = createDefaultProject();
  const extra = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extra.id = 'character-audio-extra';
  extra.viseme = 'Rest';
  project.scene.extraCharacters = [extra];
  project.audio.mediaItemId = 'audio-media-primary';
  project.audio.markers = [
    { id: 'audio-marker-1', timeSec: 0.2, frame: 5, viseme: 'AI', label: 'AI' },
  ];

  // Backward compatibility: an unconfigured primary uses project audio; extras do not.
  assert.equal(evaluateCharacterAtFrame(project, 5).viseme, 'AI');
  assert.equal(evaluateCharacterAtFrame(project, 5, extra.id).viseme, 'Rest');

  const boundExtra = updateSceneCharacterById(project, extra.id, (character) => ({
    ...character,
    audioMediaItemId: 'audio-media-primary',
  }));
  const primaryUnbound = updateSceneCharacterById(boundExtra, project.character.id, (character) => ({
    ...character,
    audioMediaItemId: null,
  }));
  assert.equal(evaluateCharacterAtFrame(primaryUnbound, 5).viseme, 'Rest');
  assert.equal(evaluateCharacterAtFrame(primaryUnbound, 5, extra.id).viseme, 'AI');

  const wrongSource = updateSceneCharacterById(primaryUnbound, extra.id, (character) => ({
    ...character,
    audioMediaItemId: 'different-audio-media',
  }));
  assert.equal(evaluateCharacterAtFrame(wrongSource, 5, extra.id).viseme, 'Rest');
});

test('scene frame evaluation returns every character with independent baked animation', () => {
  const project = createDefaultProject();
  const extra = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extra.id = 'character-export-extra';
  extra.pose.headRot = -4;
  project.scene.extraCharacters = [extra];
  project.audio.markers = [];
  project.tracks = [
    track('primary-export-head', 'headRot', undefined, 'bone'),
    { ...track('extra-export-head', 'headRot', undefined, 'bone'), characterId: extra.id },
  ];

  const characters = evaluateSceneCharactersAtFrame(project, 10);
  assert.deepEqual(characters.map((character) => character.id), [project.character.id, extra.id]);
  assert.equal(characters[0].pose.headRot, 10);
  assert.equal(characters[1].pose.headRot, 10);
  assert.equal(project.scene.extraCharacters[0].pose.headRot, -4, 'scene export evaluation does not mutate stored characters');
});

test('character frame evaluation rejects unknown scene character identities', () => {
  const project = createDefaultProject();
  assert.throws(
    () => evaluateCharacterAtFrame(project, 1, 'missing-character'),
    /does not exist in project/
  );
});

test('custom bone base anchors follow weighted arm and leg deformation', () => {
  const project = createDefaultProject();
  const bone = {
    id: 'weighted-arm-tip',
    name: 'Weighted Arm Tip',
    parentId: 'b_sh_l',
    poseKey: 'torsoRot' as const,
    length: 20,
    minDeg: -90,
    maxDeg: 90,
    color: '#D6B64C',
  };
  const full = computeCustomBoneSegments({
    ...project.character,
    customBones: [bone],
    customBonePose: { [bone.id]: 0 },
    boneWeights: { ...project.character.boneWeights, arm_l: 1 },
  });
  const zero = computeCustomBoneSegments({
    ...project.character,
    customBones: [bone],
    customBonePose: { [bone.id]: 0 },
    boneWeights: { ...project.character.boneWeights, arm_l: 0 },
  });
  assert.notEqual(full[0].angle, zero[0].angle);
});

test('skin weight smoothing follows anatomical neighbors and protects the face', () => {
  const weights = { head: 0.2, torso: 0.4, arm_l: 0, arm_r: 1, leg_l: 0.1, leg_r: 0.9 };
  const protectedResult = smoothSkinWeights(weights, true);
  assert.equal(protectedResult.head, 0.2);
  assert.equal(protectedResult.arm_l, 0.14);
  assert.equal(protectedResult.arm_r, 0.79);
  assert.notEqual(protectedResult.arm_l, protectedResult.arm_r);
  const editableFaceResult = smoothSkinWeights(weights, false);
  assert.equal(editableFaceResult.head, 0.27);
});

test('skin weights scale joint rotation and clamp invalid influences', () => {
  assert.equal(applySkinWeightToRotation(40, 1), 40);
  assert.equal(applySkinWeightToRotation(40, 0.5), 20);
  assert.equal(applySkinWeightToRotation(-30, 0), 0);
  assert.equal(applySkinWeightToRotation(20, 2), 20);
  assert.equal(applySkinWeightToRotation(20, Number.NaN), 20);
});

test('custom bones inherit parent transforms and keep independent local rotations', () => {
  const project = createDefaultProject();
  const character = {
    ...project.character,
    customBones: [
      {
        id: 'custom-upper',
        name: 'Custom Upper',
        parentId: 'b_sh_l',
        poseKey: 'torsoRot' as const,
        length: 20,
        minDeg: -90,
        maxDeg: 90,
        color: '#D6B64C',
        visible: true,
      },
      {
        id: 'custom-tip',
        name: 'Custom Tip',
        parentId: 'custom-upper',
        poseKey: 'torsoRot' as const,
        length: 12,
        minDeg: -90,
        maxDeg: 90,
        color: '#D6B64C',
        visible: true,
      },
    ],
    customBonePose: { 'custom-upper': 30, 'custom-tip': -15 },
    // Keep this hierarchy test independent of the new skin-weight influence behavior.
    boneWeights: { ...project.character.boneWeights, torso: 1, arm_l: 1 },
  };

  const segments = computeCustomBoneSegments(character);
  assert.equal(segments.length, 2);
  assert.equal(segments[0].angle, character.pose.torsoRot + character.pose.shoulderLRot + 30);
  assert.deepEqual(segments[1].start, segments[0].end);
  assert.equal(segments[1].angle, segments[0].angle - 15);

  const neutral = computeCustomBoneSegments({
    ...character,
    customBonePose: { 'custom-upper': 0, 'custom-tip': 0 },
  });
  assert.notDeepEqual(neutral[0].end, segments[0].end);
});

test('library behavior inference and evaluation are deterministic', () => {
  const behavior = inferBehaviorForAsset({ name: 'Oak tree', category: 'props', subcategory: 'nature', tags: ['tree'], vfxType: undefined });
  assert.equal(behavior.type, 'grass_wave');
  const first = evaluateBehaviorTransform(behavior, 1.25, 15, 3);
  const second = evaluateBehaviorTransform(behavior, 1.25, 15, 3);
  assert.deepEqual(first, second);
  assert.notEqual(first.dRot, 0);
});

test('parented props inherit translation and rotate their local offset around the parent', () => {
  const refs = new Map<string, TransformableRef>([
    ['parent', { id: 'parent', baseX: 10, baseY: 20, baseRot: 0 }],
    ['child', { id: 'child', baseX: 20, baseY: 20, baseRot: 0, parentId: 'parent' }],
  ]);
  const animated = (id: string, targetKey: string, ownerId: string, value: number) => ({
    ...track(id, targetKey, ownerId, 'prop'),
    keyframes: [
      { id: `${id}-0`, frame: 0, easing: 'linear' as const, value: 0 },
      { id: `${id}-10`, frame: 10, easing: 'linear' as const, value },
    ],
  });
  const result = resolveParentFollowOffset('child', refs, [
    animated('parent-x', 'parent:x', 'parent', 30),
    animated('parent-rotation', 'parent:rotation', 'parent', 90),
  ], 10);
  assert.ok(Math.abs(result.dx - 10) < 0.0001);
  assert.ok(Math.abs(result.dy - 10) < 0.0001);
  assert.equal(result.dRot, 90);
});

test('follow goals apply target movement deltas proportionally without snapping to its absolute position', () => {
  const refs = new Map<string, TransformableRef>([
    ['follower', { id: 'follower', baseX: 100, baseY: 50, baseRot: 0, followGoalId: 'goal', followStrength: 0.5 }],
    ['goal', { id: 'goal', baseX: 20, baseY: 30, baseRot: 0 }],
  ]);
  const animated = (id: string, targetKey: string, value: number) => ({
    ...track(id, targetKey, 'goal', 'prop'),
    keyframes: [
      { id: `${id}-0`, frame: 0, easing: 'linear' as const, value: targetKey.endsWith(':rotation') ? 0 : Number(targetKey.endsWith(':x') ? 20 : 30) },
      { id: `${id}-10`, frame: 10, easing: 'linear' as const, value },
    ],
  });
  const result = resolveParentFollowOffset('follower', refs, [
    animated('goal-x', 'goal:x', 40),
    animated('goal-y', 'goal:y', 50),
    animated('goal-rotation', 'goal:rotation', 90),
  ], 10);
  assert.equal(result.dx, 10);
  assert.equal(result.dy, 10);
  assert.equal(result.dRot, 45);
});

test('a follow goal already inherited through the parent chain is not applied twice', () => {
  const refs = new Map<string, TransformableRef>([
    ['grandparent', { id: 'grandparent', baseX: 0, baseY: 0, baseRot: 0 }],
    ['parent', { id: 'parent', baseX: 10, baseY: 0, baseRot: 0, parentId: 'grandparent' }],
    ['child', { id: 'child', baseX: 20, baseY: 0, baseRot: 0, parentId: 'parent', followGoalId: 'grandparent', followStrength: 1 }],
  ]);
  const grandparentX = {
    ...track('grandparent-x', 'grandparent:x', 'grandparent', 'prop'),
    keyframes: [
      { id: 'grandparent-x-0', frame: 0, easing: 'linear' as const, value: 0 },
      { id: 'grandparent-x-10', frame: 10, easing: 'linear' as const, value: 20 },
    ],
  };
  const result = resolveParentFollowOffset('child', refs, [grandparentX], 10);
  assert.equal(result.dx, 20);
  assert.equal(result.dy, 0);
});

test('parent/follow cycles terminate safely without non-finite offsets', () => {
  const refs = new Map<string, TransformableRef>([
    ['a', { id: 'a', baseX: 0, baseY: 0, baseRot: 0, parentId: 'b', followGoalId: 'b' }],
    ['b', { id: 'b', baseX: 10, baseY: 5, baseRot: 0, parentId: 'a', followGoalId: 'a' }],
  ]);
  const result = resolveParentFollowOffset('a', refs, [], 10);
  assert.ok(Number.isFinite(result.dx));
  assert.ok(Number.isFinite(result.dy));
  assert.ok(Number.isFinite(result.dRot));
});

test('smart component placement grounds the full prop height and preserves explicit unglue state', () => {
  const oak = asset({
    name: 'Oak tree',
    category: 'environments',
    dimensions: { width: 100, height: 200 },
    behavior: inferBehaviorForAsset({ name: 'Oak tree', category: 'environments', subcategory: 'nature', tags: ['tree'], vfxType: undefined }),
  });
  const grounded = buildGroundedSceneProp(oak, 400, true);
  const unglued = buildGroundedSceneProp(oak, 400, false);
  const halfHeight = Math.round((oak.dimensions.height * (oak.behavior?.autoScale || 1)) / 2);
  assert.equal(grounded.width, 100);
  assert.equal(grounded.height, 200);
  assert.equal(grounded.y + halfHeight, 400);
  assert.equal(getGroundedPropCenterY(400, 100, 200, 1, 1, 0), 300);
  assert.equal(getGroundedPropCenterY(400, 100, 200, 1, 1, 90), 350);
  assert.equal(grounded.grounded, true);
  assert.equal(grounded.unglued, false);
  assert.equal(unglued.y + halfHeight, 400);
  assert.equal(unglued.grounded, false);
  assert.equal(unglued.unglued, true);

  const cloudBehavior = inferBehaviorForAsset({ name: 'Cloud', category: 'environments', subcategory: 'sky', tags: ['cloud'], vfxType: undefined });
  const cloud = buildGroundedSceneProp(asset({ name: 'Cloud', category: 'environments', dimensions: { width: 100, height: 100 }, behavior: cloudBehavior }), 400, true);
  assert.equal(cloud.y, -160);
  assert.equal(cloud.grounded, false);
  assert.equal(cloud.unglued, true);
});

test('library VFX assets infer active particle behaviors', () => {
  const fire = inferBehaviorForAsset({ name: 'Campfire', category: 'vfx', subcategory: 'fire', tags: ['flame'], vfxType: 'fire' });
  const explosion = inferBehaviorForAsset({ name: 'Explosion burst', category: 'vfx', subcategory: 'explosion', tags: ['blast'], vfxType: 'explosion' });
  assert.equal(fire.type, 'fire_fx');
  assert.equal(fire.enabled, true);
  assert.equal(explosion.type, 'explosion_fx');
  assert.equal(explosion.enabled, true);
});

test('smart component conversion classifies assets and retains conversion metadata', () => {
  assert.equal(detectAssetCategory('Red sports car'), 'vehicles');
  const converted = convertAssetToSmartComponent(asset({ name: 'Oak tree' }));
  assert.equal(converted.smartAsset.category, 'environments');
  assert.equal(converted.smartAsset.kind, 'smart_component');
  assert.equal(converted.meta.converted, true);
  assert.equal(converted.meta.detectedBehavior, 'grass_wave');
  assert.ok(converted.meta.autoScaleFactor > 0);
});

test('cascade deletion removes linked tracks and keyframes and clears surviving references', () => {
  const input = projectFixture();
  const result = deleteObjectsAndAnimationsFromProject(input, 'shape', ['shape-a']);
  assert.deepEqual(result.project.shapes.map((item) => item.id), ['shape-child', 'shape-other']);
  assert.deepEqual(result.project.tracks.map((item) => item.id), ['track-child', 'track-other']);
  assert.equal(result.project.shapes[0].parentId, null);
  assert.equal(result.project.shapes[0].followGoalId, null);
  assert.equal(result.removedTracks, 1);
  assert.equal(result.removedKeyframes, 2);
  assert.equal(input.shapes.length, 3, 'the original project must remain immutable');
});

test('layer deletion removes its shapes and all animation records targeting those shapes', () => {
  const input = projectFixture();
  const result = deleteObjectsAndAnimationsFromProject(input, 'layer', ['layer-a']);
  assert.deepEqual(result.project.layers.map((item) => item.id), ['layer-b']);
  assert.deepEqual(result.project.shapes.map((item) => item.id), ['shape-child', 'shape-other']);
  assert.deepEqual(result.project.tracks.map((item) => item.id), ['track-child', 'track-other']);
  assert.equal(result.project.shapes.find((item) => item.id === 'shape-child')?.parentId, null);
});


test('layer deletion also removes layer-owned animation tracks and keyframes', () => {
  const input = projectFixture();
  input.tracks.push(track('track-layer-a', 'layer-a:opacity', 'layer-a', 'layer'));
  const result = deleteObjectsAndAnimationsFromProject(input, 'layer', ['layer-a']);
  assert.deepEqual(result.project.tracks.map((item) => item.id), ['track-child', 'track-other']);
  assert.equal(result.removedTracks, 2);
  assert.equal(result.removedKeyframes, 4);
});

test('prop deletion removes prop tracks and clears every surviving parent/follow reference', () => {
  const input = projectFixture();
  const prop = (id: string, links: Partial<StudioProject['scene']['props'][number]> = {}): StudioProject['scene']['props'][number] => ({
    id, assetId: `asset-${id}`, name: id, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, layer: 'mid', ...links,
  });
  input.scene = { ...input.scene, props: [prop('prop-a'), prop('prop-child', { parentId: 'prop-a', followGoalId: 'prop-a' }), prop('prop-other')] };
  input.shapes[1] = { ...input.shapes[1], parentId: 'prop-a', followGoalId: 'prop-a' };
  input.tracks.push(track('track-prop-a', 'prop-a:position', 'prop-a', 'prop'), track('track-prop-other', 'prop-other:rotation', 'prop-other', 'prop'));

  const result = deleteObjectsAndAnimationsFromProject(input, 'prop', ['prop-a']);
  assert.deepEqual(result.project.scene.props.map((item) => item.id), ['prop-child', 'prop-other']);
  assert.equal(result.project.scene.props[0].parentId, null);
  assert.equal(result.project.scene.props[0].followGoalId, null);
  assert.equal(result.project.shapes.find((item) => item.id === 'shape-child')?.parentId, null);
  assert.equal(result.project.shapes.find((item) => item.id === 'shape-child')?.followGoalId, null);
  assert.deepEqual(result.project.tracks.map((item) => item.id), ['track-a', 'track-child', 'track-other', 'track-prop-other']);
  assert.equal(result.removedTracks, 1);
  assert.equal(result.removedKeyframes, 2);
});

test('media deletion removes owned tracks and only clears the matching audio asset references', () => {
  const input = projectFixture();
  const media = (id: string, name: string, kind: 'audio' | 'image', cloudAssetId: string): NonNullable<StudioProject['mediaItems']>[number] => ({
    id, name, kind, mimeType: kind === 'audio' ? 'audio/wav' : 'image/png', cloudAssetId,
    visible: true, opacity: 1, x: 0, y: 0, scale: 1,
  });
  input.mediaItems = [
    media('audio-a', 'dialogue.wav', 'audio', 'cloud-a'),
    media('audio-b', 'dialogue.wav', 'audio', 'cloud-b'),
    media('image-a', 'still.png', 'image', 'cloud-image'),
  ];
  input.audio = {
    fileName: 'dialogue.wav', durationSec: 3, samplePeaks: [0.2, 0.7], volume: 1, muted: false,
    dialogueText: 'Hello', markers: [{ id: 'marker-a', timeSec: 0.5, frame: 12, viseme: 'AI', label: 'AI' }],
    audioUrl: 'blob:dialogue', cloudAssetId: 'cloud-b', mediaItemId: 'audio-b',
  };
  input.tracks.push(
    track('track-audio-a', 'audio-a:volume', 'audio-a', 'prop'),
    track('track-audio-b', 'audio-b:volume', 'audio-b', 'prop'),
    track('track-image', 'image-a:opacity', 'image-a', 'prop'),
  );

  const firstDelete = deleteObjectsAndAnimationsFromProject(input, 'media', ['audio-a']);
  assert.deepEqual(firstDelete.project.mediaItems?.map((item) => item.id), ['audio-b', 'image-a']);
  assert.deepEqual(firstDelete.project.pendingMediaAssetDeletes, [{ mediaId: 'audio-a', cloudAssetId: 'cloud-a' }]);
  assert.equal(firstDelete.project.audio.cloudAssetId, 'cloud-b');
  assert.equal(firstDelete.project.audio.fileName, 'dialogue.wav');
  assert.deepEqual(firstDelete.project.audio.samplePeaks, [0.2, 0.7]);
  assert.equal(firstDelete.project.audio.markers.length, 1);
  assert.deepEqual(firstDelete.project.tracks.map((item) => item.id), ['track-a', 'track-child', 'track-other', 'track-audio-b', 'track-image']);

  const secondDelete = deleteObjectsAndAnimationsFromProject(firstDelete.project, 'media', ['audio-b']);
  assert.deepEqual(secondDelete.project.mediaItems?.map((item) => item.id), ['image-a']);
  assert.deepEqual(secondDelete.project.pendingMediaAssetDeletes, [
    { mediaId: 'audio-a', cloudAssetId: 'cloud-a' },
    { mediaId: 'audio-b', cloudAssetId: 'cloud-b' },
  ]);
  assert.equal(secondDelete.project.audio.fileName, null);
  assert.equal(secondDelete.project.audio.durationSec, 0);
  assert.deepEqual(secondDelete.project.audio.samplePeaks, []);
  assert.deepEqual(secondDelete.project.audio.markers, []);
  assert.equal(secondDelete.project.audio.audioUrl, undefined);
  assert.equal(secondDelete.project.audio.cloudAssetId, undefined);
  assert.deepEqual(secondDelete.project.tracks.map((item) => item.id), ['track-a', 'track-child', 'track-other', 'track-image']);
});

test('undo and redo snapshots retain media IDs and cloud assets until no history can restore them', () => {
  const base = projectFixture();
  const media = {
    id: 'media-undo', name: 'undo.wav', kind: 'audio' as const, mimeType: 'audio/wav', cloudAssetId: 'cloud-undo',
    visible: true, opacity: 1, x: 0, y: 0, scale: 1,
  };
  const beforeDelete = {
    ...base,
    mediaItems: [media],
    audio: { ...base.audio, fileName: 'undo.wav', cloudAssetId: 'cloud-undo' },
  };
  const afterDelete = {
    ...beforeDelete,
    mediaItems: [],
    audio: { ...beforeDelete.audio, fileName: null, cloudAssetId: undefined },
  };
  const retained = collectRetainedMediaReferences([afterDelete, beforeDelete], base.id);
  assert.ok(retained.mediaIds.has('media-undo'));
  assert.ok(retained.cloudAssetIds.has('cloud-undo'));

  const released = collectRetainedMediaReferences([afterDelete], base.id);
  assert.equal(released.mediaIds.size, 0);
  assert.equal(released.cloudAssetIds.size, 0);
  const otherProject = { ...beforeDelete, id: 'different-project' };
  const isolated = collectRetainedMediaReferences([afterDelete, otherProject], base.id);
  assert.equal(isolated.mediaIds.size, 0, 'another project must not retain this project media');
});



test('project cloud-save lock serializes the same project but allows different projects to proceed', async () => {
  const events: string[] = [];
  let releaseFirst!: () => void;
  const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
  const first = withProjectCloudSaveLock('project-lock-a', async () => {
    events.push('first-start');
    await firstGate;
    events.push('first-end');
  });
  const second = withProjectCloudSaveLock('project-lock-a', async () => {
    events.push('second-start');
    events.push('second-end');
  });
  const otherProject = withProjectCloudSaveLock('project-lock-b', async () => {
    events.push('other-start');
    events.push('other-end');
  });

  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(events, ['first-start', 'other-start', 'other-end']);
  releaseFirst();
  await Promise.all([first, second, otherProject]);
  assert.deepEqual(events, [
    'first-start', 'other-start', 'other-end',
    'first-end', 'second-start', 'second-end',
  ]);
});

test('cloud/local project reconciliation selects the newest timestamp without ambiguous ties', () => {
  const local = { ...projectFixture(), updatedAt: '2026-02-02T00:00:00.000Z' };
  const remoteNewer = { ...local, updatedAt: '2026-02-03T00:00:00.000Z' };
  const remoteOlder = { ...local, updatedAt: '2026-02-01T00:00:00.000Z' };
  assert.equal(getProjectSyncDecision(undefined, remoteNewer), 'download');
  assert.equal(getProjectSyncDecision(local, remoteNewer), 'download');
  assert.equal(getProjectSyncDecision(local, remoteOlder), 'upload');
  assert.equal(getProjectSyncDecision(local, local), 'unchanged');
});

test('stale local project snapshots cannot erase completed cloud media references', () => {
  const existing = projectFixture();
  existing.mediaItems = [
    { id: 'media-1', name: 'voice.wav', kind: 'audio', cloudAssetId: 'cloud-audio-1' },
  ] as NonNullable<StudioProject['mediaItems']>;
  existing.audio = { ...existing.audio, fileName: 'voice.wav', cloudAssetId: 'cloud-audio-1' };

  const stale = projectFixture();
  stale.mediaItems = [
    { id: 'media-1', name: 'voice.wav', kind: 'audio' },
    { id: 'media-2', name: 'new.wav', kind: 'audio' },
  ] as NonNullable<StudioProject['mediaItems']>;
  stale.audio = { ...stale.audio, fileName: 'voice.wav' };

  const merged = preserveCloudMediaReferences(stale, existing);
  assert.equal(merged.mediaItems?.[0].cloudAssetId, 'cloud-audio-1');
  assert.equal(merged.mediaItems?.[1].cloudAssetId, undefined, 'new media must not inherit another file reference');
  assert.equal(merged.audio.cloudAssetId, 'cloud-audio-1');
  assert.equal(stale.mediaItems?.[0].cloudAssetId, undefined, 'the incoming snapshot remains immutable');
});

test('storage serialization strips transient blob URLs without mutating the live project', () => {
  const input = projectFixture();
  input.audio = { ...input.audio, audioUrl: 'blob:temporary-audio' };
  input.mediaItems = [{
    id: 'media-1', name: 'temporary.png', kind: 'image', objectUrl: 'blob:temporary-image',
  } as NonNullable<StudioProject['mediaItems']>[number]];
  const stored = serializeProjectForStorage(input);
  assert.equal(stored.schemaVersion, 1);
  assert.equal(stored.audio.audioUrl, undefined);
  assert.equal(stored.mediaItems?.[0].objectUrl, undefined);
  assert.equal(input.audio.audioUrl, 'blob:temporary-audio');
  assert.equal(input.mediaItems[0].objectUrl, 'blob:temporary-image');
});

test('internal media deletion tombstones persist locally but never cross project import/export boundaries', () => {
  const input = projectFixture();
  input.pendingMediaAssetDeletes = [{ mediaId: 'deleted-media', cloudAssetId: 'private-cloud-asset' }];

  const stored = serializeProjectForStorage(input);
  assert.deepEqual(stored.pendingMediaAssetDeletes, input.pendingMediaAssetDeletes);

  const exported = JSON.parse(serializeProjectForExport(input)) as StudioProject;
  assert.equal(exported.pendingMediaAssetDeletes, undefined);

  const imported = validateProjectImport(input);
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.project?.pendingMediaAssetDeletes, []);
});

test('project import validation accepts a minimally valid project and rejects malformed data', () => {
  const input = {
    id: 'imported', name: 'Imported', character: {}, settings: {},
    layers: [], shapes: [], tracks: [],
  };
  const valid = validateProjectImport(input);
  assert.equal(valid.ok, true);
  assert.equal(valid.project?.id, 'imported');
  assert.equal(validateProjectImport({ id: 'bad' }).ok, false);
  assert.equal(validateProjectImport(null).ok, false);
});

test('scene character cloning gives every rig component and animation track an independent identity', () => {
  const project = createDefaultProject();
  project.character.customBones = [
    {
      id: 'custom-parent',
      name: 'Custom Parent',
      parentId: 'b_sh_l',
      poseKey: 'torsoRot',
      length: 20,
      minDeg: -90,
      maxDeg: 90,
      color: '#D6B64C',
    },
    {
      id: 'custom-child',
      name: 'Custom Child',
      parentId: 'custom-parent',
      poseKey: 'torsoRot',
      length: 12,
      minDeg: -90,
      maxDeg: 90,
      color: '#D6B64C',
    },
  ];
  project.character.customBonePose = { 'custom-parent': 14, 'custom-child': -9 };
  project.tracks = [
    track('primary-head', 'headRot', undefined, 'bone'),
    track('primary-custom', 'custom-child', undefined, 'bone'),
    track('prop-track', 'prop-a:x', 'prop-a', 'prop'),
  ];

  const clonedProject = cloneSceneCharacter(project, project.character.id, 'character-copy', 'Character Copy');
  const copy = clonedProject.scene.extraCharacters[0];
  const copyTracks = clonedProject.tracks.filter((item) => item.characterId === copy.id);

  assert.equal(copy.id, 'character-copy');
  assert.equal(copy.masterId, 'scene-character-character-copy');
  assert.equal(copy.pose.rootX, project.character.pose.rootX + 180, 'the copy receives an independent scene position');
  assert.equal(copy.customBones[0].id, 'character-copy_custom-parent');
  assert.equal(copy.customBones[1].parentId, 'character-copy_custom-parent');
  assert.equal(copy.customBonePose?.['character-copy_custom-parent'], 14);
  assert.equal(copy.customBonePose?.['character-copy_custom-child'], -9);
  assert.equal(copyTracks.length, 2, 'only character-owned tracks are cloned');
  assert.ok(copyTracks.every((item) => item.characterId === copy.id));
  assert.ok(copyTracks.every((item) => item.id.startsWith('character-copy_')));
  assert.equal(copyTracks.find((item) => item.id.includes('primary-custom'))?.targetKey, 'character-copy_custom-child');
  assert.notEqual(copyTracks[0].keyframes[0].id, project.tracks[0].keyframes[0].id);
  assert.equal(project.scene.extraCharacters.length, 0, 'the source project remains unchanged');
  assert.equal(project.character.customBones[1].id, 'custom-child', 'the source rig IDs remain unchanged');
});

test('scene character deletion removes only that character and its scoped tracks', () => {
  const project = createDefaultProject();
  const extraA = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extraA.id = 'character-delete-a';
  const extraB = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extraB.id = 'character-keep-b';
  project.scene.extraCharacters = [extraA, extraB];
  project.tracks = [
    track('legacy-primary', 'headRot', undefined, 'bone'),
    { ...track('extra-a-track', 'headRot', undefined, 'bone'), characterId: extraA.id },
    { ...track('extra-b-track', 'headRot', undefined, 'bone'), characterId: extraB.id },
    track('scene-prop-track', 'prop-a:x', 'prop-a', 'prop'),
  ];

  const result = deleteSceneCharacterFromProject(project, extraA.id);
  assert.deepEqual(result.project.scene.extraCharacters.map((character) => character.id), [extraB.id]);
  assert.deepEqual(result.project.tracks.map((item) => item.id), ['legacy-primary', 'extra-b-track', 'scene-prop-track']);
  assert.equal(result.removedTracks, 1);
  assert.equal(result.removedKeyframes, 2);
  assert.throws(() => deleteSceneCharacterFromProject(project, project.character.id), /primary character cannot be deleted/);
  assert.equal(project.scene.extraCharacters.length, 2, 'deletion does not mutate the source project');
});

test('scene character updates target only the requested character identity', () => {
  const project = createDefaultProject();
  const extra = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extra.id = 'character-update-a';
  project.scene.extraCharacters = [extra];

  const updated = updateSceneCharacterById(project, extra.id, (character) => ({
    ...character,
    name: 'Updated Extra',
    pose: { ...character.pose, headRot: 23 },
  }));

  assert.equal(updated.character.name, project.character.name);
  assert.equal(updated.scene.extraCharacters[0].name, 'Updated Extra');
  assert.equal(updated.scene.extraCharacters[0].pose.headRot, 23);
  assert.equal(project.scene.extraCharacters[0].name, extra.name);
  assert.throws(
    () => updateSceneCharacterById(project, 'missing-character', (character) => character),
    /does not exist in project/
  );
});
