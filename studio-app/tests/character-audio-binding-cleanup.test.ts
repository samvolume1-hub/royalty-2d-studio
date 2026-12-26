import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultProject } from '../src/data/presets';
import { deleteObjectsAndAnimationsFromProject } from '../src/services/projectMutations';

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

test('deleting audio media clears only the scene characters bound to that exact media item', () => {
  const project = createDefaultProject();
  const extra = JSON.parse(JSON.stringify(project.character)) as typeof project.character;
  extra.id = 'audio-bound-extra';
  extra.audioMediaItemId = 'audio-extra';
  project.character.audioMediaItemId = 'audio-primary';
  project.audio.mediaItemId = 'audio-primary';
  project.audio.fileName = 'same-name.wav';
  project.scene.extraCharacters = [extra];
  project.mediaItems = [
    audioMedia('audio-primary', 'same-name.wav'),
    audioMedia('audio-extra', 'same-name.wav'),
  ];

  const afterExtraDelete = deleteObjectsAndAnimationsFromProject(project, 'media', ['audio-extra']).project;
  assert.equal(afterExtraDelete.character.audioMediaItemId, 'audio-primary');
  assert.equal(afterExtraDelete.scene.extraCharacters?.[0].audioMediaItemId, null);
  assert.equal(afterExtraDelete.audio.mediaItemId, 'audio-primary');

  const afterPrimaryDelete = deleteObjectsAndAnimationsFromProject(afterExtraDelete, 'media', ['audio-primary']).project;
  assert.equal(afterPrimaryDelete.character.audioMediaItemId, null);
  assert.equal(afterPrimaryDelete.audio.mediaItemId, undefined);
  assert.equal(afterPrimaryDelete.audio.fileName, null);
});
