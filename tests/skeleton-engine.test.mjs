import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkeletonRig,createHumanoidSkeleton,validateSkeletonRig,evaluateSkeletonPose,deformWeightedVertices} from '../src/lib/skeleton-engine.js';

test('creates a reusable humanoid rig with a real parent-child hierarchy',()=>{
 const rig=createHumanoidSkeleton();
 assert.equal(rig.format,'royalty2d-skeleton');
 assert.equal(rig.bones.length,16);
 assert.equal(rig.bones.find(b=>b.id==='head').parent,'neck');
 assert.equal(validateSkeletonRig(rig).valid,true);
});

test('evaluates local transforms through parent hierarchy',()=>{
 const rig=createSkeletonRig({bones:[
  {id:'root',local:{x:10,y:20,rotation:90}},
  {id:'arm',parent:'root',local:{x:5,y:0,rotation:15}}
 ]});
 const pose=evaluateSkeletonPose(rig);
 assert.ok(Math.abs(pose.arm.x-10)<1e-9);
 assert.ok(Math.abs(pose.arm.y-25)<1e-9);
 assert.equal(pose.arm.rotation,105);
});

test('applies pose channels and clamps joint rotation constraints',()=>{
 const rig=createSkeletonRig({bones:[
  {id:'root'},
  {id:'elbow',parent:'root',constraints:{rotation:{min:-45,max:90}}}
 ]});
 const pose=evaluateSkeletonPose(rig,{elbow:{rotation:140,x:4}});
 assert.equal(pose.elbow.rotation,90);
 assert.equal(pose.elbow.x,4);
});

test('rejects duplicate IDs, missing parents and hierarchy cycles',()=>{
 assert.throws(()=>createSkeletonRig({bones:[{id:'a'},{id:'a'}]}),/unique/);
 assert.throws(()=>createSkeletonRig({bones:[{id:'a',parent:'missing'}]}),/Missing parent/);
 assert.throws(()=>createSkeletonRig({bones:[{id:'a',parent:'b'},{id:'b',parent:'a'}]}),/cycle/);
});

test('weighted vertex deformation blends transforms deterministically',()=>{
 const rig=createSkeletonRig({bones:[{id:'root',local:{x:10,y:0,rotation:0}}]});
 const pose=evaluateSkeletonPose(rig);
 const out=deformWeightedVertices([{x:2,y:3}],[[{bone:'root',weight:1}]],pose);
 assert.deepEqual(out,[{x:12,y:3}]);
 const blended=deformWeightedVertices([{x:0,y:0}],[[{bone:'root',weight:0.5},{bone:'missing',weight:0.5}]],pose);
 assert.deepEqual(blended,[{x:10,y:0}]);
});

test('unweighted vertices remain unchanged',()=>{
 assert.deepEqual(deformWeightedVertices([{x:4,y:7}],[[]],{}),[{x:4,y:7}]);
});

import {createWorkspaceBackup,parseWorkspaceBackup} from '../src/lib/workspace-backups.js';
import {upsertSharedCharacterAsset} from '../src/lib/shared-assets.js';

test('rig data stays attached to shared characters and survives project backup restore',()=>{
 const rig=createHumanoidSkeleton({id:'character-rig',name:'Character Rig'});
 const asset={id:'character-1',name:'Mira',svg:'<svg xmlns="http://www.w3.org/2000/svg"></svg>',rig};
 const characters=upsertSharedCharacterAsset([],asset);
 assert.equal(characters[0].rig.bones.length,16);
 const backup=createWorkspaceBackup({films:[],worlds:[],characters,animations:[]});
 const restored=parseWorkspaceBackup(JSON.parse(JSON.stringify(backup)));
 assert.equal(restored.characters[0].rig.id,'character-rig');
 assert.equal(restored.characters[0].rig.bones.find(b=>b.id==='head').parent,'neck');
});

test('shared character updates do not discard an existing rig document',()=>{
 const rig=createHumanoidSkeleton({id:'preserved-rig'});
 const first=upsertSharedCharacterAsset([],{id:'character-2',name:'Nova',svg:'<svg></svg>',rig});
 const next=upsertSharedCharacterAsset(first,{id:'character-2',name:'Nova',svg:'<svg><g/></svg>',style:'comic'});
 assert.equal(next[0].rig.id,'preserved-rig');
});
