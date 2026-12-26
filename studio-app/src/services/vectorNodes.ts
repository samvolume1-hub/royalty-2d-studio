import { VectorPoint, VectorShape } from '../types/studio';

const KAPPA = 0.5522847498;

/**
 * Generates an SVG path `d` string from editable vector nodes (`points`).
 * Uses cubic Bézier `C` segments whenever either endpoint has control handles,
 * otherwise uses straight `L` segments.
 */
export function buildPathFromPoints(points: VectorPoint[], closed = false): string {
  if (!points.length) return '';
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  const segCount = closed ? points.length : points.length - 1;

  for (let i = 0; i < segCount; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    const hasOut = p1.cx2 !== undefined && p1.cy2 !== undefined;
    const hasIn = p2.cx1 !== undefined && p2.cy1 !== undefined;

    if (hasOut || hasIn) {
      const c1x = hasOut ? p1.cx2! : p1.x;
      const c1y = hasOut ? p1.cy2! : p1.y;
      const c2x = hasIn ? p2.cx1! : p2.x;
      const c2y = hasIn ? p2.cy1! : p2.y;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    } else {
      d += ` L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
  }

  if (closed) d += ' Z';
  return d;
}

export function makeLinePoints(x1: number, y1: number, x2: number, y2: number): VectorPoint[] {
  return [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
  ];
}

export function makeRectPoints(x: number, y: number, w: number, h: number): VectorPoint[] {
  const x1 = w < 0 ? x + w : x;
  const y1 = h < 0 ? y + h : y;
  const x2 = x1 + Math.abs(w);
  const y2 = y1 + Math.abs(h);
  return [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ];
}

export function makeEllipsePoints(x: number, y: number, w: number, h: number): VectorPoint[] {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(0.5, Math.abs(w / 2));
  const ry = Math.max(0.5, Math.abs(h / 2));
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;

  return [
    { x: cx, y: cy - ry, cx1: cx - ox, cy1: cy - ry, cx2: cx + ox, cy2: cy - ry },
    { x: cx + rx, y: cy, cx1: cx + rx, cy1: cy - oy, cx2: cx + rx, cy2: cy + oy },
    { x: cx, y: cy + ry, cx1: cx + ox, cy1: cy + ry, cx2: cx - ox, cy2: cy + ry },
    { x: cx - rx, y: cy, cx1: cx - rx, cy1: cy + oy, cx2: cx - rx, cy2: cy - oy },
  ];
}

export function makePolygonPoints(x: number, y: number, w: number, h: number, sides = 6): VectorPoint[] {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(0.5, Math.abs(w / 2));
  const ry = Math.max(0.5, Math.abs(h / 2));
  return Array.from({ length: sides }, (_, i) => {
    const ang = (i * Math.PI * 2) / sides - Math.PI / 2;
    return {
      x: cx + Math.cos(ang) * rx,
      y: cy + Math.sin(ang) * ry,
    };
  });
}

function perpDist(pt: VectorPoint, a: VectorPoint, b: VectorPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

/** Ramer-Douglas-Peucker simplification so freehand strokes become clean editable nodes. */
export function simplifyPoints(points: VectorPoint[], tolerance = 2.2): VectorPoint[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let idx = 0;
  const last = points.length - 1;
  for (let i = 1; i < last; i++) {
    const d = perpDist(points[i], points[0], points[last]);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > tolerance) {
    const left = simplifyPoints(points.slice(0, idx + 1), tolerance);
    const right = simplifyPoints(points.slice(idx), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[last]];
}

/** Converts polyline points into smooth Catmull-Rom cubic Bézier node handles. */
export function smoothPointsToBezier(points: VectorPoint[], tension = 0.25, closed = false): VectorPoint[] {
  if (points.length < 3 || tension <= 0.01) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }
  const n = points.length;
  const t = Math.min(0.45, tension * 0.4);
  return points.map((p, i) => {
    const prev = i > 0 ? points[i - 1] : closed ? points[n - 1] : p;
    const next = i < n - 1 ? points[i + 1] : closed ? points[0] : p;
    const isEnd = !closed && (i === 0 || i === n - 1);
    if (isEnd) return { x: p.x, y: p.y };
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    return {
      x: p.x,
      y: p.y,
      cx1: p.x - dx * t,
      cy1: p.y - dy * t,
      cx2: p.x + dx * t,
      cy2: p.y + dy * t,
    };
  });
}

/**
 * Guarantees every shape has an editable `points` array and `closed` flag,
 * converting legacy primitive shapes on demand.
 */
export function ensureShapePoints(shape: VectorShape): { points: VectorPoint[]; closed: boolean } {
  if (shape.points && shape.points.length > 0) {
    return { points: shape.points, closed: Boolean(shape.closed) };
  }
  switch (shape.type) {
    case 'line':
      return {
        points: makeLinePoints(shape.x, shape.y, shape.x + shape.width, shape.y + shape.height),
        closed: false,
      };
    case 'rect':
      return {
        points: makeRectPoints(shape.x, shape.y, shape.width, shape.height),
        closed: true,
      };
    case 'ellipse':
      return {
        points: makeEllipsePoints(shape.x, shape.y, shape.width, shape.height),
        closed: true,
      };
    case 'polygon':
      return {
        points: makePolygonPoints(shape.x, shape.y, shape.width, shape.height, 6),
        closed: true,
      };
    case 'path':
    default: {
      if (shape.d) {
        const parsed = parsePathDataToPoints(shape.d);
        if (parsed.points.length > 0) return parsed;
      }
      return { points: [{ x: shape.x, y: shape.y }], closed: false };
    }
  }
}

export function getPointsBounds(points: VectorPoint[]): { x: number; y: number; width: number; height: number } {
  if (!points.length) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function movePointWithHandles(pt: VectorPoint, dx: number, dy: number): VectorPoint {
  return {
    x: pt.x + dx,
    y: pt.y + dy,
    ...(pt.cx1 !== undefined ? { cx1: pt.cx1 + dx } : {}),
    ...(pt.cy1 !== undefined ? { cy1: pt.cy1 + dy } : {}),
    ...(pt.cx2 !== undefined ? { cx2: pt.cx2 + dx } : {}),
    ...(pt.cy2 !== undefined ? { cy2: pt.cy2 + dy } : {}),
  };
}

export function translatePoints(points: VectorPoint[], dx: number, dy: number): VectorPoint[] {
  return points.map((p) => movePointWithHandles(p, dx, dy));
}

export function insertPointOnSegment(points: VectorPoint[], segIdx: number, closed: boolean): VectorPoint[] {
  if (points.length < 2) return points;
  const i = Math.max(0, Math.min(closed ? points.length - 1 : points.length - 2, segIdx));
  const j = (i + 1) % points.length;
  const p0 = points[i];
  const p3 = points[j];
  const hasCurve = p0.cx2 !== undefined || p3.cx1 !== undefined;

  if (!hasCurve) {
    const mid: VectorPoint = { x: (p0.x + p3.x) / 2, y: (p0.y + p3.y) / 2 };
    const next = [...points];
    next.splice(i + 1, 0, mid);
    return next;
  }

  // Exact De Casteljau split at t = 0.5
  const c1x = p0.cx2 ?? p0.x;
  const c1y = p0.cy2 ?? p0.y;
  const c2x = p3.cx1 ?? p3.x;
  const c2y = p3.cy1 ?? p3.y;

  const p01x = (p0.x + c1x) / 2;
  const p01y = (p0.y + c1y) / 2;
  const p12x = (c1x + c2x) / 2;
  const p12y = (c1y + c2y) / 2;
  const p23x = (c2x + p3.x) / 2;
  const p23y = (c2y + p3.y) / 2;

  const p012x = (p01x + p12x) / 2;
  const p012y = (p01y + p12y) / 2;
  const p123x = (p12x + p23x) / 2;
  const p123y = (p12y + p23y) / 2;

  const mid: VectorPoint = {
    x: (p012x + p123x) / 2,
    y: (p012y + p123y) / 2,
    cx1: p012x,
    cy1: p012y,
    cx2: p123x,
    cy2: p123y,
  };

  const next = points.map((p) => ({ ...p }));
  next[i].cx2 = p01x;
  next[i].cy2 = p01y;
  next[j].cx1 = p23x;
  next[j].cy1 = p23y;
  next.splice(i + 1, 0, mid);
  return next;
}

export function togglePointSmooth(points: VectorPoint[], idx: number, closed: boolean): VectorPoint[] {
  if (!points[idx]) return points;
  const next = points.map((p) => ({ ...p }));
  const pt = next[idx];
  const hasHandles = pt.cx1 !== undefined || pt.cx2 !== undefined;
  if (hasHandles) {
    delete pt.cx1;
    delete pt.cy1;
    delete pt.cx2;
    delete pt.cy2;
    return next;
  }

  const n = next.length;
  const prev = idx > 0 ? next[idx - 1] : closed ? next[n - 1] : pt;
  const nxt = idx < n - 1 ? next[idx + 1] : closed ? next[0] : pt;
  const dx = (nxt.x - prev.x) * 0.22;
  const dy = (nxt.y - prev.y) * 0.22;
  pt.cx1 = pt.x - dx;
  pt.cy1 = pt.y - dy;
  pt.cx2 = pt.x + dx;
  pt.cy2 = pt.y + dy;
  return next;
}

/**
 * Ensures the selected node has visible, draggable Bézier control handles (`cx1/cy1`, `cx2/cy2`).
 * Unlike togglePointSmooth, this never removes handles — it always reveals them.
 */
export function revealPointHandles(points: VectorPoint[], idx: number, closed: boolean): VectorPoint[] {
  if (!points[idx]) return points;
  const next = points.map((p) => ({ ...p }));
  const pt = next[idx];
  if (pt.cx1 !== undefined && pt.cy1 !== undefined && pt.cx2 !== undefined && pt.cy2 !== undefined) {
    return next;
  }
  const n = next.length;
  const prev = idx > 0 ? next[idx - 1] : closed ? next[n - 1] : pt;
  const nxt = idx < n - 1 ? next[idx + 1] : closed ? next[0] : pt;
  let dx = (nxt.x - prev.x) * 0.25;
  let dy = (nxt.y - prev.y) * 0.25;
  if (Math.hypot(dx, dy) < 6) {
    dx = 24;
    dy = 0;
  }
  if (pt.cx1 === undefined || pt.cy1 === undefined) {
    pt.cx1 = pt.x - dx;
    pt.cy1 = pt.y - dy;
  }
  if (pt.cx2 === undefined || pt.cy2 === undefined) {
    pt.cx2 = pt.x + dx;
    pt.cy2 = pt.y + dy;
  }
  return next;
}

/** Evaluates a cubic Bézier curve at parameter t in [0, 1]. */
function evalCubic(p0: number, c1: number, c2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * c1 + 3 * mt * t * t * c2 + t * t * t * p3;
}

/**
 * Finds the segment index on a vector shape closest to `(x, y)` by sampling
 * both straight line segments and cubic Bézier curves.
 */
export function findClosestSegmentIndex(
  points: VectorPoint[],
  x: number,
  y: number,
  closed: boolean,
  maxDist = 18
): { segIdx: number; dist: number } | null {
  if (points.length < 2) return null;
  const segCount = closed ? points.length : points.length - 1;
  let bestIdx = -1;
  let bestDist = Infinity;

  for (let i = 0; i < segCount; i++) {
    const p0 = points[i];
    const p3 = points[(i + 1) % points.length];
    const hasCurve = p0.cx2 !== undefined || p3.cx1 !== undefined;
    if (!hasCurve) {
      const d = perpDist({ x, y }, p0, p3);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    } else {
      const c1x = p0.cx2 ?? p0.x;
      const c1y = p0.cy2 ?? p0.y;
      const c2x = p3.cx1 ?? p3.x;
      const c2y = p3.cy1 ?? p3.y;
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const bx = evalCubic(p0.x, c1x, c2x, p3.x, t);
        const by = evalCubic(p0.y, c1y, c2y, p3.y, t);
        const d = Math.hypot(x - bx, y - by);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
    }
  }

  if (bestIdx === -1 || bestDist > maxDist) return null;
  return { segIdx: bestIdx, dist: bestDist };
}

/**
 * Merges node `dragIdx` into `targetIdx` into a single node at `targetIdx`'s position.
 * If merging the first and last node of an open path with 3+ nodes, automatically closes the shape.
 */
export function mergeTwoPoints(
  points: VectorPoint[],
  dragIdx: number,
  targetIdx: number,
  closed: boolean
): { points: VectorPoint[]; closed: boolean; mergedIndex: number } {
  if (
    dragIdx === targetIdx ||
    dragIdx < 0 ||
    targetIdx < 0 ||
    dragIdx >= points.length ||
    targetIdx >= points.length ||
    points.length <= 2
  ) {
    return { points, closed, mergedIndex: targetIdx };
  }

  const next = points.map((p) => ({ ...p }));
  const drag = next[dragIdx];
  const target = next[targetIdx];

  // Combine handles gracefully onto the surviving point
  if (target.cx1 === undefined && drag.cx1 !== undefined) {
    target.cx1 = target.x + (drag.cx1 - drag.x);
    target.cy1 = target.y + (drag.cy1! - drag.y);
  }
  if (target.cx2 === undefined && drag.cx2 !== undefined) {
    target.cx2 = target.x + (drag.cx2 - drag.x);
    target.cy2 = target.y + (drag.cy2! - drag.y);
  }

  const isEndsOfOpen =
    !closed &&
    next.length >= 3 &&
    ((dragIdx === 0 && targetIdx === next.length - 1) ||
      (targetIdx === 0 && dragIdx === next.length - 1));

  next.splice(dragIdx, 1);
  const newTargetIdx = dragIdx < targetIdx ? targetIdx - 1 : targetIdx;
  return {
    points: next,
    closed: isEndsOfOpen ? true : closed,
    mergedIndex: Math.max(0, Math.min(next.length - 1, newTargetIdx)),
  };
}

/** Iteratively merges any pairs of points closer than `threshold` px. */
export function mergeAllNearbyPoints(
  points: VectorPoint[],
  threshold: number,
  closed: boolean
): { points: VectorPoint[]; closed: boolean; mergedCount: number } {
  let cur = points.map((p) => ({ ...p }));
  let curClosed = closed;
  let mergedCount = 0;

  let didMerge = true;
  while (didMerge && cur.length > 2) {
    didMerge = false;
    for (let i = 0; i < cur.length; i++) {
      for (let j = i + 1; j < cur.length; j++) {
        if (Math.hypot(cur[i].x - cur[j].x, cur[i].y - cur[j].y) <= threshold) {
          const res = mergeTwoPoints(cur, j, i, curClosed);
          cur = res.points;
          curClosed = res.closed;
          mergedCount++;
          didMerge = true;
          break;
        }
      }
      if (didMerge) break;
    }
  }

  return { points: cur, closed: curClosed, mergedCount };
}

/**
 * Lightweight SVG path `d` parser supporting M/m, L/l, H/h, V/v, C/c, Q/q, Z/z
 * into editable `VectorPoint` nodes.
 */
export function parsePathDataToPoints(d: string): { points: VectorPoint[]; closed: boolean; unsupportedCommands: string[] } {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return { points: [], closed: false, unsupportedCommands: [] };

  const points: VectorPoint[] = [];
  let closed = false;
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let hasSeenMove = false;
  const unsupportedCommands: string[] = [];

  const isNum = (tok?: string) => tok !== undefined && !/^[a-zA-Z]$/.test(tok);
  const nextNum = () => parseFloat(tokens[i++]);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    }
    switch (cmd) {
      case 'M':
      case 'm': {
        if (hasSeenMove) unsupportedCommands.push('multiple subpaths');
        let first = true;
        while (isNum(tokens[i]) && isNum(tokens[i + 1])) {
          const x = nextNum();
          const y = nextNum();
          cx = cmd === 'm' ? cx + x : x;
          cy = cmd === 'm' ? cy + y : y;
          if (first) {
            points.push({ x: cx, y: cy });
            first = false;
            hasSeenMove = true;
          } else {
            points.push({ x: cx, y: cy });
          }
        }
        cmd = cmd === 'm' ? 'l' : 'L';
        break;
      }
      case 'L':
      case 'l': {
        while (isNum(tokens[i]) && isNum(tokens[i + 1])) {
          const x = nextNum();
          const y = nextNum();
          cx = cmd === 'l' ? cx + x : x;
          cy = cmd === 'l' ? cy + y : y;
          points.push({ x: cx, y: cy });
        }
        break;
      }
      case 'H':
      case 'h': {
        while (isNum(tokens[i])) {
          const x = nextNum();
          cx = cmd === 'h' ? cx + x : x;
          points.push({ x: cx, y: cy });
        }
        break;
      }
      case 'V':
      case 'v': {
        while (isNum(tokens[i])) {
          const y = nextNum();
          cy = cmd === 'v' ? cy + y : y;
          points.push({ x: cx, y: cy });
        }
        break;
      }
      case 'C':
      case 'c': {
        while (
          isNum(tokens[i]) &&
          isNum(tokens[i + 1]) &&
          isNum(tokens[i + 2]) &&
          isNum(tokens[i + 3]) &&
          isNum(tokens[i + 4]) &&
          isNum(tokens[i + 5])
        ) {
          const x1 = nextNum();
          const y1 = nextNum();
          const x2 = nextNum();
          const y2 = nextNum();
          const x = nextNum();
          const y = nextNum();
          const ac1x = cmd === 'c' ? cx + x1 : x1;
          const ac1y = cmd === 'c' ? cy + y1 : y1;
          const ac2x = cmd === 'c' ? cx + x2 : x2;
          const ac2y = cmd === 'c' ? cy + y2 : y2;
          const ax = cmd === 'c' ? cx + x : x;
          const ay = cmd === 'c' ? cy + y : y;
          if (points.length > 0) {
            points[points.length - 1].cx2 = ac1x;
            points[points.length - 1].cy2 = ac1y;
          }
          points.push({ x: ax, y: ay, cx1: ac2x, cy1: ac2y });
          cx = ax;
          cy = ay;
        }
        break;
      }
      case 'Q':
      case 'q': {
        while (isNum(tokens[i]) && isNum(tokens[i + 1]) && isNum(tokens[i + 2]) && isNum(tokens[i + 3])) {
          const qx = nextNum();
          const qy = nextNum();
          const x = nextNum();
          const y = nextNum();
          const aqx = cmd === 'q' ? cx + qx : qx;
          const aqy = cmd === 'q' ? cy + qy : qy;
          const ax = cmd === 'q' ? cx + x : x;
          const ay = cmd === 'q' ? cy + y : y;
          const c1x = cx + (2 / 3) * (aqx - cx);
          const c1y = cy + (2 / 3) * (aqy - cy);
          const c2x = ax + (2 / 3) * (aqx - ax);
          const c2y = ay + (2 / 3) * (aqy - ay);
          if (points.length > 0) {
            points[points.length - 1].cx2 = c1x;
            points[points.length - 1].cy2 = c1y;
          }
          points.push({ x: ax, y: ay, cx1: c2x, cy1: c2y });
          cx = ax;
          cy = ay;
        }
        break;
      }
      case 'Z':
      case 'z': {
        closed = true;
        break;
      }
      default: {
        // Do not silently treat unsupported SVG geometry as a successful editable import.
        unsupportedCommands.push(cmd || 'unknown');
        while (isNum(tokens[i])) i++;
        break;
      }
    }
  }

  return { points, closed, unsupportedCommands: [...new Set(unsupportedCommands)] };
}

export interface SvgTransformMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

const SVG_IDENTITY_MATRIX: SvgTransformMatrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

function multiplySvgMatrices(left: SvgTransformMatrix, right: SvgTransformMatrix): SvgTransformMatrix {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f,
  };
}

/** Parses SVG transform lists in document order; null means the transform is unsafe to approximate. */
export function parseSvgTransform(transform: string): SvgTransformMatrix | null {
  if (!transform.trim()) return { ...SVG_IDENTITY_MATRIX };
  const commandPattern = /([a-zA-Z]+)\\s*\\(([^)]*)\\)/g;
  const numberPattern = /[-+]?(?:\\d*\\.\\d+|\\d+\\.?\\d*)(?:[eE][-+]?\\d+)?/g;
  let cursor = 0;
  let found = false;
  let matrix = { ...SVG_IDENTITY_MATRIX };
  let match: RegExpExecArray | null;

  while ((match = commandPattern.exec(transform)) !== null) {
    if (!/^[\\s,]*$/.test(transform.slice(cursor, match.index))) return null;
    found = true;
    cursor = commandPattern.lastIndex;
    const rawValues = match[2];
    const values = (rawValues.match(numberPattern) || []).map(Number);
    if (rawValues.replace(numberPattern, '').replace(/[\\s,]/g, '') !== '' || values.some((value) => !Number.isFinite(value))) return null;

    const name = match[1];
    let next: SvgTransformMatrix;
    if (name === 'matrix' && values.length === 6) {
      next = { a: values[0], b: values[1], c: values[2], d: values[3], e: values[4], f: values[5] };
    } else if (name === 'translate' && (values.length === 1 || values.length === 2)) {
      next = { ...SVG_IDENTITY_MATRIX, e: values[0], f: values[1] || 0 };
    } else if (name === 'scale' && (values.length === 1 || values.length === 2)) {
      next = { a: values[0], b: 0, c: 0, d: values[1] ?? values[0], e: 0, f: 0 };
    } else if (name === 'rotate' && (values.length === 1 || values.length === 3)) {
      const angle = values[0] * Math.PI / 180;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const rotation: SvgTransformMatrix = { a: cosine, b: sine, c: -sine, d: cosine, e: 0, f: 0 };
      if (values.length === 3) {
        const toCenter = { ...SVG_IDENTITY_MATRIX, e: values[1], f: values[2] };
        const fromCenter = { ...SVG_IDENTITY_MATRIX, e: -values[1], f: -values[2] };
        next = multiplySvgMatrices(multiplySvgMatrices(toCenter, rotation), fromCenter);
      } else {
        next = rotation;
      }
    } else if (name === 'skewX' && values.length === 1) {
      next = { a: 1, b: 0, c: Math.tan(values[0] * Math.PI / 180), d: 1, e: 0, f: 0 };
    } else if (name === 'skewY' && values.length === 1) {
      next = { a: 1, b: Math.tan(values[0] * Math.PI / 180), c: 0, d: 1, e: 0, f: 0 };
    } else {
      return null;
    }

    matrix = multiplySvgMatrices(matrix, next);
  }

  if (!found || !/^[\\s,]*$/.test(transform.slice(cursor))) return null;
  return matrix;
}

export function applySvgTransformToPoint(point: VectorPoint, matrix: SvgTransformMatrix): VectorPoint {
  const apply = (x: number, y: number) => ({
    x: matrix.a * x + matrix.c * y + matrix.e,
    y: matrix.b * x + matrix.d * y + matrix.f,
  });
  const anchor = apply(point.x, point.y);
  const result: VectorPoint = { ...point, ...anchor };
  if (point.cx1 !== undefined && point.cy1 !== undefined) Object.assign(result, apply(point.cx1, point.cy1), { cx1: apply(point.cx1, point.cy1).x, cy1: apply(point.cx1, point.cy1).y });
  if (point.cx2 !== undefined && point.cy2 !== undefined) {
    const handle = apply(point.cx2, point.cy2);
    result.cx2 = handle.x;
    result.cy2 = handle.y;
  }
  return result;
}

function getUniformSvgScale(matrix: SvgTransformMatrix): number | null {
  const xScale = Math.hypot(matrix.a, matrix.b);
  const yScale = Math.hypot(matrix.c, matrix.d);
  const dot = matrix.a * matrix.c + matrix.b * matrix.d;
  const tolerance = 1e-8 * Math.max(1, xScale, yScale);
  if (xScale <= tolerance || Math.abs(xScale - yScale) > tolerance || Math.abs(dot) > tolerance * Math.max(1, xScale, yScale)) return null;
  return (xScale + yScale) / 2;
}

function getElementSvgTransform(element: Element, root: Element): SvgTransformMatrix | null {
  const ancestors: Element[] = [];
  let current: Element | null = element;
  while (current) {
    ancestors.unshift(current);
    if (current === root) break;
    current = current.parentElement;
  }
  if (ancestors[0] !== root) return null;

  let matrix = { ...SVG_IDENTITY_MATRIX };
  for (const ancestor of ancestors) {
    const transform = ancestor.getAttribute('transform');
    if (!transform) continue;
    const parsed = parseSvgTransform(transform);
    if (!parsed) return null;
    matrix = multiplySvgMatrices(matrix, parsed);
  }
  return matrix;
}

/**
 * Parses sanitized SVG markup into centered, node-editable `VectorShape` objects.
 */
export function parseSvgToVectorShapes(safeSvg: string, layerId: string): VectorShape[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(safeSvg, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') return [];

  let vbX = 0;
  let vbY = 0;
  let vbW = 300;
  let vbH = 300;
  const vb = root.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  } else {
    const w = parseFloat(root.getAttribute('width') || '300');
    const h = parseFloat(root.getAttribute('height') || '300');
    if (Number.isFinite(w) && w > 0) vbW = w;
    if (Number.isFinite(h) && h > 0) vbH = h;
  }

  const maxTarget = 320;
  const scale = Math.min(maxTarget / Math.max(1, vbW), maxTarget / Math.max(1, vbH));
  const cx = vbX + vbW / 2;
  const cy = vbY + vbH / 2;

  const normalizePoint = (p: VectorPoint): VectorPoint => ({
    x: (p.x - cx) * scale,
    y: (p.y - cy) * scale,
    ...(p.cx1 !== undefined ? { cx1: (p.cx1 - cx) * scale } : {}),
    ...(p.cy1 !== undefined ? { cy1: (p.cy1 - cy) * scale } : {}),
    ...(p.cx2 !== undefined ? { cx2: (p.cx2 - cx) * scale } : {}),
    ...(p.cy2 !== undefined ? { cy2: (p.cy2 - cy) * scale } : {}),
  });

  const nodes = Array.from(root.querySelectorAll('path, line, rect, circle, ellipse, polygon, polyline'));
  const shapes: VectorShape[] = [];
  let hasUnsupportedGeometry = false;
  const now = Date.now();

  nodes.forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    const elementTransform = getElementSvgTransform(el, root);
    if (!elementTransform) {
      hasUnsupportedGeometry = true;
      return;
    }
    const fillAttr = el.getAttribute('fill');
    const strokeAttr = el.getAttribute('stroke');
    const strokeWAttr = el.getAttribute('stroke-width');
    const opacityAttr = el.getAttribute('opacity');

    const fill = fillAttr && fillAttr !== 'none' ? fillAttr : tag === 'line' || tag === 'polyline' ? 'none' : fillAttr === 'none' ? 'none' : '#D6B64C';
    const stroke = strokeAttr || (fill === 'none' ? '#F4F5F6' : 'none');
    const strokeWidth = strokeWAttr ? Math.max(0.5, parseFloat(strokeWAttr) * Math.max(0.4, scale)) : stroke !== 'none' ? 2 : 0;
    const opacity = opacityAttr ? Math.max(0.05, Math.min(1, parseFloat(opacityAttr))) : 1;
    const uniformScale = getUniformSvgScale(elementTransform);
    if (stroke !== 'none' && uniformScale === null) {
      // The node model stores a scalar stroke width; non-uniform/skewed transforms
      // would distort strokes in ways that cannot be represented faithfully.
      hasUnsupportedGeometry = true;
      return;
    }

    let rawPoints: VectorPoint[] = [];
    let closed = false;

    if (tag === 'path') {
      const parsed = parsePathDataToPoints(el.getAttribute('d') || '');
      if (parsed.unsupportedCommands.length > 0) hasUnsupportedGeometry = true;
      rawPoints = parsed.points;
      closed = parsed.closed;
    } else if (tag === 'line') {
      rawPoints = makeLinePoints(
        parseFloat(el.getAttribute('x1') || '0'),
        parseFloat(el.getAttribute('y1') || '0'),
        parseFloat(el.getAttribute('x2') || '0'),
        parseFloat(el.getAttribute('y2') || '0')
      );
      closed = false;
    } else if (tag === 'rect') {
      rawPoints = makeRectPoints(
        parseFloat(el.getAttribute('x') || '0'),
        parseFloat(el.getAttribute('y') || '0'),
        parseFloat(el.getAttribute('width') || '0'),
        parseFloat(el.getAttribute('height') || '0')
      );
      closed = true;
    } else if (tag === 'circle') {
      const r = parseFloat(el.getAttribute('r') || '0');
      const px = parseFloat(el.getAttribute('cx') || '0');
      const py = parseFloat(el.getAttribute('cy') || '0');
      rawPoints = makeEllipsePoints(px - r, py - r, r * 2, r * 2);
      closed = true;
    } else if (tag === 'ellipse') {
      const rx = parseFloat(el.getAttribute('rx') || '0');
      const ry = parseFloat(el.getAttribute('ry') || '0');
      const px = parseFloat(el.getAttribute('cx') || '0');
      const py = parseFloat(el.getAttribute('cy') || '0');
      rawPoints = makeEllipsePoints(px - rx, py - ry, rx * 2, ry * 2);
      closed = true;
    } else if (tag === 'polygon' || tag === 'polyline') {
      const nums = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
      for (let k = 0; k + 1 < nums.length; k += 2) {
        if (!Number.isNaN(nums[k]) && !Number.isNaN(nums[k + 1])) {
          rawPoints.push({ x: nums[k], y: nums[k + 1] });
        }
      }
      closed = tag === 'polygon';
    }

    if (rawPoints.length < 2) return;
    const points = rawPoints.map((point) => normalizePoint(applySvgTransformToPoint(point, elementTransform)));
    const bounds = getPointsBounds(points);
    shapes.push({
      id: `imp_vec_${now}_${idx}`,
      type: 'path',
      name: `SVG ${tag} ${idx + 1}`,
      layerId,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      rotation: 0,
      fill,
      stroke,
      strokeWidth: strokeWidth * (uniformScale ?? 1),
      opacity,
      points,
      closed,
      d: buildPathFromPoints(points, closed),
      visible: true,
      locked: false,
    });
  });

  // If any path contains geometry this editor cannot represent, let the importer
  // retain the complete sanitized SVG as an SVG scene asset instead of partially
  // importing it and silently discarding unsupported segments.
  if (hasUnsupportedGeometry) return [];
  return shapes;
}
