import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source=readFileSync(new URL('../src/production-workspace.js',import.meta.url),'utf8');
const entry=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('production entry loads the unified viewport workspace after existing engines',()=>{
 assert.match(entry,/animation-panel\.js/);
 assert.match(entry,/production-workspace\.js/);
 assert.ok(entry.indexOf('animation-panel.js')<entry.indexOf('production-workspace.js'));
});

test('unified workspace provides a dominant viewport and smaller orthographic viewport',()=>{
 assert.match(source,/grid-template-columns:minmax\(0,3fr\) 6px minmax\(220px,1fr\)/);
 assert.match(source,/data-side-view="side" aria-pressed="true"/);
 assert.match(source,/data-side-view="back"/);
 assert.match(source,/data-side-view="top"/);
 assert.match(source,/Resize main and secondary viewports/);
 assert.match(source,/pointermove/);
});

test('production controls expose camera modes and retain editor operations',()=>{
 for(const label of ['2D Plain','3D Plain','Expand View','CAMERA','SIDE','BACK','TOP'])assert.ok(source.includes(label),label+' control missing');
 for(const id of ['save-project','undo','redo','reset','import-png-top','export-png-top','export'])assert.ok(source.includes(id),id+' action missing');
});

test('creative tools are consolidated into contextual docks rather than separate navigation',()=>{
 for(const name of ['tools','brief','ai','rig','motion','sheet'])assert.ok(source.includes('data-inner-panel="'+name+'"'),name+' dock panel missing');
 for(const name of ['animation','film','game','assets','backup'])assert.ok(source.includes('data-dock-panel="'+name+'"'),name+' production dock missing');
 assert.match(source,/\.royalty-nav,\.royalty-pane\[data-pane="home"\]/);
});

test('Smart Asset Library is curated, versioned and requires testing before approval',()=>{
 assert.match(source,/royalty-smart-assets-v1/);
 assert.match(source,/\.svg,\.png,\.mp3,\.wav,\.ogg/);
 assert.match(source,/provenance/);
 assert.match(source,/license/);
 assert.match(source,/version/);
 assert.match(source,/if\(!item\.tested\)/);
 assert.match(source,/approved:false/);
});
