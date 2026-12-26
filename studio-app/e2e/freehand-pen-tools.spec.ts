import { expect, test, type Page } from '@playwright/test';

type PointSnapshot = {
  cx1?: number;
  cy1?: number;
  cx2?: number;
  cy2?: number;
};

type ShapeSnapshot = {
  type: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  points?: PointSnapshot[];
  closed?: boolean;
  d?: string;
};

async function createProject(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(name);
}

async function saveProject(page: Page): Promise<void> {
  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
}

async function readProjectShapes(page: Page, name: string): Promise<ShapeSnapshot[]> {
  return page.evaluate(async (projectName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      return await new Promise<ShapeSnapshot[]>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => {
          const project = (request.result as Array<{ name: string; shapes?: ShapeSnapshot[] }>).find(
            (item) => item.name === projectName
          );
          resolve(project?.shapes || []);
        };
        request.onerror = () => reject(request.error || new Error('Unable to read saved vector shapes.'));
      });
    } finally {
      db.close();
    }
  }, name);
}

async function drawZigzag(page: Page, originX: number, originY: number): Promise<void> {
  const offsets = [
    [0, 0], [18, 20], [36, -12], [54, 28], [72, -18],
    [90, 24], [108, -8], [126, 22], [144, 0], [162, 18],
  ];
  await page.mouse.move(originX, originY);
  await page.mouse.down();
  for (const [dx, dy] of offsets.slice(1)) {
    await page.mouse.move(originX + dx, originY + dy, { steps: 1 });
  }
  await page.mouse.up();
}

async function drawGradualCurve(page: Page, originX: number, originY: number): Promise<void> {
  const offsets = Array.from({ length: 31 }, (_, index) => [
    index * 10,
    Math.sin(index / 4) * 20,
  ]);
  await page.mouse.move(originX, originY);
  await page.mouse.down();
  for (const [dx, dy] of offsets.slice(1)) {
    await page.mouse.move(originX + dx, originY + dy, { steps: 1 });
  }
  await page.mouse.up();
}

async function setRangeValue(locator: ReturnType<Page['locator']>, value: number): Promise<void> {
  await locator.evaluate((element, nextValue) => {
    const input = element as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, String(nextValue));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

test('Pencil and Brush create editable open freehand vector paths with distinct stroke styles', async ({ page }) => {
  const projectName = 'T5 Freehand Tools Acceptance';
  await createProject(page, projectName);
  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();

  await page.getByTitle('Vector Pencil (N)').click();
  await drawZigzag(page, bounds!.x + 120, bounds!.y + 150);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(1);

  await page.getByTitle('Vector Brush (B)').click();
  await drawZigzag(page, bounds!.x + 390, bounds!.y + 150);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(2);

  const shapes = await readProjectShapes(page, projectName);
  const pencil = shapes[0];
  const brush = shapes[1];

  for (const shape of [pencil, brush]) {
    expect(shape.type).toBe('path');
    expect(shape.fill).toBe('none');
    expect(shape.closed).toBe(false);
    expect(shape.points?.length).toBeGreaterThan(3);
    expect(shape.d).toMatch(/^M /);
  }
  expect(pencil.strokeWidth).toBeGreaterThan(0);
  expect(brush.strokeWidth).toBeGreaterThan(pencil.strokeWidth!);
  expect(brush.opacity).toBeLessThan(1);
});

test('Lazy Draw radius reduces freehand points and smoothing produces Bézier geometry', async ({ page }) => {
  const projectName = 'T5 Lazy Draw Acceptance';
  await createProject(page, projectName);
  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();

  await page.getByTitle('Vector Pencil (N)').click();
  await drawGradualCurve(page, bounds!.x + 80, bounds!.y + 160);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(1);

  await page.getByLabel('Lazy Draw').check();
  const radius = page.locator('label').filter({ hasText: 'Radius' }).locator('input[type="range"]');
  const smooth = page.locator('label').filter({ hasText: 'Smooth' }).locator('input[type="range"]');
  await setRangeValue(radius, 80);
  await setRangeValue(smooth, 0.9);
  await expect(radius).toHaveValue('80');
  await expect(smooth).toHaveValue('0.9');

  await drawGradualCurve(page, bounds!.x + 250, bounds!.y + 160);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(2);

  const shapes = await readProjectShapes(page, projectName);
  const regularPointCount = shapes[0].points?.length || 0;
  const lazyShape = shapes[1];
  const lazyPointCount = lazyShape.points?.length || 0;
  expect(regularPointCount).toBeGreaterThan(4);
  expect(lazyPointCount).toBeGreaterThan(2);
  expect(lazyPointCount).toBeLessThan(regularPointCount);
  expect(lazyShape.d).toContain('C');
  expect(lazyShape.points?.some((point) => point.cx1 !== undefined && point.cy1 !== undefined)).toBe(true);
});

test('Pen tool commits editable open curves and closes paths from the first anchor', async ({ page }) => {
  const projectName = 'T5 Pen Tool Acceptance';
  await createProject(page, projectName);
  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();
  await page.getByTitle('Pen Tool / Bézier (P)').click();

  const openX = bounds!.x + 140;
  const openY = bounds!.y + 130;
  await page.mouse.click(openX, openY);
  await page.mouse.move(openX + 85, openY + 45);
  await page.mouse.down();
  await page.mouse.move(openX + 100, openY + 12, { steps: 4 });
  await page.mouse.up();
  await page.mouse.click(openX + 170, openY + 85);
  await expect(page.getByRole('button', { name: 'Finish Open', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Finish Open', exact: true }).click();

  const closedX = bounds!.x + 420;
  const closedY = bounds!.y + 120;
  await page.mouse.click(closedX, closedY);
  await page.mouse.click(closedX + 90, closedY + 10);
  await page.mouse.click(closedX + 55, closedY + 100);
  await page.mouse.click(closedX, closedY);

  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(2);

  const shapes = await readProjectShapes(page, projectName);
  const openPath = shapes[0];
  const closedPath = shapes[1];
  expect(openPath.type).toBe('path');
  expect(openPath.closed).toBe(false);
  expect(openPath.points).toHaveLength(3);
  expect(openPath.d).toContain('C');
  expect(openPath.points?.some((point) => point.cx1 !== undefined && point.cy1 !== undefined
    && point.cx2 !== undefined && point.cy2 !== undefined)).toBe(true);

  expect(closedPath.type).toBe('path');
  expect(closedPath.closed).toBe(true);
  expect(closedPath.points).toHaveLength(3);
  expect(closedPath.fill).not.toBe('none');
});
