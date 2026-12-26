import type { AudioState, ImportedMediaItem, StudioProject } from '../types/studio';

export function createEmptyCharacterAudioState(template?: Partial<AudioState>): AudioState {
  return {
    fileName: null,
    durationSec: 0,
    samplePeaks: [],
    volume: template?.volume ?? 0.8,
    muted: false,
    dialogueText: '',
    markers: [],
  };
}

export function getCharacterAudioState(project: StudioProject, characterId: string): AudioState {
  if (characterId === project.character.id) return project.audio;
  return project.characterAudio?.[characterId] || createEmptyCharacterAudioState(project.audio);
}

export function updateCharacterAudioState(
  project: StudioProject,
  characterId: string,
  patch: Partial<AudioState>
): StudioProject {
  if (characterId === project.character.id) {
    return { ...project, audio: { ...project.audio, ...patch } };
  }
  const exists = (project.scene.extraCharacters || []).some((character) => character.id === characterId);
  if (!exists) throw new Error(`Character "${characterId}" does not exist in project "${project.id}".`);
  return {
    ...project,
    characterAudio: {
      ...(project.characterAudio || {}),
      [characterId]: { ...getCharacterAudioState(project, characterId), ...patch },
    },
  };
}

export function removeCharacterAudioState(project: StudioProject, characterId: string): StudioProject {
  if (!project.characterAudio?.[characterId]) return project;
  const characterAudio = { ...project.characterAudio };
  delete characterAudio[characterId];
  return { ...project, characterAudio };
}

export function isAudioStateLinkedToMedia(audio: AudioState, media: ImportedMediaItem): boolean {
  if (media.kind !== 'audio') return false;
  if (audio.mediaItemId) return audio.mediaItemId === media.id;
  if (audio.cloudAssetId && media.cloudAssetId) return audio.cloudAssetId === media.cloudAssetId;
  return Boolean(audio.fileName && audio.fileName === media.name);
}

export function clearAudioStateForDeletedMedia(audio: AudioState): AudioState {
  return {
    ...createEmptyCharacterAudioState(audio),
    volume: audio.volume,
    muted: audio.muted,
  };
}

export function updateAudioMutedForMediaItem(
  project: StudioProject,
  mediaItemId: string,
  muted: boolean
): StudioProject {
  const media = (project.mediaItems || []).find((item) => item.id === mediaItemId);
  if (!media || media.kind !== 'audio') return project;
  const audio = isAudioStateLinkedToMedia(project.audio, media)
    ? { ...project.audio, muted }
    : project.audio;
  const characterAudio = Object.fromEntries(
    Object.entries(project.characterAudio || {}).map(([characterId, state]) => [
      characterId,
      isAudioStateLinkedToMedia(state, media) ? { ...state, muted } : state,
    ])
  );
  return { ...project, audio, characterAudio };
}
