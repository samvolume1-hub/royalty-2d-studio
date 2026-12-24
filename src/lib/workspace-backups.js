import { validateSkeletonRig } from './skeleton-engine.js';

export const WORKSPACE_BACKUP_FORMAT = 'royalty-studio-workspaces';
export const WORKSPACE_BACKUP_VERSION = 3;
const MAX_PROJECTS = 200;
const MAX_ITEMS_PER_PROJECT = 500;
const MAP_SIZE = 96;
const VALID_TILES = new Set(['grass', 'water', 'road', 'building', 'tree', 'mountain', 'treasure', 'npc', 'portal']);

const makeId = () => globalThis.crypto?.randomUUID?.() || `restored-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const cleanText = (value, max) => String(value ?? '').slice(0, max);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function normalizeScenes(value, createId) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ITEMS_PER_PROJECT) throw new Error('A film contains invalid or too many scenes.');
  return value.map(scene => {
    if (!isRecord(scene)) throw new Error('A scene entry is invalid.');
    return {
      id: cleanText(scene.id, 100) || createId(),
      name: cleanText(scene.name, 70) || 'Untitled scene',
      location: cleanText(scene.location, 100),
      characters: cleanText(scene.characters, 160),
      background: cleanText(scene.background, 140),
      props: cleanText(scene.props, 140),
      camera: cleanText(scene.camera, 80),
      dialogue: cleanText(scene.dialogue, 180),
      audio: cleanText(scene.audio, 140),
      notes: cleanText(scene.notes, 180),
      duration: Math.max(1, Math.min(30, Number(scene.duration) || 4)), ...(typeof scene.animationClipId === 'string' ? { animationClipId: cleanText(scene.animationClipId,100) } : {}), ...(Array.isArray(scene.characterIds) && scene.characterIds.length ? { characterIds: scene.characterIds.filter(id => typeof id === 'string').slice(0,100) } : {})
    };
  });
}

function normalizeLevels(value, createId) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ITEMS_PER_PROJECT) throw new Error('A game world contains invalid or too many levels.');
  return value.map(level => {
    if (!isRecord(level)) throw new Error('A level entry is invalid.');
    const map = Array.from({ length: MAP_SIZE }, (_, index) => VALID_TILES.has(level.map?.[index]) ? level.map[index] : 'grass');
    return { id: cleanText(level.id, 100) || createId(), name: cleanText(level.name, 70) || 'Untitled level', type: cleanText(level.type, 40) || 'Exploration', ...(typeof level.characterId === 'string' ? { characterId: cleanText(level.characterId,100) } : {}), ...(typeof level.animationClipId === 'string' ? { animationClipId: cleanText(level.animationClipId,100) } : {}), map };
  });
}

export function createWorkspaceBackup(data, exportedAt = new Date().toISOString()) {
  return {
    format: WORKSPACE_BACKUP_FORMAT,
    version: WORKSPACE_BACKUP_VERSION,
    app: 'Royalty 2D Studio',
    exportedAt,
    films: Array.isArray(data?.films) ? data.films : [],
    characters: Array.isArray(data?.characters) ? data.characters : [],
    animations: Array.isArray(data?.animations) ? data.animations : [],
    worlds: Array.isArray(data?.worlds) ? data.worlds : [],
    selectedFilm: data?.selectedFilm ?? null,
    selectedWorld: data?.selectedWorld ?? null,
    selectedLevel: data?.selectedLevel ?? null
  };
}

export function parseWorkspaceBackup(value, createId = makeId) {
  if (!isRecord(value) || ![WORKSPACE_BACKUP_FORMAT, 'Royalty 2D Studio'].includes(value.format || value.app)) {
    throw new Error('This is not a Royalty 2D Studio workspace backup.');
  }
  if (!Array.isArray(value.films) || !Array.isArray(value.worlds) || value.films.length > MAX_PROJECTS || value.worlds.length > MAX_PROJECTS) {
    throw new Error('Backup project data is missing or exceeds the supported limits.');
  }
  const films = value.films.map(film => {
    if (!isRecord(film)) throw new Error('A film project entry is invalid.');
    return { id: cleanText(film.id, 100) || createId(), name: cleanText(film.name, 70) || 'Untitled film', scenes: normalizeScenes(film.scenes, createId) };
  });
  const worlds = value.worlds.map(world => {
    if (!isRecord(world)) throw new Error('A game world entry is invalid.');
    return { id: cleanText(world.id, 100) || createId(), name: cleanText(world.name, 70) || 'Untitled world', ...(typeof world.characterId === 'string' ? { characterId: cleanText(world.characterId,100) } : {}), ...(typeof world.animationClipId === 'string' ? { animationClipId: cleanText(world.animationClipId,100) } : {}), levels: normalizeLevels(world.levels, createId) };
  });
  const animations = Array.isArray(value.animations) ? value.animations.slice(0,500).filter(clip => clip && typeof clip.id === 'string' && typeof clip.name === 'string' && Array.isArray(clip.keyframes)).map(clip => ({id:cleanText(clip.id,100),name:cleanText(clip.name,80),duration:Math.max(0.01,Math.min(3600,Number(clip.duration)||1)),loop:Boolean(clip.loop),keyframes:clip.keyframes.slice(0,10000).map(frame=>({time:Math.max(0,Math.min(Number(clip.duration)||1,Number(frame.time)||0)),values:frame.values&&typeof frame.values==='object'?frame.values:{},easing:['linear','easeIn','easeOut','easeInOut','step'].includes(frame.easing)?frame.easing:'linear'}))})) : [];
  const characters = Array.isArray(value.characters) ? value.characters.slice(0,100).filter(item => item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.svg === 'string' && item.svg.startsWith('<svg') && item.svg.includes('</svg>')).map(item => { const character={id:cleanText(item.id,100),name:cleanText(item.name,48),prompt:cleanText(item.prompt,1200),style:cleanText(item.style,20),view:cleanText(item.view,12),svg:cleanText(item.svg,500000),updatedAt:cleanText(item.updatedAt,40)}; if(item.rig&&validateSkeletonRig(item.rig).valid)character.rig=item.rig; return character; }) : [];
  const selectedWorld = worlds.some(item => item.id === value.selectedWorld) ? value.selectedWorld : (worlds[0]?.id || null);
  const activeWorld = worlds.find(item => item.id === selectedWorld);
  return {
    films,
    ...(animations.length ? { animations } : {}),
    ...(characters.length ? { characters } : {}),
    worlds,
    selectedFilm: films.some(item => item.id === value.selectedFilm) ? value.selectedFilm : (films[0]?.id || null),
    selectedWorld,
    selectedLevel: activeWorld?.levels.some(item => item.id === value.selectedLevel) ? value.selectedLevel : (activeWorld?.levels[0]?.id || null)
  };
}
