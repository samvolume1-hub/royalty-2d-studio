import {
  AnchorId,
  BoneDef,
  CharacterProportions,
  CharacterRigPose,
  CharacterSpec,
  EasingType,
  KeyframeHandle,
  TurnaroundView,
} from '../types/studio';

export const DEFAULT_POSE: CharacterRigPose = {
  rootX: 0,
  rootY: 0,
  pelvisRot: 0,
  torsoRot: 0,
  neckRot: 0,
  headRot: 0,
  shoulderLRot: 8,
  elbowLRot: 8,
  wristLRot: 0,
  shoulderRRot: -8,
  elbowRRot: -8,
  wristRRot: 0,
  hipLRot: 3,
  kneeLRot: 0,
  ankleLRot: 0,
  hipRRot: -3,
  kneeRRot: 0,
  ankleRRot: 0,
};

export const BASE_BONES: BoneDef[] = [
  { id: 'b_pelvis', name: 'Pelvis / Root', parentId: null, poseKey: 'pelvisRot', length: 0, minDeg: -45, maxDeg: 45, color: '#D6B64C' },
  { id: 'b_torso', name: 'Spine / Torso', parentId: 'b_pelvis', poseKey: 'torsoRot', length: 92, minDeg: -40, maxDeg: 40, color: '#D6B64C' },
  { id: 'b_neck', name: 'Neck', parentId: 'b_torso', poseKey: 'neckRot', length: 20, minDeg: -35, maxDeg: 35, color: '#C9A93E' },
  { id: 'b_head', name: 'Head', parentId: 'b_neck', poseKey: 'headRot', length: 64, minDeg: -45, maxDeg: 45, color: '#E5C965' },
  { id: 'b_sh_l', name: 'Left Upper Arm', parentId: 'b_torso', poseKey: 'shoulderLRot', length: 54, minDeg: -165, maxDeg: 110, color: '#5FA8D3', ikChain: 'arm_l' },
  { id: 'b_el_l', name: 'Left Forearm', parentId: 'b_sh_l', poseKey: 'elbowLRot', length: 50, minDeg: -145, maxDeg: 10, color: '#5FA8D3', ikChain: 'arm_l' },
  { id: 'b_wr_l', name: 'Left Hand', parentId: 'b_el_l', poseKey: 'wristLRot', length: 22, minDeg: -75, maxDeg: 75, color: '#7DC3E8' },
  { id: 'b_sh_r', name: 'Right Upper Arm', parentId: 'b_torso', poseKey: 'shoulderRRot', length: 54, minDeg: -110, maxDeg: 165, color: '#E07A5F', ikChain: 'arm_r' },
  { id: 'b_el_r', name: 'Right Forearm', parentId: 'b_sh_r', poseKey: 'elbowRRot', length: 50, minDeg: -10, maxDeg: 145, color: '#E07A5F', ikChain: 'arm_r' },
  { id: 'b_wr_r', name: 'Right Hand', parentId: 'b_el_r', poseKey: 'wristRRot', length: 22, minDeg: -75, maxDeg: 75, color: '#F09D85' },
  { id: 'b_hip_l', name: 'Left Thigh', parentId: 'b_pelvis', poseKey: 'hipLRot', length: 66, minDeg: -95, maxDeg: 85, color: '#81B29A', ikChain: 'leg_l' },
  { id: 'b_kn_l', name: 'Left Shin', parentId: 'b_hip_l', poseKey: 'kneeLRot', length: 64, minDeg: -120, maxDeg: 15, color: '#81B29A', ikChain: 'leg_l' },
  { id: 'b_ak_l', name: 'Left Foot', parentId: 'b_kn_l', poseKey: 'ankleLRot', length: 26, minDeg: -45, maxDeg: 45, color: '#A3CCB8' },
  { id: 'b_hip_r', name: 'Right Thigh', parentId: 'b_pelvis', poseKey: 'hipRRot', length: 66, minDeg: -85, maxDeg: 95, color: '#C59FC9', ikChain: 'leg_r' },
  { id: 'b_kn_r', name: 'Right Shin', parentId: 'b_hip_r', poseKey: 'kneeRRot', length: 64, minDeg: -15, maxDeg: 120, color: '#C59FC9', ikChain: 'leg_r' },
  { id: 'b_ak_r', name: 'Right Foot', parentId: 'b_kn_r', poseKey: 'ankleRRot', length: 26, minDeg: -45, maxDeg: 45, color: '#DAC0DD' },
];

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export interface ComputedGeometry {
  headW: number;
  headH: number;
  neckW: number;
  neckH: number;
  shoulderW: number;
  torsoH: number;
  waistW: number;
  hipW: number;
  upperArmLen: number;
  forearmLen: number;
  armThick: number;
  thighLen: number;
  shinLen: number;
  legThick: number;
  footW: number;
  hipOffsetY: number;
  shoulderOffsetX: number;
  hipJointOffsetX: number;
  anchors: Record<AnchorId, { x: number; y: number }>;
}

/**
 * Computes deterministic, anatomically proportional SVG geometry & universal anchors
 * from a CharacterProportions specification.
 */
export function computeCharacterGeometry(p: CharacterProportions): ComputedGeometry {
  const s = clamp(p.height, 0.7, 1.3);
  const headW = 66 * clamp(p.headScale, 0.75, 1.45);
  const headH = 74 * clamp(p.headScale, 0.75, 1.45);
  const neckW = 20 * (0.85 + (p.shoulderWidth - 1) * 0.3);
  const neckH = 20 * s;
  const shoulderW = 86 * clamp(p.shoulderWidth, 0.75, 1.35);
  const torsoH = 92 * clamp(p.torsoLength, 0.75, 1.3) * s;
  const waistW = 62 * clamp(p.waistWidth, 0.7, 1.35);
  const hipW = 74 * clamp(p.hipWidth, 0.75, 1.35);
  const upperArmLen = 54 * clamp(p.armLength, 0.75, 1.3) * s;
  const forearmLen = 49 * clamp(p.armLength, 0.75, 1.3) * s;
  const armThick = 20 * (0.8 + (p.shoulderWidth - 0.8) * 0.35);
  const thighLen = 65 * clamp(p.legLength, 0.75, 1.35) * s;
  const shinLen = 62 * clamp(p.legLength, 0.75, 1.35) * s;
  const legThick = 26 * (0.82 + (p.hipWidth - 0.8) * 0.38);
  const footW = 30 * (0.85 + s * 0.15);

  const hipOffsetY = 0; // local pelvis origin at (0, 0)
  const shoulderOffsetX = shoulderW * 0.48;
  const hipJointOffsetX = hipW * 0.25;

  const anchors: Record<AnchorId, { x: number; y: number }> = {
    head_center: { x: 0, y: -(torsoH + neckH + headH * 0.48) },
    ear_l: { x: -headW * 0.5, y: -(torsoH + neckH + headH * 0.45) },
    ear_r: { x: headW * 0.5, y: -(torsoH + neckH + headH * 0.45) },
    neck: { x: 0, y: -(torsoH + neckH * 0.35) },
    shoulder_l: { x: -shoulderOffsetX, y: -(torsoH - 10) },
    shoulder_r: { x: shoulderOffsetX, y: -(torsoH - 10) },
    chest: { x: 0, y: -(torsoH * 0.62) },
    waist: { x: 0, y: -(torsoH * 0.18) },
    hip: { x: 0, y: hipOffsetY },
    wrist_l: { x: -shoulderOffsetX, y: -(torsoH - 10) + upperArmLen + forearmLen },
    wrist_r: { x: shoulderOffsetX, y: -(torsoH - 10) + upperArmLen + forearmLen },
    ankle_l: { x: -hipJointOffsetX, y: thighLen + shinLen },
    ankle_r: { x: hipJointOffsetX, y: thighLen + shinLen },
  };

  return {
    headW,
    headH,
    neckW,
    neckH,
    shoulderW,
    torsoH,
    waistW,
    hipW,
    upperArmLen,
    forearmLen,
    armThick,
    thighLen,
    shinLen,
    legThick,
    footW,
    hipOffsetY,
    shoulderOffsetX,
    hipJointOffsetX,
    anchors,
  };
}

export interface CustomBoneSegment {
  id: string;
  name: string;
  parentId: string | null;
  start: { x: number; y: number };
  end: { x: number; y: number };
  angle: number;
  color: string;
  locked: boolean;
}

/**
 * Resolve custom bones against the live base skeleton. Custom rotations are
 * local to their parent, and descendants inherit the parent's world transform.
 */
export function computeCustomBoneSegments(
  character: CharacterSpec,
  view: TurnaroundView = 'front'
): CustomBoneSegment[] {
  if (view === 'top') return [];

  const g = computeCharacterGeometry(character.proportions);
  const p = character.pose;
  const torsoRot = applySkinWeightToRotation(p.torsoRot, character.boneWeights?.torso ?? 1);
  const headRot = applySkinWeightToRotation(p.headRot, character.protectFace ? 1 : character.boneWeights?.head ?? 1);
  const armL = character.boneWeights?.arm_l ?? 1;
  const armR = character.boneWeights?.arm_r ?? 1;
  const legL = character.boneWeights?.leg_l ?? 1;
  const legR = character.boneWeights?.leg_r ?? 1;
  const widthScale = view === 'side' ? 0.56 : view === 'three_quarter' ? 0.88 : 1;
  const shoulderX = g.shoulderOffsetX * widthScale;
  const hipX = g.hipJointOffsetX * widthScale;
  const rotatePoint = (point: { x: number; y: number }, angle: number) => {
    const r = degToRad(angle);
    return {
      x: point.x * Math.cos(r) - point.y * Math.sin(r),
      y: point.x * Math.sin(r) + point.y * Math.cos(r),
    };
  };
  const endpoint = (start: { x: number; y: number }, angle: number, length: number) => {
    const r = degToRad(angle);
    return {
      x: start.x - Math.sin(r) * length,
      y: start.y + Math.cos(r) * length,
    };
  };
  const base = new Map<string, { start: { x: number; y: number }; end: { x: number; y: number }; angle: number }>();
  const addBase = (id: string, start: { x: number; y: number }, angle: number, length: number) => {
    base.set(id, { start, angle, end: endpoint(start, angle, length) });
  };

  addBase('b_pelvis', { x: 0, y: 0 }, p.pelvisRot, 0);
  addBase('b_torso', { x: 0, y: 0 }, 180 + torsoRot, g.torsoH);
  addBase('b_neck', base.get('b_torso')!.end, 180 + torsoRot + p.neckRot, g.neckH);
  addBase('b_head', base.get('b_neck')!.end, 180 + torsoRot + p.neckRot + headRot, g.headH * 0.44);

  const leftShoulder = rotatePoint({ x: -shoulderX, y: -(g.torsoH - 12) }, torsoRot);
  addBase('b_sh_l', leftShoulder, torsoRot + applySkinWeightToRotation(p.shoulderLRot, armL), g.upperArmLen);
  addBase('b_el_l', base.get('b_sh_l')!.end, torsoRot + applySkinWeightToRotation(p.shoulderLRot, armL) + applySkinWeightToRotation(p.elbowLRot, armL), g.forearmLen);
  addBase('b_wr_l', base.get('b_el_l')!.end, torsoRot + applySkinWeightToRotation(p.shoulderLRot, armL) + applySkinWeightToRotation(p.elbowLRot, armL) + applySkinWeightToRotation(p.wristLRot, armL), 22);

  const rightShoulder = rotatePoint({ x: shoulderX, y: -(g.torsoH - 12) }, torsoRot);
  addBase('b_sh_r', rightShoulder, torsoRot + applySkinWeightToRotation(p.shoulderRRot, armR), g.upperArmLen);
  addBase('b_el_r', base.get('b_sh_r')!.end, torsoRot + applySkinWeightToRotation(p.shoulderRRot, armR) + applySkinWeightToRotation(p.elbowRRot, armR), g.forearmLen);
  addBase('b_wr_r', base.get('b_el_r')!.end, torsoRot + applySkinWeightToRotation(p.shoulderRRot, armR) + applySkinWeightToRotation(p.elbowRRot, armR) + applySkinWeightToRotation(p.wristRRot, armR), 22);

  addBase('b_hip_l', { x: -hipX, y: 0 }, applySkinWeightToRotation(p.hipLRot, legL), g.thighLen);
  addBase('b_kn_l', base.get('b_hip_l')!.end, applySkinWeightToRotation(p.hipLRot, legL) + applySkinWeightToRotation(p.kneeLRot, legL), g.shinLen);
  addBase('b_ak_l', base.get('b_kn_l')!.end, applySkinWeightToRotation(p.hipLRot, legL) + applySkinWeightToRotation(p.kneeLRot, legL) + applySkinWeightToRotation(p.ankleLRot, legL), 26);
  addBase('b_hip_r', { x: hipX, y: 0 }, applySkinWeightToRotation(p.hipRRot, legR), g.thighLen);
  addBase('b_kn_r', base.get('b_hip_r')!.end, applySkinWeightToRotation(p.hipRRot, legR) + applySkinWeightToRotation(p.kneeRRot, legR), g.shinLen);
  addBase('b_ak_r', base.get('b_kn_r')!.end, applySkinWeightToRotation(p.hipRRot, legR) + applySkinWeightToRotation(p.kneeRRot, legR) + applySkinWeightToRotation(p.ankleRRot, legR), 26);

  const bones = character.customBones ?? [];
  const byId = new Map(bones.map((bone) => [bone.id, bone]));
  const resolved = new Map<string, CustomBoneSegment>();
  const visiting = new Set<string>();

  const resolve = (id: string): CustomBoneSegment | null => {
    const cached = resolved.get(id);
    if (cached) return cached;
    const bone = byId.get(id);
    if (!bone || visiting.has(id)) return null;
    visiting.add(id);

    const parent = bone.parentId
      ? base.get(bone.parentId) ?? resolve(bone.parentId)
      : null;
    if (bone.parentId && !parent) {
      visiting.delete(id);
      return null;
    }

    const start = parent?.end ?? { x: 0, y: 0 };
    const angle = (parent?.angle ?? 0) + (character.customBonePose?.[id] ?? 0);
    const segment: CustomBoneSegment = {
      id: bone.id,
      name: bone.name,
      parentId: bone.parentId,
      start,
      end: endpoint(start, angle, Math.max(0, bone.length)),
      angle,
      color: bone.color,
      locked: bone.locked ?? false,
    };
    resolved.set(id, segment);
    visiting.delete(id);
    return segment;
  };

  for (const bone of bones) resolve(bone.id);
  return bones
    .filter((bone) => bone.visible !== false)
    .map((bone) => resolved.get(bone.id))
    .filter((segment): segment is CustomBoneSegment => Boolean(segment));
}

/**
 * Analytic 2-bone Inverse Kinematics solver (Law of Cosines).
 * Returns joint angles in degrees relative to the limb's straight-down rest pose.
 */
export function solveTwoBoneIK(
  rootX: number,
  rootY: number,
  targetX: number,
  targetY: number,
  len1: number,
  len2: number,
  bendDir: 1 | -1
): { upperDeg: number; lowerDeg: number } {
  const dx = targetX - rootX;
  const dy = targetY - rootY;
  const maxReach = Math.max(0.01, len1 + len2 - 0.5);
  const minReach = Math.abs(len1 - len2) + 0.5;
  const dist = clamp(Math.hypot(dx, dy), minReach, maxReach);

  // Angle from straight-down (+Y) toward target
  const baseAngle = Math.atan2(-dx, dy);

  const cosAngle1 = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const angle1 = Math.acos(cosAngle1);

  const cosAngle2 = clamp((len1 * len1 + len2 * len2 - dist * dist) / (2 * len1 * len2), -1, 1);
  const interior = Math.acos(cosAngle2);

  const upperRad = baseAngle + bendDir * angle1;
  const lowerRad = -bendDir * (Math.PI - interior);

  return {
    upperDeg: radToDeg(upperRad),
    lowerDeg: radToDeg(lowerRad),
  };
}

export function applyEasing(t: number, easing: EasingType): number {
  const x = clamp(t, 0, 1);
  switch (easing) {
    case 'step':
      return x < 1 ? 0 : 1;
    case 'easeIn':
      return x * x * x;
    case 'easeOut':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'linear':
    case 'bezier':
    default:
      return x;
  }
}

export interface KeyframeEvalLike {
  frame: number;
  easing: EasingType;
  value: number | string;
  handleIn?: KeyframeHandle;
  handleOut?: KeyframeHandle;
}

/**
 * Returns normalized cubic Bezier control points (t1, v1, t2, v2) for a numeric segment [a, b],
 * matching preset easing curves when explicit handles are absent.
 */
export function getSegmentBezierControlPoints(
  a: KeyframeEvalLike,
  b: KeyframeEvalLike
): { t1: number; v1: number; t2: number; v2: number } {
  const va = typeof a.value === 'number' ? a.value : 0;
  const vb = typeof b.value === 'number' ? b.value : 0;
  const dv = vb - va;

  let defaultT1 = 0.33;
  let defaultV1 = va + dv * 0.33;
  let defaultT2 = 0.67;
  let defaultV2 = vb - dv * 0.33;

  if (a.easing === 'easeIn') {
    defaultT1 = 0.42;
    defaultV1 = va;
    defaultT2 = 1;
    defaultV2 = vb;
  } else if (a.easing === 'easeOut') {
    defaultT1 = 0;
    defaultV1 = va;
    defaultT2 = 0.58;
    defaultV2 = vb;
  } else if (a.easing === 'easeInOut' || a.easing === 'bezier') {
    defaultT1 = 0.42;
    defaultV1 = va;
    defaultT2 = 0.58;
    defaultV2 = vb;
  }

  return {
    t1: a.handleOut ? clamp(a.handleOut.dt, 0.01, 0.99) : defaultT1,
    v1: a.handleOut ? va + a.handleOut.dv : defaultV1,
    t2: b.handleIn ? clamp(1 + b.handleIn.dt, 0.01, 0.99) : defaultT2,
    v2: b.handleIn ? vb + b.handleIn.dv : defaultV2,
  };
}

function cubicBezier1D(u: number, p0: number, p1: number, p2: number, p3: number): number {
  const inv = 1 - u;
  return inv * inv * inv * p0 + 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u * p3;
}

function solveCubicBezierForT(targetT: number, t1: number, t2: number): number {
  const x = clamp(targetT, 0, 1);
  if (x <= 0 || x >= 1) return x;
  let lo = 0;
  let hi = 1;
  let u = x;
  for (let i = 0; i < 14; i++) {
    const val = cubicBezier1D(u, 0, t1, t2, 1);
    const err = val - x;
    if (Math.abs(err) < 0.0005) return u;
    if (err < 0) lo = u;
    else hi = u;
    u = 0.5 * (lo + hi);
  }
  return u;
}

export function evaluateTrackAtFrame(
  keyframes: KeyframeEvalLike[],
  frame: number
): number | string | null {
  if (keyframes.length === 0) return null;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return sorted[0].value;
  if (frame >= sorted[sorted.length - 1].frame) return sorted[sorted.length - 1].value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      if (typeof a.value === 'string' || typeof b.value === 'string') {
        return frame === b.frame ? b.value : a.value;
      }
      const span = Math.max(0.0001, b.frame - a.frame);
      const normT = (frame - a.frame) / span;
      if (a.easing === 'step') {
        return normT < 1 ? a.value : b.value;
      }
      if (a.easing === 'bezier' || a.handleOut || b.handleIn) {
        const { t1, v1, t2, v2 } = getSegmentBezierControlPoints(a, b);
        const u = solveCubicBezierForT(normT, t1, t2);
        return cubicBezier1D(u, a.value, v1, v2, b.value);
      }
      const t = applyEasing(normT, a.easing);
      return a.value + (b.value - a.value) * t;
    }
  }
  return sorted[sorted.length - 1].value;
}

/**
 * Evaluates keyframed x, y, and rotation tracks for any scene shape or prop at a given frame.
 * Matches tracks by `ownerId === id` or `targetKey === "${id}:x|y|rotation"`.
 */
export function evaluateObjectTransformAtFrame(
  tracks: Array<{
    ownerId?: string;
    targetType: string;
    targetKey: string;
    visible: boolean;
    keyframes: KeyframeEvalLike[];
  }>,
  ownerId: string,
  baseX: number,
  baseY: number,
  baseRotation: number,
  frame: number
): { x: number; y: number; rotation: number; dx: number; dy: number; dRot: number; animated: boolean } {
  let x = baseX;
  let y = baseY;
  let rotation = baseRotation;
  let animated = false;

  for (const track of tracks) {
    if (!track.visible || track.keyframes.length === 0) continue;
    if (track.targetType !== 'shape' && track.targetType !== 'prop') continue;
    const isOwner = track.ownerId === ownerId || track.targetKey.startsWith(`${ownerId}:`);
    if (!isOwner) continue;

    const val = evaluateTrackAtFrame(track.keyframes, frame);
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;

    if (track.targetKey.endsWith(':x')) {
      x = val;
      animated = true;
    } else if (track.targetKey.endsWith(':y')) {
      y = val;
      animated = true;
    } else if (track.targetKey.endsWith(':rotation')) {
      rotation = val;
      animated = true;
    }
  }

  return {
    x,
    y,
    rotation,
    dx: x - baseX,
    dy: y - baseY,
    dRot: rotation - baseRotation,
    animated,
  };
}

export interface TransformableRef {
  id: string;
  baseX: number;
  baseY: number;
  baseRot: number;
  parentId?: string | null;
  followGoalId?: string | null;
  followStrength?: number;
}

/**
 * Cycle-safe resolver that adds parent-child (100% delta inheritance) and follow-goal
 * (followStrength 0..1) transform deltas so linked shapes/props move together live.
 */
export function resolveParentFollowOffset(
  id: string,
  refsById: Map<string, TransformableRef>,
  tracks: Parameters<typeof evaluateObjectTransformAtFrame>[0],
  frame: number,
  visited = new Set<string>()
): { dx: number; dy: number; dRot: number } {
  if (visited.has(id)) return { dx: 0, dy: 0, dRot: 0 };
  const branchVisited = new Set(visited);
  branchVisited.add(id);
  const item = refsById.get(id);
  if (!item) return { dx: 0, dy: 0, dRot: 0 };

  let dx = 0;
  let dy = 0;
  let dRot = 0;

  if (item.parentId && item.parentId !== id && refsById.has(item.parentId)) {
    const parent = refsById.get(item.parentId)!;
    const parentFrame = evaluateObjectTransformAtFrame(tracks, parent.id, parent.baseX, parent.baseY, parent.baseRot, frame);
    const parentChain = resolveParentFollowOffset(parent.id, refsById, tracks, frame, new Set(branchVisited));
    const parentRotation = parentFrame.dRot + parentChain.dRot;
    const radians = (parentRotation * Math.PI) / 180;
    const relativeX = item.baseX - parent.baseX;
    const relativeY = item.baseY - parent.baseY;
    const rotatedX = relativeX * Math.cos(radians) - relativeY * Math.sin(radians);
    const rotatedY = relativeX * Math.sin(radians) + relativeY * Math.cos(radians);

    dx += parentFrame.dx + parentChain.dx + rotatedX - relativeX;
    dy += parentFrame.dy + parentChain.dy + rotatedY - relativeY;
    dRot += parentRotation;
  }

  const parentChainIds = new Set<string>();
  let ancestorId = item.parentId;
  while (ancestorId && !parentChainIds.has(ancestorId)) {
    parentChainIds.add(ancestorId);
    ancestorId = refsById.get(ancestorId)?.parentId;
  }

  if (item.followGoalId && item.followGoalId !== id && !parentChainIds.has(item.followGoalId) && refsById.has(item.followGoalId)) {
    const goal = refsById.get(item.followGoalId)!;
    const strength = clamp(item.followStrength ?? 0.5, 0, 1);
    const goalFrame = evaluateObjectTransformAtFrame(tracks, goal.id, goal.baseX, goal.baseY, goal.baseRot, frame);
    const goalChain = resolveParentFollowOffset(goal.id, refsById, tracks, frame, new Set(branchVisited));
    dx += (goalFrame.dx + goalChain.dx) * strength;
    dy += (goalFrame.dy + goalChain.dy) * strength;
    dRot += (goalFrame.dRot + goalChain.dRot) * strength;
  }

  return { dx, dy, dRot };
}

export function normalizeSkinWeights(weights: Record<string, number>): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(weights)) {
    result[k] = clamp(Number.isFinite(v) ? v : 0, 0, 1);
  }
  return result;
}

/**
 * Apply a normalized skin influence to a joint's local rotation.
 * A weight of 0 leaves the region undeformed; 1 applies the full pose.
 */
export function applySkinWeightToRotation(rotation: number, weight: number): number {
  const influence = clamp(Number.isFinite(weight) ? weight : 1, 0, 1);
  return Number((rotation * influence).toFixed(4));
}

/**
 * Generates a realistic smart-fit scale factor for an accessory relative to a character's
 * current proportions so swapping between child and adult proportions preserves believable scale.
 */
export function computeSmartFitScale(
  character: CharacterSpec,
  anchor: AnchorId,
  mode: 'auto' | 'proportions' | 'preserve' | 'bbox' | 'manual'
): number {
  if (mode === 'preserve' || mode === 'manual') return 1;
  const p = character.proportions;
  if (anchor === 'head_center' || anchor === 'ear_l' || anchor === 'ear_r') {
    return clamp(p.headScale, 0.75, 1.45);
  }
  if (anchor === 'shoulder_l' || anchor === 'shoulder_r' || anchor === 'chest' || anchor === 'neck') {
    return clamp((p.shoulderWidth + p.height) / 2, 0.75, 1.35);
  }
  if (anchor === 'waist' || anchor === 'hip') {
    return clamp((p.waistWidth + p.hipWidth) / 2, 0.75, 1.35);
  }
  return clamp(p.height, 0.75, 1.3);
}

export const DEFAULT_PROPORTIONS: CharacterProportions = {
  height: 1,
  headScale: 1,
  shoulderWidth: 1,
  torsoLength: 1,
  waistWidth: 1,
  hipWidth: 1,
  armLength: 1,
  legLength: 1,
};

export const DEFAULT_MORPHS: CharacterSpec['morphs'] = {
  smile: 0,
  browRaise: 0,
  browFurrow: 0,
  blink: 0,
  eyeLookX: 0,
  eyeLookY: 0,
  jawOpen: 0,
  cheekPuff: 0,
};

export const DEFAULT_WEIGHTS: Record<string, number> = {
  head: 0.95,
  torso: 0.92,
  arm_l: 0.9,
  arm_r: 0.9,
  leg_l: 0.92,
  leg_r: 0.92,
};

export function mirrorPoseLR(pose: CharacterRigPose, direction: 'LtoR' | 'RtoL' | 'swap'): CharacterRigPose {
  const next = { ...pose };
  if (direction === 'LtoR') {
    next.shoulderRRot = -pose.shoulderLRot;
    next.elbowRRot = -pose.elbowLRot;
    next.wristRRot = -pose.wristLRot;
    next.hipRRot = -pose.hipLRot;
    next.kneeRRot = -pose.kneeLRot;
    next.ankleRRot = -pose.ankleLRot;
  } else if (direction === 'RtoL') {
    next.shoulderLRot = -pose.shoulderRRot;
    next.elbowLRot = -pose.elbowRRot;
    next.wristLRot = -pose.wristRRot;
    next.hipLRot = -pose.hipRRot;
    next.kneeLRot = -pose.kneeRRot;
    next.ankleLRot = -pose.ankleRRot;
  } else {
    next.shoulderLRot = -pose.shoulderRRot;
    next.shoulderRRot = -pose.shoulderLRot;
    next.elbowLRot = -pose.elbowRRot;
    next.elbowRRot = -pose.elbowLRot;
    next.wristLRot = -pose.wristRRot;
    next.wristRRot = -pose.wristLRot;
    next.hipLRot = -pose.hipRRot;
    next.hipRRot = -pose.hipLRot;
    next.kneeLRot = -pose.kneeRRot;
    next.kneeRRot = -pose.kneeLRot;
    next.ankleLRot = -pose.ankleRRot;
    next.ankleRRot = -pose.ankleLRot;
  }
  return next;
}

const SKIN_WEIGHT_NEIGHBORS: Record<string, readonly string[]> = {
  head: ['torso'],
  torso: ['head', 'arm_l', 'arm_r', 'leg_l', 'leg_r'],
  arm_l: ['torso'],
  arm_r: ['torso'],
  leg_l: ['torso'],
  leg_r: ['torso'],
};

/**
 * Smooth component influences only across anatomical neighbors. This avoids
 * bleeding a weight from one limb into the opposite limb or unrelated parts.
 * When face protection is active, the head weight is immutable.
 */
export function smoothSkinWeights(weights: Record<string, number>, protectFace = false): Record<string, number> {
  const normalized = normalizeSkinWeights(weights);
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(normalized)) {
    if (protectFace && key === 'head') {
      out[key] = value;
      continue;
    }
    const neighbors = (SKIN_WEIGHT_NEIGHBORS[key] ?? []).filter((neighbor) =>
      Object.prototype.hasOwnProperty.call(normalized, neighbor)
    );
    if (!neighbors.length) {
      out[key] = value;
      continue;
    }
    const neighborAverage = neighbors.reduce((sum, neighbor) => sum + normalized[neighbor], 0) / neighbors.length;
    out[key] = Number(clamp(value * 0.65 + neighborAverage * 0.35, 0, 1).toFixed(2));
  }
  return out;
}

export function mirrorSkinWeightsLR(weights: Record<string, number>): Record<string, number> {
  return {
    ...weights,
    arm_r: weights.arm_l ?? 0.9,
    leg_r: weights.leg_l ?? 0.92,
  };
}

export function evaluateSmartBoneDrivers(character: CharacterSpec): Partial<CharacterSpec['morphs']> {
  const drivers = character.smartBoneDrivers || [];
  const delta: Partial<CharacterSpec['morphs']> = {};
  for (const d of drivers) {
    if (!d.enabled) continue;
    const raw = character.pose[d.sourceBoneKey as keyof CharacterRigPose] ?? character.customBonePose?.[d.sourceBoneKey] ?? 0;
    const lo = Math.min(d.triggerMinDeg, d.triggerMaxDeg);
    const hi = Math.max(d.triggerMinDeg, d.triggerMaxDeg);
    if (hi - lo < 0.001) continue;
    const factor = clamp((raw - lo) / (hi - lo), 0, 1);
    if (factor > 0.01) {
      delta[d.targetMorphKey] = clamp(d.targetValue * factor, -1, 1);
    }
  }
  return delta;
}

export function evaluateAutoBlinkValue(
  timeSec: number,
  intervalSec = 3.4,
  durationFrames = 4,
  fps = 24,
  doubleBlinkChance = 0.2
): number {
  const safeInterval = Math.max(0.8, intervalSec);
  const blinkDurSec = Math.max(0.08, durationFrames / Math.max(6, fps));
  const cycleIndex = Math.floor(timeSec / safeInterval);
  const phase = timeSec % safeInterval;
  if (phase < blinkDurSec) {
    return Math.sin((phase / blinkDurSec) * Math.PI);
  }
  // Optional double blink deterministic per cycle index
  const hash = Math.abs(Math.sin(cycleIndex * 12.9898) * 43758.5453) % 1;
  if (hash < doubleBlinkChance) {
    const start2 = blinkDurSec + 0.14;
    if (phase >= start2 && phase < start2 + blinkDurSec) {
      return Math.sin(((phase - start2) / blinkDurSec) * Math.PI);
    }
  }
  return 0;
}

