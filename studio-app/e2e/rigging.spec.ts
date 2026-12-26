import { expect, test } from '@playwright/test';

test('IK/FK mode switches enable and disable the matching live IK target', async ({ page }) => {
  await page.goto('/');
  const workspaceRig = page.getByRole('button', { name: 'Rig', exact: true }).first();
  await workspaceRig.click();
  await page.getByRole('button', { name: 'Layers', exact: true }).last().click();
  await page.getByRole('button', { name: 'Show Character Rig' }).click();
  const inspectorRig = page.getByRole('button', { name: 'Rig', exact: true }).last();
  await inspectorRig.click();

  await expect(page.getByTestId('ik-target-arm_l')).toBeVisible();
  await expect(page.getByTestId('ik-target-arm_r')).toBeVisible();

  await page.getByRole('button', { name: 'arm l IK mode' }).click();
  await expect(page.getByRole('button', { name: 'arm l FK mode' })).toBeVisible();
  await expect(page.getByTestId('ik-target-arm_l')).toHaveCount(0);
  await expect(page.getByTestId('ik-target-arm_r')).toBeVisible();

  await page.getByRole('button', { name: 'arm l FK mode' }).click();
  await expect(page.getByTestId('ik-target-arm_l')).toBeVisible();
});
