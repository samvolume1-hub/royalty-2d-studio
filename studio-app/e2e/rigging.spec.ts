import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

async function openRigWorkspace(page: import('@playwright/test').Page) {
  await page.goto('/');
  // Wait for IndexedDB/cloud hydration before reading or changing layer visibility.
  // Otherwise the helper can inspect the starter project and miss the restored layer state.
  await expect(page.locator('[data-project-hydrated="true"]')).toBeVisible({ timeout: 60_000 });
  await page.locator('header nav').getByRole('button', { name: 'Rig', exact: true }).click();
  await page.getByTestId('inspector-tab-layers').click();
  const characterToggle = page.getByRole('button', { name: /^(Show|Hide) Character Rig$/ });
  await expect(characterToggle).toBeVisible({ timeout: 15_000 });
  if (await characterToggle.getAttribute('aria-label') === 'Show Character Rig') {
    await characterToggle.click();
    await expect(characterToggle).toHaveAttribute('aria-label', 'Hide Character Rig');
  }
  await page.getByTestId('inspector-tab-rig').click();
  await expect(page.locator('#rig_bones_overlay')).toBeVisible();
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

  await page.getByTestId('manual-save-button').click();
  await expect(page.getByTestId('studio-toast')).toContainText(/Saved .* to this device|Saved locally/);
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
  const protectedHeadWeight = await headWeight.inputValue();
  await page.getByTestId('smooth-skin-weights').click();
  await expect(headWeight).toHaveValue(protectedHeadWeight);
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
  await page.getByTestId('manual-save-button').click();
  await expect(page.getByTestId('studio-toast')).toContainText(/Saved .* to this device|Saved locally/);

  const customBones = page.locator('[data-testid^="custom-bone-bone_"]');
  for (const view of ['Front', '3/4', 'Side', 'Back']) {
    await page.getByRole('button', { name: view, exact: true }).first().click();
    await expect(customBones.first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Top', exact: true }).click();
  await expect(customBones).toHaveCount(0);
  // View changes do not modify the project; the persisted hierarchy is verified after reload.
  await page.getByRole('button', { name: 'Front', exact: true }).first().click();
  await page.reload();
  await openRigWorkspace(page);
  for (const view of ['Front', 'Side', 'Back']) {
    await page.getByRole('button', { name: view, exact: true }).first().click();
    await expect(page.locator('[data-testid^="custom-bone-bone_"]').first()).toBeVisible();
  }
});


test('editable rig package contains the saved custom hierarchy, weights, and five turnaround SVGs', async ({ page }) => {
  await openRigWorkspace(page);
  await page.getByRole('textbox', { name: 'Custom bone name' }).fill('Package Tail');
  await page.getByRole('button', { name: 'Add custom bone' }).click();
  await page.getByRole('button', { name: 'Select custom bone Package Tail' }).click();
  const boneRotation = page.getByRole('slider', { name: 'Selected bone rotation' });
  await boneRotation.focus();
  await boneRotation.press('ArrowRight');
  await expect(boneRotation).toHaveValue('1');

  const weight = page.getByRole('slider', { name: 'Skin weight arm_l' });
  await weight.focus();
  await weight.press('Home');
  for (let i = 0; i < 13; i += 1) await weight.press('ArrowRight');
  await expect(weight).toHaveValue('0.65');

  await page.locator('header nav').getByRole('button', { name: 'Export', exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download Rigged Character ZIP' }).click(),
  ]);
  const downloadPath = await download.path();
  if (!downloadPath) throw new Error('Rig package download did not produce a file path.');
  const archive = await JSZip.loadAsync(await readFile(downloadPath));
  const rigPath = Object.keys(archive.files).find((name) => name.endsWith('/rig_and_properties.json'));
  expect(rigPath).toBeTruthy();
  const rig = JSON.parse(await archive.file(rigPath!)!.async('string'));
  const packageBone = rig.character.customBones.find((bone: { name: string }) => bone.name === 'Package Tail');
  expect(packageBone).toBeTruthy();
  expect(rig.character.customBonePose[packageBone.id]).toBe(1);
  expect(rig.character.boneWeights.arm_l).toBe(0.65);
  expect(rig.character.protectFace).toBe(true);

  const root = rigPath!.slice(0, -'rig_and_properties.json'.length);
  const turnaroundFiles = Object.keys(archive.files).filter((name) =>
    name.startsWith(root + 'views/') && name.endsWith('.svg')
  );
  expect(turnaroundFiles).toHaveLength(5);
  for (const view of ['front', 'three_quarter', 'side', 'back', 'top']) {
    expect(turnaroundFiles.some((name) => name.endsWith(`_${view}.svg`))).toBe(true);
  }
});
