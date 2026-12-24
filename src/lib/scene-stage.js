export function clampSceneValue(value, min, max, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

export function scenePerspectiveScale(z, focalLength = 1100) {
  const depth = clampSceneValue(z, -900, 650, 0);
  const focal = Math.max(300, Number(focalLength) || 1100);
  return focal / Math.max(200, focal - depth);
}

export function normalizeSceneObject(raw, index = 0) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    id: String(source.id || 'scene-object-' + index),
    name: String(source.name || 'Scene object').slice(0, 80),
    src: typeof source.src === 'string' ? source.src : '',
    x: clampSceneValue(source.x, -1200, 1200, 0),
    y: clampSceneValue(source.y, -900, 900, 0),
    z: clampSceneValue(source.z, -900, 650, -index * 120),
    scale: clampSceneValue(source.scale, 0.1, 4, 1),
    visible: source.visible !== false,
    primary: source.primary === true
  };
}

export function createSceneStage(doc, options = {}) {
  const stage = options.stage || doc.querySelector('.stage');
  if (!stage) throw new Error('Scene Stage requires the character editor stage.');
  if (stage.dataset.sceneStageReady === 'true') return doc.defaultView.royaltySceneStage;

  const storageKey = options.storageKey || 'royalty-2d-scene-stage-v1';
  const style = doc.createElement('style');
  style.id = 'rp-scene-stage-style';
  style.textContent = [
    '.stage{position:relative!important;isolation:isolate!important;overflow:hidden!important;perspective:1100px;perspective-origin:50% 52%;transform-style:preserve-3d}',
    '.stage.rp-mode-3d{perspective:1100px!important;perspective-origin:50% 52%;transform-style:preserve-3d!important}',
    '.stage.rp-mode-2d{perspective:none!important;transform-style:flat!important}',
    '.rp-scene-camera{position:absolute;inset:0;transform-style:preserve-3d;transform:translate3d(var(--scene-cam-x,0px),var(--scene-cam-y,0px),var(--scene-cam-z,0px)) rotateX(var(--scene-rot-x,-9deg)) rotateY(var(--scene-rot-y,0deg));transform-origin:50% 50%;pointer-events:none}',
    '.rp-scene-world{position:absolute;inset:0;transform-style:preserve-3d;pointer-events:none}',
    '.rp-scene-floor{position:absolute;left:-90%;top:55%;width:280%;height:210%;transform-origin:50% 0;transform:rotateX(76deg) translateZ(-220px);background-color:transparent;background-image:linear-gradient(#aab5ba66 1px,transparent 1px),linear-gradient(90deg,#aab5ba66 1px,transparent 1px);background-size:48px 48px;background-position:center top;border-top:1px solid #c3a467aa;box-shadow:0 -12px 28px #171a1d18;pointer-events:auto;cursor:move}',
    '.rp-scene-axis{position:absolute;left:50%;top:57%;height:2px;transform-origin:left center;pointer-events:none;box-shadow:0 0 4px #171a1d66}',
    '.rp-scene-axis-x{width:36%;background:#e35e57}',
    '.rp-scene-axis-z{width:30%;transform:rotate(90deg);background:#6e9fe5}',
    '.rp-scene-object{position:absolute;transform-style:preserve-3d;transform-origin:50% 50%;will-change:transform;pointer-events:auto}',
    '.rp-scene-object-primary{inset:0;width:100%;height:100%;pointer-events:none;transform:translate3d(var(--scene-x,0px),var(--scene-y,0px),var(--scene-z,0px)) scale(var(--scene-scale,1));}',
    '.rp-scene-object-primary #canvas,.rp-scene-object-primary #rig-overlay{pointer-events:auto}',
    '.rp-scene-object-primary #canvas>rect:first-child{pointer-events:none}',
    '.rp-scene-object-image{left:50%;top:50%;width:240px;height:240px;transform:translate(-50%,-50%) translate3d(var(--scene-x,0px),var(--scene-y,0px),var(--scene-z,0px)) scale(var(--scene-scale,1));cursor:grab;touch-action:none}',
    '.rp-scene-object-image:active{cursor:grabbing}',
    '.rp-scene-object-image img{display:block;width:100%;height:100%;object-fit:contain;user-select:none;-webkit-user-drag:none;pointer-events:none}',
    '.rp-scene-object-image.is-selected{outline:1px dashed #c3a467;outline-offset:4px}',
    '.stage.rp-mode-2d{perspective:none!important}',
    '.stage.rp-mode-2d .rp-scene-camera{transform:none!important}',
    '.stage.rp-mode-2d .rp-scene-floor,.stage.rp-mode-2d .rp-scene-axis{display:none!important}',
    '.stage.rp-mode-2d .rp-scene-object-primary{transform:translate3d(var(--scene-x,0px),var(--scene-y,0px),0) scale(var(--scene-scale,1))!important}',
    '.stage.rp-mode-2d .rp-scene-object-image{transform:translate(-50%,-50%) translate3d(var(--scene-x,0px),var(--scene-y,0px),0) scale(var(--scene-scale,1))!important}',
    '.rp-scene-toolbar{display:grid;grid-template-columns:minmax(120px,1fr) minmax(130px,1.2fr) auto;gap:7px;align-items:center;margin:0 0 7px;padding:7px 9px;background:#252c2f;border:1px solid #485154;border-radius:6px;color:#e6e8e8;font:11px Inter,system-ui,sans-serif}',
    '.rp-scene-toolbar label{display:flex;align-items:center;gap:6px;min-width:0;color:#bfc5c5;font-size:10px}',
    '.rp-scene-toolbar select,.rp-scene-toolbar input[type=number]{min-width:0;width:100%;height:26px;padding:3px 6px;background:#171c1f;border:1px solid #4a5355;border-radius:4px;color:#f1f2ef;font:11px Inter,system-ui,sans-serif}',
    '.rp-scene-toolbar input[type=range]{width:100%;min-width:55px;accent-color:#c3a467}',
    '.rp-scene-toolbar button,.rp-scene-toolbar .rp-scene-file-label{min-height:26px;padding:4px 8px;border:1px solid #596366;border-radius:4px;background:#343c3f;color:#e6e8e8;font:600 10px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}',
    '.rp-scene-toolbar button:disabled{opacity:.4;cursor:not-allowed}',
    '.rp-scene-toolbar-more{grid-column:1/-1;display:grid;grid-template-columns:repeat(5,minmax(70px,1fr)) auto auto auto;gap:6px;align-items:center;padding-top:6px;border-top:1px solid #41494b}',
    '.rp-scene-toolbar-more[hidden]{display:none!important}',
    '.rp-scene-toolbar .rp-scene-file{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}',
    '.rp-scene-depth-readout{color:#d8c18f;font-size:10px;white-space:nowrap}',
    '.rp-scene-depth-marks{position:absolute;left:50%;top:0;width:62px;height:100%;transform:rotateX(-76deg);transform-origin:top left;pointer-events:none}',
    '.rp-scene-depth-marks span{position:absolute;left:0;display:block;padding:2px 4px;border-left:1px solid #c3a467;color:#e4d4b1;background:#252c2fbb;font:9px Inter,system-ui,sans-serif;white-space:nowrap}',
    '.rp-scene-parallax{animation:rp-scene-parallax 4.2s ease-in-out infinite alternate}',
    '@keyframes rp-scene-parallax{from{transform:translate3d(calc(var(--scene-cam-x,0px) - 18px),var(--scene-cam-y,0px),var(--scene-cam-z,0px)) rotateX(var(--scene-rot-x,-9deg)) rotateY(var(--scene-rot-y,0deg))}to{transform:translate3d(calc(var(--scene-cam-x,0px) + 18px),calc(var(--scene-cam-y,0px) - 5px),var(--scene-cam-z,0px)) rotateX(var(--scene-rot-x,-9deg)) rotateY(var(--scene-rot-y,0deg))}}',
    '@media(max-width:760px){.rp-scene-toolbar{grid-template-columns:minmax(100px,1fr) minmax(100px,1fr);gap:5px;padding:6px}.rp-scene-toolbar-more{grid-template-columns:repeat(3,minmax(65px,1fr))}.rp-scene-toolbar-more button{width:100%}.rp-scene-object-image{width:170px;height:170px}}',
    '@media(prefers-reduced-motion:reduce){.rp-scene-parallax{animation:none!important}}'
  ].join('\n');
  doc.head.append(style);

  const artIds = ['imported-png-reference', 'rig-deform-preview', 'rig-overlay', 'canvas'];
  const artNodes = artIds.map(id => doc.getElementById(id)).filter(Boolean);
  const camera = doc.createElement('div');
  camera.className = 'rp-scene-camera';
  const world = doc.createElement('div');
  world.className = 'rp-scene-world';
  const floor = doc.createElement('div');
  floor.className = 'rp-scene-floor';
  floor.setAttribute('aria-label', 'Perspective floor grid. Drag to move the scene camera.');
  const axisX = doc.createElement('span');
  axisX.className = 'rp-scene-axis rp-scene-axis-x';
  const axisZ = doc.createElement('span');
  axisZ.className = 'rp-scene-axis rp-scene-axis-z';
  const depthMarks = doc.createElement('div');
  depthMarks.className = 'rp-scene-depth-marks';
  ['Z 0', 'Z -100', 'Z -200', 'Z -400', 'Z -600'].forEach((label, index) => {
    const mark = doc.createElement('span');
    mark.textContent = label;
    mark.style.top = (index * 22) + '%';
    depthMarks.append(mark);
  });
  floor.append(depthMarks);
  world.append(floor, axisX, axisZ);
  camera.append(world);
  stage.insertBefore(camera, stage.firstChild);

  const primary = doc.createElement('div');
  primary.className = 'rp-scene-object rp-scene-object-primary';
  primary.dataset.sceneObject = 'primary-artwork';
  primary.dataset.scenePrimary = 'true';
  artNodes.forEach(node => primary.append(node));
  world.append(primary);

  const toolbar = doc.createElement('section');
  toolbar.className = 'rp-scene-toolbar';
  toolbar.setAttribute('aria-label', 'Scene object placement controls');
  toolbar.innerHTML = '<label>OBJECT <select class="rp-scene-select" aria-label="Selected scene object"></select></label><label>Z DEPTH <input class="rp-scene-z-range" type="range" min="-900" max="650" step="10" value="0"><span class="rp-scene-depth-readout">100%</span></label><button type="button" class="rp-scene-more-toggle" aria-expanded="false">Position +</button><div class="rp-scene-toolbar-more" hidden><label>X <input class="rp-scene-x" type="number" min="-1200" max="1200" step="1" value="0"></label><label>Y <input class="rp-scene-y" type="number" min="-900" max="900" step="1" value="0"></label><label>Z <input class="rp-scene-z" type="number" min="-900" max="650" step="1" value="0"></label><label>Scale <input class="rp-scene-scale" type="number" min="0.1" max="4" step="0.05" value="1"></label><label>Camera X <input class="rp-scene-cam-x" type="range" min="-300" max="300" step="5" value="0"></label><label>Camera Y <input class="rp-scene-cam-y" type="range" min="-220" max="220" step="5" value="0"></label><label>Camera Z <input class="rp-scene-cam-z" type="range" min="-300" max="300" step="5" value="0"></label><label class="rp-scene-file-label">Add 2D object<input class="rp-scene-file" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"></label><button type="button" class="rp-scene-remove">Remove object</button><button type="button" class="rp-scene-parallax-toggle">Parallax preview</button><button type="button" class="rp-scene-reset-camera">Reset camera</button></div>';
  const canvasCard = stage.closest('.canvas-card');
  if (canvasCard) canvasCard.insertBefore(toolbar, stage);

  const $ = selector => toolbar.querySelector(selector);
  const defaultState = {
    version: 1,
    mode: '2d',
    selectedId: 'primary-artwork',
    camera: { x: 0, y: 0, z: 0, view: 'front' },
    parallax: false,
    objects: [{ id: 'primary-artwork', name: 'Character artwork', x: 0, y: 0, z: 0, scale: 1, visible: true, primary: true }]
  };
  let state = defaultState;
  try {
    const saved = JSON.parse(doc.defaultView.localStorage.getItem(storageKey) || 'null');
    if (saved && saved.version === 1) {
      const extras = Array.isArray(saved.objects) ? saved.objects.filter(item => item && item.id !== 'primary-artwork' && typeof item.src === 'string').slice(0, 100).map(normalizeSceneObject) : [];
      const main = normalizeSceneObject((saved.objects || []).find(item => item && item.id === 'primary-artwork') || defaultState.objects[0]);
      state = { ...defaultState, ...saved, camera: { ...defaultState.camera, ...(saved.camera || {}) }, objects: [{ ...main, id: 'primary-artwork', primary: true }, ...extras] };
      state.camera = { x: clampSceneValue(state.camera.x, -300, 300, 0), y: clampSceneValue(state.camera.y, -220, 220, 0), z: clampSceneValue(state.camera.z, -300, 300, 0), view: ['front', 'side', 'back', 'left', 'top', 'bottom'].includes(state.camera.view) ? state.camera.view : 'front' };
      state.selectedId = state.objects.some(item => item.id === state.selectedId) ? state.selectedId : 'primary-artwork';
      state.parallax = Boolean(state.parallax);
    }
  } catch {}
  let drag = null;
  let idCounter = 0;
  const objectNodes = new Map();

  function selectedObject() {
    return state.objects.find(item => item.id === state.selectedId) || state.objects[0];
  }
  function persist() {
    try { doc.defaultView.localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }
  function applyObject(item) {
    const node = objectNodes.get(item.id);
    if (!node) return;
    node.style.setProperty('--scene-x', item.x + 'px');
    node.style.setProperty('--scene-y', item.y + 'px');
    node.style.setProperty('--scene-z', item.z + 'px');
    node.style.setProperty('--scene-scale', String(item.scale));
    node.hidden = !item.visible;
    node.classList.toggle('is-selected', item.id === state.selectedId && !item.primary);
  }
  function applyCamera() {
    camera.style.setProperty('--scene-cam-x', state.camera.x + 'px');
    camera.style.setProperty('--scene-cam-y', state.camera.y + 'px');
    camera.style.setProperty('--scene-cam-z', state.camera.z + 'px');
    const angles = { front: [-9, 0], side: [-9, -90], back: [-9, 180], left: [-9, 90], top: [-78, 0], bottom: [78, 0] };
    const angle = angles[state.camera.view] || angles.front;
    camera.style.setProperty('--scene-rot-x', angle[0] + 'deg');
    camera.style.setProperty('--scene-rot-y', angle[1] + 'deg');
    camera.classList.toggle('rp-scene-parallax', !!state.parallax && state.mode === '3d');
    $('.rp-scene-cam-x').value = String(state.camera.x);
    $('.rp-scene-cam-y').value = String(state.camera.y);
    $('.rp-scene-cam-z').value = String(state.camera.z);
    $('.rp-scene-parallax-toggle').setAttribute('aria-pressed', String(state.parallax));
    $('.rp-scene-parallax-toggle').textContent = state.parallax ? 'Stop parallax' : 'Parallax preview';
  }
  function updateControls() {
    const item = selectedObject();
    const select = $('.rp-scene-select');
    select.replaceChildren();
    state.objects.forEach(object => {
      const option = doc.createElement('option');
      option.value = object.id;
      option.textContent = object.name + (object.primary ? ' · EDITOR' : '');
      select.append(option);
    });
    select.value = item.id;
    $('.rp-scene-x').value = String(item.x);
    $('.rp-scene-y').value = String(item.y);
    $('.rp-scene-z').value = String(item.z);
    $('.rp-scene-z-range').value = String(item.z);
    $('.rp-scene-scale').value = String(item.scale);
    $('.rp-scene-depth-readout').textContent = Math.round(scenePerspectiveScale(item.z) * 100) + '% scale';
    $('.rp-scene-remove').disabled = !!item.primary;
  }
  function choose(id) {
    state.selectedId = id;
    state.objects.forEach(applyObject);
    updateControls();
    persist();
  }
  function addObject(raw) {
    if (state.objects.length >= 101) return { ok: false, reason: 'This scene has reached its 100 imported-object limit.' };
    const src = raw && typeof raw.src === 'string' ? raw.src : '';
    if (!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);/i.test(src) && !/^https?:\/\//i.test(src)) return { ok: false, reason: 'Choose a PNG, JPG, WebP or SVG image.' };
    let objectId = raw.id || 'scene-' + Date.now() + '-' + (++idCounter);
    if (state.objects.some(item => item.id === objectId)) objectId = objectId + '-' + (++idCounter);
    const item = normalizeSceneObject({
      id: objectId,
      name: raw.name || 'Scene object ' + (state.objects.length),
      src,
      x: raw.x ?? ((state.objects.length - 1) * 34),
      y: raw.y ?? 0,
      z: raw.z ?? (-state.objects.length * 120),
      scale: raw.scale ?? 1
    }, state.objects.length);
    const node = doc.createElement('div');
    node.className = 'rp-scene-object rp-scene-object-image';
    node.dataset.sceneObject = item.id;
    const image = doc.createElement('img');
    image.src = item.src;
    image.alt = item.name;
    image.draggable = false;
    node.append(image);
    world.append(node);
    objectNodes.set(item.id, node);
    state.objects.push(item);
    bindObjectDrag(item, node);
    choose(item.id);
    return { ok: true, id: item.id };
  }
  function bindObjectDrag(item, node) {
    node.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      drag = { id: item.id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, originX: item.x, originY: item.y };
      choose(item.id);
      node.setPointerCapture(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
    });
    node.addEventListener('pointermove', event => {
      if (!drag || drag.id !== item.id || drag.pointerId !== event.pointerId) return;
      item.x = clampSceneValue(drag.originX + event.clientX - drag.x, -1200, 1200, 0);
      item.y = clampSceneValue(drag.originY + event.clientY - drag.y, -900, 900, 0);
      applyObject(item);
      updateControls();
    });
    const end = event => {
      if (drag && drag.id === item.id && drag.pointerId === event.pointerId) {
        drag = null;
        persist();
      }
    };
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
  }
  function setMode(mode) {
    state.mode = mode === '3d' ? '3d' : '2d';
    stage.classList.toggle('rp-mode-3d', state.mode === '3d');
    stage.classList.toggle('rp-mode-2d', state.mode === '2d');
    applyCamera();
    persist();
  }
  function setCamera(view) {
    if (!['front', 'side', 'back', 'left', 'top', 'bottom'].includes(view)) view = 'front';
    state.camera.view = view;
    stage.classList.remove('rp-camera-front', 'rp-camera-side', 'rp-camera-back', 'rp-camera-left', 'rp-camera-top', 'rp-camera-bottom');
    stage.classList.add('rp-camera-' + view);
    applyCamera();
    persist();
  }
  function updateSelected(field, value) {
    const item = selectedObject();
    const ranges = { x: [-1200, 1200], y: [-900, 900], z: [-900, 650], scale: [0.1, 4] };
    item[field] = clampSceneValue(value, ranges[field][0], ranges[field][1], item[field]);
    applyObject(item);
    updateControls();
    persist();
  }
  function bindNumber(selector, field) {
    $(selector).addEventListener('change', event => updateSelected(field, event.target.value));
  }
  bindNumber('.rp-scene-x', 'x');
  bindNumber('.rp-scene-y', 'y');
  bindNumber('.rp-scene-z', 'z');
  bindNumber('.rp-scene-scale', 'scale');
  $('.rp-scene-z-range').addEventListener('input', event => updateSelected('z', event.target.value));
  $('.rp-scene-select').addEventListener('change', event => choose(event.target.value));
  $('.rp-scene-more-toggle').addEventListener('click', () => {
    const panel = $('.rp-scene-toolbar-more');
    panel.hidden = !panel.hidden;
    $('.rp-scene-more-toggle').setAttribute('aria-expanded', String(!panel.hidden));
    $('.rp-scene-more-toggle').textContent = panel.hidden ? 'Position +' : 'Position −';
  });
  ['x', 'y', 'z'].forEach(axis => $('.rp-scene-cam-' + axis).addEventListener('input', event => {
    state.camera[axis] = clampSceneValue(event.target.value, axis === 'y' ? -220 : -300, axis === 'y' ? 220 : 300, 0);
    applyCamera();
    persist();
  }));
  $('.rp-scene-remove').addEventListener('click', () => {
    const item = selectedObject();
    if (!item || item.primary) return;
    objectNodes.get(item.id)?.remove();
    objectNodes.delete(item.id);
    state.objects = state.objects.filter(object => object.id !== item.id);
    choose('primary-artwork');
  });
  $('.rp-scene-parallax-toggle').addEventListener('click', () => {
    state.parallax = !state.parallax;
    applyCamera();
    persist();
  });
  $('.rp-scene-reset-camera').addEventListener('click', () => {
    state.camera = { x: 0, y: 0, z: 0, view: 'front' };
    setCamera('front');
    applyCamera();
  });
  $('.rp-scene-file').addEventListener('change', event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type) || file.size > 2_000_000) {
      event.target.value = '';
      return;
    }
    const reader = new doc.defaultView.FileReader();
    reader.onload = () => addObject({ name: file.name.replace(/\.[^.]+$/, ''), src: String(reader.result || '') });
    reader.readAsDataURL(file);
    event.target.value = '';
  });
  floor.addEventListener('pointerdown', event => {
    if (state.mode !== '3d' || event.button !== 0) return;
    drag = { camera: true, pointerId: event.pointerId, x: event.clientX, y: event.clientY, originX: state.camera.x, originY: state.camera.y };
    floor.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
  });
  floor.addEventListener('pointermove', event => {
    if (!drag || !drag.camera || drag.pointerId !== event.pointerId) return;
    state.camera.x = clampSceneValue(drag.originX + event.clientX - drag.x, -300, 300, 0);
    state.camera.y = clampSceneValue(drag.originY + event.clientY - drag.y, -220, 220, 0);
    applyCamera();
  });
  const endCameraDrag = event => {
    if (drag && drag.camera && drag.pointerId === event.pointerId) {
      drag = null;
      persist();
    }
  };
  floor.addEventListener('pointerup', endCameraDrag);
  floor.addEventListener('pointercancel', endCameraDrag);

  const primaryItem = state.objects[0];
  objectNodes.set(primaryItem.id, primary);
  state.objects.slice(1).forEach(item => {
    const node = doc.createElement('div');
    node.className = 'rp-scene-object rp-scene-object-image';
    node.dataset.sceneObject = item.id;
    const image = doc.createElement('img');
    image.src = item.src;
    image.alt = item.name;
    image.draggable = false;
    node.append(image);
    world.append(node);
    objectNodes.set(item.id, node);
    bindObjectDrag(item, node);
  });
  state.objects.forEach(applyObject);
  stage.dataset.sceneStageReady = 'true';
  updateControls();
  setMode(state.mode);
  setCamera(state.camera.view);
  applyCamera();
  return {
    addObject,
    setMode,
    setCamera,
    getState: () => JSON.parse(JSON.stringify(state)),
    select: choose
  };
}
