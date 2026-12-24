import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorkspaceBackup, parseWorkspaceBackup } from '../src/lib/workspace-backups.js';
import { upsertSharedCharacterAsset, sharedCharacterById } from '../src/lib/shared-assets.js';

const js = readFileSync(new URL('../standalone.html', import.meta.url), 'utf8');
const staged = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

test('all required character controls are present', () => {
  for (const value of ['front', 'side', 'back', 'top']) assert.match(js, new RegExp(`data-view="${value}"`));
  for (const value of ['happy', 'surprised', 'sad', 'silly', 'angry']) assert.match(js, new RegExp(`data-expression="${value}"`));
  for (const value of ['REST', 'AI', 'E', 'O', 'U', 'FV', 'MBP', 'L']) assert.match(js, new RegExp(`data-mouth="${value}"`));
  for (const value of ['open', 'fist', 'point', 'wave', 'pinch', 'thumb']) assert.match(js, new RegExp(`data-hand="${value}"`));
});

test('project import is versioned, size-limited, and validated', () => {
  assert.match(js, /format:'royalty2d-project',version:1/);
  assert.match(js, /file\.size>2_000_000/);
  assert.match(js, /function validateProject\(d\)/);
});

test('professional workflow controls are wired in source', () => {
  for (const id of ['undo', 'redo', 'zoom-in', 'zoom-out', 'zoom-fit', 'palette-options']) assert.ok(js.includes(`'${id}'`) || js.includes(`#${id}`) || js.includes(`id="${id}"`), `missing ${id}`);
  assert.match(js, /function undo\(/);
  assert.match(js, /function redo\(/);
  assert.match(js, /function svgStyles\(/);
  assert.match(css, /prefers-reduced-motion/);
});


test('recognizes a boy prompt and selects a distinct human character design', () => {
  assert.match(js, /species=\/\\b\(boy\|man\|male\|guy\|human\|person\|child\|kid\)\\b\//);
  assert.match(js, /species==='boy'/);
  assert.match(js, /Boy character generated from your description/);
});

test('animation lab, audio lip sync, PNG and 3D controls are present', async () => {
  const source = js;
  for (const id of ['motion-preset','play-motion','add-keyframe','export-keyframes','preview-3d','lip-audio-file','mic-lipsync','export-png']) {
    assert.ok(source.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(source, /createMediaElementSource/);
  assert.match(source, /getUserMedia/);
  assert.match(source, /image\/png/);
});


test('the shared Animation Engine has exactly one workspace navigation entry', () => {
  const shell = readFileSync(new URL('../src/workspaces.js', import.meta.url), 'utf8');
  const animationEntries = shell.match(/<button\b(?=[^>]*\bdata-view="animation")(?=[^>]*\baria-label="Animation Engine")[^>]*>/g) ?? [];
  assert.equal(animationEntries.length, 1, 'the shell must expose exactly one Animation Engine navigation button');
  assert.match(shell, /<section\b(?=[^>]*\bdata-pane="animation")/, 'the shared Animation Engine workspace pane must exist');
  assert.doesNotMatch(js, /id="jump-animation"|animation-shortcut/, 'the legacy duplicate Character Forge shortcut must stay removed');
});

 test('PNG import automatically creates a fitted starter rig and animation clips', async () => { const source = js; assert.match(source, /function autoRigFromPng/); assert.match(source, /function generateStarterAnimation/); assert.match(source, /Auto-rig PNG/); assert.match(source, /autoRigFromPng\(img\);generateStarterAnimation\(\)/); });

test('single PNG can generate a set of transparent rig-aligned body-part masks', () => {
  assert.match(js, /id="generate-body-parts"/);
  assert.match(js, /function bodyPartShapes\(/);
  assert.match(js, /function makeBodyPartCanvas\(/);
  assert.match(js, /function generateAllBodyParts\(/);
  const generator = js.slice(js.indexOf('function generateAllBodyParts('), js.indexOf("function downloadBodyPart"));
  assert.match(generator, /generateStarterAnimation\(\)/, 'Generate All Body Parts also creates starter animation clips');
  assert.match(generator, /drawRig\(\)/, 'Generate All Body Parts displays the fitted skeleton rig');
  assert.match(js, /left_upper_arm/);
  assert.match(js, /right_thigh/);
  assert.match(js, /download-all-parts/);
});


test('canvas zoom and pan controls move imported PNG, vector art, and rig together', () => {
  for (const id of ['zoom-in','zoom-out','zoom-fit','pan-toggle','zoom-level']) assert.ok(js.includes(`id="${id}"`), `missing ${id}`);
  assert.match(js, /function updateCanvasViewport\(/);
  assert.match(js, /stageEl\.addEventListener\('pointermove'/);
  assert.match(js, /stageEl\.addEventListener\('wheel'/);
  assert.match(css, /#imported-png-reference\{transform:translate/);
});


test('generated body parts can be downloaded together in a self-contained ZIP with rig metadata', () => {
  assert.ok(js.includes('Download body parts ZIP'));
  assert.ok(js.includes('function makeZip(files)'));
  assert.ok(js.includes('downloadGeneratedPartsZip'));
  assert.ok(js.includes("body_parts/${part.name}.png"));
  assert.ok(js.includes("name:'rig.json'"));
});


test('standalone app includes the body-part shape function used by Generate All Body Parts', () => {
  const standalone = readFileSync(new URL('../standalone.html', import.meta.url), 'utf8');
  assert.match(standalone, /function bodyPartShapes\(\)/);
  assert.match(standalone, /function generateAllBodyParts\(\)/);
  assert.match(standalone, /const shapes=bodyPartShapes\(\)/);
  assert.match(standalone, /Body-part generation failed:/);
  assert.match(standalone, /if\(generateAllBodyParts\(\)\)downloadGeneratedPartsZip\(\)/);
});


test('bodyPartShapes produces all 16 expected body-part masks from rig joints', async () => {
  const vm = await import('node:vm');
  const match = js.match(/function bodyPartShapes\(\)\{[\s\S]*?\n\}/);
  assert.ok(match, 'bodyPartShapes function should be defined');
  const rigPoints = {
    head:[200,72], neck:[200,125], chest:[200,158], pelvis:[200,235],
    lShoulder:[157,151], lElbow:[125,195], lWrist:[102,237],
    rShoulder:[243,151], rElbow:[275,195], rWrist:[298,237],
    lHip:[180,240], lKnee:[170,300], lAnkle:[162,354],
    rHip:[220,240], rKnee:[230,300], rAnkle:[238,354]
  };
  const context = { rigPoints, pngRigBounds:{x:100,y:20,width:200,height:340} };
  const fn = vm.runInNewContext(`${match[0]}; bodyPartShapes;`, context);
  const names = fn().map(([name]) => name);
  assert.equal(names.length, 16);
  for (const name of ['head','torso','pelvis','left_upper_arm','left_forearm','left_hand','right_upper_arm','right_forearm','right_hand','left_thigh','left_shin','left_foot','right_thigh','right_shin','right_foot']) assert.ok(names.includes(name), `missing ${name}`);
});

test('AI Character Forge exposes 2D and 3D modes and sends prompts to the secure backend', () => {
  for (const id of ['ai-character-prompt','ai-style','ai-framing','ai-background','ai-quality','ai-generate','ai-results']) assert.ok(js.includes(`id="${id}"`), `missing ${id}`);
  assert.match(js, /classic professional 2D cartoon illustration/);
  assert.match(js, /high-end stylized 3D animated feature-film character/);
  assert.match(js, /\/api\/character\/generate/);
  assert.match(js, /Use in Character Canvas/);
});

test('AI generation preserves 2D, 3D, automatic routing, and 1–4 variations', () => {
  assert.match(js, /<option value="2d">/);
  assert.match(js, /<option value="3d">/);
  assert.match(js, /<option value="both" selected>/);
  for (const count of ['1','2','3','4']) assert.match(js, new RegExp('<option value="' + count + '"'));
  assert.match(js, /const apiStyle=style==='both'\?'auto':style/);
  assert.match(js, /n:variations/);
  const worker = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  assert.match(worker, /supportedStyles: \["2d", "3d", "auto"\]/);
  assert.match(js, /autoRigFromPng\(img\);generateStarterAnimation\(\)/);
});

test('AI Worker keeps provider credentials server-side and validates prompt and origin', async () => {
  const worker = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  assert.match(worker, /env\.AI/);
  assert.match(worker, /env\.AI\.run/);
  assert.match(worker, /@cf\/black-forest-labs\/flux-1-schnell/);
  assert.match(worker, /prompt\.length > MAX_PROMPT_LENGTH/);
  assert.match(worker, /access-control-allow-origin/);
  assert.doesNotMatch(js, /OPENAI_API_KEY/);
  assert.match(worker, /mimeType: "image\/jpeg"/);
});


const workspaces = readFileSync(new URL('../src/workspaces.js', import.meta.url), 'utf8');
const backupCodec = readFileSync(new URL('../src/lib/workspace-backups.js', import.meta.url), 'utf8');

test('Film and Game workspaces support portable, validated project backups', () => {
  assert.match(backupCodec, /WORKSPACE_BACKUP_FORMAT = 'royalty-studio-workspaces'/);
  assert.match(backupCodec, /WORKSPACE_BACKUP_VERSION = 3/);
  assert.match(workspaces, /Export workspace backup/);
  assert.match(workspaces, /Import workspace backup/);
  assert.match(workspaces, /Interactive level map/);
  assert.match(workspaces, /data-map-cell/);
  for (const tile of ['grass', 'water', 'road', 'building', 'tree', 'mountain', 'treasure', 'npc', 'portal']) assert.ok(workspaces.includes(`data-brush=\"${tile}\"`), `missing map brush: ${tile}`);
  for (const id of ['scene-location', 'scene-characters', 'scene-background', 'scene-props', 'scene-camera', 'scene-dialogue', 'scene-audio']) assert.ok(workspaces.includes(`id=\"${id}\"`), `missing scene production field: ${id}`);
  assert.match(workspaces, /file\.size>1_000_000/);
  assert.match(workspaces, /await file\.text\(\)/);
  assert.match(workspaces, /Array\.isArray\(parsed\.films\)/);
  assert.match(workspaces, /Array\.isArray\(parsed\.worlds\)/);
  assert.match(workspaces, /renderFilms\(\);renderWorlds\(\)/);
  assert.match(workspaces, /royalty-studio-workspace-backup\.json/);
});


test('workspace backup codec round-trips Film and Game projects safely', () => {
  const original = {
    films: [{ id: 'film-1', name: 'The Journey', scenes: [{ id: 'scene-1', name: 'Opening', location: 'Chipata', characters: 'Explorer, guide', background: 'Mountain village', props: 'Map, lantern', camera: 'Wide establishing shot', dialogue: 'We begin here.', audio: 'Orchestral theme', notes: 'A new world', duration: 4 }] }],
    worlds: [{ id: 'world-1', name: 'Discovery World', levels: [{ id: 'level-1', name: 'The Valley', type: 'Exploration', map: ['grass', 'water', ...Array(94).fill('grass')] }] }],
    selectedFilm: 'film-1',
    selectedWorld: 'world-1',
    selectedLevel: 'level-1'
  };
  const backup = createWorkspaceBackup(original, '2026-12-24T00:00:00.000Z');
  assert.equal(backup.format, 'royalty-studio-workspaces');
  assert.equal(backup.version, 3);
  assert.deepEqual(parseWorkspaceBackup(JSON.parse(JSON.stringify(backup))), original);
});

test('workspace backup codec rejects malformed and oversized project collections', () => {
  assert.throws(() => parseWorkspaceBackup({ app: 'Other App', films: [], worlds: [] }), /not a Royalty 2D Studio/);
  assert.throws(() => parseWorkspaceBackup({ app: 'Royalty 2D Studio', films: [], worlds: 'invalid' }), /missing or exceeds/);
  assert.throws(() => parseWorkspaceBackup({ format: 'royalty-studio-workspaces', films: Array(201).fill({}), worlds: [] }), /missing or exceeds/);
  assert.throws(() => parseWorkspaceBackup({ format: 'royalty-studio-workspaces', films: [{ id: 'x', scenes: 'invalid' }], worlds: [] }), /invalid or too many scenes/);
});

test('workspace backup codec sanitizes labels and recovers missing selections', () => {
  const restored = parseWorkspaceBackup({
    format: 'royalty-studio-workspaces',
    films: [{ id: 'f1', name: 'F'.repeat(100), scenes: [{ name: 'S'.repeat(100) }] }],
    worlds: [{ id: 'w1', name: 'W', levels: [] }],
    selectedFilm: 'missing',
    selectedWorld: 'missing'
  }, () => 'generated-id');
  assert.equal(restored.films[0].name.length, 70);
  assert.equal(restored.films[0].scenes[0].name.length, 70);
  assert.equal(restored.films[0].scenes[0].id, 'generated-id');
  assert.equal(restored.selectedFilm, 'f1');
  assert.equal(restored.selectedWorld, 'w1');
});


test('Vite entry point mounts the complete Character Forge and preserves the AI worker editor', () => {
  assert.match(staged, /standalone\.html/);
  assert.match(staged, /royalty-character-forge-frame/);
  assert.match(js, /function autoRigFromPng/);
  assert.match(js, /function generateStarterAnimation/);
  assert.match(js, /\/api\/character\/generate/);
  assert.match(js, /ai-style/);
  assert.match(js, /3d/);
});


test('game tilemap editor saves and restores a 12 by 8 map', () => {
  const codec = parseWorkspaceBackup(createWorkspaceBackup({
    films: [],
    worlds: [{ id: 'world-1', name: 'Discovery World', levels: [{ id: 'level-1', name: 'The Valley', type: 'Exploration', map: ['water', ...Array(95).fill('grass')] }] }],
    selectedWorld: 'world-1',
    selectedLevel: 'level-1'
  }));
  const level = codec.worlds[0].levels[0];
  assert.equal(level.map.length, 96);
  assert.equal(level.map[0], 'water');
  assert.equal(level.map[95], 'grass');
  assert.equal(codec.selectedLevel, 'level-1');
});

test('game tilemap backup sanitizes unknown tile types and missing selections', () => {
  const codec = parseWorkspaceBackup({
    format: 'royalty-studio-workspaces',
    films: [],
    worlds: [{ id: 'world-1', name: 'World', levels: [{ id: 'level-1', name: 'Level', type: 'Exploration', map: ['lava'] }] }],
    selectedWorld: 'world-1',
    selectedLevel: 'missing'
  });
  assert.equal(codec.worlds[0].levels[0].map.length, 96);
  assert.equal(codec.worlds[0].levels[0].map[0], 'grass');
  assert.equal(codec.selectedLevel, 'level-1');
});


test('production entry mounts the full Forge and separate Film and Game workspaces', () => {
  assert.match(workspaces, /FILM ANIMATION WORKSPACE/);
  assert.match(workspaces, /GAME DEVELOPMENT WORKSPACE/);
  assert.match(workspaces, /film-preview/);
  assert.match(workspaces, /playtest-map/);
  assert.match(workspaces, /MediaRecorder/);
  assert.match(workspaces, /id="playtest-start"/);
});


test('shared character assets sync from Forge into both production workspaces', () => {
  const asset = { id: 'character-bobo', name: 'Bobo', prompt: 'Purple dragon', style: 'cute', view: 'front', svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' };
  const library = upsertSharedCharacterAsset([], asset);
  assert.equal(library.length, 1);
  assert.equal(sharedCharacterById(library, 'character-bobo').name, 'Bobo');
  assert.equal(upsertSharedCharacterAsset(library, { ...asset, name: 'Bobo Updated' }).length, 1);
  assert.equal(upsertSharedCharacterAsset(library, { ...asset, svg: '<script>bad</script>' }).length, 1);
  assert.match(workspaces, /ROYALTY_CHARACTER_ASSET_UPSERT/);
  assert.match(workspaces, /Add to selected film/);
  assert.match(workspaces, /Set as game character/);
  assert.match(js, /publishSharedCharacterAsset/);
});

test('workspace backups retain shared character artwork and scene assignments', () => {
  const original = { films: [{ id: 'f', name: 'Film', scenes: [{ id: 's', name: 'Scene', characterIds: ['character-bobo'] }] }], characters: [{ id: 'character-bobo', name: 'Bobo', svg: '<svg></svg>' }], worlds: [{ id: 'w', name: 'World', characterId: 'character-bobo', levels: [] }], selectedFilm: 'f', selectedWorld: 'w', selectedLevel: null };
  const restored = parseWorkspaceBackup(JSON.parse(JSON.stringify(createWorkspaceBackup(original))));
  assert.equal(restored.characters[0].name, 'Bobo');
  assert.deepEqual(restored.films[0].scenes[0].characterIds, ['character-bobo']);
  assert.equal(restored.worlds[0].characterId, 'character-bobo');
});


test('production toolbar uses one accessible Save menu and compact named dock tabs', () => {
  const production = readFileSync(new URL('../src/production-workspace.js', import.meta.url), 'utf8');
  assert.match(production, /data-save-menu-toggle/);
  assert.match(production, /Save Project/);
  assert.match(production, /Save as PNG/);
  assert.match(production, /Save as SVG/);
  assert.match(production, /data-editor-action="export-png-top"/);
  assert.match(production, /aria-label="Smart asset library"/);
  assert.match(production, /SMART ASSET LIBRARY/);
  assert.match(production, /✓ Approve/);
  assert.match(production, /＋ Add to Scene/);
  assert.match(production, /rp-save-menu-popover/);
  assert.ok(production.includes('#export-png-top,#export{display:none!important}'));
});

test('workspace navigation and shared libraries have clear visual labels and icon cues', () => {
  const workspaces = readFileSync(new URL('../src/workspaces.js', import.meta.url), 'utf8');
  assert.match(workspaces, /data-view="film"/);
  assert.match(workspaces, /data-view="game"/);
  assert.match(workspaces, /shared-character-library/);
  assert.match(workspaces, /title="Film Animation">🎬 Film/);
  assert.match(workspaces, /#shared-character-library \.royalty-item>span:before/);
  assert.match(workspaces, /royalty-info-panel/);
  assert.match(workspaces, /✓ Select/);
  assert.match(workspaces, /✕ Remove/);
  assert.match(workspaces, /▶ Select/);
});
