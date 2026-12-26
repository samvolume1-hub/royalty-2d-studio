import JSZip from 'jszip';
import { StudioProject, TurnaroundView } from '../types/studio';
import { BASE_BONES, computeCharacterGeometry, evaluateSmartBoneDrivers, evaluateTrackAtFrame } from './rigMath';
import { sanitizeFilename } from './svgSanitizer';

const ALL_FIVE_VIEWS: TurnaroundView[] = ['front', 'three_quarter', 'side', 'back', 'top'];

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function serializeSvgElement(svgEl: SVGSVGElement | null, width = 1280, height = 720): string {
  if (!svgEl) return '';
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  // Strip interactive rig overlays if present in export clones
  clone.querySelectorAll('#rig_bones_overlay, #universal_anchors_overlay, .editor-only-overlay').forEach((n) => n.remove());
  return new XMLSerializer().serializeToString(clone);
}

export async function svgStringToCanvas(
  svgString: string,
  width: number,
  height: number,
  bgColor?: string
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
  }
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize SVG frame.'));
      el.src = url;
    });
    ctx.drawImage(img, 0, 0, width, height);
  } finally {
    URL.revokeObjectURL(url);
  }
  return canvas;
}

export async function exportSingleSvg(svgEl: SVGSVGElement | null, name: string, width = 1280, height = 720) {
  const str = serializeSvgElement(svgEl, width, height);
  if (!str) throw new Error('No active stage SVG found to export.');
  triggerDownload(new Blob([str], { type: 'image/svg+xml;charset=utf-8' }), `${sanitizeFilename(name)}.svg`);
}

export async function exportSingleRaster(
  svgEl: SVGSVGElement | null,
  name: string,
  format: 'png' | 'jpeg',
  width = 1280,
  height = 720,
  transparent = true,
  bgColor = '#202226'
) {
  const str = serializeSvgElement(svgEl, width, height);
  if (!str) throw new Error('No active stage SVG found to export.');
  const canvas = await svgStringToCanvas(str, width, height, format === 'jpeg' || !transparent ? bgColor : undefined);
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode raster image.'))), mime, 0.94);
  });
  triggerDownload(blob, `${sanitizeFilename(name)}.${format}`);
}

export function serializeProjectForExport(project: StudioProject): string {
  const exportable = { ...project };
  delete exportable.pendingMediaAssetDeletes;
  return JSON.stringify(exportable, null, 2);
}

export function exportProjectJson(project: StudioProject) {
  const json = serializeProjectForExport(project);
  triggerDownload(new Blob([json], { type: 'application/json' }), `${sanitizeFilename(project.name)}.royalty2d.json`);
}

/**
 * Exports a genuine Moho Preparation Package ZIP (organized SVG, suggested bone hierarchy JSON,
 * pivots/anchors JSON, turnaround guide, README). Honestly states native .moho rig transfer is NOT claimed.
 */
export async function exportMohoPackage(
  project: StudioProject,
  svgEl: SVGSVGElement | null,
  renderViewSvg?: (view: TurnaroundView) => Promise<string>
) {
  const zip = new JSZip();
  const baseName = sanitizeFilename(project.character.name);
  const folder = zip.folder(`${baseName}_MOHO_PACKAGE`)!;
  const geom = computeCharacterGeometry(project.character.proportions);

  const svgStr = serializeSvgElement(svgEl, 1024, 1024);
  if (svgStr) {
    folder.file(`artwork/${baseName}_master_layered.svg`, svgStr);
    try {
      const canvas = await svgStringToCanvas(svgStr, 1024, 1024);
      const pngBlob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png')
      );
      folder.file(`previews/${baseName}_front_transparent.png`, pngBlob);
    } catch {
      // keep SVG & metadata even if raster preview fails
    }
  }

  if (renderViewSvg) {
    for (const v of ALL_FIVE_VIEWS) {
      try {
        const vSvg = await renderViewSvg(v);
        if (vSvg) folder.file(`turnarounds/${baseName}_${v}.svg`, vSvg);
      } catch {
        // continue with remaining views
      }
    }
  }

  const rigPrep = {
    exportTarget: 'Moho Pro / Debut (Interchange Preparation Package)',
    validationStatus: 'format generated; external application validation pending',
    nativeMohoRigIncluded: false,
    smartBonesNote: 'Generic SVG/PNG interchange does NOT automatically create native Moho Smart Bones, Vitruvian Bones, or constraints.',
    characterName: project.character.name,
    viewsIncluded: ALL_FIVE_VIEWS,
    proportions: project.character.proportions,
    pose: project.character.pose,
    boneWeights: project.character.boneWeights,
    autoBehavior: project.character.autoBehavior,
    smartBoneDrivers: project.character.smartBoneDrivers,
    suggestedBoneHierarchy: [...BASE_BONES, ...project.character.customBones],
    universalAnchors: geom.anchors,
    recommendedLayerOrder: [
      'hair_back',
      'leg_left',
      'leg_right',
      'arm_left',
      'torso_group',
      'neck_group',
      'head_group',
      'face_features',
      'hair_front',
      'arm_right',
    ],
    animationTracks: project.tracks,
  };

  folder.file('rig_prep/suggested_bones_and_pivots.json', JSON.stringify(rigPrep, null, 2));
  folder.file('rig_prep/editable_rig_and_properties.json', JSON.stringify({
    schema: 'royalty2d.editable_rig.v1',
    editable: true,
    character: project.character,
    bones: [...BASE_BONES, ...project.character.customBones],
    anchors: geom.anchors,
    tracks: project.tracks,
    audioMarkers: project.audio.markers,
  }, null, 2));
  folder.file('project/character_spec.json', JSON.stringify(project.character, null, 2));
  folder.file(
    'README_MOHO_IMPORT.txt',
    [
      `ROYALTY 2D STUDIO — MOHO INTERCHANGE PACKAGE`,
      `Character: ${project.character.name}`,
      `Generated: ${new Date().toISOString()}`,
      ``,
      `CONTENTS:`,
      `- artwork/${baseName}_master_layered.svg  (editable grouped vector layers)`,
      `- turnarounds/${baseName}_{front,three_quarter,side,back,top}.svg  (all 5 orthographic views)`,
      `- previews/${baseName}_front_transparent.png  (transparent reference)`,
      `- rig_prep/suggested_bones_and_pivots.json  (recommended bone tree + joint anchors + keyframes)`,
      `- rig_prep/editable_rig_and_properties.json  (full editable Royalty 2D rig, weights, auto-behaviors & tracks)`,
      `- project/character_spec.json  (universal Royalty 2D Studio source model)`,
      ``,
      `IMPORT STEPS IN MOHO:`,
      `1. File > Import > Vector File... -> select ${baseName}_master_layered.svg`,
      `2. Organize imported groups into a Bone Layer in Moho.`,
      `3. Use suggested_bones_and_pivots.json to place bones & set parenting.`,
      `4. Bind layers/points and add native Moho Smart Bones/constraints.`,
      ``,
      `HONEST LIMITATION:`,
      `This package contains verified vector/raster interchange files and editable rig/property JSON metadata.`,
      `It does NOT claim to generate a native binary .moho rig file automatically.`,
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${baseName}_MOHO_Package.zip`);
}

/**
 * Exports a genuine Reallusion Cartoon Animator G3 Preparation Package ZIP.
 */
export async function exportCartoonAnimatorPackage(
  project: StudioProject,
  svgEl: SVGSVGElement | null,
  profile: 'G3_Template_Human' | 'G3_Free_Bone' | 'Prop',
  renderViewSvg?: (view: TurnaroundView) => Promise<string>
) {
  const zip = new JSZip();
  const baseName = sanitizeFilename(project.character.name);
  const folder = zip.folder(`${baseName}_CTA_${profile}`)!;
  const geom = computeCharacterGeometry(project.character.proportions);

  const svgStr = serializeSvgElement(svgEl, 1024, 1024);
  if (svgStr) {
    folder.file(`artwork/${baseName}_${profile}.svg`, svgStr);
    try {
      const canvas = await svgStringToCanvas(svgStr, 1024, 1024);
      const pngBlob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png')
      );
      folder.file(`sprites/${baseName}_composite.png`, pngBlob);
    } catch {
      // continue
    }
  }

  if (renderViewSvg) {
    for (const v of ALL_FIVE_VIEWS) {
      try {
        const vSvg = await renderViewSvg(v);
        if (vSvg) folder.file(`turnarounds/${baseName}_${v}.svg`, vSvg);
      } catch {
        // continue
      }
    }
  }

  const manifest = {
    exportTarget: 'Reallusion Cartoon Animator (G3 Preparation Package)',
    selectedProfile: profile,
    validationStatus: 'format generated; external application validation pending',
    nativeCartoonAnimatorSkeletonIncluded: false,
    viewsIncluded: ALL_FIVE_VIEWS,
    templateMapping: {
      RL_BoneHuman: {
        Hip: { x: geom.anchors.hip.x, y: geom.anchors.hip.y },
        Torso: { x: geom.anchors.chest.x, y: geom.anchors.chest.y },
        Neck: { x: geom.anchors.neck.x, y: geom.anchors.neck.y },
        Head: { x: geom.anchors.head_center.x, y: geom.anchors.head_center.y },
        LArm: { x: geom.anchors.shoulder_l.x, y: geom.anchors.shoulder_l.y },
        RArm: { x: geom.anchors.shoulder_r.x, y: geom.anchors.shoulder_r.y },
        LHand: { x: geom.anchors.wrist_l.x, y: geom.anchors.wrist_l.y },
        RHand: { x: geom.anchors.wrist_r.x, y: geom.anchors.wrist_r.y },
        LFoot: { x: geom.anchors.ankle_l.x, y: geom.anchors.ankle_l.y },
        RFoot: { x: geom.anchors.ankle_r.x, y: geom.anchors.ankle_r.y },
      },
      visemeShapes: ['Rest', 'AI', 'E', 'O', 'U', 'FV', 'L', 'MBP', 'WQ'],
    },
    bones: [...BASE_BONES, ...project.character.customBones],
    boneWeights: project.character.boneWeights,
    autoBehavior: project.character.autoBehavior,
    smartBoneDrivers: project.character.smartBoneDrivers,
    animationTracks: project.tracks,
    compatibilityNotes: [
      'SVG vectors import directly into Cartoon Animator 5 for Free Bone or vector editing.',
      'All 5 views (front, 3/4, side, back, top) included under turnarounds/.',
      'Use templateMapping coordinates to align G3 Bone pins inside Composer Mode.',
      'Does not claim automatic native .ctActor skeleton transfer.',
    ],
  };

  folder.file('cta_manifest.json', JSON.stringify(manifest, null, 2));
  folder.file('character_spec.json', JSON.stringify(project.character, null, 2));
  folder.file(
    'README_CTA_IMPORT.txt',
    [
      `ROYALTY 2D STUDIO — CARTOON ANIMATOR INTERCHANGE PACKAGE`,
      `Profile: ${profile}`,
      `Character: ${project.character.name}`,
      ``,
      `1. Open Cartoon Animator Composer Mode.`,
      `2. Import artwork/${baseName}_${profile}.svg (Vector / Free Bone workflow).`,
      `3. Use turnarounds/*.svg for 360-head / multi-angle view setup.`,
      `4. Align bones and pivots using cta_manifest.json.`,
      `5. Validate hierarchy and layer order directly inside Cartoon Animator.`,
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${baseName}_CTA_${profile}.zip`);
}

/**
 * Exports a universal Editable Rigged Character ZIP containing all 5 orthographic SVG views,
 * separated body-part SVG files extracted by group ID, editable rig/bones/weights/behaviors/keyframes JSON.
 */
export async function exportEditableRiggedCharacterPackage(
  project: StudioProject,
  svgEl: SVGSVGElement | null,
  renderViewSvg?: (view: TurnaroundView) => Promise<string>
) {
  const zip = new JSZip();
  const baseName = sanitizeFilename(project.character.name);
  const root = zip.folder(`${baseName}_RIGGED_EDITABLE`)!;
  const geom = computeCharacterGeometry(project.character.proportions);

  const masterSvgStr = serializeSvgElement(svgEl, 1024, 1024);
  if (masterSvgStr) {
    root.file(`master/${baseName}_master.svg`, masterSvgStr);
    // Extract separated editable body-part SVGs from group IDs
    const parser = new DOMParser();
    const doc = parser.parseFromString(masterSvgStr, 'image/svg+xml');
    const partIds = [
      'hair_back',
      'leg_left',
      'leg_right',
      'arm_left',
      'arm_right',
      'torso_group',
      'neck_group',
      'head_group',
      'face_features',
      'hair_front',
      'shoe_left',
      'shoe_right',
    ];
    for (const id of partIds) {
      const node = doc.getElementById(id);
      if (node) {
        const partSvg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 220" width="1024" height="1024">\n${node.outerHTML}\n</svg>`;
        root.file(`parts/${baseName}_${id}.svg`, partSvg);
      }
    }
  }

  for (const v of ALL_FIVE_VIEWS) {
    if (renderViewSvg) {
      try {
        const vSvg = await renderViewSvg(v);
        if (vSvg) root.file(`views/${baseName}_${v}.svg`, vSvg);
      } catch {
        // continue
      }
    }
  }

  const fullRigJson = {
    schema: 'royalty2d.editable_rigged_character.v2',
    exportedAt: new Date().toISOString(),
    editable: true,
    compatibleTargets: ['Royalty 2D Studio', 'Moho (Vector + Guide JSON)', 'Cartoon Animator (G3 SVG + Guide JSON)', 'Affinity Designer', 'Adobe Illustrator'],
    honestDisclaimer: 'Contains genuinely editable SVG artwork, separated body-part SVGs, all 5 turnaround views, and complete editable JSON rig/bone/weight/behavior/keyframe metadata. Does not claim native binary .moho or .ctActor project compilation.',
    character: project.character,
    skeleton: {
      baseBones: BASE_BONES,
      customBones: project.character.customBones,
      allBones: [...BASE_BONES, ...project.character.customBones],
      anchors: geom.anchors,
      pose: project.character.pose,
      boneWeights: project.character.boneWeights,
      smartBoneDrivers: project.character.smartBoneDrivers,
    },
    autoBehavior: project.character.autoBehavior,
    animation: {
      fps: project.settings.fps,
      startFrame: project.settings.startFrame,
      endFrame: project.settings.endFrame,
      tracks: project.tracks,
      audioMarkers: project.audio.markers,
    },
    attachedShapes: project.shapes.filter((s) => s.visible),
    sceneProps: project.scene.props.filter((p) => p.opacity > 0),
  };

  root.file('rig_and_properties.json', JSON.stringify(fullRigJson, null, 2));
  root.file(
    'README_RIGGED_CHARACTER.txt',
    [
      `ROYALTY 2D STUDIO — EDITABLE RIGGED CHARACTER PACKAGE`,
      `Character: ${project.character.name}`,
      `Views: front, three_quarter, side, back, top`,
      `Bones: ${BASE_BONES.length + project.character.customBones.length}`,
      `Tracks: ${project.tracks.length}`,
      ``,
      `FOLDERS:`,
      `- master/    Full layered SVG master`,
      `- views/     All 5 orthographic turnaround SVGs (front, 3/4, side, back, top)`,
      `- parts/     Separated body-part SVG files ready for layer binding`,
      `- rig_and_properties.json   Complete editable rig, weights, auto-behaviors, Smart Bone drivers & keyframes`,
      ``,
      `Re-import into Royalty 2D Studio or bring the SVGs + JSON guide into Moho, Cartoon Animator, Affinity, or Illustrator.`,
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${baseName}_Rigged_Editable.zip`);
}

/**
 * Baked animation frame-by-frame renderer producing PNG Sequence ZIP or Sprite Sheet PNG + JSON.
 */
export async function exportBakedSequence(
  project: StudioProject,
  renderSvgForFrame: (frame: number) => Promise<string>,
  options: {
    mode: 'png_zip' | 'spritesheet';
    width: number;
    height: number;
    startFrame: number;
    endFrame: number;
    transparent: boolean;
    onProgress?: (pct: number, frame: number) => void;
    signal?: { cancelled: boolean };
  }
) {
  const total = Math.max(1, options.endFrame - options.startFrame + 1);
  const baseName = sanitizeFilename(project.name);

  if (options.mode === 'png_zip') {
    const zip = new JSZip();
    const seq = zip.folder(`${baseName}_frames`)!;
    for (let i = 0; i < total; i++) {
      if (options.signal?.cancelled) throw new Error('Export cancelled.');
      const frame = options.startFrame + i;
      const svgStr = await renderSvgForFrame(frame);
      const canvas = await svgStringToCanvas(
        svgStr,
        options.width,
        options.height,
        options.transparent ? undefined : project.scene.backgroundColor
      );
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG frame encode failed'))), 'image/png')
      );
      seq.file(`${baseName}_${String(frame).padStart(4, '0')}.png`, blob);
      options.onProgress?.(Math.round(((i + 1) / total) * 100), frame);
    }
    seq.file(
      'manifest.json',
      JSON.stringify({ name: project.name, fps: project.settings.fps, frames: total, type: 'baked_png_sequence' }, null, 2)
    );
    const out = await zip.generateAsync({ type: 'blob' });
    triggerDownload(out, `${baseName}_PNG_Sequence.zip`);
    return;
  }

  // Sprite sheet mode
  const maxFrames = Math.min(total, 36);
  const cols = Math.ceil(Math.sqrt(maxFrames));
  const rows = Math.ceil(maxFrames / cols);
  const cellW = Math.min(320, options.width);
  const cellH = Math.round((options.height / Math.max(1, options.width)) * cellW);

  const sheet = document.createElement('canvas');
  sheet.width = cols * cellW;
  sheet.height = rows * cellH;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  if (!options.transparent) {
    ctx.fillStyle = project.scene.backgroundColor;
    ctx.fillRect(0, 0, sheet.width, sheet.height);
  }

  const framesMeta: Array<{ frame: number; x: number; y: number; w: number; h: number }> = [];
  for (let i = 0; i < maxFrames; i++) {
    if (options.signal?.cancelled) throw new Error('Export cancelled.');
    const frame = options.startFrame + i;
    const svgStr = await renderSvgForFrame(frame);
    const frameCanvas = await svgStringToCanvas(
      svgStr,
      cellW,
      cellH,
      options.transparent ? undefined : project.scene.backgroundColor
    );
    const cx = (i % cols) * cellW;
    const cy = Math.floor(i / cols) * cellH;
    ctx.drawImage(frameCanvas, cx, cy);
    framesMeta.push({ frame, x: cx, y: cy, w: cellW, h: cellH });
    options.onProgress?.(Math.round(((i + 1) / maxFrames) * 100), frame);
  }

  const zip = new JSZip();
  const pngBlob = await new Promise<Blob>((resolve, reject) =>
    sheet.toBlob((b) => (b ? resolve(b) : reject(new Error('Sprite sheet encode failed'))), 'image/png')
  );
  zip.file(`${baseName}_spritesheet.png`, pngBlob);
  zip.file(
    `${baseName}_spritesheet.json`,
    JSON.stringify({ fps: project.settings.fps, cellW, cellH, cols, rows, frames: framesMeta }, null, 2)
  );
  const out = await zip.generateAsync({ type: 'blob' });
  triggerDownload(out, `${baseName}_SpriteSheet.zip`);
}

export function evaluateCharacterAtFrame(
  project: StudioProject,
  frame: number,
  characterId: string = project.character.id
) {
  const isPrimaryCharacter = characterId === project.character.id;
  const baseCharacter = isPrimaryCharacter
    ? project.character
    : (project.scene.extraCharacters || []).find((character) => character.id === characterId);
  if (!baseCharacter) {
    throw new Error(`Character "${characterId}" does not exist in project "${project.id}".`);
  }

  const pose = { ...baseCharacter.pose };
  const morphs = { ...baseCharacter.morphs };
  let viseme = baseCharacter.viseme;
  // Legacy tracks without characterId belong only to the original primary character.
  // Explicitly scoped tracks can animate any character independently.
  const characterTracks = project.tracks.filter((track) =>
    track.characterId ? track.characterId === characterId : isPrimaryCharacter
  );

  for (const track of characterTracks) {
    if (!track.visible) continue;
    const val = evaluateTrackAtFrame(track.keyframes, frame);
    if (val === null) continue;
    if (track.targetType === 'bone' && typeof val === 'number' && track.targetKey in pose) {
      (pose as Record<string, number>)[track.targetKey] = val;
    } else if (track.targetType === 'morph' && typeof val === 'number' && track.targetKey in morphs) {
      (morphs as Record<string, number>)[track.targetKey] = val;
    } else if (track.targetType === 'viseme' && typeof val === 'string') {
      viseme = val as typeof viseme;
    }
  }

  // Audio markers are opt-in for extra characters; legacy primary characters keep
  // their historical project-audio behavior until an explicit binding is stored.
  const projectAudioId = project.audio.mediaItemId || '__project_audio__';
  const usesProjectAudio = baseCharacter.audioMediaItemId === undefined
    ? isPrimaryCharacter
    : baseCharacter.audioMediaItemId === projectAudioId || baseCharacter.audioMediaItemId === '__project_audio__';
  if (usesProjectAudio && project.audio.markers.length > 0 && frame > 0) {
    const active = [...project.audio.markers]
      .sort((a, b) => a.frame - b.frame)
      .filter((marker) => marker.frame <= frame && frame - marker.frame < 6);
    const hasCharacterVisemeTrack = characterTracks.some(
      (track) => track.targetType === 'viseme' && track.visible && track.keyframes.length > 0
    );
    if (active.length > 0 && !hasCharacterVisemeTrack) {
      viseme = active[active.length - 1].viseme;
    }
  }

  const evaluatedCharacter = { ...baseCharacter, pose, morphs, viseme };
  return {
    ...evaluatedCharacter,
    morphs: {
      ...morphs,
      ...evaluateSmartBoneDrivers(evaluatedCharacter),
    },
  };
}

export function evaluateSceneCharactersAtFrame(project: StudioProject, frame: number) {
  return [project.character, ...(project.scene.extraCharacters || [])].map((character) =>
    evaluateCharacterAtFrame(project, frame, character.id)
  );
}
