import { AnimationTrack, StudioProject } from '../types/studio';

export type CascadeDeleteKind = 'shape' | 'prop' | 'layer' | 'media';

export interface CascadeDeleteResult {
  project: StudioProject;
  removedTracks: number;
  removedKeyframes: number;
}

export interface RetainedMediaReferences {
  mediaIds: Set<string>;
  cloudAssetIds: Set<string>;
}

/**
 * Returns false when linking an object to a target would create a self-link,
 * a parent/follow cycle, or point into an already cyclic scene graph.
 */
export function canLinkSceneObject(project: StudioProject, ownerId: string, targetId: string): boolean {
  if (!ownerId || !targetId || ownerId === targetId) return false;
  const nodes = new Map<string, { parentId?: string | null; followGoalId?: string | null }>();
  for (const shape of project.shapes) nodes.set(shape.id, shape);
  for (const prop of project.scene.props) nodes.set(prop.id, prop);

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const reachesOwnerOrCycle = (id: string): boolean => {
    if (id === ownerId || visiting.has(id)) return true;
    if (visited.has(id)) return false;
    const node = nodes.get(id);
    if (!node) return false;
    visiting.add(id);
    const reaches = [node.parentId, node.followGoalId]
      .some((next) => Boolean(next && reachesOwnerOrCycle(next)));
    visiting.delete(id);
    visited.add(id);
    return reaches;
  };

  return !reachesOwnerOrCycle(targetId);
}

/** Collects media references still reachable from the active project and its undo/redo snapshots. */
export function collectRetainedMediaReferences(projects: StudioProject[], projectId: string): RetainedMediaReferences {
  const mediaIds = new Set<string>();
  const cloudAssetIds = new Set<string>();
  for (const snapshot of projects) {
    if (snapshot.id !== projectId) continue;
    for (const media of snapshot.mediaItems || []) {
      mediaIds.add(media.id);
      if (media.cloudAssetId) cloudAssetIds.add(media.cloudAssetId);
    }
    if (snapshot.audio?.cloudAssetId) cloudAssetIds.add(snapshot.audio.cloudAssetId);
    if (snapshot.audio?.mediaItemId) mediaIds.add(snapshot.audio.mediaItemId);
  }
  return { mediaIds, cloudAssetIds };
}

/**
 * Removes project objects and their dependent animation/link records.
 * Kept pure so cascade behavior can be tested without mounting React.
 */
export function deleteObjectsAndAnimationsFromProject(
  project: StudioProject,
  kind: CascadeDeleteKind,
  ids: string[]
): CascadeDeleteResult {
  if (ids.length === 0) return { project, removedTracks: 0, removedKeyframes: 0 };

  const idSet = new Set(ids);
  let removedTracks = 0;
  let removedKeyframes = 0;

  const matchesTrack = (track: AnimationTrack) => {
    if (track.ownerId && idSet.has(track.ownerId)) return true;
    if (idSet.has(track.targetKey)) return true;
    for (const id of idSet) {
      if (track.targetKey.startsWith(`${id}:`)) return true;
    }
    return false;
  };

  const removedShapeIds = new Set<string>(kind === 'shape' ? ids : []);
  if (kind === 'layer') {
    for (const shape of project.shapes) {
      if (idSet.has(shape.layerId)) removedShapeIds.add(shape.id);
    }
  }
  const cascadeSet = new Set<string>([...idSet, ...removedShapeIds]);

  const nextTracks = project.tracks.filter((track) => {
    const hit =
      matchesTrack(track) ||
      (track.ownerId ? cascadeSet.has(track.ownerId) : false) ||
      cascadeSet.has(track.targetKey) ||
      Array.from(cascadeSet).some((id) => track.targetKey.startsWith(`${id}:`));
    if (hit) {
      removedTracks += 1;
      removedKeyframes += track.keyframes.length;
    }
    return !hit;
  });

  const nextShapes = kind === 'shape'
    ? project.shapes.filter((shape) => !idSet.has(shape.id))
    : kind === 'layer'
      ? project.shapes.filter((shape) => !idSet.has(shape.layerId))
      : project.shapes;

  const cleanedShapes = nextShapes.map((shape) => ({
    ...shape,
    parentId: shape.parentId && cascadeSet.has(shape.parentId) ? null : shape.parentId,
    followGoalId: shape.followGoalId && cascadeSet.has(shape.followGoalId) ? null : shape.followGoalId,
  }));

  const nextProps = kind === 'prop'
    ? project.scene.props.filter((prop) => !idSet.has(prop.id))
    : project.scene.props;
  const cleanedProps = nextProps.map((prop) => ({
    ...prop,
    parentId: prop.parentId && cascadeSet.has(prop.parentId) ? null : prop.parentId,
    followGoalId: prop.followGoalId && cascadeSet.has(prop.followGoalId) ? null : prop.followGoalId,
  }));

  const nextLayers = kind === 'layer'
    ? project.layers.filter((layer) => !idSet.has(layer.id))
    : project.layers;

  let nextMedia = project.mediaItems;
  let nextAudio = project.audio;
  let nextCharacter = project.character;
  let nextExtraCharacters = project.scene.extraCharacters || [];
  let nextPendingMediaAssetDeletes = project.pendingMediaAssetDeletes || [];
  if (kind === 'media') {
    const removedMedia = (project.mediaItems || []).filter((media) => idSet.has(media.id));
    nextMedia = (project.mediaItems || []).filter((media) => !idSet.has(media.id));
    const pendingByMediaId = new Map(nextPendingMediaAssetDeletes.map((item) => [item.mediaId, item] as const));
    for (const media of removedMedia) {
      const previous = pendingByMediaId.get(media.id);
      pendingByMediaId.set(media.id, { mediaId: media.id, cloudAssetId: media.cloudAssetId || previous?.cloudAssetId });
    }
    nextPendingMediaAssetDeletes = [...pendingByMediaId.values()];
    const removesCurrentAudio = removedMedia.some((media) => {
      if (media.kind !== 'audio') return false;
      if (project.audio.mediaItemId) return media.id === project.audio.mediaItemId;
      if (project.audio.cloudAssetId && media.cloudAssetId) return media.cloudAssetId === project.audio.cloudAssetId;
      return media.name === project.audio.fileName;
    });
    const removedAudioIds = new Set(removedMedia.filter((media) => media.kind === 'audio').map((media) => media.id));
    const clearCharacterBinding = (character: StudioProject['character']) => {
      const binding = character.audioMediaItemId;
      const shouldClear = Boolean(binding && (
        removedAudioIds.has(binding)
        || (binding === '__project_audio__' && removesCurrentAudio)
      ));
      return shouldClear ? { ...character, audioMediaItemId: null } : character;
    };
    nextCharacter = clearCharacterBinding(project.character);
    nextExtraCharacters = (project.scene.extraCharacters || []).map(clearCharacterBinding);
    if (removesCurrentAudio) {
      nextAudio = {
        ...project.audio,
        fileName: null,
        durationSec: 0,
        samplePeaks: [],
        markers: [],
        audioUrl: undefined,
        cloudAssetId: undefined,
        mediaItemId: undefined,
      };
    }
  }

  return {
    project: {
      ...project,
      tracks: nextTracks,
      shapes: cleanedShapes,
      layers: nextLayers,
      mediaItems: nextMedia,
      audio: nextAudio,
      character: nextCharacter,
      pendingMediaAssetDeletes: nextPendingMediaAssetDeletes,
      scene: { ...project.scene, props: cleanedProps, extraCharacters: nextExtraCharacters },
    },
    removedTracks,
    removedKeyframes,
  };
}
