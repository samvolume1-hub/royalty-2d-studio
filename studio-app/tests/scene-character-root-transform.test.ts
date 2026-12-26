import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultProject } from '../src/data/presets';
import { evaluateCharacterAtFrame } from '../src/services/exporter';
import { cloneSceneCharacter, updateSceneCharacterById } from '../src/services/sceneCharacters';

test('scene character root Y uses its own pose and only its own root-Y animation track', () => {
  const project = createDefaultProject();
  const extraId = 'root-y-extra';
  const cloned = cloneSceneCharacter(project, project.character.id, extraId, 'Root Y Extra');
  const extraRootYTrack = cloned.tracks.find(
    (track) => track.characterId === extraId && track.targetKey === 'rootY'
  );
  assert.ok(extraRootYTrack, 'the cloned character should receive its own root-Y track');

  const withoutExtraRootYTrack = {
    ...cloned,
    tracks: cloned.tracks.filter((track) => track.id !== extraRootYTrack.id),
  };
  const positioned = updateSceneCharacterById(withoutExtraRootYTrack, extraId, (character) => ({
    ...character,
    pose: { ...character.pose, rootY: 35 },
  }));

  assert.equal(evaluateCharacterAtFrame(positioned, 1, extraId).pose.rootY, 35);
  assert.equal(evaluateCharacterAtFrame(positioned, 1, project.character.id).pose.rootY, 0);

  const extraAnimated = {
    ...positioned,
    tracks: [
      ...positioned.tracks,
      {
        ...extraRootYTrack,
        keyframes: extraRootYTrack.keyframes.map((keyframe, index) => ({
          ...keyframe,
          id: `extra-root-y-${index}`,
          frame: 1,
          value: -8,
        })),
      },
    ],
  };
  assert.equal(evaluateCharacterAtFrame(extraAnimated, 1, extraId).pose.rootY, -8);
  assert.equal(evaluateCharacterAtFrame(extraAnimated, 1, project.character.id).pose.rootY, 0);
});
