import { expect, test } from '@playwright/test';

async function openRigWorkspace(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.locator('header nav').getByRole('button', { name: 'Rig', exact: true }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).last().click();
  const showCharacter = page.getByRole('button', { name: 'Show Character Rig' });
  if (await showCharacter.count()) await showCharacter.click();
  await page.getByRole('button', { name: 'Rig', exact: true }).last().click();
}

test('IK/FK mode switches enable and disable the matching live IK target', async ({ page }) => {
  await openRigWorkspace(page);

  await expect(page.getByTestId('ik-target-arm_l')).toBeVisible();
  await expect(page.getByTestId('ik-target-arm_r')).toBeVisible();

  await page.getByRole('button', { name: 'arm l IK mode' }).click();
  await expect(page.getByRole('button', { name: 'arm l FK mode' })).toBeVisible();
  await expect(page.getByTestId('ik-target-arm_l')).toHaveCount(0);
  await expect(page.getByTestId('ik-target-arm_r')).toBeVisible();

  await page.getByRole('button', { name: 'arm l FK mode' }).click();
  await expect(page.getByTestId('ik-target-arm_l')).toBeVisible();
});

test('custom bones can be independently selected, posed, and saved across reload', async ({ page }) => {
  await openRigWorkspace(page);

  await page.getByRole('textbox', { name: 'Custom bone name' }).fill('Tail Base');
  await page.getByRole('button', { name: 'Add custom bone' }).click();

  const customBoneRow = page.getByRole('button', { name: 'Select custom bone Tail Base' });
  await expect(customBoneRow).toContainText('Spine / Torso');
  await expect(page.locator('[data-testid^="custom-bone-bone_"]').first()).toBeVisible();

  const rotation = page.getByRole('slider', { name: 'Selected bone rotation' });
  await expect(rotation).toHaveValue('0');
  await rotation.focus();
  await rotation.press('ArrowRight');
  await expect(rotation).toHaveValue('1');
  await expect(customBoneRow).toContainText('1°');

  await page.getByTitle('Save to this device and the shared cloud workspace').click();
  await page.reload();
  await openRigWorkspace(page);

  await expect(page.getByRole('button', { name: 'Select custom bone Tail Base' })).toContainText('1°');
  await expect(page.locator('[data-testid^="custom-bone-bone_"]').first()).toBeVisible();
});
