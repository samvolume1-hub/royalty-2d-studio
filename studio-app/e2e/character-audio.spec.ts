import { expect, test } from '@playwright/test';

function makeSilentWav(durationSeconds = 0.35, sampleRate = 8000): Buffer {
  const sampleCount = Math.floor(durationSeconds * sampleRate);
  const dataBytes = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  return wav;
}

test('audio import and source selection stay bound to the selected scene character', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-project-hydrated="true"]')).toBeVisible({ timeout: 60_000 });

  const inspector = page.getByTestId('right-inspector');
  const primaryId = await inspector.getAttribute('data-active-character-id');
  expect(primaryId).toBeTruthy();

  await page.getByTestId('inspector-tab-scene').click();
  await page.getByTestId('scene-character-add').click();
  const extraRow = page.locator('[data-testid^="scene-character-row-"]').nth(1);
  await expect(extraRow).toBeVisible();
  const extraId = (await extraRow.getAttribute('data-testid'))!.replace('scene-character-row-', '');
  await extraRow.click();
  await expect(inspector).toHaveAttribute('data-active-character-id', extraId);

  await page.locator('input[accept*=".mp3"]').setInputFiles({
    name: 'character-a-dialogue.wav',
    mimeType: 'audio/wav',
    buffer: makeSilentWav(),
  });

  await page.getByTestId('workspace-tab-audio').click();
  const source = page.getByTestId('character-audio-source');
  await expect(source).not.toHaveValue('');
  const extraSourceId = await source.inputValue();
  expect(extraSourceId).toContain('med_aud_');

  await page.getByTestId('inspector-tab-scene').click();
  await page.getByTestId(`scene-character-row-${primaryId}`).click();
  await expect(inspector).toHaveAttribute('data-active-character-id', primaryId!);
  await page.getByTestId('workspace-tab-audio').click();
  await expect(page.getByTestId('character-audio-source')).toHaveValue('');

  await page.getByTestId('inspector-tab-scene').click();
  await page.getByTestId(`scene-character-row-${extraId}`).click();
  await page.getByTestId('workspace-tab-audio').click();
  await expect(page.getByTestId('character-audio-source')).toHaveValue(extraSourceId);
});
