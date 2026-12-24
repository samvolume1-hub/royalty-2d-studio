import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAnimationClip, sampleAnimationClip, evaluateAnimationTracks, createPoseClip, CHARACTER_POSE_LIBRARY } from '../src/lib/animation-engine.js';

test('keyframes are normalized, ordered and interpolated between values', () => {
  const clip = createAnimationClip({ id:'walk', duration:2, keyframes:[
    {time:2,values:{x:20,scale:[2,4]}},
    {time:0,values:{x:0,scale:[0,2]}}
  ]});
  assert.deepEqual(sampleAnimationClip(clip,1),{x:10,scale:[1,3]});
  assert.equal(sampleAnimationClip(clip,99).x,20);
});

test('easing and looping produce deterministic animation samples', () => {
  const clip = createAnimationClip({duration:2,loop:true,keyframes:[
    {time:0,values:{rotation:0},easing:'easeInOut'},
    {time:2,values:{rotation:100}}
  ]});
  assert.equal(sampleAnimationClip(clip,0.5).rotation,12.5);
  assert.equal(sampleAnimationClip(clip,2.5).rotation,12.5);
});

test('layered tracks support weights, disabled tracks and additive numeric channels', () => {
  const base = createAnimationClip({duration:1,keyframes:[{time:0,values:{x:10,y:5}},{time:1,values:{x:10,y:5}}]});
  const overlay = createAnimationClip({duration:1,keyframes:[{time:0,values:{x:30}},{time:1,values:{x:30}}]});
  const additive = createAnimationClip({duration:1,keyframes:[{time:0,values:{y:2}},{time:1,values:{y:2}}]});
  assert.deepEqual(evaluateAnimationTracks([
    {clip:base},{clip:overlay,weight:0.5},{clip:additive,blend:'add'},{clip:overlay,enabled:false}
  ],0.5),{x:20,y:7});
});

test('character pose library supplies reusable pose clips', () => {
  for (const pose of ['neutral','walk','run','jump','wave']) assert.ok(CHARACTER_POSE_LIBRARY[pose]);
  const clip = createPoseClip('wave',{duration:1});
  assert.equal(clip.keyframes.length,2);
  assert.equal(sampleAnimationClip(clip,1).rightArm.rotation,-105);
  assert.throws(()=>createPoseClip('teleport'),/Unknown character pose/);
});

test('animation clips are shared with film and game production', () => {
  const source = readFileSync(new URL('../src/workspaces.js', import.meta.url), 'utf8');
  const codec = readFileSync(new URL('../src/lib/workspace-backups.js', import.meta.url), 'utf8');
  assert.match(source, /data-view="animation"/);
  assert.match(source, /motion-assign-film/);
  assert.match(source, /motion-assign-game/);
  assert.match(source, /sampleAnimationClip\(motion,time\)/);
  assert.match(codec, /animations: Array\.isArray\(data\?\.animations\)/);
  assert.match(codec, /animationClipId/);
});

test('animation clip assignments survive workspace backup round trips', async () => {
  const { createWorkspaceBackup, parseWorkspaceBackup } = await import('../src/lib/workspace-backups.js');
  const clip = createPoseClip('walk', { id:'walk-shared', duration:1 });
  const input = {
    films:[{id:'film',name:'Film',scenes:[{id:'scene',name:'Scene',animationClipId:clip.id}]}],
    worlds:[{id:'world',name:'World',animationClipId:clip.id,levels:[{id:'level',name:'Level',type:'Exploration',map:Array(96).fill('grass')}]}],
    characters:[],animations:[clip],selectedFilm:'film',selectedWorld:'world',selectedLevel:'level'
  };
  const restored = parseWorkspaceBackup(JSON.parse(JSON.stringify(createWorkspaceBackup(input))));
  assert.equal(restored.animations[0].id, clip.id);
  assert.equal(restored.films[0].scenes[0].animationClipId, clip.id);
  assert.equal(restored.worlds[0].animationClipId, clip.id);
 });

test('Forge keyframes publish into the shared production animation library', () => {
  const forge = readFileSync(new URL('../standalone.html', import.meta.url), 'utf8');
  const workspaces = readFileSync(new URL('../src/workspaces.js', import.meta.url), 'utf8');
  assert.match(forge, /ROYALTY_ANIMATION_CLIP_UPSERT/);
  assert.match(forge, /publishForgeAnimationClip/);
  assert.match(forge, /Edit keyframe time and joint angles/);
  assert.match(workspaces, /ROYALTY_ANIMATION_CLIP_UPSERT/);
  assert.match(workspaces, /createAnimationClip\(msg\.clip\)/);
});

test('Forge includes a layered skeletal deformation preview for extracted PNG artwork', () => {
 const forge=readFileSync(new URL('../standalone.html',import.meta.url),'utf8');
 assert.match(forge,/id="rig-deform-preview"/);
 assert.match(forge,/function renderDeformedRig/);
 assert.match(forge,/rigLayerPivot/);
 assert.match(forge,/ctx\.rotate\(rotation\)/);
 assert.match(forge,/toggleDeformedRigPreview/);
});
