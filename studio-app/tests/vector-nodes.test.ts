import test from 'node:test';
import assert from 'node:assert/strict';
import type { VectorPoint, VectorShape } from '../src/types/studio';
import {
  buildPathFromPoints,
  ensureShapePoints,
  findClosestSegmentIndex,
  getPointsBounds,
  insertPointOnSegment,
  makeEllipsePoints,
  makeLinePoints,
  makePolygonPoints,
  makeRectPoints,
  mergeAllNearbyPoints,
  mergeTwoPoints,
  movePointWithHandles,
  parsePathDataToPoints,
  parseSvgTransform,
  applySvgTransformToPoint,
  simplifyPoints,
  smoothPointsToBezier,
  togglePointSmooth,
  revealPointHandles,
  translatePoints,
} from '../src/services/vectorNodes';

function vectorShape(overrides: Partial<VectorShape> = {}): VectorShape {
  return {
    id: 'vector-test',
    type: 'path',
    name: 'Vector test',
    layerId: 'layer-vector',
    x: 0,
    y: 0,
    width: 20,
    height: 20,
    rotation: 0,
    fill: 'none',
    stroke: '#000000',
    strokeWidth: 1,
    opacity: 1,
    visible: true,
    locked: false,
    ...overrides,
  };
}

test('primitive tools create editable line, rectangle, ellipse, and polygon nodes', () => {
  assert.deepEqual(makeLinePoints(10, 20, 30, 50), [{ x: 10, y: 20 }, { x: 30, y: 50 }]);
  assert.deepEqual(makeRectPoints(30, 40, -10, -20), [
    { x: 20, y: 20 }, { x: 30, y: 20 }, { x: 30, y: 40 }, { x: 20, y: 40 },
  ]);

  const ellipse = makeEllipsePoints(0, 0, 100, 60);
  assert.equal(ellipse.length, 4);
  assert.ok(ellipse.every((point) => point.cx1 !== undefined && point.cy1 !== undefined
    && point.cx2 !== undefined && point.cy2 !== undefined));
  assert.match(buildPathFromPoints(ellipse, true), / C .* Z$/);

  const polygon = makePolygonPoints(0, 0, 100, 80, 5);
  assert.equal(polygon.length, 5);
  assert.equal(new Set(polygon.map((point) => `${point.x.toFixed(3)},${point.y.toFixed(3)}`)).size, 5);
});

test('path generation preserves cubic handles and closes only when requested', () => {
  const points: VectorPoint[] = [
    { x: 0, y: 0, cx2: 10, cy2: 0 },
    { x: 20, y: 0, cx1: 10, cy1: 0 },
  ];
  assert.equal(
    buildPathFromPoints(points, false),
    'M 0.0 0.0 C 10.0 0.0, 10.0 0.0, 20.0 0.0',
  );
  assert.ok(buildPathFromPoints([...points, { x: 20, y: 20 }], true).endsWith(' Z'));
});

test('freehand simplification preserves endpoints and meaningful corners', () => {
  const straight: VectorPoint[] = [{ x: 0, y: 0 }, { x: 5, y: 0.1 }, { x: 10, y: 0 }, { x: 20, y: 0 }];
  const simplified = simplifyPoints(straight, 1);
  assert.deepEqual(simplified, [{ x: 0, y: 0 }, { x: 20, y: 0 }]);

  const corner: VectorPoint[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 10 }];
  const kept = simplifyPoints(corner, 0.5);
  assert.equal(kept[0], corner[0]);
  assert.equal(kept.at(-1), corner.at(-1));
  assert.ok(kept.length >= 3);
});

test('smoothing and point translation preserve editable Bézier handles', () => {
  const source: VectorPoint[] = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }];
  const smoothed = smoothPointsToBezier(source, 0.5);
  assert.equal(smoothed.length, 3);
  assert.equal(smoothed[0].cx1, undefined);
  assert.ok(smoothed[1].cx1 !== undefined && smoothed[1].cx2 !== undefined);
  assert.equal(smoothed[2].cx2, undefined);

  const moved = movePointWithHandles(smoothed[1], 5, -3);
  assert.deepEqual(moved, {
    x: 15, y: 7,
    cx1: smoothed[1].cx1! + 5, cy1: smoothed[1].cy1! - 3,
    cx2: smoothed[1].cx2! + 5, cy2: smoothed[1].cy2! - 3,
  });
  assert.deepEqual(translatePoints(source, 2, 4), [
    { x: 2, y: 4 }, { x: 12, y: 14 }, { x: 22, y: 4 },
  ]);
});

test('curve segment insertion uses an exact De Casteljau split at its midpoint', () => {
  const points: VectorPoint[] = [
    { x: 0, y: 0, cx2: 0, cy2: 10 },
    { x: 20, y: 0, cx1: 20, cy1: 10 },
  ];
  const original = structuredClone(points);
  const inserted = insertPointOnSegment(points, 0, false);
  assert.equal(inserted.length, 3);
  assert.deepEqual(inserted[0], { x: 0, y: 0, cx2: 0, cy2: 5 });
  assert.deepEqual(inserted[1], { x: 10, y: 7.5, cx1: 5, cy1: 7.5, cx2: 15, cy2: 7.5 });
  assert.deepEqual(inserted[2], { x: 20, y: 0, cx1: 20, cy1: 5 });
  assert.deepEqual(points, original, 'inserting a node must not mutate the source points');
});

test('revealing and toggling smooth handles is deterministic and reversible', () => {
  const points: VectorPoint[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 10 }];
  const revealed = revealPointHandles(points, 1, false);
  assert.ok(revealed[1].cx1 !== undefined && revealed[1].cx2 !== undefined);
  assert.deepEqual(revealPointHandles(revealed, 1, false), revealed);
  const sharp = togglePointSmooth(revealed, 1, false);
  assert.equal(sharp[1].cx1, undefined);
  assert.equal(sharp[1].cx2, undefined);
  const smooth = togglePointSmooth(sharp, 1, false);
  assert.ok(smooth[1].cx1 !== undefined && smooth[1].cx2 !== undefined);
  assert.equal(points[1].cx1, undefined, 'node editing must not mutate source points');
});

test('segment hit-testing finds straight and cubic paths and respects its distance limit', () => {
  const straight = findClosestSegmentIndex([{ x: 0, y: 0 }, { x: 20, y: 0 }], 10, 2, false, 3);
  assert.deepEqual(straight, { segIdx: 0, dist: 2 });
  assert.equal(findClosestSegmentIndex([{ x: 0, y: 0 }, { x: 20, y: 0 }], 10, 2, false, 1), null);

  const curved = findClosestSegmentIndex([
    { x: 0, y: 0, cx2: 0, cy2: 10 },
    { x: 20, y: 0, cx1: 20, cy1: 10 },
  ], 10, 7.5, false, 2);
  assert.equal(curved?.segIdx, 0);
  assert.ok((curved?.dist ?? Infinity) < 1);
});

test('merging endpoints closes an open path and preserves surviving geometry immutably', () => {
  const points: VectorPoint[] = [
    { x: 0, y: 0, cx1: -2, cy1: 0 },
    { x: 10, y: 10 },
    { x: 0.5, y: 0.5 },
  ];
  const original = structuredClone(points);
  const merged = mergeTwoPoints(points, 0, 2, false);
  assert.equal(merged.points.length, 2);
  assert.equal(merged.closed, true);
  assert.equal(merged.mergedIndex, 1);
  assert.deepEqual(merged.points[1], { x: 0.5, y: 0.5, cx1: -1.5, cy1: 0.5 });
  assert.deepEqual(points, original);
});

test('nearby-point merging repeats until no eligible pairs remain', () => {
  const points: VectorPoint[] = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 10, y: 0 }, { x: 11, y: 0 },
  ];
  const result = mergeAllNearbyPoints(points, 2, false);
  assert.equal(result.mergedCount, 2);
  assert.equal(result.points.length, 2);
  assert.equal(result.closed, false);
  assert.deepEqual(points.map((point) => point.x), [0, 1, 10, 11]);
});

test('legacy primitive shapes hydrate into editable nodes and bounds are calculated from anchors', () => {
  const legacy = vectorShape({ type: 'rect', x: 10, y: 20, width: 30, height: 40 });
  const hydrated = ensureShapePoints(legacy);
  assert.equal(hydrated.points.length, 4);
  assert.equal(hydrated.closed, true);
  assert.deepEqual(getPointsBounds(hydrated.points), { x: 10, y: 20, width: 30, height: 40 });

  const line = ensureShapePoints(vectorShape({ type: 'line', x: 5, y: 6, width: 10, height: 12 }));
  assert.deepEqual(line.points, [{ x: 5, y: 6 }, { x: 15, y: 18 }]);
  assert.equal(line.closed, false);
});

test('SVG transform lists compose correctly and transform anchors plus Bézier handles', () => {
  const matrix = parseSvgTransform('translate(10 20) scale(2)');
  assert.deepEqual(matrix, { a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 });

  const transformed = applySvgTransformToPoint({
    x: 5, y: 6, cx1: 4, cy1: 5, cx2: 7, cy2: 8,
  }, matrix!);
  assert.deepEqual(transformed, {
    x: 20, y: 32, cx1: 18, cy1: 30, cx2: 24, cy2: 36,
  });

  const aroundCenter = parseSvgTransform('rotate(90 10 10)');
  const rotated = applySvgTransformToPoint({ x: 11, y: 10 }, aroundCenter!);
  assert.ok(Math.abs(rotated.x - 10) < 1e-9);
  assert.ok(Math.abs(rotated.y - 11) < 1e-9);

  assert.equal(parseSvgTransform('perspective(2)'), null);
  assert.equal(parseSvgTransform('translate(10) broken'), null);
});

test('unsupported SVG path commands and multiple subpaths are explicitly detected', () => {
  const arc = parsePathDataToPoints('M 0 0 A 10 10 0 0 1 20 20');
  assert.deepEqual(arc.unsupportedCommands, ['A']);

  const smoothCubic = parsePathDataToPoints('M 0 0 C 5 0 5 10 10 10 S 15 20 20 20');
  assert.deepEqual(smoothCubic.unsupportedCommands, ['S']);

  const smoothQuadratic = parsePathDataToPoints('M 0 0 Q 5 10 10 0 T 20 0');
  assert.deepEqual(smoothQuadratic.unsupportedCommands, ['T']);

  const subpaths = parsePathDataToPoints('M 0 0 L 10 0 M 20 20 L 30 20');
  assert.deepEqual(subpaths.unsupportedCommands, ['multiple subpaths']);
});

test('SVG path parsing supports absolute and relative line, cubic, quadratic, and close commands', () => {
  const parsed = parsePathDataToPoints('M 0 0 l 10 0 h 5 v 5 c 0 5 5 5 5 0 q 5 -5 10 0 z');
  assert.equal(parsed.closed, true);
  assert.equal(parsed.points.length, 6);
  assert.deepEqual(parsed.points[0], { x: 0, y: 0 });
  assert.deepEqual(parsed.points[1], { x: 10, y: 0 });
  assert.deepEqual(parsed.points[2], { x: 15, y: 0 });
  assert.deepEqual(parsed.points[3], { x: 15, y: 5, cx2: 15, cy2: 10 });
  assert.deepEqual({ x: parsed.points[4].x, y: parsed.points[4].y, cx1: parsed.points[4].cx1, cy1: parsed.points[4].cy1 }, { x: 20, y: 5, cx1: 20, cy1: 10 });
  assert.ok(Math.abs((parsed.points[4].cx2 ?? 0) - 23.333333333333332) < 1e-9);
  assert.ok(Math.abs((parsed.points[4].cy2 ?? 0) - 1.6666666666666667) < 1e-9);
  assert.ok(Math.abs(parsed.points[5].x - 30) < 1e-9 && Math.abs(parsed.points[5].y - 5) < 1e-9);
  assert.ok(Math.abs((parsed.points[5].cx1 ?? 0) - 26.666666666666668) < 1e-9);
  assert.ok(Math.abs((parsed.points[5].cy1 ?? 0) - 1.6666666666666667) < 1e-9);
});
