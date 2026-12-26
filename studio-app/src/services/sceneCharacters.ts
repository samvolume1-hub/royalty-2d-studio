import type { AnimationTrack, CharacterSpec, StudioProject } from '../types/studio';
import { removeCharacterAudioState } from './characterAudio';

export function getSceneCharacterById(project: StudioProject, characterId: string): CharacterSpec | undefined {
  if (project.character.id === characterId) return project.character;
  return (project.scene.extraCharacters || []).find((character) => character.id === characterId);
}

export function updateSceneCharacterById(
  project: StudioProject,
  characterId: string,
  update: (character: CharacterSpec) => CharacterSpec
): StudioProject {
  if (project.character.id === characterId) {
    return { ...project, character: update(project.character) };
  }
  const extras = project.scene.extraCharacters || [];
  if (!extras.some((character) => character.id === characterId)) {
    throw new Error(`Character "${characterId}" does not exist in project "${project.id}".`);
  }
  return {
    ...project,
    scene: {
      ...project.scene,
      extraCharacters: extras.map((character) =>
        character.id === characterId ? update(character) : character
      ),
    },
  };
}

export function cloneSceneCharacter(
  project: StudioProject,
  sourceCharacterId: string,
  newCharacterId: string,
  name: string
): StudioProject {
  if (!newCharacterId.trim() || getSceneCharacterById(project, newCharacterId)) {
    throw new Error('A new, unique character ID is required.');
  }
  const source = getSceneCharacterById(project, sourceCharacterId);
  if (!source) {
    throw new Error(`Source character "${sourceCharacterId}" does not exist in project "${project.id}".`);
  }

  const boneIdMap = new Map(
    (source.customBones || []).map((bone) => [bone.id, `${newCharacterId}_${bone.id}`] as const)
  );
  const cloned = JSON.parse(JSON.stringify(source)) as CharacterSpec;
  cloned.id = newCharacterId;
  cloned.masterId = `scene-character-${newCharacterId}`;
  cloned.name = name.trim() || `${source.name} Copy`;
  cloned.pose = {
    ...source.pose,
    rootX: (Number.isFinite(source.pose.rootX) ? source.pose.rootX : 0) + 180,
    rootY: Number.isFinite(source.pose.rootY) ? source.pose.rootY : 0,
  };
  cloned.customBones = (source.customBones || []).map((bone) => ({
    ...bone,
    id: boneIdMap.get(bone.id)!,
    parentId: bone.parentId ? boneIdMap.get(bone.parentId) || bone.parentId : null,
  }));
  cloned.customBonePose = Object.fromEntries(
    Object.entries(source.customBonePose || {}).map(([boneId, angle]) => [
      boneIdMap.get(boneId) || boneId,
      angle,
    ])
  );
  cloned.attachments = (source.attachments || []).map((attachment) => ({
    ...attachment,
    id: `${newCharacterId}_${attachment.id}`,
  }));
  cloned.smartBoneDrivers = (source.smartBoneDrivers || []).map((driver) => ({
    ...driver,
    id: `${newCharacterId}_${driver.id}`,
  }));

  const sourceTracks = project.tracks.filter((track) => {
    const isCharacterTrack = track.targetType === 'bone' || track.targetType === 'morph' || track.targetType === 'viseme';
    if (!isCharacterTrack) return false;
    return track.characterId ? track.characterId === sourceCharacterId : sourceCharacterId === project.character.id;
  });
  const clonedTracks: AnimationTrack[] = sourceTracks.map((track) => ({
    ...track,
    id: `${newCharacterId}_${track.id}`,
    name: `${cloned.name}: ${track.name}`,
    targetKey: boneIdMap.get(track.targetKey) || track.targetKey,
    ownerId: newCharacterId,
    characterId: newCharacterId,
    keyframes: track.keyframes.map((keyframe) => ({
      ...keyframe,
      id: `${newCharacterId}_${keyframe.id}`,
    })),
  }));

  return {
    ...project,
    scene: {
      ...project.scene,
      extraCharacters: [...(project.scene.extraCharacters || []), cloned],
    },
    tracks: [...project.tracks, ...clonedTracks],
  };
}

export interface DeleteSceneCharacterResult {
  project: StudioProject;
  removedTracks: number;
  removedKeyframes: number;
}

export function deleteSceneCharacterFromProject(
  project: StudioProject,
  characterId: string
): DeleteSceneCharacterResult {
  if (characterId === project.character.id) {
    throw new Error('The primary character cannot be deleted from the scene roster.');
  }
  const extras = project.scene.extraCharacters || [];
  if (!extras.some((character) => character.id === characterId)) {
    return { project, removedTracks: 0, removedKeyframes: 0 };
  }
  const removed = project.tracks.filter((track) => track.characterId === characterId);
  const projectWithoutAudio = removeCharacterAudioState(project, characterId);
  return {
    project: {
      ...projectWithoutAudio,
      scene: {
        ...project.scene,
        extraCharacters: extras.filter((character) => character.id !== characterId),
      },
      tracks: project.tracks.filter((track) => track.characterId !== characterId),
    },
    removedTracks: removed.length,
    removedKeyframes: removed.reduce((total, track) => total + track.keyframes.length, 0),
  };
}
