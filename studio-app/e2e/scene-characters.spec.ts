import { expect, test } from '@playwright/test';

test('scene roster selects, edits, and deletes an independent character rig', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-project-hydrated="true"]')).toBeVisible({ timeout: 60_000 });

  const inspector = page.getByTestId('right-inspector');
  const primaryId = await inspector.getAttribute('data-active-character-id');
  expect(primaryId).toBeTruthy();

  await page.getByTestId('inspector-tab-scene').click();
  await page.getByTestId('scene-character-add').click();

  const extraRow = page.locator('[data-testid^="scene-character-row-"]').nth(1);
  await expect(extraRow).toBeVisible();
  const extraRowTestId = await extraRow.getAttribute('data-testid');
  const extraId = extraRowTestId!.replace('scene-character-row-', '');
  await expect(inspector).toHaveAttribute('data-active-character-id', extraId);

  await page.getByTestId('inspector-tab-layers').click();
  const showCharacter = page.getByRole('button', { name: 'Show Character Rig' });
  if (await showCharacter.count()) await showCharacter.click();
  await page.getByTestId('inspector-tab-scene').click();

  // Select the primary first so the extra is rendered as a selectable scene instance.
  await page.getByTestId(`scene-character-row-${primaryId}`).click();
  await expect(inspector).toHaveAttribute('data-active-character-id', primaryId!);
  await page.getByTestId('workspace-tab-scene').click();
  await expect(page.getByTestId('workspace-tab-scene')).toHaveAttribute('data-active', 'true');
  const extraViewport = page.getByTestId(`scene-viewport-character-${extraId}`);
  await expect(extraViewport).toBeVisible();
  await extraViewport.click();
  await expect(inspector).toHaveAttribute('data-active-character-id', extraId);

  // Scene transforms persist independently when switching between characters.
  const positionX = page.getByTestId('scene-character-position-x');
  await expect(positionX).toHaveValue('180');
  await positionX.fill('240');
  await expect(positionX).toHaveValue('240');
  const positionY = page.getByTestId('scene-character-position-y');
  await positionY.fill('35');
  await expect(positionY).toHaveValue('35');
  // CharacterSvg owns the actual root transform; the viewport wrapper intentionally stays at translate(0, 48).
  const renderedCharacterRoot = page.locator(`[id="character_${extraId}"]`).first();
  await expect(renderedCharacterRoot).toHaveAttribute('transform', 'translate(240, 35) rotate(0)');
  await page.getByTestId(`scene-character-row-${primaryId}`).click();
  await expect(positionX).toHaveValue('0');
  await page.getByTestId(`scene-character-row-${extraId}`).click();
  await expect(positionX).toHaveValue('240');

  // Rig edits apply to the selected extra only.
  await page.getByTestId('inspector-tab-rig').click();
  await page.getByRole('textbox', { name: 'Custom bone name' }).fill('Extra Only Bone');
  await page.getByRole('button', { name: 'Add custom bone' }).click();
  await expect(page.getByText('Custom Bones (1)')).toBeVisible();

  await page.getByTestId('inspector-tab-scene').click();
  await page.getByTestId(`scene-character-row-${primaryId}`).click();
  await expect(inspector).toHaveAttribute('data-active-character-id', primaryId!);
  await page.getByTestId('inspector-tab-rig').click();
  await expect(page.getByText('Custom Bones (0)')).toBeVisible();

  // Deleting the extra removes its row and returns selection to the primary.
  await page.getByTestId('inspector-tab-scene').click();
  await page.getByTestId(`scene-character-delete-${extraId}`).click();
  await expect(page.getByTestId(`scene-character-row-${extraId}`)).toHaveCount(0);
  await expect(inspector).toHaveAttribute('data-active-character-id', primaryId!);
});
