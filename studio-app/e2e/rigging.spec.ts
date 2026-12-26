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


test('skin weights deform matching limbs and persist across reload', async ({ page }) => {
  await openRigWorkspace(page);

  const weight = page.getByRole('slider', { name: 'Skin weight arm_l' });
  const arm = page.getByTestId('skin-deform-arm_l');
  await expect(weight).toHaveValue('0.9');
  await expect(arm).toHaveAttribute('data-skin-weight', '0.9');
  await expect(arm).toHaveAttribute('transform', /rotate\(7\.2\)/);

  await weight.focus();
  await weight.press('Home');
  await expect(weight).toHaveValue('0');
  await expect(arm).toHaveAttribute('transform', /rotate\(0\)/);

  await page.getByTitle('Save to this device and the shared cloud workspace').click();
  await page.reload();
  await openRigWorkspace(page);
  await expect(page.getByRole('slider', { name: 'Skin weight arm_l' })).toHaveValue('0');
  await expect(page.getByTestId('skin-deform-arm_l')).toHaveAttribute('transform', /rotate\(0\)/);
});

test('face protection locks head weighting while preserving rigid head-bone motion', async ({ page }) => {
  await openRigWorkspace(page);

  const protect = page.getByRole('checkbox', { name: 'Protect Face' });
  const headWeight = page.getByRole('slider', { name: 'Skin weight head' });
  const head = page.getByTestId('skin-deform-head');
  await expect(protect).toBeChecked();
  await expect(headWeight).toBeDisabled();
  await expect(head).toHaveAttribute('data-protected-face', 'true');
  await expect(head).toHaveAttribute('data-skin-weight', '1');

  await protect.uncheck();
  await expect(headWeight).toBeEnabled();
  await headWeight.focus();
  await headWeight.press('Home');
  await expect(head).toHaveAttribute('data-skin-weight', '0');
  await protect.check();
  await expect(headWeight).toBeDisabled();
  await expect(head).toHaveAttribute('data-skin-weight', '1');
});


test('custom rig hierarchy survives reload and renders across turnaround views', async ({ page }) => {
  await openRigWorkspace(page);
  await page.getByRole('textbox', { name: 'Custom bone name' }).fill('Turnaround Tail');
  await page.getByRole('button', { name: 'Add custom bone' }).click();
  await page.getByTitle('Save to this device and the shared cloud workspace').click();

  const customBones = page.locator('[data-testid^="custom-bone-bone_"]');
  for (const view of ['Front', '3/4', 'Side', 'Back']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    await expect(customBones.first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Top', exact: true }).click();
  await expect(customBones).toHaveCount(0);

  await page.getByTitle('Save to this device and the shared cloud workspace').click();
  await page.reload();
  await openRigWorkspace(page);
  for (const view of ['Front', 'Side', 'Back']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    await expect(page.locator('[data-testid^="custom-bone-bone_"]').first()).toBeVisible();
  }
});
