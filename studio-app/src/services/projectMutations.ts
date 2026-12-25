import { AnimationTrack, StudioProject } from '../types/studio';

export type CascadeDeleteKind = 'shape' | 'prop' | 'layer' | 'media';

export interface CascadeDeleteResult {
  project: StudioProject;
  removedTracks: number;
  removedKeyframes: number;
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
  if (kind === 'media') {
    const removedAudioNames = new Set(
      (project.mediaItems || []).filter((media) => idSet.has(media.id) && media.kind === 'audio').map((media) => media.name)
    );
    nextMedia = (project.mediaItems || []).filter((media) => !idSet.has(media.id));
    if (project.audio.fileName && removedAudioNames.has(project.audio.fileName)) {
      nextAudio = { ...project.audio, fileName: null, samplePeaks: [], audioUrl: undefined, durationSec: 0 };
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
      scene: { ...project.scene, props: cleanedProps },
    },
    removedTracks,
    removedKeyframes,
  };
}
