import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultProject } from '../src/data/presets';
import {
  getCharacterAudioState,
  updateCharacterAudioState,
  updateAudioMutedForMediaItem,
} from '../src/services/characterAudio';
import {
  collectRetainedMediaReferences,
  deleteObjectsAndAnimationsFromProject,
} from '../src/services/projectMutations';
import { cloneSceneCharacter, deleteSceneCharacterFromProject } from '../src/services/sceneCharacters';
import { evaluateCharacterAtFrame } from '../src/services/exporter';

function audioMedia(id: string, name: string) {
  return {
    id,
    name,
    kind: 'audio' as const,
    mimeType: 'audio/wav',
    visible: true,
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    muted: false,
  };
}

test('character audio state is isolated from the primary and other scene characters', () => {
  const project = createDefaultProject();
  const withFirst = cloneSceneCharacter(project, project.character.id, 'character-a', 'Character A');
  const withTwo = cloneSceneCharacter(withFirst, project.character.id, 'character-b', 'Character B');
  const updated = updateCharacterAudioState(withTwo, 'character-a', {
    fileName: 'character-a.wav',
    mediaItemId: 'media-a',
    cloudAssetId: 'asset-a',
    markers: [{ id: 'a1', timeSec: 0.1, frame: 2, viseme: 'O', label: 'A' }],
  });

  assert.equal(updated.audio.fileName, project.audio.fileName);
  assert.equal(getCharacterAudioState(updated, 'character-a').fileName, 'character-a.wav');
  assert.equal(getCharacterAudioState(updated, 'character-b').fileName, null);
  assert.equal(getCharacterAudioState(updated, 'character-b').markers.length, 0);
  assert.equal(getCharacterAudioState(updated, project.character.id).markers.length, project.audio.markers.length);
});

test('timeline evaluation uses each character audio markers independently', () => {
  const project = createDefaultProject();
  const withExtra = cloneSceneCharacter(project, project.character.id, 'character-a', 'Character A');
  const withPrimaryMarker = {
    ...withExtra,
    audio: {
      ...withExtra.audio,
      markers: [{ id: 'primary-marker', timeSec: 0.1, frame: 2, viseme: 'AI' as const, label: 'Primary' }],
    },
  };
  const withExtraMarker = updateCharacterAudioState(withPrimaryMarker, 'character-a', {
    markers: [{ id: 'extra-marker', timeSec: 0.1, frame: 2, viseme: 'O', label: 'Extra' }],
  });

  assert.equal(evaluateCharacterAtFrame(withExtraMarker, 2).viseme, 'AI');
  assert.equal(evaluateCharacterAtFrame(withExtraMarker, 2, 'character-a').viseme, 'O');
});

test('deleting an audio media item clears only the character bound to its exact media ID', () => {
  const project = createDefaultProject();
  const withExtra = cloneSceneCharacter(project, project.character.id, 'character-a', 'Character A');
  const withPrimary = {
    ...withExtra,
    audio: {
      ...withExtra.audio,
      fileName: 'same-name.wav',
      mediaItemId: 'media-primary',
      cloudAssetId: 'asset-primary',
    },
    mediaItems: [
      audioMedia('media-primary', 'same-name.wav'),
      audioMedia('media-extra', 'same-name.wav'),
    ],
  };
  const withExtraAudio = updateCharacterAudioState(withPrimary, 'character-a', {
    fileName: 'same-name.wav',
    mediaItemId: 'media-extra',
    cloudAssetId: 'asset-extra',
    markers: [{ id: 'extra-marker', timeSec: 0.1, frame: 2, viseme: 'O', label: 'Extra' }],
  });

  const result = deleteObjectsAndAnimationsFromProject(withExtraAudio, 'media', ['media-extra']);
  assert.equal(result.project.audio.mediaItemId, 'media-primary');
  assert.equal(result.project.audio.cloudAssetId, 'asset-primary');
  assert.equal(getCharacterAudioState(result.project, 'character-a').mediaItemId, undefined);
  assert.equal(getCharacterAudioState(result.project, 'character-a').markers.length, 0);
  assert.deepEqual(result.project.mediaItems?.map((item) => item.id), ['media-primary']);
});

test('retained-media tracking includes every character audio binding', () => {
  const project = createDefaultProject();
  const withExtra = cloneSceneCharacter(project, project.character.id, 'character-a', 'Character A');
  const withAudio = updateCharacterAudioState(withExtra, 'character-a', {
    mediaItemId: 'media-a',
    cloudAssetId: 'asset-a',
  });
  const retained = collectRetainedMediaReferences([withAudio], project.id);

  assert.equal(retained.mediaIds.has('media-a'), true);
  assert.equal(retained.cloudAssetIds.has('asset-a'), true);
});

test('audio mute updates and character deletion stay scoped to the matching character', () => {
  const project = createDefaultProject();
  const withExtra = cloneSceneCharacter(project, project.character.id, 'character-a', 'Character A');
  const withPrimary = {
    ...withExtra,
    audio: { ...withExtra.audio, mediaItemId: 'media-primary', muted: false },
    mediaItems: [audioMedia('media-primary', 'primary.wav'), audioMedia('media-extra', 'extra.wav')],
  };
  const withExtraAudio = updateCharacterAudioState(withPrimary, 'character-a', {
    mediaItemId: 'media-extra',
    muted: false,
  });
  const muted = updateAudioMutedForMediaItem(withExtraAudio, 'media-extra', true);
  assert.equal(muted.audio.muted, false);
  assert.equal(getCharacterAudioState(muted, 'character-a').muted, true);

  const deleted = deleteSceneCharacterFromProject(muted, 'character-a').project;
  assert.equal(deleted.characterAudio?.['character-a'], undefined);
});
