import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { env } from 'node:process';
import JSZip from 'jszip';

const baseURL = env.STUDIO_BASE_URL || 'https://royalty-2d-studio.onrender.com';

type CloudProject = {
  id: string;
  name: string;
  character?: {
    customBones?: Array<{ name: string; id: string }>;
    customBonePose?: Record<string, number>;
    boneWeights?: Record<string, number>;
    protectFace?: boolean;
  };
};

async function listCloudProjects(api: APIRequestContext): Promise<CloudProject[]> {
  const response = await api.get(`${baseURL}/api/cloud/projects`);
  expect(response.ok(), 'production project listing should succeed').toBe(true);
  const payload = await response.json();
  return Array.isArray(payload.projects) ? payload.projects as CloudProject[] : [];
}

async function openRigWorkspace(page: Page): Promise<void> {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.locator('header nav').getByRole('button', { name: 'Rig', exact: true }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).last().click();
  const showCharacter = page.getByRole('button', { name: 'Show Character Rig' });
  if (await showCharacter.count()) await showCharacter.click();
  await page.getByRole('button', { name: 'Rig', exact: true }).last().click();
}

function isProjectSave(response: { url(): string; request(): { method(): string } }): boolean {
  return new URL(response.url()).pathname === '/api/cloud/projects'
    && response.request().method() === 'PUT';
}

function isVersionCreate(response: { url(): string; request(): { method(): string } }): boolean {
  return /\/api\/cloud\/projects\/[^/]+\/versions$/.test(new URL(response.url()).pathname)
    && response.request().method() === 'POST';
}

test('live production rigging edit, cloud save/reopen, and editable rig package', async ({ page, request }) => {
  test.setTimeout(300_000);
  const fixtureName = `T7 Production Rig Acceptance ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let projectId: string | undefined;

  try {
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });

    // Create and save an isolated cloud fixture; never edit the shared/default project.
    await page.getByRole('button', { name: 'file', exact: true }).click();
    await page.getByRole('button', { name: 'New Project', exact: true }).click();
    const projectName = page.getByRole('textbox', { name: 'Project name' });
    await expect(projectName).toBeVisible();
    await projectName.fill(fixtureName);

    const initialSave = page.waitForResponse(isProjectSave, { timeout: 60_000 });
    const initialVersion = page.waitForResponse(isVersionCreate, { timeout: 60_000 });
    await page.getByTitle('Save to this device and the shared cloud workspace').click();
    const [initialSaveResponse, initialVersionResponse] = await Promise.all([initialSave, initialVersion]);
    expect(initialSaveResponse.ok()).toBe(true);
    expect(initialVersionResponse.ok()).toBe(true);

    const created = (await listCloudProjects(request)).find((item) => item.name === fixtureName);
    expect(created, 'the uniquely named disposable rigging project should be in production cloud').toBeDefined();
    projectId = created!.id;

    await page.locator('header nav').getByRole('button', { name: 'Rig', exact: true }).click();
    await page.getByRole('button', { name: 'Layers', exact: true }).last().click();
    const showCharacter = page.getByRole('button', { name: 'Show Character Rig' });
    if (await showCharacter.count()) await showCharacter.click();
    await page.getByRole('button', { name: 'Rig', exact: true }).last().click();

    // IK/FK mode must gate the matching target independently.
    await expect(page.getByTestId('ik-target-arm_l')).toBeVisible();
    await page.getByRole('button', { name: 'arm l IK mode' }).click();
    await expect(page.getByRole('button', { name: 'arm l FK mode' })).toBeVisible();
    await expect(page.getByTestId('ik-target-arm_l')).toHaveCount(0);
    await page.getByRole('button', { name: 'arm l FK mode' }).click();
    await expect(page.getByTestId('ik-target-arm_l')).toBeVisible();

    // A custom bone must have a real parent and an independently persisted pose.
    await page.getByRole('textbox', { name: 'Custom bone name' }).fill('T7 Production Tail');
    await page.getByRole('button', { name: 'Add custom bone' }).click();
    const customBone = page.getByRole('button', { name: 'Select custom bone T7 Production Tail' });
    await expect(customBone).toContainText('Spine / Torso');
    const rotation = page.getByRole('slider', { name: 'Selected bone rotation' });
    await rotation.focus();
    await rotation.press('ArrowRight');
    await expect(rotation).toHaveValue('1');

    // Skin weights must affect the rendered limb, not only a label or heatmap.
    const armWeight = page.getByRole('slider', { name: 'Skin weight arm_l' });
    const armDeformation = page.getByTestId('skin-deform-arm_l');
    await armWeight.focus();
    await armWeight.press('Home');
    for (let i = 0; i < 13; i += 1) await armWeight.press('ArrowRight');
    await expect(armWeight).toHaveValue('0.65');
    await expect(armDeformation).toHaveAttribute('data-skin-weight', '0.65');
    await expect(armDeformation).toHaveAttribute('transform', /rotate\(5\.2\)/);

    // Face protection must restore full head influence and disable direct head weighting.
    const protectFace = page.getByRole('checkbox', { name: 'Protect Face' });
    const headWeight = page.getByRole('slider', { name: 'Skin weight head' });
    await expect(protectFace).toBeChecked();
    await expect(headWeight).toBeDisabled();
    await expect(page.getByTestId('skin-deform-head')).toHaveAttribute('data-skin-weight', '1');

    const save = page.waitForResponse(isProjectSave, { timeout: 60_000 });
    const version = page.waitForResponse(isVersionCreate, { timeout: 60_000 });
    await page.getByTitle('Save to this device and the shared cloud workspace').click();
    const [saveResponse, versionResponse] = await Promise.all([save, version]);
    expect(saveResponse.ok()).toBe(true);
    expect(versionResponse.ok()).toBe(true);

    // Reload the deployed app and re-open the same fixture from durable local/cloud state.
    const cloudSaved = (await listCloudProjects(request)).find((item) => item.id === projectId);
    expect(cloudSaved?.character?.customBones?.some((bone) => bone.name === 'T7 Production Tail')).toBe(true);
    const savedBone = cloudSaved!.character!.customBones!.find((bone) => bone.name === 'T7 Production Tail')!;
    expect(cloudSaved!.character!.customBonePose?.[savedBone.id]).toBe(1);
    expect(cloudSaved!.character!.boneWeights?.arm_l).toBe(0.65);
    expect(cloudSaved!.character!.protectFace).toBe(true);

    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue(fixtureName);
    await page.locator('header nav').getByRole('button', { name: 'Rig', exact: true }).click();
    await page.getByRole('button', { name: 'Layers', exact: true }).last().click();
    const showAfterReload = page.getByRole('button', { name: 'Show Character Rig' });
    if (await showAfterReload.count()) await showAfterReload.click();
    await page.getByRole('button', { name: 'Rig', exact: true }).last().click();

    await expect(page.getByRole('button', { name: 'Select custom bone T7 Production Tail' })).toContainText('1°');
    await expect(page.getByRole('slider', { name: 'Skin weight arm_l' })).toHaveValue('0.65');
    await expect(page.getByTestId('skin-deform-arm_l')).toHaveAttribute('transform', /rotate\(5\.2\)/);
    await expect(page.getByRole('checkbox', { name: 'Protect Face' })).toBeChecked();
    await expect(page.getByRole('slider', { name: 'Skin weight head' })).toBeDisabled();

    // Inspect the downloaded archive rather than trusting the filename or toast.
    await page.locator('header nav').getByRole('button', { name: 'Export', exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Rigged Character ZIP' }).click(),
    ]);
    const downloadPath = await download.path();
    if (!downloadPath) throw new Error('The production rig package did not produce a downloadable file.');
    const archive = await JSZip.loadAsync(await readFile(downloadPath));
    const rigPath = Object.keys(archive.files).find((name) => name.endsWith('/rig_and_properties.json'));
    expect(rigPath, 'the rig ZIP should contain its editable rig manifest').toBeTruthy();
    const rig = JSON.parse(await archive.file(rigPath!)!.async('string'));
    const exportedBone = rig.character.customBones.find((bone: { name: string }) => bone.name === 'T7 Production Tail');
    expect(exportedBone).toBeTruthy();
    expect(rig.character.customBonePose[exportedBone.id]).toBe(1);
    expect(rig.character.boneWeights.arm_l).toBe(0.65);
    expect(rig.character.protectFace).toBe(true);

    const viewRoot = rigPath!.slice(0, -'rig_and_properties.json'.length);
    const viewFiles = Object.keys(archive.files).filter((name) => name.startsWith(viewRoot + 'views/') && name.endsWith('.svg'));
    expect(viewFiles).toHaveLength(5);
    for (const view of ['front', 'three_quarter', 'side', 'back', 'top']) {
      expect(viewFiles.some((name) => name.endsWith(`_${view}.svg`))).toBe(true);
    }
  } finally {
    // Cleanup is scoped to the exact disposable project ID created above.
    if (projectId) {
      const deleted = await request.delete(`${baseURL}/api/cloud/projects/${encodeURIComponent(projectId)}`);
      expect(deleted.ok() || deleted.status() === 404, 'the exact T7 disposable project should be deleted').toBe(true);
      const remaining = await listCloudProjects(request);
      expect(remaining.some((item) => item.id === projectId), 'the T7 disposable project must be cleaned up').toBe(false);
    }
  }
});
