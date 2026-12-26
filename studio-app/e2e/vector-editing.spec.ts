import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('editable vector nodes survive point editing, local save/reload, and JSON export', async ({ page }) => {
  const projectName = 'T5 Vector Roundtrip';
  await page.goto('/');
  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(projectName);

  await page.getByTitle('Vector Rectangle').click();
  const stage = page.locator('.checker-bg svg').first();
  await expect(stage).toBeVisible();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();
  const x = bounds!.x + Math.min(150, bounds!.width * 0.28);
  const y = bounds!.y + Math.min(130, bounds!.height * 0.28);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 75, { steps: 6 });
  await page.mouse.up();

  await page.getByTitle('Select Points / Nodes (A)').click();
  await expect(page.getByText('4 pts', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  await expect(page.getByText(/^5 pts/)).toBeVisible();

  // Reveal and move a real Bézier handle, not just a decorative node marker.
  await stage.locator('.editor-only-overlay rect').first().click();
  await page.getByRole('button', { name: 'Handles', exact: true }).click();
  const handles = stage.locator('.editor-only-overlay circle');
  await expect(handles).toHaveCount(3);
  const handle = handles.first();
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  const beforeX = Number(await handle.getAttribute('cx'));
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 12, handleBox!.y + handleBox!.height / 2 + 8, { steps: 4 });
  await page.mouse.up();
  const afterX = Number(await handle.getAttribute('cx'));
  expect(afterX).not.toBe(beforeX);

  // Exercise open/close without converting the vector to a raster.
  await page.getByRole('button', { name: 'Closed', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Closed', exact: true })).toBeVisible();

  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
  await page.reload();
  // Wait for the asynchronous IndexedDB project hydration before exporting React state.
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue(projectName);

  const persisted = await page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const projects = await new Promise<Array<{ name: string; shapes: Array<{ points?: Array<{ cx1?: number; cy1?: number; cx2?: number; cy2?: number }> }> }>>((resolve, reject) => {
      const tx = db.transaction('projects', 'readonly');
      const request = tx.objectStore('projects').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    const project = projects.find((item) => item.name === name);
    const points = project?.shapes?.find((shape) => shape.points?.length === 5)?.points || [];
    return {
      pointCount: points.length,
      hasEditableHandles: points.some((point) => point.cx1 !== undefined && point.cy1 !== undefined
        && point.cx2 !== undefined && point.cy2 !== undefined),
    };
  }, projectName);
  expect(persisted.pointCount).toBe(5);
  expect(persisted.hasEditableHandles).toBe(true);

  await page.getByRole('button', { name: 'file', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Project JSON', exact: true }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  const exported = JSON.parse(await readFile(path!, 'utf8')) as {
    shapes?: Array<{ points?: Array<{ cx1?: number; cy1?: number; cx2?: number; cy2?: number }> }>;
  };
  const exportedVector = exported.shapes?.find((shape) => shape.points?.length === 5);
  expect(exportedVector?.points).toHaveLength(5);
  expect(exportedVector?.points?.some((point) => point.cx1 !== undefined && point.cy1 !== undefined
    && point.cx2 !== undefined && point.cy2 !== undefined)).toBe(true);
});

test('unified SVG import removes active content and inserts editable vector geometry', async ({ page }) => {
  await page.goto('/');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <script>window.__t5SvgInjected = true</script>
    <rect x="10" y="10" width="80" height="80" fill="#D6B64C" onload="window.__t5SvgInjected = true" />
  </svg>`;
  await page.locator('input[type="file"][accept*=".svg"]').setInputFiles({
    name: 'T5-safe-import.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });

  await expect(page.getByText(/Imported 1 editable vector shape\(s\)/)).toBeVisible();
  await expect(page.getByText('4 pts', { exact: true })).toBeVisible();

  const unsafeContent = await page.evaluate(() => ({
    scriptCount: document.querySelectorAll('.checker-bg svg script').length,
    inlineHandlers: Array.from(document.querySelectorAll('.checker-bg svg *')).some((element) =>
      Array.from(element.attributes).some((attribute) => attribute.name.toLowerCase().startsWith('on'))
    ),
    injected: Boolean((window as Window & { __t5SvgInjected?: boolean }).__t5SvgInjected),
  }));
  expect(unsafeContent).toEqual({ scriptCount: 0, inlineHandlers: false, injected: false });
});


test('SVG imports with unsupported path geometry are preserved intact instead of partially converted', async ({ page }) => {
  await page.goto('/');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <path d="M 10 10 A 25 25 0 0 1 60 60" fill="none" stroke="#D6B64C" />
    <rect x="65" y="65" width="20" height="20" fill="#ffffff" />
  </svg>`;
  await page.locator('input[type="file"][accept*=".svg"]').setInputFiles({
    name: 'T5-unsupported-path.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });

  await expect(page.getByText(/Preserved "T5-unsupported-path.svg" as a complete SVG scene asset/)).toBeVisible();
  await expect(page.getByText('4 pts', { exact: true })).toHaveCount(0);

  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
  const retained = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const projects = await new Promise<Array<{ scene?: { props?: Array<{ name: string; svgContent?: string }> } }>>((resolve, reject) => {
      const tx = db.transaction('projects', 'readonly');
      const request = tx.objectStore('projects').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return projects.some((project) => project.scene?.props?.some((prop) =>
      prop.name === 'T5-unsupported-path.svg' && prop.svgContent?.includes('A 25 25 0 0 1 60 60')
    ));
  });
  expect(retained).toBe(true);
});


test('SVG import applies inherited group and element transforms to editable geometry', async ({ page }) => {
  await page.goto('/');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <g transform="translate(10 20)">
      <rect x="10" y="10" width="10" height="10" transform="scale(2)" fill="#D6B64C" />
    </g>
  </svg>`;
  await page.locator('input[type="file"][accept*=".svg"]').setInputFiles({
    name: 'T5-transformed-geometry.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });

  await expect(page.getByText(/Imported 1 editable vector shape\(s\)/)).toBeVisible();
  await expect(page.getByText('4 pts', { exact: true })).toBeVisible();
  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();

  const imported = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const projects = await new Promise<Array<{ shapes?: Array<{ name: string; x: number; y: number; width: number; height: number; points?: Array<{ x: number; y: number }> }> }>>((resolve, reject) => {
      const tx = db.transaction('projects', 'readonly');
      const request = tx.objectStore('projects').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return projects.flatMap((project) => project.shapes || []).find((shape) => shape.name === 'SVG rect 1') || null;
  });

  expect(imported).not.toBeNull();
  expect(imported?.x).toBeCloseTo(-64, 6);
  expect(imported?.y).toBeCloseTo(-32, 6);
  expect(imported?.width).toBeCloseTo(64, 6);
  expect(imported?.height).toBeCloseTo(64, 6);
  expect(imported?.points?.map((point) => [point.x, point.y])).toEqual([
    [-64, -32], [0, -32], [0, 32], [-64, 32],
  ]);
});



test('SVG import preserves the original asset when a transform cannot preserve stroked geometry', async ({ page }) => {
  await page.goto('/');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <path d="M 10 10 L 80 80" transform="scale(2 1)" fill="none" stroke="#000000" stroke-width="4" />
  </svg>`;
  await page.locator('input[type="file"][accept*=".svg"]').setInputFiles({
    name: 'T5-nonuniform-stroke.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });

  await expect(page.getByText(/Preserved "T5-nonuniform-stroke.svg" as a complete SVG scene asset/)).toBeVisible();
  await expect(page.getByText('2 pts', { exact: true })).toHaveCount(0);

  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
  const retained = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const projects = await new Promise<Array<{ scene?: { props?: Array<{ name: string; svgContent?: string }> } }>>((resolve, reject) => {
      const tx = db.transaction('projects', 'readonly');
      const request = tx.objectStore('projects').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return projects.some((project) => project.scene?.props?.some((prop) =>
      prop.name === 'T5-nonuniform-stroke.svg' && prop.svgContent?.includes('transform="scale(2 1)"')
    ));
  });
  expect(retained).toBe(true);
});


test('Fill tool changes a closed vector shape fill without altering its geometry', async ({ page }) => {
  await page.goto('/');
  await page.getByTitle('Vector Rectangle').click();
  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();
  const x = bounds!.x + Math.min(150, bounds!.width * 0.28);
  const y = bounds!.y + Math.min(130, bounds!.height * 0.28);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 75, { steps: 5 });
  await page.mouse.up();

  const shape = stage.locator('path').last();
  await expect(shape).toHaveAttribute('fill', '#D6B64C');
  const beforePath = await shape.getAttribute('d');

  await page.locator('input[title="Active Draw Color"]').evaluate((element) => {
    const input = element as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '#2A7FFF');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.keyboard.press('g');
  await shape.click({ position: { x: 30, y: 25 } });

  await expect(shape).toHaveAttribute('fill', '#2a7fff');
  expect(await shape.getAttribute('d')).toBe(beforePath);
});


test('Fill tool can target the interior of a closed path whose current fill is none', async ({ page }) => {
  await page.goto('/');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect x="10" y="10" width="80" height="80" fill="none" stroke="#181A1D" stroke-width="2" />
  </svg>`;
  await page.locator('input[type="file"][accept*=".svg"]').setInputFiles({
    name: 'T5-unfilled-rectangle.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });

  await expect(page.getByText(/Imported 1 editable vector shape\(s\)/)).toBeVisible();
  const stage = page.locator('.checker-bg svg').first();
  const shape = stage.locator('path').last();
  await expect(shape).toHaveAttribute('fill', 'none');
  await page.keyboard.press('g');
  await shape.click({ position: { x: 35, y: 35 } });
  await expect(shape).toHaveAttribute('fill', '#D6B64C');
});


test('Eyedropper samples solid vector fills and falls back to stroke color', async ({ page }) => {
  await page.goto('/');
  await page.getByTitle('Vector Rectangle').click();
  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();
  const x = bounds!.x + Math.min(150, bounds!.width * 0.28);
  const y = bounds!.y + Math.min(130, bounds!.height * 0.28);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 75, { steps: 5 });
  await page.mouse.up();

  const shape = stage.locator('path').last();
  const beforePath = await shape.getAttribute('d');
  await page.locator('input[title="Active Draw Color"]').evaluate((element) => {
    const input = element as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '#2A7FFF');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.keyboard.press('i');
  await shape.click({ position: { x: 30, y: 25 } });
  await expect(page.locator('input[title="Active Draw Color"]')).toHaveValue('#d6b64c');
  expect(await shape.getAttribute('d')).toBe(beforePath);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect x="10" y="10" width="80" height="80" fill="none" stroke="#123456" stroke-width="3" />
  </svg>`;
  await page.locator('input[type="file"][accept*=".svg"]').setInputFiles({
    name: 'T5-eyedropper-stroke.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });
  await expect(page.getByText(/Imported 1 editable vector shape\(s\)/)).toBeVisible();
  // SVG import intentionally returns the canvas to node selection; reactivate Eyedropper.
  await page.keyboard.press('i');
  const importedShape = stage.locator('path').last();
  await expect(importedShape).toHaveAttribute('fill', 'none');
  await importedShape.click({ position: { x: 35, y: 35 } });
  await expect(page.locator('input[title="Active Draw Color"]')).toHaveValue('#123456');
});
