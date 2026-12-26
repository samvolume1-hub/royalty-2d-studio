import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { expect, test } from '@playwright/test';

test('baked sprite sheet includes every independently positioned scene character', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-project-hydrated="true"]')).toBeVisible({ timeout: 60_000 });

  await page.getByTestId('inspector-tab-scene').click();
  await page.getByTestId('scene-character-add').click();
  const extraRow = page.locator('[data-testid^="scene-character-row-"]').nth(1);
  await expect(extraRow).toBeVisible();
  await page.getByTestId('scene-character-position-x').fill('240');

  await page.getByTestId('inspector-tab-layers').click();
  await page.getByRole('button', { name: 'Show Character Rig' }).click();
  await expect(page.getByRole('button', { name: 'Hide Character Rig' })).toBeVisible();
  await page.getByTestId('workspace-tab-export').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Sprite Sheet (PNG + JSON)' }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();

  const zip = await JSZip.loadAsync(await readFile(downloadPath!));
  const pngFile = Object.values(zip.files).find((file) => file.name.endsWith('_spritesheet.png'));
  const jsonFile = Object.values(zip.files).find((file) => file.name.endsWith('_spritesheet.json'));
  expect(pngFile).toBeTruthy();
  expect(jsonFile).toBeTruthy();

  const metadata = JSON.parse(await jsonFile!.async('string')) as { cellW: number; cellH: number; cols: number; rows: number; frames: Array<{ frame: number }> };
  expect(metadata.frames.length, 'the sprite sheet manifest should include baked frame metadata').toBeGreaterThan(0);
  const pngBase64 = await pngFile!.async('base64');
  const pixels = await page.evaluate(async ({ base64, cellW, cellH }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = cellW;
    canvas.height = cellH;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas context unavailable while checking baked scene output.');
    context.drawImage(image, 0, 0, cellW, cellH, 0, 0, cellW, cellH);
    const data = context.getImageData(0, 0, cellW, cellH).data;
    let primaryPixels = 0;
    let extraPixels = 0;
    let totalPixels = 0;
    for (let y = 0; y < cellH * 0.42; y++) {
      for (let x = 0; x < cellW; x++) {
        const alpha = data[(y * cellW + x) * 4 + 3];
        if (alpha === 0) continue;
        totalPixels++;
        // The primary root is centered; the extra character is offset to the right.
        // Use broad non-overlapping halves so the test checks rendered content, not
        // a fragile estimate of the character silhouette's exact width.
        if (x < cellW * 0.625) primaryPixels++;
        else extraPixels++;
      }
    }
    return { primaryPixels, extraPixels, totalPixels, width: image.width, height: image.height };
  }, { base64: pngBase64, cellW: metadata.cellW, cellH: metadata.cellH });

  expect(pixels.width).toBeGreaterThanOrEqual(metadata.cellW);
  expect(pixels.height).toBeGreaterThanOrEqual(metadata.cellH);
  expect(pixels.totalPixels, 'the first baked frame should contain character artwork').toBeGreaterThan(100);
  expect(pixels.primaryPixels, 'the primary character should be present in the baked frame').toBeGreaterThan(20);
  expect(pixels.extraPixels, 'the extra character should be present in the baked frame').toBeGreaterThan(20);
});
