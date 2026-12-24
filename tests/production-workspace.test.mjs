import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source=readFileSync(new URL('../src/production-workspace.js',import.meta.url),'utf8');
const entry=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const standalone=readFileSync(new URL('../standalone.html',import.meta.url),'utf8');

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

test('production controls expose 2D mode, right-side view presets and editor operations',()=>{
 for(const label of ['2D','SIDE','BACK','TOP'])assert.ok(source.includes(label),label+' control missing');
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

test('main drawing grid fills the complete viewport instead of collapsing into a strip',()=>{
 assert.match(source,/\.rp-main-host\{position:absolute;inset:0/);
 assert.match(source,/\.rp-frame\{position:absolute;inset:0;width:100%;height:100%/);
 assert.match(source,/\.stage\{flex:1 1 auto!important;width:100%!important;height:auto!important;min-height:0!important/);
 assert.match(source,/background-image:linear-gradient\(#a8adaf45 1px,transparent 1px\),linear-gradient\(90deg,#a8adaf45 1px,transparent 1px\)/);
 assert.match(source,/\.canvas-card\{display:flex!important;flex:1 1 auto!important;flex-direction:column!important/);
});

test('secondary dock is collapsed by default and all controls use compact sizing',()=>{
 assert.match(source,/production\.querySelector\('\.rp-dock'\)\.classList\.add\('rp-collapsed'\)/);
 assert.match(source,/rp-dock\.rp-collapsed \.rp-dock-panel\{display:none!important\}/);
 assert.match(source,/\.rp-button\{[^}]*padding:4px 7px/);
 assert.match(source,/\.royalty-inner-tabs button\{[^}]*font:600 11px/);
 assert.match(source,/\.rp-side-controls \.rp-button\{[^}]*min-height:21px\}/);
 assert.match(source,/\.rp-dock-panel button,\.rp-dock-panel input,\.rp-dock-panel select,\.rp-dock-panel textarea[^}]*min-height:32px!important/);
});


test('viewport windows can be hidden and reopened from persistent controls',()=>{
 assert.match(source,/data-window-toggle="main"/);
 assert.match(source,/data-window-toggle="side"/);
 assert.match(source,/rp-main-hidden/);
 assert.match(source,/rp-side-hidden/);
 assert.match(source,/control\.textContent=hiding\?\(target==='main'\?'Show Main':'Show Side'\):\(target==='main'\?'Hide Main':'Hide Side'\)/);
});

test('desktop workspace is bounded to the application window with a consistent control scale',()=>{
 assert.match(source,/height:100dvh!important;min-height:0!important;max-height:100dvh!important/);
 assert.match(source,/\.royalty-production\{box-sizing:border-box;flex:1 1 auto;min-height:0!important/);
 assert.match(source,/grid-template-rows:36px minmax\(0,1fr\) auto/);
 assert.match(source,/\.rp-button\{box-sizing:border-box;font:600 11px\/1\.2 Inter,system-ui,sans-serif!important;min-height:28px/);
 assert.match(source,/\.rp-dock-panel button,\.rp-dock-panel input,\.rp-dock-panel select\{font:500 12px\/1\.25 Inter,system-ui,sans-serif!important;min-height:30px/);
});


test('desktop window uses bounded height, safe spacing, and premium consistent control scale',()=>{
 assert.match(source,/height:100dvh!important;max-height:100dvh!important;min-height:0!important/);
 assert.match(source,/grid-template-rows:auto minmax\(0,1fr\) auto!important/);
 assert.match(source,/flex-wrap:wrap!important;align-content:center!important/);
 assert.match(source,/font:600 12px\/1\.2 Inter,system-ui,sans-serif!important;min-height:32px!important;padding:6px 10px!important/);
 assert.match(source,/rp-dock-panel\{box-sizing:border-box!important;max-height:min\(20vh,165px\)!important/);
});

test('viewport open-close controls use explicit Show Main and Show Side labels',()=>{
 assert.match(source,/target==='main'\?'Show Main':'Show Side'/);
 assert.match(source,/target==='main'\?'Hide Main':'Hide Side'/);
 assert.match(source,/data-window-toggle="main"/);
 assert.match(source,/data-window-toggle="side"/);
});


test('3D viewport mode retains the perspective floor and independent XYZ axes',()=>{
 assert.match(source,/rp-camera-control/);
 assert.match(source,/aria-label="Toggle 3D view"/);
 assert.match(source,/rp-3d-guides/);
 assert.match(source,/rp-3d-floor/);
 assert.match(source,/production\.classList\.toggle\('rp-mode-3d',is3d\)/);
 assert.match(source,/production\.classList\.toggle\('rp-mode-2d',!is3d\)/);
 assert.match(source,/svg\.style\.transform='none'/);
 assert.match(source,/perspective\(700px\) rotateX\(58deg\)/);
 assert.match(source,/rp-mode-2d \.rp-3d-guides\{display:none!important\}/);
 for(const axis of ['.rp-3d-axis.x{','.rp-3d-axis.y{','.rp-3d-axis.z{'])assert.ok(source.includes(axis),'axis missing: '+axis);
});

test('viewport starts with a clean canvas and no preloaded character artwork',()=>{
 assert.match(source,/canvas\.replaceChildren\(\)/);
 assert.match(source,/Empty production canvas/);
});
test('right-side orientation cube is a real 3D cube with clickable SIDE, BACK and TOP faces',()=>{
 for(const view of ['side','back','top'])assert.match(source,new RegExp('data-camera-view="'+view+'"'));
 assert.match(source,/\.rp-cube-3d\{[^}]*transform-style:preserve-3d/);
 assert.match(source,/\.rp-cube-side \.rp-cube-3d\{[^}]*rotateY\(-90deg\)/);
 assert.match(source,/\.rp-cube-back \.rp-cube-3d\{[^}]*rotateY\(-180deg\)/);
 assert.match(source,/\.rp-cube-top \.rp-cube-3d\{[^}]*rotateX\(-90deg\)/);
 assert.match(source,/if\(button\.dataset\.sideView\)selectSideView\(button\.dataset\.sideView\)/);
 assert.match(source,/if\(\['side','back','top'\]\.includes\(view\)\)selectSideView\(view\)/);
 assert.match(source,/cube\.classList\.add\('rp-cube-'\+view\)/);
});
test('2D hides 3D guides and the floor grid is positioned across the viewport',()=>{
 assert.match(source,/\.rp-3d-guides\{display:none!important\}/);
 assert.match(source,/\.rp-mode-3d \.rp-3d-guides\{display:block!important\}/);
 assert.match(source,/top:43%/);
 assert.match(source,/\.rp-3d-axis\.y\{width:27%;transform:rotate\(-90deg\)/);
 assert.match(source,/\.rp-3d-axis\.z\{transform:rotate\(90deg\)/);
});
test('camera presets no longer fake camera movement by tilting the character artwork',()=>{
 assert.match(source,/svg\.style\.transform='none'/);
 assert.doesNotMatch(source,/side:'perspective\(900px\) rotateY\(90deg\)'/);
 assert.doesNotMatch(source,/top:'perspective\(900px\) rotateX\(90deg\)'/);
});

test('orientation cube can be operated with keyboard controls',()=>{
 assert.match(source,/production\.addEventListener\('keydown'/);
 assert.match(source,/\['Enter',' '\]\.includes\(event\.key\)/);
 assert.match(source,/face\.click\(\)/);
});

test('viewport starts clean without demo character or imported reference assets',()=>{
 assert.match(source,/canvas\.replaceChildren\(\)/);
 assert.match(source,/const rig=doc\.querySelector\('#rig-overlay'\)/);
 assert.match(source,/ref\.removeAttribute\('src'\)/);
});
test('3D floor is raised to the viewport horizon and XYZ axes use distinct directions',()=>{
 assert.match(source,/top:43%/);
 assert.match(source,/rotate\(-90deg\)/);
 assert.match(source,/rotate\(90deg\)/);
});
test('orientation cube is placed beside the right-side buttons instead of overlaying the main viewport',()=>{
 assert.match(source,/\.rp-side-controls\{display:flex;align-items:center;justify-content:space-between/);
 assert.match(source,/\.rp-orientation-cube\{position:relative/);
 assert.match(source,/data-camera-view="side"/);
 assert.match(source,/data-camera-view="back"/);
 assert.match(source,/data-camera-view="top"/);
 assert.doesNotMatch(source,/MAIN VIEWPORT · CAMERA · GRID/);
 assert.doesNotMatch(source,/class="rp-window-tools"/);
 assert.doesNotMatch(source,/class="rp-camera-views"/);
 assert.match(source,/\.stage-tags\{display:none!important\}/);
});
test('camera toggle remains icon-only and does not add viewport label stickers',()=>{
 assert.doesNotMatch(source,/perspective\(900px\) rotate[XY]/);
 assert.doesNotMatch(source,/>3D Plain</);
 assert.doesNotMatch(source,/<span>Camera<\/span>/);
 assert.doesNotMatch(source,/MAIN VIEWPORT · CAMERA · GRID/);
});


test('professional workspace moves production tabs into a vertical right rail while retaining the bottom timeline dock',()=>{
 assert.match(source,/grid-template-columns:minmax\(0,3fr\) 6px minmax\(210px,1fr\) 58px/);
 assert.match(source,/flex-direction:column!important;align-items:stretch!important/);
 assert.match(source,/root\.insertBefore\(tabs,dock\)/);
 assert.match(source,/\.rp-dock\{grid-column:1\/4!important;grid-row:3/);
});
test('both viewports have compact independently operated semi-transparent orientation cubes',()=>{
 assert.match(source,/rp-main-cube/);
 assert.match(source,/Main viewport orientation cube/);
 assert.match(source,/Main side view/);
 assert.match(source,/data-main-camera-view/);
 assert.match(source,/sideStage\.append\(sideCube\)/);
 assert.match(source,/opacity:\.5!important/);
 assert.match(source,/\.rp-orientation-cube:hover,\.rp-orientation-cube:focus-within\{opacity:1/);
});
test('asset browser is compact and the inner character library is accessed through its Assets panel',()=>{
 assert.match(source,/rp-inner-library/);
 assert.match(source,/grid-template-columns:repeat\(auto-fill,minmax\(112px,1fr\)\)/);
 assert.match(source,/data-inner-panel="sheet"/);
});

test('character pose libraries are nested in collapsible groups inside the right Animation dock',()=>{
 assert.match(source,/data-dock-panel="animation"/);
 assert.match(source,/rp-animation-character-library/);
 for(const label of ['Expressions','Mouth Shapes','Hand Poses','Rigging Guides'])assert.ok(source.includes("label:'"+label+"'"),label+' group missing');
 assert.match(source,/details\.open=group\.label==='Expressions'/);
 assert.match(source,/animationPanel\.prepend\(library\)/);
 assert.match(source,/document\.head\.append\(editorStyle\)/);
 assert.match(source,/details\.append\(section\)/);
 assert.doesNotMatch(source,/assets\.append\(section\)/);
});
test('pose controls are compact round icon switches with a gold selected state',()=>{
 assert.match(source,/border-radius:50%!important;background:#252d30/);
 assert.match(source,/width:40px!important;min-width:40px!important;height:40px!important/);
 assert.match(source,/button\.selected\{border-color:#e0c17d!important;background:#4a3d24/);
 assert.match(source,/button\.selected svg\{stroke:#f0d69e/);
 assert.match(source,/button\.setAttribute\('aria-label',label\)/);
});
test('the character toolkit is hidden from the working canvas after its live controls are moved',()=>{
 assert.match(source,/toolkit\.style\.display='none'/);
 assert.match(source,/const toolkit=editor\.querySelector\('\.toolkit'\)/);
 assert.match(source,/rigging guide/i);
 assert.match(source,/aria-label','Show rigging guides on the canvas'/);
});
test('secondary orientation cube supports all six standard orthographic directions',()=>{
 for(const view of ['front','side','back','left','top','bottom'])assert.ok(source.includes('data-camera-view="'+view+'"'), 'missing '+view+' camera face');
 assert.match(source,/front','side','back','left','top','bottom/);
 assert.match(source,/rp-camera-left/);
 assert.match(source,/rp-camera-bottom/);
});


test('workspace-wide correction reclaims shell spacing and gives the vertical dock usable width',()=>{
 assert.match(source,/padding:6px 8px 8px!important/);
 assert.match(source,/grid-template-columns:minmax\(0,3fr\) 5px minmax\(220px,1fr\) 88px!important/);
 assert.match(source,/grid-template-columns:minmax\(0,1fr\) 72px!important/);
 assert.match(source,/min-height:34px!important;padding:5px 4px!important/);
});
test('native horizontal editor tabs are hidden and pose controls leave the Assets panel',()=>{
 assert.match(source,/tabs\.style\.setProperty\('display','none','important'\)/);
 assert.match(source,/rp-animation-character-library/);
 assert.match(source,/animationPanel\.prepend\(library\)/);
 assert.doesNotMatch(source,/assets\.append\(section\)/);
 assert.match(source,/rp-character-library-section/);
 assert.match(source,/createElementNS\('http:\/\/www\.w3\.org\/2000\/svg','svg'\)/);
});
test('all editor panels and cards share compact spacing rules rather than front-page-only styling',()=>{
 assert.match(source,/\.royalty-inner-panels \.card\{padding:9px!important;margin:0 0 7px!important/);
 assert.match(source,/\.royalty-inner-panels \.tool-section\{padding:7px 0!important/);
 assert.match(source,/\.royalty-inner-panels \.tool-title\{font-size:11px!important/);
});


test('character editor opens blank without the Bobo starter asset or emoji UI glyphs',()=>{
 assert.match(standalone,/prompt: '', name: ''/);
 assert.match(standalone,/No character loaded/);
 assert.doesNotMatch(standalone,/Bobo/);
 assert.doesNotMatch(standalone,/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
});

test('Hide Main hands the main workspace over to the selected production panel instead of leaving blank space',()=>{
 assert.match(source,/rp-main-panel-view/);
 assert.match(source,/rp-main-panel-host/);
 assert.match(source,/window\.enterMainPanelMode/);
 assert.match(source,/window\.exitMainPanelMode/);
 assert.match(source,/data-panel-restore/);
 assert.match(source,/window\.rpMainPanelHost\.append\(panel\)/);
 assert.match(source,/rp-main-hidden \.rp-main-panel-view\{grid-column:1!important/);
 assert.match(source,/rp-main-hidden \.rp-viewport-main/);
});
test('Production dock tabs replace the expanded main workspace content while retaining the right rail',()=>{
 assert.match(source,/function activateDock\(name\)/);
 assert.match(source,/previous=>dock\.append\(previous\)/);
 assert.match(source,/rp-main-panel-host>\.rp-dock-panel/);
 assert.match(source,/rp-main-panel-title/);
});
test('Both viewports display the live scene and camera presets move the 2D scene plane in perspective',()=>{
 assert.match(source,/rp-side-scene/);
 assert.match(source,/rp-side-grid/);
 assert.match(source,/attachSceneObserver/);
 assert.match(source,/\.stage\.rp-camera-side\{transform:perspective/);
 assert.match(source,/\.stage\.rp-camera-top\{transform:perspective/);
 assert.match(source,/rp-main-camera-side \.rp-viewport-main \.rp-frame/);
 assert.match(source,/rp-mode-3d \.rp-viewport-main \.rp-frame/);
});
test('Canvas exposes professional mouse navigation and keyboard shortcuts for select, pan, zoom and fit',()=>{
 assert.match(standalone,/Left click<\/b> Select artwork/);
 assert.match(standalone,/Middle drag<\/b> Pan/);
 assert.match(standalone,/Scroll<\/b> Zoom/);
 assert.match(standalone,/Space \+ drag<\/b> Pan/);
 assert.match(standalone,/data-select-toggle|id="select-toggle"/);
 assert.match(standalone,/if\(key==='v'\)\{setPanMode\(false\)/);
 assert.match(standalone,/else if\(key==='h'\)\{setPanMode\(true\)/);
 assert.match(standalone,/else if\(key==='f'\)/);
 assert.match(standalone,/e.button!==1/);
 assert.match(standalone,/stageEl\.addEventListener\('wheel'/);
 assert.match(standalone,/Selected: Character artwork/);
});
