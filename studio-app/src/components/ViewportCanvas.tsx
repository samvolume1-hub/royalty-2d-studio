import React, { useEffect, useRef, useState } from 'react';
import {
  CharacterSpec,
  LazyDrawSettings,
  NodeEditorSettings,
  StudioProject,
  ToolId,
  TurnaroundView,
  VectorPoint,
  VectorShape,
  WorkspaceMode,
} from '../types/studio';
import { CharacterSvg } from './CharacterSvg';
import { ParticleCanvas } from './ParticleCanvas';
import {
  computeCharacterGeometry,
  evaluateAutoBlinkValue,
  evaluateObjectTransformAtFrame,
  evaluateSmartBoneDrivers,
  resolveParentFollowOffset,
  solveTwoBoneIK,
  TransformableRef,
} from '../services/rigMath';
import {
  DEFAULT_CHARACTER_AUTO_BEHAVIOR,
  evaluateBehaviorTransform,
} from '../services/libraryBehaviors';
import { getGroundedPropCenterY } from '../services/smartComponent';
import { sanitizeSvg } from '../services/svgSanitizer';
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
  revealPointHandles,
  simplifyPoints,
  smoothPointsToBezier,
  togglePointSmooth,
  translatePoints,
} from '../services/vectorNodes';
import {
  Maximize2,
  Grid,
  Crosshair,
  Bone,
  Eye,
  Plus,
  Trash2,
  Spline,
  CornerDownRight,
  Lock,
  Unlock,
  GitMerge,
  Focus,
  Anchor,
  Keyboard,
  RotateCcw,
} from 'lucide-react';

interface ViewportCanvasProps {
  project: StudioProject;
  evaluatedCharacter: CharacterSpec;
  evaluatedExtraCharacters?: CharacterSpec[];
  onSelectSceneCharacter?: (id: string) => void;
  prevGhostCharacter?: CharacterSpec | null;
  nextGhostCharacter?: CharacterSpec | null;
  workspace: WorkspaceMode;
  activeView: TurnaroundView;
  onChangeView: (view: TurnaroundView) => void;
  activeTool: ToolId;
  onChangeTool?: (tool: ToolId) => void;
  activeColor: string;
  onChangeActiveColor: (color: string) => void;
  activeStrokeWidth: number;
  lazyDraw: LazyDrawSettings;
  onUpdateLazyDraw: (patch: Partial<LazyDrawSettings>) => void;
  nodeEditor: NodeEditorSettings;
  onUpdateNodeEditor: (patch: Partial<NodeEditorSettings>) => void;
  selectedBoneKey: string | null;
  selectedPartId: string | null;
  selectedShapeId: string | null;
  selectedShapeIds?: string[];
  selectedPropId?: string | null;
  selectedNodeIndices: number[];
  onSelectNodes: (indices: number[]) => void;
  currentFrame: number;
  isPlaying: boolean;
  onSelectBone: (key: string) => void;
  onSelectPart: (id: string) => void;
  onSelectShape: (id: string | null) => void;
  onSelectShapes?: (ids: string[]) => void;
  onSelectProp?: (id: string | null) => void;
  onDuplicateSelected?: () => void;
  onGroupSelected?: () => void;
  onUngroupSelected?: () => void;
  onAlignSelected?: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  onReorderSelected?: (dir: 'front' | 'back') => void;
  onResetSelectedTransform?: () => void;
  onDeleteSelectedShapes?: () => void;
  showInputPreview?: boolean;
  onToggleInputPreview?: () => void;
  onToggleAutoGround?: () => void;
  onAddShape: (shape: VectorShape) => void;
  onUpdateShape: (id: string, patch: Partial<VectorShape>, recordHistory?: boolean) => void;
  onDeleteShape: (id: string) => void;
  onUpdatePose: (patch: Partial<CharacterSpec['pose']>) => void;
  onToggleSetting: (key: 'showGrid' | 'showAxes' | 'showBones' | 'showAnchors' | 'showSafeArea' | 'showOnionSkin') => void;
  onNotify?: (msg: string, tone?: 'info' | 'warning' | 'error') => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
}

const toColorPickerHex = (value: string): string | null => {
  const candidate = value.trim();
  if (!candidate || candidate.toLowerCase() === 'none' || candidate.toLowerCase().startsWith('url(')
    || !CSS.supports('color', candidate)) return null;

  const context = document.createElement('canvas').getContext('2d');
  if (!context) return null;
  context.fillStyle = '#000000';
  context.fillStyle = candidate;
  const normalized = context.fillStyle.toLowerCase();

  const hex = normalized.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    const digits = hex[1];
    if (digits.length === 4 && digits[3] === '0') return null;
    if (digits.length === 8 && digits.slice(6) === '00') return null;
    const rgb = digits.length <= 4 ? digits.slice(0, 3).split('').map((part) => part + part).join('') : digits.slice(0, 6);
    return `#${rgb}`;
  }

  const rgb = normalized.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (!rgb || (rgb[4] !== undefined && Number(rgb[4]) <= 0)) return null;
  return `#${[rgb[1], rgb[2], rgb[3]].map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
};

const VIEW_TABS: Array<{ id: TurnaroundView; label: string }> = [
  { id: 'front', label: 'Front' },
  { id: 'three_quarter', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'back', label: 'Back' },
  { id: 'top', label: 'Top' },
];

const DRAW_TOOLS = new Set<ToolId>(['select', 'pencil', 'brush', 'pen', 'select_points', 'line', 'rect', 'ellipse', 'polygon', 'fill', 'eyedropper']);

interface NodeDragState {
  shapeId: string;
  mode: 'node' | 'handle1' | 'handle2';
  nodeIndex: number;
  startX: number;
  startY: number;
  originPoints: VectorPoint[];
  selectedIndices: number[];
  closed: boolean;
  latestPoints?: VectorPoint[];
}

interface ContextMenuState {
  x: number;
  y: number;
  svgX: number;
  svgY: number;
  target: 'node' | 'shape' | 'stage';
  shapeId?: string;
  nodeIndex?: number;
  segIdx?: number;
  ctrlHeld?: boolean;
}

export const ViewportCanvas: React.FC<ViewportCanvasProps> = ({
  project,
  evaluatedCharacter,
  evaluatedExtraCharacters,
  onSelectSceneCharacter,
  prevGhostCharacter,
  nextGhostCharacter,
  workspace,
  activeView,
  onChangeView,
  activeTool,
  onChangeTool,
  activeColor,
  onChangeActiveColor,
  activeStrokeWidth,
  lazyDraw,
  onUpdateLazyDraw,
  nodeEditor,
  onUpdateNodeEditor,
  selectedBoneKey,
  selectedPartId,
  selectedShapeId,
  selectedShapeIds,
  selectedPropId,
  selectedNodeIndices,
  onSelectNodes,
  currentFrame,
  isPlaying,
  onSelectBone,
  onSelectPart,
  onSelectShape,
  onSelectShapes,
  onSelectProp,
  onDuplicateSelected,
  onGroupSelected,
  onUngroupSelected,
  onAlignSelected,
  onReorderSelected,
  onResetSelectedTransform,
  onDeleteSelectedShapes,
  showInputPreview,
  onToggleInputPreview,
  onToggleAutoGround,
  onAddShape,
  onUpdateShape,
  onDeleteShape,
  onUpdatePose,
  onToggleSetting,
  onNotify,
  svgRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0, ox: 0, oy: 0, moved: false, isMiddle: false });
  const [ctrlZoomDrag, setCtrlZoomDrag] = useState<{
    startX: number;
    startY: number;
    startZoom: number;
    button: number;
    moved: boolean;
    svgX: number;
    svgY: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [turnaroundSheetMode, setTurnaroundSheetMode] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Drawing interaction state
  const [draftShape, setDraftShape] = useState<VectorShape | null>(null);
  const [draftRawPoints, setDraftRawPoints] = useState<VectorPoint[]>([]);
  const [lazyCursor, setLazyCursor] = useState<{ brushX: number; brushY: number; pointerX: number; pointerY: number } | null>(null);
  const [dragShape, setDragShape] = useState<{
    id: string;
    startX: number;
    startY: number;
    ox: number;
    oy: number;
    originPoints?: VectorPoint[];
    closed?: boolean;
  } | null>(null);

  // Pen Tool state
  const [penPoints, setPenPoints] = useState<VectorPoint[]>([]);
  const [penDraggingIdx, setPenDraggingIdx] = useState<number | null>(null);
  const [penCursor, setPenCursor] = useState<{ x: number; y: number } | null>(null);

  // Node / Point Editor state + live auto-merge target
  const [nodeDrag, setNodeDrag] = useState<NodeDragState | null>(null);
  const [mergeTargetIdx, setMergeTargetIdx] = useState<number | null>(null);

  // Interactive IK dragging state for Test Rig mode
  const [ikDrag, setIkDrag] = useState<'arm_l' | 'arm_r' | 'leg_l' | 'leg_r' | null>(null);

  const stageW = 960;
  const stageH = 600;
  const activeCam = project.scene.cameras.find((c) => c.id === project.scene.activeCameraId) || project.scene.cameras[0];
  const isCharacterVisible = project.layers.some((l) => l.kind === 'character' && l.visible);
  const selectedShape = project.shapes.find((s) => s.id === selectedShapeId) || null;
  const activeSelIds = selectedShapeIds && selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
  const videoItems = (project.mediaItems || []).filter((m) => m.kind === 'video' && m.visible && m.objectUrl);
  const hasVisibleVideo = videoItems.length > 0;
  const groundY = project.settings.groundY ?? 190;
  const sceneLinkRefs = new Map<string, TransformableRef>();
  for (const shape of project.shapes) {
    sceneLinkRefs.set(shape.id, {
      id: shape.id,
      baseX: shape.x,
      baseY: shape.y,
      baseRot: shape.rotation || 0,
      parentId: shape.parentId,
      followGoalId: shape.followGoalId,
      followStrength: shape.followStrength,
    });
  }
  for (const prop of project.scene.props) {
    sceneLinkRefs.set(prop.id, {
      id: prop.id,
      baseX: prop.x,
      baseY: prop.y,
      baseRot: prop.rotation || 0,
      parentId: prop.parentId,
      followGoalId: prop.followGoalId,
      followStrength: prop.followStrength,
    });
  }

  // Live animation clock for auto-behaviors (breathing, blinking, waving grass, water flow, flickering lights, car motion, animals)
  const [liveTimeSec, setLiveTimeSec] = useState(0);
  const hasActiveBehavior =
    isPlaying ||
    Boolean(evaluatedCharacter.autoBehavior?.breathingEnabled ?? true) ||
    Boolean(evaluatedCharacter.autoBehavior?.autoBlinkEnabled ?? true) ||
    project.scene.props.some((p) => p.behavior?.enabled && p.behavior.type !== 'none') ||
    project.shapes.some((s) => s.behavior?.enabled && s.behavior.type !== 'none');

  useEffect(() => {
    if (!hasActiveBehavior) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setLiveTimeSec((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hasActiveBehavior]);

  // Compute live character with breathing, auto-blink, and Smart Bone drivers
  const charAuto = {
    ...DEFAULT_CHARACTER_AUTO_BEHAVIOR,
    ...(evaluatedCharacter.autoBehavior || {}),
  };
  const smartMorphDelta = evaluateSmartBoneDrivers(evaluatedCharacter);
  const autoBlinkVal = charAuto.autoBlinkEnabled
    ? evaluateAutoBlinkValue(
        liveTimeSec,
        charAuto.blinkIntervalSec,
        charAuto.blinkDurationFrames,
        project.settings.fps,
        charAuto.doubleBlinkChance
      )
    : 0;
  const breathY = charAuto.breathingEnabled
    ? -Math.sin(liveTimeSec * Math.PI * 2 * Math.max(0.08, charAuto.breathSpeed)) * charAuto.breathDepth
    : 0;
  const charGroundedY = charAuto.unglued ? 48 : 48;
  const liveCharacter: CharacterSpec = {
    ...evaluatedCharacter,
    morphs: {
      ...evaluatedCharacter.morphs,
      ...smartMorphDelta,
      blink: Math.max(evaluatedCharacter.morphs.blink, autoBlinkVal),
    },
  };

  // Close context menu on any outside click or Escape
  useEffect(() => {
    const close = () => setContextMenu(null);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  // Prevent browser page zoom on Ctrl+Wheel inside viewport stage
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  // Sync imported HTML5 video elements with timeline playback & scrubbing
  useEffect(() => {
    const targetTime = Math.max(0, (currentFrame - 1) / Math.max(1, project.settings.fps));
    for (const v of videoItems) {
      const el = videoRefs.current[v.id];
      if (!el) continue;
      el.muted = Boolean(v.muted);
      if (isPlaying) {
        if (Math.abs(el.currentTime - targetTime) > 0.35 && el.readyState >= 1) {
          el.currentTime = targetTime % Math.max(0.1, el.duration || 1);
        }
        void el.play().catch(() => {
          // Autoplay blocked fallback
        });
      } else {
        el.pause();
        if (el.readyState >= 1) {
          el.currentTime = targetTime % Math.max(0.1, el.duration || 1);
        }
      }
    }
  }, [currentFrame, isPlaying, project.settings.fps, videoItems]);

  const commitPenPath = (closed = false) => {
    if (penPoints.length < 2) {
      setPenPoints([]);
      setPenDraggingIdx(null);
      return;
    }
    const shouldClose = closed && penPoints.length >= 3;
    const vecLayer = project.layers.find((l) => l.kind === 'vector') || project.layers[0];
    if (!vecLayer) return;
    const id = `shp_${Date.now()}`;
    const bounds = getPointsBounds(penPoints);
    const shape: VectorShape = {
      id,
      type: 'path',
      name: shouldClose ? 'Pen Closed Shape' : 'Pen Curve',
      layerId: vecLayer.id,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      rotation: 0,
      fill: shouldClose ? activeColor : 'none',
      stroke: shouldClose ? '#181A1D' : activeColor,
      strokeWidth: activeStrokeWidth,
      opacity: 1,
      points: penPoints,
      closed: shouldClose,
      d: buildPathFromPoints(penPoints, shouldClose),
      visible: true,
      locked: false,
    };
    onAddShape(shape);
    onSelectShape(id);
    onSelectNodes([penPoints.length - 1]);
    setPenPoints([]);
    setPenDraggingIdx(null);
  };

  // Finish or cancel active pen path with Enter / Escape
  useEffect(() => {
    if (activeTool !== 'pen' && penPoints.length > 0) {
      commitPenPath(false);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && activeTool === 'pen' && penPoints.length >= 2) {
        e.preventDefault();
        commitPenPath(false);
      } else if (e.key === 'Escape' && penPoints.length > 0) {
        e.preventDefault();
        setPenPoints([]);
        setPenDraggingIdx(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool, penPoints.length]);

  const getSvgCoords = (e: React.MouseEvent): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: nx * stageW - stageW / 2,
      y: ny * stageH - stageH / 2,
    };
  };

  const snapVal = (v: number) =>
    project.settings.snapToGrid ? Math.round(v / project.settings.gridSize) * project.settings.gridSize : v;

  const ensureAndUpdateShapeNodes = (shape: VectorShape, nextPoints: VectorPoint[], nextClosed: boolean, recordHistory = true) => {
    const bounds = getPointsBounds(nextPoints);
    onUpdateShape(
      shape.id,
      {
        type: 'path',
        points: nextPoints,
        closed: nextClosed,
        d: buildPathFromPoints(nextPoints, nextClosed),
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      },
      recordHistory
    );
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Node Editor Actions
  const handleAddNode = (segIdxOverride?: number, targetShape?: VectorShape) => {
    const shape = targetShape || selectedShape;
    if (!shape || shape.type === 'text') return;
    const { points, closed } = ensureShapePoints(shape);
    if (points.length < 2) return;
    const segIdx = segIdxOverride ?? (selectedNodeIndices[0] ?? 0);
    const nextPts = insertPointOnSegment(points, segIdx, closed);
    ensureAndUpdateShapeNodes(shape, nextPts, closed, true);
    onSelectShape(shape.id);
    onSelectNodes([Math.min(nextPts.length - 1, segIdx + 1)]);
    onNotify?.('Added vector point.', 'info');
  };

  const handleDeleteNodes = (overrideIdx?: number, targetShape?: VectorShape) => {
    const shape = targetShape || selectedShape;
    if (!shape || shape.type === 'text') return;
    const indices = overrideIdx !== undefined ? [overrideIdx] : selectedNodeIndices;
    if (indices.length === 0) return;
    const { points, closed } = ensureShapePoints(shape);
    const delSet = new Set(indices);
    const remaining = points.filter((_, idx) => !delSet.has(idx));
    if (remaining.length < 2) {
      onDeleteShape(shape.id);
      onSelectShape(null);
      onSelectNodes([]);
      onNotify?.('Shape deleted (fewer than 2 points left).', 'info');
      return;
    }
    const nextClosed = remaining.length < 3 ? false : closed;
    ensureAndUpdateShapeNodes(shape, remaining, nextClosed, true);
    onSelectNodes([Math.max(0, Math.min(remaining.length - 1, indices[0]))]);
    onNotify?.(`Deleted ${indices.length} point(s).`, 'info');
  };

  const handleRevealHandles = (overrideIdx?: number, targetShape?: VectorShape) => {
    const shape = targetShape || selectedShape;
    if (!shape || shape.type === 'text') return;
    const indices = overrideIdx !== undefined ? [overrideIdx] : selectedNodeIndices;
    const { points, closed } = ensureShapePoints(shape);
    if (points.length === 0) return;
    const targetList = indices.length > 0 ? indices : [0];
    let next = points;
    for (const idx of targetList) {
      next = revealPointHandles(next, idx, closed);
    }
    ensureAndUpdateShapeNodes(shape, next, closed, true);
    onSelectShape(shape.id);
    onSelectNodes(targetList);
    onNotify?.('Revealed Bézier control handles — drag the knobs to curve.', 'info');
  };

  const handleToggleSmoothNode = (overrideIdx?: number, targetShape?: VectorShape) => {
    const shape = targetShape || selectedShape;
    if (!shape || shape.type === 'text') return;
    const indices = overrideIdx !== undefined ? [overrideIdx] : selectedNodeIndices;
    if (indices.length === 0) return;
    const { points, closed } = ensureShapePoints(shape);
    let next = points;
    for (const idx of indices) {
      next = togglePointSmooth(next, idx, closed);
    }
    ensureAndUpdateShapeNodes(shape, next, closed, true);
  };

  const handleToggleClosedPath = (targetShape?: VectorShape) => {
    const shape = targetShape || selectedShape;
    if (!shape || shape.type === 'text') return;
    const { points, closed } = ensureShapePoints(shape);
    if (!closed && points.length < 3) {
      onNotify?.('Add at least 3 points to close a shape.', 'warning');
      return;
    }
    ensureAndUpdateShapeNodes(shape, points, !closed, true);
    onNotify?.(!closed ? 'Closed vector shape.' : 'Opened vector path.', 'info');
  };

  const handleMergeNearbyOnShape = (targetShape?: VectorShape) => {
    const shape = targetShape || selectedShape;
    if (!shape || shape.type === 'text') return;
    const { points, closed } = ensureShapePoints(shape);
    const res = mergeAllNearbyPoints(points, nodeEditor.mergeThreshold, closed);
    if (res.mergedCount === 0) {
      onNotify?.(`No points within ${nodeEditor.mergeThreshold}px to merge.`, 'info');
      return;
    }
    ensureAndUpdateShapeNodes(shape, res.points, res.closed, true);
    onSelectNodes([]);
    onNotify?.(`Merged ${res.mergedCount} close point pair(s).`, 'info');
  };

  const openStageContextMenu = (e: React.MouseEvent, target: ContextMenuState['target'], shape?: VectorShape, nodeIndex?: number) => {
    e.preventDefault();
    e.stopPropagation();
    const svgPt = getSvgCoords(e);
    let segIdx: number | undefined;
    if (shape && shape.type !== 'text') {
      const { points, closed } = ensureShapePoints(shape);
      const hit = findClosestSegmentIndex(points, svgPt.x, svgPt.y, closed, 40 / Math.max(0.5, zoom));
      segIdx = hit?.segIdx;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    const rx = rect ? e.clientX - rect.left : e.clientX;
    const ry = rect ? e.clientY - rect.top : e.clientY;
    setContextMenu({
      x: Math.min((rect?.width || 800) - 185, Math.max(8, rx)),
      y: Math.min((rect?.height || 500) - 220, Math.max(8, ry)),
      svgX: svgPt.x,
      svgY: svgPt.y,
      target,
      shapeId: shape?.id,
      nodeIndex,
      segIdx,
      ctrlHeld: e.ctrlKey || e.metaKey,
    });
  };

  const handleStageMouseDown = (e: React.MouseEvent) => {
    setContextMenu(null);
    const pt = getSvgCoords(e);
    const isCtrl = e.ctrlKey || e.metaKey;

    // Middle mouse button: Pan (or Ctrl + Middle = smooth Zoom / click to reset view)
    if (e.button === 1) {
      e.preventDefault();
      if (isCtrl) {
        setCtrlZoomDrag({
          startX: e.clientX,
          startY: e.clientY,
          startZoom: zoom,
          button: 1,
          moved: false,
          svgX: pt.x,
          svgY: pt.y,
          clientX: e.clientX,
          clientY: e.clientY,
        });
      } else {
        setIsPanning(true);
        setPanStart({ x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y, moved: false, isMiddle: true });
      }
      return;
    }

    // Right mouse button + Ctrl: drag to zoom, or click to open quick action menu
    if (e.button === 2) {
      e.preventDefault();
      if (isCtrl) {
        setCtrlZoomDrag({
          startX: e.clientX,
          startY: e.clientY,
          startZoom: zoom,
          button: 2,
          moved: false,
          svgX: pt.x,
          svgY: pt.y,
          clientX: e.clientX,
          clientY: e.clientY,
        });
      }
      return;
    }

    // Ctrl + Left Drag on empty stage: smooth zoom
    if (e.button === 0 && isCtrl && activeTool !== 'pen') {
      // Check if clicking close to a segment of the selected shape to add a point
      if (selectedShape && selectedShape.type !== 'text' && (activeTool === 'select_points' || activeTool === 'select')) {
        const { points, closed } = ensureShapePoints(selectedShape);
        const hit = findClosestSegmentIndex(points, pt.x, pt.y, closed, 14 / Math.max(0.5, zoom));
        if (hit) {
          handleAddNode(hit.segIdx, selectedShape);
          return;
        }
      }
      setCtrlZoomDrag({
        startX: e.clientX,
        startY: e.clientY,
        startZoom: zoom,
        button: 0,
        moved: false,
        svgX: pt.x,
        svgY: pt.y,
        clientX: e.clientX,
        clientY: e.clientY,
      });
      return;
    }

    if (activeTool === 'pan') {
      setIsPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y, moved: false, isMiddle: false });
      return;
    }

    if (activeTool === 'zoom') {
      setZoom((z) => Math.min(4, e.shiftKey ? z * 0.82 : z * 1.2));
      return;
    }

    const sx = snapVal(pt.x);
    const sy = snapVal(pt.y);

    const vecLayer = project.layers.find((l) => l.kind === 'vector') || project.layers[0];
    if (!vecLayer) return;

    if (activeTool === 'pen') {
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(sx - first.x, sy - first.y) <= 14 / Math.max(0.5, zoom)) {
          commitPenPath(true);
          return;
        }
      }
      const nextPts = [...penPoints, { x: sx, y: sy }];
      setPenPoints(nextPts);
      setPenDraggingIdx(nextPts.length - 1);
      return;
    }

    if (activeTool === 'select_points') {
      // Allow clicking near selected shape edge to add a node when holding Alt/Ctrl already handled; plain click clears node selection
      if (!e.shiftKey && !isCtrl) {
        onSelectNodes([]);
      }
      return;
    }

    if (activeTool === 'pencil' || activeTool === 'brush') {
      const id = `shp_${Date.now()}`;
      const startPt: VectorPoint = { x: sx, y: sy };
      setDraftRawPoints([startPt]);
      setLazyCursor(lazyDraw.enabled ? { brushX: sx, brushY: sy, pointerX: pt.x, pointerY: pt.y } : null);
      setDraftShape({
        id,
        type: 'path',
        name: activeTool === 'brush' ? 'Vector Brush Stroke' : 'Vector Pencil Stroke',
        layerId: vecLayer.id,
        x: sx,
        y: sy,
        width: 0,
        height: 0,
        rotation: 0,
        fill: 'none',
        stroke: activeColor,
        strokeWidth: activeTool === 'brush' ? activeStrokeWidth * 2.4 : activeStrokeWidth,
        opacity: activeTool === 'brush' ? 0.92 : 1,
        points: [startPt],
        closed: false,
        d: `M ${sx.toFixed(1)} ${sy.toFixed(1)}`,
        visible: true,
        locked: false,
      });
    } else if (activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse' || activeTool === 'polygon') {
      const id = `shp_${Date.now()}`;
      const initPts =
        activeTool === 'line'
          ? makeLinePoints(sx, sy, sx, sy)
          : activeTool === 'rect'
          ? makeRectPoints(sx, sy, 1, 1)
          : activeTool === 'ellipse'
          ? makeEllipsePoints(sx, sy, 1, 1)
          : makePolygonPoints(sx, sy, 1, 1, 6);
      const isClosed = activeTool !== 'line';
      setDraftShape({
        id,
        type: activeTool,
        name: `${activeTool[0].toUpperCase()}${activeTool.slice(1)} Vector`,
        layerId: vecLayer.id,
        x: sx,
        y: sy,
        width: 1,
        height: 1,
        rotation: 0,
        fill: activeTool === 'line' ? 'none' : activeColor,
        stroke: activeTool === 'line' ? activeColor : '#181A1D',
        strokeWidth: activeStrokeWidth,
        opacity: 1,
        points: initPts,
        closed: isClosed,
        d: buildPathFromPoints(initPts, isClosed),
        visible: true,
        locked: false,
      });
    } else if (activeTool === 'text') {
      const id = `shp_${Date.now()}`;
      onAddShape({
        id,
        type: 'text',
        name: 'Studio Label',
        layerId: vecLayer.id,
        x: sx,
        y: sy,
        width: 140,
        height: 30,
        rotation: 0,
        fill: activeColor,
        stroke: 'none',
        strokeWidth: 0,
        opacity: 1,
        text: 'Royalty 2D Text',
        fontSize: 22,
        visible: true,
        locked: false,
      });
      onSelectShape(id);
    } else if (activeTool === 'select' || activeTool === 'move') {
      onSelectShape(null);
      onSelectNodes([]);
    }
  };

  const handleStageMouseMove = (e: React.MouseEvent) => {
    if (ctrlZoomDrag) {
      const dy = ctrlZoomDrag.startY - e.clientY;
      const dx = e.clientX - ctrlZoomDrag.startX;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const nextZoom = Math.max(0.25, Math.min(4.5, ctrlZoomDrag.startZoom * Math.exp((dx + dy) * 0.006)));
        setZoom(nextZoom);
        setCtrlZoomDrag((prev) => (prev ? { ...prev, moved: true } : null));
      }
      return;
    }

    if (isPanning) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setPan({ x: panStart.ox + dx, y: panStart.oy + dy });
      if (Math.hypot(dx, dy) > 3 && !panStart.moved) {
        setPanStart((p) => ({ ...p, moved: true }));
      }
      return;
    }

    const pt = getSvgCoords(e);

    if (activeTool === 'pen') {
      setPenCursor({ x: snapVal(pt.x), y: snapVal(pt.y) });
      if (penDraggingIdx !== null && penPoints[penDraggingIdx]) {
        const next = penPoints.map((p) => ({ ...p }));
        const anchor = next[penDraggingIdx];
        const dx = pt.x - anchor.x;
        const dy = pt.y - anchor.y;
        if (Math.hypot(dx, dy) > 2) {
          anchor.cx2 = anchor.x + dx;
          anchor.cy2 = anchor.y + dy;
          anchor.cx1 = anchor.x - dx;
          anchor.cy1 = anchor.y - dy;
          setPenPoints(next);
        }
      }
      return;
    }

    if (nodeDrag) {
      const dx = snapVal(pt.x) - nodeDrag.startX;
      const dy = snapVal(pt.y) - nodeDrag.startY;
      const nextPts = nodeDrag.originPoints.map((p, idx) => {
        if (nodeDrag.mode === 'node') {
          if (nodeDrag.selectedIndices.includes(idx)) {
            return movePointWithHandles(p, dx, dy);
          }
          return p;
        }
        if (idx !== nodeDrag.nodeIndex) return p;
        const copy = { ...p };
        if (nodeDrag.mode === 'handle1') {
          copy.cx1 = pt.x;
          copy.cy1 = pt.y;
          if (!e.altKey) {
            copy.cx2 = copy.x - (pt.x - copy.x);
            copy.cy2 = copy.y - (pt.y - copy.y);
          }
        } else if (nodeDrag.mode === 'handle2') {
          copy.cx2 = pt.x;
          copy.cy2 = pt.y;
          if (!e.altKey) {
            copy.cx1 = copy.x - (pt.x - copy.x);
            copy.cy1 = copy.y - (pt.y - copy.y);
          }
        }
        return copy;
      });

      // Live auto-merge target detection while dragging a node
      if (nodeDrag.mode === 'node' && nodeEditor.autoMerge && nextPts.length >= 3) {
        const dragged = nextPts[nodeDrag.nodeIndex];
        const thresh = nodeEditor.mergeThreshold / Math.max(0.5, zoom);
        let bestIdx: number | null = null;
        let bestD = Infinity;
        for (let i = 0; i < nextPts.length; i++) {
          if (i === nodeDrag.nodeIndex || nodeDrag.selectedIndices.includes(i)) continue;
          const d = Math.hypot(dragged.x - nextPts[i].x, dragged.y - nextPts[i].y);
          if (d <= thresh && d < bestD) {
            bestD = d;
            bestIdx = i;
          }
        }
        setMergeTargetIdx(bestIdx);
      } else {
        setMergeTargetIdx(null);
      }

      const bounds = getPointsBounds(nextPts);
      setNodeDrag((prev) => (prev ? { ...prev, latestPoints: nextPts } : null));
      onUpdateShape(
        nodeDrag.shapeId,
        {
          type: 'path',
          points: nextPts,
          closed: nodeDrag.closed,
          d: buildPathFromPoints(nextPts, nodeDrag.closed),
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
        },
        false
      );
      return;
    }

    // Real-time 2-bone IK drag solver
    if (ikDrag) {
      if (evaluatedCharacter.ikEnabled?.[ikDrag] === false) {
        setIkDrag(null);
        return;
      }
      const geom = computeCharacterGeometry(evaluatedCharacter.proportions);
      const lx = pt.x - (workspace === 'scene' ? evaluatedCharacter.pose.rootX : 0);
      const ly = pt.y - (48 + (workspace === 'scene' ? evaluatedCharacter.pose.rootY : 0));

      if (ikDrag === 'arm_l') {
        const res = solveTwoBoneIK(-geom.shoulderOffsetX, -(geom.torsoH - 12), lx, ly, geom.upperArmLen, geom.forearmLen, 1);
        onUpdatePose({ shoulderLRot: res.upperDeg, elbowLRot: res.lowerDeg });
      } else if (ikDrag === 'arm_r') {
        const res = solveTwoBoneIK(geom.shoulderOffsetX, -(geom.torsoH - 12), lx, ly, geom.upperArmLen, geom.forearmLen, -1);
        onUpdatePose({ shoulderRRot: res.upperDeg, elbowRRot: res.lowerDeg });
      } else if (ikDrag === 'leg_l') {
        const res = solveTwoBoneIK(-geom.hipJointOffsetX, 0, lx, ly, geom.thighLen, geom.shinLen, 1);
        onUpdatePose({ hipLRot: res.upperDeg, kneeLRot: res.lowerDeg });
      } else if (ikDrag === 'leg_r') {
        const res = solveTwoBoneIK(geom.hipJointOffsetX, 0, lx, ly, geom.thighLen, geom.shinLen, -1);
        onUpdatePose({ hipRRot: res.upperDeg, kneeRRot: res.lowerDeg });
      }
      return;
    }

    if (dragShape) {
      const dx = snapVal(pt.x) - dragShape.startX;
      const dy = snapVal(pt.y) - dragShape.startY;
      if (dragShape.originPoints && dragShape.originPoints.length > 0) {
        const moved = translatePoints(dragShape.originPoints, dx, dy);
        const bounds = getPointsBounds(moved);
        onUpdateShape(
          dragShape.id,
          {
            points: moved,
            d: buildPathFromPoints(moved, Boolean(dragShape.closed)),
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
          },
          false
        );
      } else {
        onUpdateShape(
          dragShape.id,
          {
            x: snapVal(dragShape.ox + dx),
            y: snapVal(dragShape.oy + dy),
          },
          false
        );
      }
      return;
    }

    if ((activeTool === 'pencil' || activeTool === 'brush') && lazyDraw.enabled && !draftShape) {
      setLazyCursor({ brushX: pt.x, brushY: pt.y, pointerX: pt.x, pointerY: pt.y });
    }

    if (!draftShape) return;

    if (draftShape.type === 'path') {
      const last = draftRawPoints[draftRawPoints.length - 1] || { x: pt.x, y: pt.y };
      let nextX = pt.x;
      let nextY = pt.y;
      let shouldAppend = false;

      if (lazyDraw.enabled) {
        const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
        if (dist >= lazyDraw.radius) {
          const ratio = (dist - lazyDraw.radius) / dist;
          nextX = last.x + (pt.x - last.x) * ratio;
          nextY = last.y + (pt.y - last.y) * ratio;
          const alpha = 1 - Math.min(0.9, lazyDraw.smoothing * 0.75);
          nextX = last.x + (nextX - last.x) * alpha;
          nextY = last.y + (nextY - last.y) * alpha;
          shouldAppend = true;
          setLazyCursor({ brushX: nextX, brushY: nextY, pointerX: pt.x, pointerY: pt.y });
        } else {
          setLazyCursor({ brushX: last.x, brushY: last.y, pointerX: pt.x, pointerY: pt.y });
        }
      } else {
        shouldAppend = Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.8;
      }

      if (shouldAppend) {
        const updatedRaw = [...draftRawPoints, { x: nextX, y: nextY }];
        setDraftRawPoints(updatedRaw);
        const smoothPts = smoothPointsToBezier(updatedRaw, lazyDraw.smoothing);
        setDraftShape({
          ...draftShape,
          points: smoothPts,
          d: buildPathFromPoints(smoothPts, false),
        });
      }
    } else {
      const sx = snapVal(pt.x);
      const sy = snapVal(pt.y);
      const nw = sx - draftShape.x;
      const nh = sy - draftShape.y;
      const pts =
        draftShape.type === 'line'
          ? makeLinePoints(draftShape.x, draftShape.y, sx, sy)
          : draftShape.type === 'rect'
          ? makeRectPoints(draftShape.x, draftShape.y, nw, nh)
          : draftShape.type === 'ellipse'
          ? makeEllipsePoints(draftShape.x, draftShape.y, nw, nh)
          : makePolygonPoints(draftShape.x, draftShape.y, nw, nh, 6);
      const closed = draftShape.type !== 'line';
      setDraftShape({
        ...draftShape,
        width: nw,
        height: nh,
        points: pts,
        closed,
        d: buildPathFromPoints(pts, closed),
      });
    }
  };

  const handleStageMouseUp = () => {
    if (ctrlZoomDrag) {
      if (!ctrlZoomDrag.moved && ctrlZoomDrag.button === 1) {
        resetView();
        onNotify?.('View reset to 100%.', 'info');
      }
      setCtrlZoomDrag(null);
      return;
    }

    if (isPanning) setIsPanning(false);
    if (ikDrag) setIkDrag(null);
    if (dragShape) setDragShape(null);
    if (penDraggingIdx !== null) setPenDraggingIdx(null);

    if (nodeDrag) {
      // Commit auto-merge when releasing a node close to another node
      if (nodeDrag.mode === 'node' && nodeEditor.autoMerge && mergeTargetIdx !== null && nodeDrag.latestPoints) {
        const merged = mergeTwoPoints(
          nodeDrag.latestPoints,
          nodeDrag.nodeIndex,
          mergeTargetIdx,
          nodeDrag.closed
        );
        const targetShape = project.shapes.find((s) => s.id === nodeDrag.shapeId);
        if (targetShape) {
          ensureAndUpdateShapeNodes(targetShape, merged.points, merged.closed, true);
          onSelectNodes([merged.mergedIndex]);
          onNotify?.(
            merged.closed && !nodeDrag.closed
              ? 'Merged endpoints & closed shape.'
              : 'Merged 2 close points into 1.',
            'info'
          );
        }
      }
      setMergeTargetIdx(null);
      setNodeDrag(null);
    }

    if (draftShape) {
      let finalShape = draftShape;
      if (draftShape.type === 'path' && draftRawPoints.length > 0) {
        let pts = [...draftRawPoints];
        if (lazyDraw.enabled && lazyDraw.catchUp && lazyCursor) {
          const last = pts[pts.length - 1];
          if (Math.hypot(lazyCursor.pointerX - last.x, lazyCursor.pointerY - last.y) > 2) {
            pts.push({ x: lazyCursor.pointerX, y: lazyCursor.pointerY });
          }
        }
        const tolerance = lazyDraw.enabled ? 1.8 + lazyDraw.smoothing * 4.5 : 2.0;
        const simplified = simplifyPoints(pts, tolerance);
        const smoothed = smoothPointsToBezier(simplified, lazyDraw.smoothing, false);
        const bounds = getPointsBounds(smoothed);
        finalShape = {
          ...draftShape,
          points: smoothed,
          closed: false,
          d: buildPathFromPoints(smoothed, false),
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
        };
      }
      onAddShape(finalShape);
      onSelectShape(finalShape.id);
      if (finalShape.points && finalShape.points.length > 0) {
        onSelectNodes([]);
      }
      setDraftShape(null);
      setDraftRawPoints([]);
      if (!lazyDraw.enabled) setLazyCursor(null);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    const delta = e.deltaY < 0 ? 1.1 : 0.91;
    setZoom((z) => Math.max(0.25, Math.min(4.5, z * delta)));
  };

  const renderBackground = () => {
    if (hasVisibleVideo) {
      return <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="transparent" />;
    }
    const { backgroundType, backgroundColor, backgroundColor2 } = project.scene;
    if (workspace !== 'scene' && workspace !== 'animate' && (backgroundType === 'solid' || backgroundType === 'savanna')) {
      return <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="#25282E" />;
    }
    switch (backgroundType) {
      case 'savanna':
        return (
          <g>
            <defs>
              <linearGradient id="savSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6D9DC5" />
                <stop offset="68%" stopColor="#E9C892" />
                <stop offset="100%" stopColor="#D7A161" />
              </linearGradient>
            </defs>
            <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="url(#savSky)" />
            <circle cx="290" cy="-145" r="56" fill="#FBE5A2" opacity="0.88" />
            <path d={`M${-stageW / 2} 105 Q-220 68 0 112 Q240 155 ${stageW / 2} 96 V${stageH / 2} H${-stageW / 2} Z`} fill="#8FA254" />
            <path d={`M${-stageW / 2} 152 Q-120 124 140 154 Q330 174 ${stageW / 2} 140 V${stageH / 2} H${-stageW / 2} Z`} fill="#B99252" />
          </g>
        );
      case 'city':
        return (
          <g>
            <defs>
              <linearGradient id="citySky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#263B59" />
                <stop offset="100%" stopColor="#5D7FA3" />
              </linearGradient>
            </defs>
            <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="url(#citySky)" />
            {[-420, -330, -240, -130, -20, 90, 210, 320, 410].map((x, idx) => (
              <rect key={idx} x={x} y={-140 + (idx % 3) * 44} width={76 + (idx % 2) * 18} height={320} fill={idx % 2 === 0 ? '#2D3A4B' : '#39485C'} />
            ))}
            <rect x={-stageW / 2} y="150" width={stageW} height={150} fill="#2A2D34" />
            <line x1={-stageW / 2} y1="215" x2={stageW / 2} y2="215" stroke="#D6B64C" strokeWidth="4" strokeDasharray="32 24" />
          </g>
        );
      case 'classroom':
        return (
          <g>
            <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="#DFD6C7" />
            <rect x="-260" y="-160" width="520" height="210" fill="#2A4C3E" stroke="#6E4E34" strokeWidth="14" />
            <rect x={-stageW / 2} y="135" width={stageW} height={165} fill="#A6825A" />
            <line x1={-stageW / 2} y1="135" x2={stageW / 2} y2="135" stroke="#6E4E34" strokeWidth="4" />
          </g>
        );
      case 'space':
        return (
          <g>
            <defs>
              <linearGradient id="spaceGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#0C111E" />
                <stop offset="60%" stopColor="#1B2138" />
                <stop offset="100%" stopColor="#2B1F3A" />
              </linearGradient>
            </defs>
            <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="url(#spaceGrad)" />
            {Array.from({ length: 42 }, (_, i) => (
              <circle
                key={i}
                cx={((i * 197) % stageW) - stageW / 2}
                cy={((i * 131) % stageH) - stageH / 2}
                r={(i % 3) * 0.7 + 0.8}
                fill="#F4F5F6"
                opacity={0.45 + (i % 5) * 0.12}
              />
            ))}
          </g>
        );
      case 'studio':
        return <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="#30343A" />;
      case 'gradient':
        return (
          <>
            <defs>
              <linearGradient id="customGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={backgroundColor} />
                <stop offset="100%" stopColor={backgroundColor2} />
              </linearGradient>
            </defs>
            <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill="url(#customGrad)" />
          </>
        );
      case 'solid':
      default:
        return <rect x={-stageW / 2} y={-stageH / 2} width={stageW} height={stageH} fill={backgroundColor} />;
    }
  };

  const renderShape = (s: VectorShape, isDraft = false) => {
    if (!s.visible) return null;
    const isSel = (selectedShapeId === s.id || activeSelIds.includes(s.id)) && !isDraft;
    const linkRefs = sceneLinkRefs;
    const behEval = !isDraft
      ? evaluateBehaviorTransform(s.behavior, liveTimeSec, project.scene.vfxWind, s.x * 0.03)
      : null;
    const kfEval = !isDraft
      ? evaluateObjectTransformAtFrame(project.tracks, s.id, s.x, s.y, s.rotation || 0, currentFrame)
      : null;
    const linkEval =
      !isDraft && (s.parentId || s.followGoalId)
        ? resolveParentFollowOffset(s.id, linkRefs, project.tracks, currentFrame)
        : null;
    const totalDx = (behEval?.dx || 0) + (kfEval?.dx || 0) + (linkEval?.dx || 0);
    const totalDy = (behEval?.dy || 0) + (kfEval?.dy || 0) + (linkEval?.dy || 0);
    const totalRot = (s.rotation || 0) + (behEval?.dRot || 0) + (kfEval?.dRot || 0) + (linkEval?.dRot || 0);
    const cx = s.x + s.width / 2;
    const cy = s.y + s.height / 2;
    const behTransform =
      totalDx !== 0 || totalDy !== 0 || totalRot !== 0
        ? `translate(${totalDx.toFixed(1)}, ${totalDy.toFixed(1)}) rotate(${totalRot.toFixed(1)}, ${cx}, ${cy})`
        : undefined;
    const commonProps = {
      opacity: s.opacity,
      transform: behTransform,
      style: behEval?.filterCss ? { filter: behEval.filterCss } : undefined,
      pointerEvents: activeTool === 'fill' || activeTool === 'eyedropper' ? 'all' : undefined,
      className:
        activeTool === 'select' || activeTool === 'move'
          ? 'cursor-move'
          : activeTool === 'select_points'
          ? 'cursor-pointer'
          : activeTool === 'eraser' || activeTool === 'fill' || activeTool === 'eyedropper'
          ? 'cursor-crosshair'
          : '',
      onContextMenu: (e: React.MouseEvent) => {
        if (isDraft) return;
        openStageContextMenu(e, 'shape', s);
      },
      onDoubleClick: (e: React.MouseEvent) => {
        if (isDraft || s.locked || s.type === 'text') return;
        if (activeTool === 'select_points') {
          e.stopPropagation();
          const pt = getSvgCoords(e);
          const { points, closed } = ensureShapePoints(s);
          const hit = findClosestSegmentIndex(points, pt.x, pt.y, closed, 22 / Math.max(0.5, zoom));
          if (hit) handleAddNode(hit.segIdx, s);
        }
      },
      onMouseDown: (e: React.MouseEvent) => {
        if (e.button !== 0 || s.locked) return;
        if (activeTool === 'eraser') {
          e.stopPropagation();
          onDeleteShape(s.id);
          return;
        }
        if (activeTool === 'fill') {
          e.stopPropagation();
          if (s.type !== 'text' && !ensureShapePoints(s).closed) {
            onNotify?.('Fill applies to closed vector shapes. Close this path first.', 'warning');
            return;
          }
          if (s.fill !== activeColor) {
            onUpdateShape(s.id, { fill: activeColor }, true);
            onNotify?.('Vector shape filled.', 'info');
          }
          return;
        }
        if (activeTool === 'eyedropper') {
          e.stopPropagation();
          const sampledColor = toColorPickerHex(s.fill) || toColorPickerHex(s.stroke);
          if (!sampledColor) {
            onNotify?.('This object has no solid fill or stroke color to sample.', 'warning');
            return;
          }
          onChangeActiveColor(sampledColor);
          onNotify?.(`Sampled ${sampledColor}.`, 'info');
          return;
        }
        if (activeTool === 'select_points') {
          e.stopPropagation();
          const pt = getSvgCoords(e);
          if (e.ctrlKey || e.metaKey) {
            const { points, closed } = ensureShapePoints(s);
            const hit = findClosestSegmentIndex(points, pt.x, pt.y, closed, 18 / Math.max(0.5, zoom));
            if (hit) {
              handleAddNode(hit.segIdx, s);
              return;
            }
          }
          onSelectShape(s.id);
          if (s.type !== 'text' && (!s.points || s.points.length === 0)) {
            const { points, closed } = ensureShapePoints(s);
            ensureAndUpdateShapeNodes(s, points, closed, false);
          }
          onSelectNodes([]);
          return;
        }
        if (activeTool === 'select' || activeTool === 'move') {
          e.stopPropagation();
          const pt = getSvgCoords(e);
          if ((e.shiftKey || e.ctrlKey || e.metaKey) && onSelectShapes) {
            const exists = activeSelIds.includes(s.id);
            const nextIds = exists ? activeSelIds.filter((id) => id !== s.id) : [...activeSelIds, s.id];
            onSelectShapes(nextIds);
            onSelectShape(nextIds[nextIds.length - 1] || null);
          } else {
            onSelectShape(s.id);
            onSelectShapes?.([s.id]);
          }
          setDragShape({
            id: s.id,
            startX: snapVal(pt.x),
            startY: snapVal(pt.y),
            ox: s.x,
            oy: s.y,
            originPoints: s.points ? s.points.map((p) => ({ ...p })) : undefined,
            closed: s.closed,
          });
        }
      },
    };

    const strokeCol = isSel ? '#D6B64C' : s.stroke;
    const sw = isSel ? Math.max(2, s.strokeWidth + 1) : s.strokeWidth;

    if (s.type === 'text') {
      return (
        <text
          key={s.id}
          x={s.x}
          y={s.y}
          fill={isSel ? '#D6B64C' : s.fill}
          fontSize={s.fontSize || 20}
          fontFamily="DM Sans, sans-serif"
          fontWeight="600"
          {...commonProps}
        >
          {s.text || 'Text'}
        </text>
      );
    }

    const pathD = s.points && s.points.length > 0 ? buildPathFromPoints(s.points, Boolean(s.closed)) : s.d || '';
    if (pathD) {
      return (
        <path
          key={s.id}
          d={pathD}
          fill={s.fill}
          stroke={strokeCol}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
          {...commonProps}
        />
      );
    }

    const { points, closed } = ensureShapePoints(s);
    return (
      <path
        key={s.id}
        d={buildPathFromPoints(points, closed)}
        fill={s.fill}
        stroke={strokeCol}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...commonProps}
      />
    );
  };

  const renderNodeOverlay = () => {
    if (!selectedShape || selectedShape.type === 'text') return null;
    if (activeTool !== 'select_points' && activeTool !== 'select') return null;
    const { points, closed } = ensureShapePoints(selectedShape);
    if (points.length === 0) return null;

    const showHandles = activeTool === 'select_points';
    const invZ = 1 / Math.max(0.5, zoom);

    return (
      <g className="editor-only-overlay">
        {/* Interactive transparent hit-stroke along the vector outline to easily Ctrl+Click or Double-Click to add nodes */}
        {showHandles && (
          <path
            d={buildPathFromPoints(points, closed)}
            fill="none"
            stroke="transparent"
            strokeWidth={14 * invZ}
            className="cursor-copy"
            onContextMenu={(e) => openStageContextMenu(e, 'shape', selectedShape)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              const pt = getSvgCoords(e);
              const hit = findClosestSegmentIndex(points, pt.x, pt.y, closed, 24 * invZ);
              if (hit) handleAddNode(hit.segIdx, selectedShape);
            }}
            onMouseDown={(e) => {
              if (e.button === 0 && (e.ctrlKey || e.metaKey)) {
                e.stopPropagation();
                const pt = getSvgCoords(e);
                const hit = findClosestSegmentIndex(points, pt.x, pt.y, closed, 24 * invZ);
                if (hit) handleAddNode(hit.segIdx, selectedShape);
              }
            }}
          />
        )}

        {/* Highlight exact editable vector outline */}
        <path
          d={buildPathFromPoints(points, closed)}
          fill="none"
          stroke="#5FA8D3"
          strokeWidth={1.2 * invZ}
          strokeDasharray={`${4 * invZ} ${3 * invZ}`}
          pointerEvents="none"
        />

        {/* Bézier control handle arms & knobs in Select Points mode */}
        {showHandles &&
          points.map((pt, idx) => {
            const isSel = selectedNodeIndices.includes(idx);
            const has1 = pt.cx1 !== undefined && pt.cy1 !== undefined;
            const has2 = pt.cx2 !== undefined && pt.cy2 !== undefined;
            if (!has1 && !has2) return null;
            return (
              <g key={`h_${idx}`}>
                {has1 && (
                  <>
                    <line x1={pt.x} y1={pt.y} x2={pt.cx1!} y2={pt.cy1!} stroke={isSel ? '#D6B64C' : '#5FA8D3'} strokeWidth={1.1 * invZ} opacity={isSel ? 1 : 0.72} />
                    <circle
                      cx={pt.cx1!}
                      cy={pt.cy1!}
                      r={4.1 * invZ}
                      fill="#202226"
                      stroke={isSel ? '#D6B64C' : '#5FA8D3'}
                      strokeWidth={1.5 * invZ}
                      className="cursor-crosshair"
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onSelectNodes([idx]);
                        setNodeDrag({
                          shapeId: selectedShape.id,
                          mode: 'handle1',
                          nodeIndex: idx,
                          startX: pt.cx1!,
                          startY: pt.cy1!,
                          originPoints: points.map((p) => ({ ...p })),
                          selectedIndices: [idx],
                          closed,
                        });
                      }}
                    />
                  </>
                )}
                {has2 && (
                  <>
                    <line x1={pt.x} y1={pt.y} x2={pt.cx2!} y2={pt.cy2!} stroke={isSel ? '#D6B64C' : '#5FA8D3'} strokeWidth={1.1 * invZ} opacity={isSel ? 1 : 0.72} />
                    <circle
                      cx={pt.cx2!}
                      cy={pt.cy2!}
                      r={4.1 * invZ}
                      fill="#202226"
                      stroke={isSel ? '#D6B64C' : '#5FA8D3'}
                      strokeWidth={1.5 * invZ}
                      className="cursor-crosshair"
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onSelectNodes([idx]);
                        setNodeDrag({
                          shapeId: selectedShape.id,
                          mode: 'handle2',
                          nodeIndex: idx,
                          startX: pt.cx2!,
                          startY: pt.cy2!,
                          originPoints: points.map((p) => ({ ...p })),
                          selectedIndices: [idx],
                          closed,
                        });
                      }}
                    />
                  </>
                )}
              </g>
            );
          })}

        {/* Anchor Node Points */}
        {points.map((pt, idx) => {
          const isSel = selectedNodeIndices.includes(idx);
          const isMergeSnap = mergeTargetIdx === idx;
          const isSmooth = pt.cx1 !== undefined || pt.cx2 !== undefined;
          const r = (showHandles ? 5 : 3.2) * invZ;
          const onDown = (e: React.MouseEvent) => {
            if (!showHandles || e.button !== 0) return;
            e.stopPropagation();
            const svgPt = getSvgCoords(e);
            const isMulti = e.shiftKey || e.ctrlKey || e.metaKey;
            const nextSel = isMulti
              ? isSel
                ? selectedNodeIndices.filter((i) => i !== idx)
                : [...selectedNodeIndices, idx]
              : isSel
              ? selectedNodeIndices
              : [idx];
            onSelectNodes(nextSel);
            setNodeDrag({
              shapeId: selectedShape.id,
              mode: 'node',
              nodeIndex: idx,
              startX: snapVal(svgPt.x),
              startY: snapVal(svgPt.y),
              originPoints: points.map((p) => ({ ...p })),
              selectedIndices: nextSel.length ? nextSel : [idx],
              closed,
              latestPoints: points.map((p) => ({ ...p })),
            });
          };

          return (
            <g key={`n_${idx}`}>
              {isMergeSnap && (
                <>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={12 * invZ}
                    fill="#D6B64C"
                    fillOpacity={0.22}
                    stroke="#D6B64C"
                    strokeWidth={1.8 * invZ}
                    pointerEvents="none"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 16 * invZ}
                    textAnchor="middle"
                    fill="#D6B64C"
                    fontSize={9.5 * invZ}
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="600"
                    pointerEvents="none"
                  >
                    MERGE
                  </text>
                </>
              )}
              {isSmooth ? (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r}
                  fill={isSel || isMergeSnap ? '#D6B64C' : '#202226'}
                  stroke={isSel ? '#F4F5F6' : '#5FA8D3'}
                  strokeWidth={1.6 * invZ}
                  className={showHandles ? 'cursor-move' : 'pointer-events-none'}
                  onMouseDown={onDown}
                  onContextMenu={(e) => {
                    onSelectNodes([idx]);
                    openStageContextMenu(e, 'node', selectedShape, idx);
                  }}
                />
              ) : (
                <rect
                  x={pt.x - r}
                  y={pt.y - r}
                  width={r * 2}
                  height={r * 2}
                  fill={isSel || isMergeSnap ? '#D6B64C' : '#202226'}
                  stroke={isSel ? '#F4F5F6' : '#5FA8D3'}
                  strokeWidth={1.6 * invZ}
                  className={showHandles ? 'cursor-move' : 'pointer-events-none'}
                  onMouseDown={onDown}
                  onContextMenu={(e) => {
                    onSelectNodes([idx]);
                    openStageContextMenu(e, 'node', selectedShape, idx);
                  }}
                />
              )}
            </g>
          );
        })}
      </g>
    );
  };

  const renderPenPreview = () => {
    if (activeTool !== 'pen' || penPoints.length === 0) return null;
    const invZ = 1 / Math.max(0.5, zoom);
    const previewPts = penCursor ? [...penPoints, { x: penCursor.x, y: penCursor.y }] : penPoints;
    const nearFirst =
      penPoints.length >= 3 &&
      penCursor &&
      Math.hypot(penCursor.x - penPoints[0].x, penCursor.y - penPoints[0].y) <= 14 * invZ;

    return (
      <g className="editor-only-overlay" pointerEvents="none">
        <path
          d={buildPathFromPoints(penPoints, false)}
          fill="none"
          stroke={activeColor}
          strokeWidth={Math.max(1.5, activeStrokeWidth)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {penCursor && (
          <path
            d={buildPathFromPoints(previewPts.slice(-2), false)}
            fill="none"
            stroke={nearFirst ? '#D6B64C' : '#5FA8D3'}
            strokeWidth={1.2 * invZ}
            strokeDasharray={`${5 * invZ} ${4 * invZ}`}
          />
        )}
        {penPoints.map((pt, idx) => (
          <g key={`pen_${idx}`}>
            {pt.cx1 !== undefined && pt.cy1 !== undefined && (
              <>
                <line x1={pt.x} y1={pt.y} x2={pt.cx1} y2={pt.cy1} stroke="#D6B64C" strokeWidth={1 * invZ} />
                <circle cx={pt.cx1} cy={pt.cy1} r={3 * invZ} fill="#202226" stroke="#D6B64C" strokeWidth={1.2 * invZ} />
              </>
            )}
            {pt.cx2 !== undefined && pt.cy2 !== undefined && (
              <>
                <line x1={pt.x} y1={pt.y} x2={pt.cx2} y2={pt.cy2} stroke="#D6B64C" strokeWidth={1 * invZ} />
                <circle cx={pt.cx2} cy={pt.cy2} r={3 * invZ} fill="#202226" stroke="#D6B64C" strokeWidth={1.2 * invZ} />
              </>
            )}
            <rect
              x={pt.x - 4 * invZ}
              y={pt.y - 4 * invZ}
              width={8 * invZ}
              height={8 * invZ}
              fill={idx === 0 && nearFirst ? '#D6B64C' : '#202226'}
              stroke={idx === 0 ? '#D6B64C' : '#5FA8D3'}
              strokeWidth={1.6 * invZ}
            />
          </g>
        ))}
        {nearFirst && (
          <text
            x={penPoints[0].x}
            y={penPoints[0].y - 12 * invZ}
            textAnchor="middle"
            fill="#D6B64C"
            fontSize={9.5 * invZ}
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="600"
          >
            CLOSE SHAPE
          </text>
        )}
      </g>
    );
  };

  const renderIkHandles = () => {
    if (!isCharacterVisible || (workspace !== 'rig' && activeTool !== 'test_rig')) return null;
    const g = computeCharacterGeometry(evaluatedCharacter.proportions);
    const p = evaluatedCharacter.pose;
    const toRad = (d: number) => (d * Math.PI) / 180;

    const armTip = (side: 'l' | 'r') => {
      const sX = side === 'l' ? -g.shoulderOffsetX : g.shoulderOffsetX;
      const a1 = toRad(side === 'l' ? p.shoulderLRot : p.shoulderRRot);
      const a2 = a1 + toRad(side === 'l' ? p.elbowLRot : p.elbowRRot);
      const ex = sX - Math.sin(a1) * g.upperArmLen;
      const ey = -(g.torsoH - 12) + Math.cos(a1) * g.upperArmLen;
      return {
        x: ex - Math.sin(a2) * g.forearmLen,
        y: ey + Math.cos(a2) * g.forearmLen,
      };
    };

    const legTip = (side: 'l' | 'r') => {
      const hX = side === 'l' ? -g.hipJointOffsetX : g.hipJointOffsetX;
      const a1 = toRad(side === 'l' ? p.hipLRot : p.hipRRot);
      const a2 = a1 + toRad(side === 'l' ? p.kneeLRot : p.kneeRRot);
      const kx = hX - Math.sin(a1) * g.thighLen;
      const ky = Math.cos(a1) * g.thighLen;
      return {
        x: kx - Math.sin(a2) * g.shinLen,
        y: ky + Math.cos(a2) * g.shinLen,
      };
    };

    const handles: Array<{ id: 'arm_l' | 'arm_r' | 'leg_l' | 'leg_r'; pt: { x: number; y: number }; color: string; label: string }> = [
      { id: 'arm_l', pt: armTip('l'), color: '#5FA8D3', label: 'IK L Hand' },
      { id: 'arm_r', pt: armTip('r'), color: '#E07A5F', label: 'IK R Hand' },
      { id: 'leg_l', pt: legTip('l'), color: '#81B29A', label: 'IK L Foot' },
      { id: 'leg_r', pt: legTip('r'), color: '#C59FC9', label: 'IK R Foot' },
    ];

    return (
      <g className="editor-only-overlay" transform={`translate(${workspace === 'scene' ? p.rootX : 0}, ${48 + (workspace === 'scene' ? p.rootY : 0)})`}>
        {handles.filter((h) => evaluatedCharacter.ikEnabled?.[h.id] !== false).map((h) => (
          <g
            key={h.id}
            data-testid={`ik-target-${h.id}`}
            transform={`translate(${h.pt.x}, ${h.pt.y})`}
            className="cursor-grab active:cursor-grabbing"
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              if (evaluatedCharacter.ikEnabled?.[h.id] === false) return;
              setIkDrag(h.id);
              onSelectBone(
                h.id === 'arm_l' ? 'shoulderLRot' : h.id === 'arm_r' ? 'shoulderRRot' : h.id === 'leg_l' ? 'hipLRot' : 'hipRRot'
              );
            }}
          >
            <circle r="10" fill={h.color} opacity="0.26" />
            <circle r="6" fill="#202226" stroke={h.color} strokeWidth="2.2" />
            <circle r="2" fill="#F4F5F6" />
            <title>{h.label}</title>
          </g>
        ))}
      </g>
    );
  };

  const sceneFilter = `brightness(${project.scene.brightness}%) contrast(${project.scene.contrast}%) saturate(${project.scene.saturation}%)`;
  const showDrawStrip = DRAW_TOOLS.has(activeTool);
  const selectedShapePointsCount =
    selectedShape && selectedShape.type !== 'text' ? ensureShapePoints(selectedShape).points.length : 0;
  const ctxShape = contextMenu?.shapeId ? project.shapes.find((s) => s.id === contextMenu.shapeId) : undefined;

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full flex-col bg-[#1C1F23] overflow-hidden"
      onContextMenu={(e) => {
        if (!e.ctrlKey && !e.metaKey) {
          openStageContextMenu(e, 'stage');
        } else {
          e.preventDefault();
          if (!ctrlZoomDrag?.moved) {
            openStageContextMenu(e, selectedNodeIndices.length > 0 ? 'node' : selectedShape ? 'shape' : 'stage', selectedShape || undefined, selectedNodeIndices[0]);
          }
        }
      }}
    >
      {/* Compact Viewport Header Toolbar */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#3E434B] bg-[#282B30] px-2 text-[11px]">
        <div className="flex items-center gap-1">
          {VIEW_TABS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setTurnaroundSheetMode(false);
                onChangeView(v.id);
              }}
              className={`px-2 py-0.5 whitespace-nowrap shrink-0 transition-colors ${
                !turnaroundSheetMode && activeView === v.id
                  ? 'bg-[#383D44] text-[#D6B64C] border border-[#D6B64C]/50'
                  : 'text-[#B8BDC4] border border-transparent hover:bg-[#30343A] hover:text-[#F4F5F6]'
              }`}
            >
              {v.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTurnaroundSheetMode((s) => !s)}
            className={`ml-1 px-2 py-0.5 whitespace-nowrap shrink-0 border transition-colors ${
              turnaroundSheetMode
                ? 'bg-[#383D44] text-[#D6B64C] border-[#D6B64C]/60'
                : 'text-[#B8BDC4] border-[#3E434B] hover:bg-[#30343A]'
            }`}
          >
            5-View Sheet
          </button>
        </div>

        <div className="flex items-center gap-1 text-[#B8BDC4]">
          {onToggleAutoGround && (
            <button
              type="button"
              onClick={onToggleAutoGround}
              className={`flex items-center gap-1 px-1.5 py-0.5 border text-[10px] ${
                project.settings.autoGroundAssets !== false
                  ? 'border-[#D6B64C]/50 text-[#D6B64C] bg-[#30343A]'
                  : 'border-transparent hover:bg-[#30343A]'
              }`}
              title="Toggle viewport Ground Rule (No floating assets by default)"
            >
              <Anchor className="h-3 w-3" />
              <span className="hidden md:inline">Ground</span>
            </button>
          )}
          {onToggleInputPreview && (
            <button
              type="button"
              onClick={onToggleInputPreview}
              className={`flex items-center gap-1 px-1.5 py-0.5 border text-[10px] ${
                showInputPreview
                  ? 'border-[#D6B64C]/50 text-[#D6B64C] bg-[#30343A]'
                  : 'border-transparent hover:bg-[#30343A]'
              }`}
              title="Toggle Live Mouse & Keyboard Key Preview HUD"
            >
              <Keyboard className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleSetting('showGrid')}
            className={`flex items-center gap-1 px-1.5 py-0.5 border ${project.settings.showGrid ? 'border-[#D6B64C]/50 text-[#D6B64C] bg-[#30343A]' : 'border-transparent hover:bg-[#30343A]'}`}
            title="Toggle Grid"
          >
            <Grid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleSetting('showAxes')}
            className={`flex items-center gap-1 px-1.5 py-0.5 border ${project.settings.showAxes ? 'border-[#D6B64C]/50 text-[#D6B64C] bg-[#30343A]' : 'border-transparent hover:bg-[#30343A]'}`}
            title="Toggle Origin Axes"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleSetting('showBones')}
            className={`flex items-center gap-1 px-1.5 py-0.5 border ${project.settings.showBones ? 'border-[#D6B64C]/50 text-[#D6B64C] bg-[#30343A]' : 'border-transparent hover:bg-[#30343A]'}`}
            title="Toggle Skeleton Bones"
          >
            <Bone className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleSetting('showOnionSkin')}
            className={`flex items-center gap-1 px-1.5 py-0.5 border ${project.settings.showOnionSkin ? 'border-[#D6B64C]/50 text-[#D6B64C] bg-[#30343A]' : 'border-transparent hover:bg-[#30343A]'}`}
            title="Toggle Onion Skin"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <div className="mx-1 h-4 w-px bg-[#3E434B]" />
          <span className="font-mono text-[10px] tabular-nums w-10 text-center" title="Ctrl+Drag (Left/Mid/Right) or Wheel to zoom">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={resetView}
            className="p-0.5 hover:bg-[#30343A] hover:text-[#D6B64C]"
            title="Reset Viewport Zoom & Pan (R / Ctrl+Middle Click)"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-0.5 hover:bg-[#30343A] hover:text-[#F4F5F6]"
            title="Fit View"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Contextual Vector / Lazy Draw / Pen / Select Points Strip */}
      {showDrawStrip && (
        <div className="flex min-h-8 shrink-0 items-center justify-between gap-2 border-b border-[#3E434B] bg-[#22252A] px-2.5 py-1 text-[10.5px] text-[#B8BDC4] overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#D6B64C]">
              {activeTool === 'select' ? 'Select' : 'Vector'}
            </span>

            {activeTool === 'select' && (
              <>
                <div className="h-3.5 w-px bg-[#3E434B]" />
                <span className="font-mono text-[9.5px] text-[#9AA2AE]">
                  {activeSelIds.length} sel
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const allIds = project.shapes.filter((s) => s.visible && !s.locked).map((s) => s.id);
                    onSelectShapes?.(allIds);
                  }}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C]"
                  title="Select All (Ctrl+A)"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectShapes?.([]);
                    onSelectProp?.(null);
                  }}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C]"
                  title="Deselect All (Esc)"
                >
                  None
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const inv = project.shapes
                      .filter((s) => s.visible && !s.locked && !activeSelIds.includes(s.id))
                      .map((s) => s.id);
                    onSelectShapes?.(inv);
                  }}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C]"
                >
                  Invert
                </button>
                <button
                  type="button"
                  disabled={activeSelIds.length === 0}
                  onClick={() => onDuplicateSelected?.()}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C] disabled:opacity-35"
                  title="Duplicate Selected (Ctrl+D)"
                >
                  Dup
                </button>
                <button
                  type="button"
                  disabled={activeSelIds.length < 2}
                  onClick={() => onGroupSelected?.()}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C] disabled:opacity-35"
                >
                  Group
                </button>
                <button
                  type="button"
                  disabled={activeSelIds.length === 0}
                  onClick={() => onUngroupSelected?.()}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C] disabled:opacity-35"
                >
                  Ungroup
                </button>
                <div className="h-3.5 w-px bg-[#3E434B]" />
                {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={activeSelIds.length < 1}
                    onClick={() => onAlignSelected?.(m)}
                    className="border border-[#3E434B] bg-[#2B2F36] px-1 py-0.5 text-[9.5px] uppercase hover:text-[#D6B64C] disabled:opacity-35"
                    title={`Align ${m}`}
                  >
                    {m[0]}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={activeSelIds.length === 0}
                  onClick={() => onReorderSelected?.('front')}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C] disabled:opacity-35"
                  title="Bring Forward"
                >
                  Fwd
                </button>
                <button
                  type="button"
                  disabled={activeSelIds.length === 0}
                  onClick={() => onReorderSelected?.('back')}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C] disabled:opacity-35"
                  title="Send Backward"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={activeSelIds.length === 0}
                  onClick={() => onResetSelectedTransform?.()}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:text-[#D6B64C] disabled:opacity-35"
                  title="Reset Transform"
                >
                  Reset
                </button>
                <button
                  type="button"
                  disabled={activeSelIds.length === 0}
                  onClick={() => onDeleteSelectedShapes?.()}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#E07A5F] hover:bg-[#383D44] disabled:opacity-35"
                  title="Delete Selected (cascades keyframes)"
                >
                  Del
                </button>
              </>
            )}

            {(activeTool === 'pencil' || activeTool === 'brush') && (
              <>
                <div className="h-3.5 w-px bg-[#3E434B]" />
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lazyDraw.enabled}
                    onChange={(e) => onUpdateLazyDraw({ enabled: e.target.checked })}
                    className="accent-[#D6B64C]"
                  />
                  <span className={lazyDraw.enabled ? 'text-[#F4F5F6] font-medium' : 'text-[#8C939E]'}>Lazy Draw</span>
                </label>
                <label className={`flex items-center gap-1 ${lazyDraw.enabled ? 'opacity-100' : 'opacity-45'}`}>
                  <span>Radius</span>
                  <input
                    type="range"
                    min={4}
                    max={80}
                    value={lazyDraw.radius}
                    disabled={!lazyDraw.enabled}
                    onChange={(e) => onUpdateLazyDraw({ radius: Number(e.target.value) })}
                    className="w-16 accent-[#D6B64C]"
                  />
                  <span className="font-mono tabular-nums w-7">{lazyDraw.radius}px</span>
                </label>
                <label className="flex items-center gap-1">
                  <span>Smooth</span>
                  <input
                    type="range"
                    min={0}
                    max={0.95}
                    step={0.05}
                    value={lazyDraw.smoothing}
                    onChange={(e) => onUpdateLazyDraw({ smoothing: Number(e.target.value) })}
                    className="w-16 accent-[#D6B64C]"
                  />
                  <span className="font-mono tabular-nums w-7">{Math.round(lazyDraw.smoothing * 100)}%</span>
                </label>
                <label className={`flex items-center gap-1 cursor-pointer ${lazyDraw.enabled ? 'opacity-100' : 'opacity-45'}`}>
                  <input
                    type="checkbox"
                    checked={lazyDraw.catchUp}
                    disabled={!lazyDraw.enabled}
                    onChange={(e) => onUpdateLazyDraw({ catchUp: e.target.checked })}
                    className="accent-[#D6B64C]"
                  />
                  <span>Catch-up</span>
                </label>
              </>
            )}

            {activeTool === 'pen' && (
              <>
                <div className="h-3.5 w-px bg-[#3E434B]" />
                <span className="text-[#9AA2AE]">
                  {penPoints.length === 0
                    ? 'Click: corner · Drag: Bézier curve · 3+ pts can close'
                    : `${penPoints.length} pt(s)${penPoints.length >= 3 ? ' · Click start to close' : ''} · Enter to finish`}
                </span>
                {penPoints.length >= 3 && (
                  <button
                    type="button"
                    onClick={() => commitPenPath(true)}
                    className="border border-[#D6B64C]/70 bg-[#30343A] px-2 py-0.5 text-[10px] text-[#D6B64C] hover:bg-[#383D44]"
                  >
                    Close Shape
                  </button>
                )}
                {penPoints.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => commitPenPath(false)}
                    className="border border-[#3E434B] bg-[#30343A] px-2 py-0.5 text-[10px] text-[#F4F5F6] hover:bg-[#383D44]"
                  >
                    Finish Open
                  </button>
                )}
                {penPoints.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPenPoints([]);
                      setPenDraggingIdx(null);
                    }}
                    className="border border-[#3E434B] px-2 py-0.5 text-[10px] text-[#E07A5F] hover:bg-[#30343A]"
                  >
                    Cancel
                  </button>
                )}
              </>
            )}

            {activeTool === 'select_points' && (
              <>
                <div className="h-3.5 w-px bg-[#3E434B]" />
                {selectedShape && selectedShape.type !== 'text' ? (
                  <>
                    <span className="font-mono text-[10px] text-[#F4F5F6]">
                      {selectedShapePointsCount} pts{selectedNodeIndices.length > 0 ? ` (${selectedNodeIndices.length} sel)` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddNode()}
                      className="flex items-center gap-0.5 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#F4F5F6] hover:bg-[#383D44]"
                      title="Add point on segment (or Ctrl+Left Click / Double-Click any edge)"
                    >
                      <Plus className="h-3 w-3 text-[#D6B64C]" /> Point
                    </button>
                    <button
                      type="button"
                      disabled={selectedNodeIndices.length === 0}
                      onClick={() => handleDeleteNodes()}
                      className="flex items-center gap-0.5 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#E07A5F] hover:bg-[#383D44] disabled:opacity-35"
                      title="Delete selected point(s) (Delete / Backspace)"
                    >
                      <Trash2 className="h-3 w-3" /> Del
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevealHandles()}
                      className="flex items-center gap-0.5 border border-[#5FA8D3]/50 bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#5FA8D3] hover:bg-[#383D44]"
                      title="Reveal draggable Bézier control handles on the selected point"
                    >
                      <Focus className="h-3 w-3" /> Handles
                    </button>
                    <button
                      type="button"
                      disabled={selectedNodeIndices.length === 0}
                      onClick={() => handleToggleSmoothNode()}
                      className="flex items-center gap-0.5 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-35"
                      title="Toggle Smooth Bézier / Sharp Corner (Alt-drag handle to break symmetry)"
                    >
                      {selectedNodeIndices.length > 0 &&
                      ensureShapePoints(selectedShape).points[selectedNodeIndices[0]]?.cx1 !== undefined ? (
                        <CornerDownRight className="h-3 w-3 text-[#5FA8D3]" />
                      ) : (
                        <Spline className="h-3 w-3 text-[#5FA8D3]" />
                      )}
                      Smooth/Corner
                    </button>
                    <button
                      type="button"
                      disabled={!selectedShape.closed && selectedShapePointsCount < 3}
                      onClick={() => handleToggleClosedPath()}
                      className="flex items-center gap-0.5 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-35"
                      title={selectedShape.closed ? 'Open shape path' : 'Close shape (requires 3+ points)'}
                    >
                      {selectedShape.closed ? <Lock className="h-3 w-3 text-[#D6B64C]" /> : <Unlock className="h-3 w-3 text-[#9AA2AE]" />}
                      {selectedShape.closed ? 'Closed' : 'Close'}
                    </button>
                    <div className="h-3.5 w-px bg-[#3E434B]" />
                    <label className="flex items-center gap-1 cursor-pointer" title="Automatically merge 2 dragged points when they get close">
                      <input
                        type="checkbox"
                        checked={nodeEditor.autoMerge}
                        onChange={(e) => onUpdateNodeEditor({ autoMerge: e.target.checked })}
                        className="accent-[#D6B64C]"
                      />
                      <GitMerge className="h-3 w-3 text-[#D6B64C]" />
                      <span className={nodeEditor.autoMerge ? 'text-[#F4F5F6]' : 'text-[#8C939E]'}>Auto-Merge</span>
                    </label>
                    <input
                      type="range"
                      min={6}
                      max={36}
                      value={nodeEditor.mergeThreshold}
                      disabled={!nodeEditor.autoMerge}
                      onChange={(e) => onUpdateNodeEditor({ mergeThreshold: Number(e.target.value) })}
                      className="w-12 accent-[#D6B64C] disabled:opacity-40"
                      title="Merge distance threshold (px)"
                    />
                    <span className="font-mono text-[9.5px] tabular-nums w-6">{nodeEditor.mergeThreshold}px</span>
                  </>
                ) : (
                  <span className="text-[#9AA2AE]">Click any vector shape · Ctrl+Click edge to add pt · Del to delete · Right-click for menu</span>
                )}
              </>
            )}

            {(activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse' || activeTool === 'polygon') && (
              <>
                <div className="h-3.5 w-px bg-[#3E434B]" />
                <span className="text-[#9AA2AE]">Pure editable vector nodes · Middle drag: Pan · Ctrl+Drag: Zoom · Right-click: Menu</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Stage Area */}
      <div
        className="relative flex-1 overflow-hidden checker-bg flex items-center justify-center"
        onWheel={handleWheel}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={() => {
          handleStageMouseUp();
          setLazyCursor(null);
        }}
      >
        <div
          data-testid="viewport-canvas-root"
          data-workspace={workspace}
          data-active-vfx={project.scene.activeVfx}
          className="relative shadow-[0_0_0_1px_#3E434B]"
          style={{
            width: stageW,
            height: stageH,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            filter: workspace === 'scene' ? sceneFilter : undefined,
          }}
        >
          {/* Imported Video Media Layers (synced with timeline) */}
          {videoItems.map((vid) => (
            <video
              key={vid.id}
              ref={(el) => {
                videoRefs.current[vid.id] = el;
              }}
              src={vid.objectUrl}
              playsInline
              muted={Boolean(vid.muted)}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              style={{ opacity: vid.opacity }}
            />
          ))}

          <svg
            ref={svgRef}
            width={stageW}
            height={stageH}
            viewBox={`${-stageW / 2} ${-stageH / 2} ${stageW} ${stageH}`}
            className={`relative z-10 block ${
              isPanning
                ? 'cursor-grabbing'
                : ctrlZoomDrag
                ? 'cursor-ns-resize'
                : activeTool === 'pan'
                ? 'cursor-grab'
                : activeTool === 'pencil' ||
                  activeTool === 'brush' ||
                  activeTool === 'pen' ||
                  activeTool === 'line' ||
                  activeTool === 'rect' ||
                  activeTool === 'ellipse' ||
                  activeTool === 'polygon'
                ? 'cursor-crosshair'
                : 'cursor-default'
            }`}
          >
            {renderBackground()}

            {/* Cartesian Grid */}
            {project.settings.showGrid && (
              <g className="editor-only-overlay" opacity="0.28">
                {Array.from({ length: Math.ceil(stageW / project.settings.gridSize) + 1 }, (_, i) => {
                  const x = -stageW / 2 + i * project.settings.gridSize;
                  return <line key={`gx${i}`} x1={x} y1={-stageH / 2} x2={x} y2={stageH / 2} stroke="#8B949E" strokeWidth="0.7" />;
                })}
                {Array.from({ length: Math.ceil(stageH / project.settings.gridSize) + 1 }, (_, i) => {
                  const y = -stageH / 2 + i * project.settings.gridSize;
                  return <line key={`gy${i}`} x1={-stageW / 2} y1={y} x2={stageW / 2} y2={y} stroke="#8B949E" strokeWidth="0.7" />;
                })}
              </g>
            )}

            {/* Ground Line Indicator (No-Floating Viewport Baseline) */}
            {project.settings.autoGroundAssets !== false && (
              <g className="editor-only-overlay" pointerEvents="none" opacity="0.65">
                <line x1={-stageW / 2} y1={groundY} x2={stageW / 2} y2={groundY} stroke="#D6B64C" strokeWidth="1" strokeDasharray="6 4" />
                <text x={-stageW / 2 + 8} y={groundY - 4} fill="#D6B64C" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                  GROUND Y={groundY}
                </text>
              </g>
            )}

            {/* Origin Axes */}
            {project.settings.showAxes && (
              <g className="editor-only-overlay" opacity="0.5">
                <line x1={-stageW / 2} y1="185" x2={stageW / 2} y2="185" stroke="#D6B64C" strokeWidth="0.8" strokeDasharray="4 4" />
                <line x1="0" y1={-stageH / 2} x2="0" y2={stageH / 2} stroke="#5FA8D3" strokeWidth="0.8" strokeDasharray="4 4" />
              </g>
            )}

            {/* Camera Transform Group */}
            <g
              transform={
                workspace === 'scene' && activeCam
                  ? `translate(${-activeCam.x}, ${-activeCam.y}) scale(${activeCam.zoom}) rotate(${activeCam.rotation})`
                  : undefined
              }
            >
              {/* Scene Background Props (live behavior evaluated) */}
              {(workspace === 'scene' || workspace === 'animate') &&
                project.scene.props
                  .filter((pr) => pr.layer === 'bg' || pr.layer === 'mid')
                  .sort((a, b) => (a.layer === 'bg' ? 0 : 1) - (b.layer === 'bg' ? 0 : 1))
                  .map((pr, idx) => {
                    const ev = evaluateBehaviorTransform(pr.behavior, liveTimeSec, project.scene.vfxWind, idx + 1);
                    const kf = evaluateObjectTransformAtFrame(project.tracks, pr.id, pr.x, pr.y, pr.rotation, currentFrame);
                    const linkRefs = sceneLinkRefs;
                    const lk = pr.parentId || pr.followGoalId ? resolveParentFollowOffset(pr.id, linkRefs, project.tracks, currentFrame) : { dx: 0, dy: 0, dRot: 0 };
                    const isPrSel = selectedPropId === pr.id;
                    const propWidth = pr.width || 200;
                    const propHeight = pr.height || 180;
                    const propRotation = kf.rotation + ev.dRot + lk.dRot;
                    const propScaleX = pr.scale * ev.dScaleX;
                    const propScaleY = pr.scale * ev.dScaleY;
                    const isGroundLocked = (pr.grounded === true || pr.behavior?.grounded === true) &&
                      !pr.unglued && !pr.behavior?.unglued && !pr.parentId && !pr.followGoalId;
                    const propX = kf.x + ev.dx + lk.dx;
                    const propY = isGroundLocked
                      ? getGroundedPropCenterY(project.settings.groundY ?? 190, propWidth, propHeight, propScaleX, propScaleY, propRotation)
                      : kf.y + ev.dy + lk.dy;
                    return (
                      <g
                        key={pr.id}
                        data-scene-prop-id={pr.id}
                        data-grounded={isGroundLocked ? 'true' : 'false'}
                        transform={`translate(${propX}, ${propY}) rotate(${propRotation}) scale(${propScaleX}, ${propScaleY})`}
                        opacity={pr.opacity}
                        style={ev.filterCss ? { filter: ev.filterCss } : undefined}
                        className="cursor-pointer"
                        onMouseDown={(e) => {
                          if (activeTool === 'select' || activeTool === 'move') {
                            e.stopPropagation();
                            onSelectProp?.(pr.id);
                          }
                        }}
                      >
                        {pr.svgContent ? (
                          <g dangerouslySetInnerHTML={{ __html: sanitizeSvg(pr.svgContent).safeSvg }} transform={`translate(${-propWidth / 2}, ${-propHeight / 2})`} />
                        ) : pr.imageDataUrl ? (
                          <image href={pr.imageDataUrl} x={-propWidth / 2} y={-propHeight / 2} width={propWidth} height={propHeight} preserveAspectRatio="xMidYMid meet" />
                        ) : null}
                        {isPrSel && <rect x={-propWidth / 2 - 8} y={-propHeight / 2 - 2} width={propWidth + 16} height={propHeight + 4} fill="none" stroke="#D6B64C" strokeWidth="1.5" strokeDasharray="4 3" />}
                      </g>
                    );
                  })}

              {/* Turnaround 5-View Sheet Mode (Front, 3/4, Side, Back, Top) */}
              {turnaroundSheetMode ? (
                <g>
                  <line x1="-460" y1="175" x2="460" y2="175" stroke="#D6B64C" strokeWidth="1.2" opacity="0.7" />
                  <line x1="-460" y1="-155" x2="460" y2="-155" stroke="#8B949E" strokeWidth="0.8" strokeDasharray="5 5" opacity="0.6" />
                  <line x1="-460" y1="48" x2="460" y2="48" stroke="#8B949E" strokeWidth="0.8" strokeDasharray="5 5" opacity="0.5" />
                  {isCharacterVisible ? (
                    (['front', 'three_quarter', 'side', 'back', 'top'] as TurnaroundView[]).map((vw, idx) => {
                      const cx = -360 + idx * 180;
                      const label = vw === 'three_quarter' ? '3/4 Front' : vw.charAt(0).toUpperCase() + vw.slice(1);
                      return (
                        <g key={vw} transform={`translate(${cx}, 48) scale(0.88)`}>
                          <CharacterSvg
                            character={liveCharacter}
                            view={vw}
                            showBones={project.settings.showBones}
                            showAnchors={project.settings.showAnchors}
                            showWeightHeatmap={project.settings.showWeightHeatmap}
                          />
                          <text x="0" y="168" textAnchor="middle" fill="#D6B64C" fontSize="13" fontWeight="600" fontFamily="DM Sans, sans-serif">
                            {label}
                          </text>
                          <text x="0" y="185" textAnchor="middle" fill="#9AA2AE" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                            {vw === 'front' ? 'PRIMARY RIG' : vw === 'top' ? 'OVERHEAD VIEW' : 'DERIVED VECTOR'}
                          </text>
                        </g>
                      );
                    })
                  ) : (
                    <text x="0" y="48" textAnchor="middle" fill="#8C939E" fontSize="13" fontFamily="DM Sans, sans-serif">
                      No visible character on stage
                    </text>
                  )}
                </g>
              ) : (
                <>
                  {/* Onion Skin Ghosts */}
                  {isCharacterVisible && project.settings.showOnionSkin && prevGhostCharacter && (
                    <g transform="translate(0, 48)">
                      <CharacterSvg character={prevGhostCharacter} view={activeView} opacity={0.28} tintColor="#5FA8D3" />
                    </g>
                  )}
                  {isCharacterVisible && project.settings.showOnionSkin && nextGhostCharacter && (
                    <g transform="translate(0, 48)">
                      <CharacterSvg character={nextGhostCharacter} view={activeView} opacity={0.24} tintColor="#66BB6A" />
                    </g>
                  )}

                  {/* Reference Image Layers */}
                  {project.layers
                    .filter((l) => l.kind === 'reference' && l.visible && l.imageDataUrl)
                    .map((l) => (
                      <image
                        key={l.id}
                        href={l.imageDataUrl}
                        x={-280}
                        y={-220}
                        width={560}
                        height={440}
                        opacity={l.opacity}
                        preserveAspectRatio="xMidYMid meet"
                      />
                    ))}

                  {/* Extra Scene Characters */}
                  {workspace === 'scene' &&
                    (evaluatedExtraCharacters ?? project.scene.extraCharacters ?? []).map((ec, i) => (
                      <g
                        key={ec.id}
                        data-testid={`scene-viewport-character-${ec.id}`}
                        data-character-id={ec.id}
                        onClickCapture={() => onSelectSceneCharacter?.(ec.id)}
                        style={{ cursor: onSelectSceneCharacter ? 'pointer' : 'default' }}
                        transform={`translate(${ec.pose.rootX || 0}, ${48 + (ec.pose.rootY || 0)})`}
                      >
                        <CharacterSvg character={ec} view={activeView} />
                      </g>
                    ))}

                  {/* Active Editable Master Character (with live breathe, auto-blink, and Smart Bone drivers) */}
                  {isCharacterVisible && (
                    <g
                      data-testid={workspace === 'scene' ? `scene-viewport-character-${evaluatedCharacter.id}` : undefined}
                      data-character-id={workspace === 'scene' ? evaluatedCharacter.id : undefined}
                      transform={`translate(${workspace === 'scene' ? evaluatedCharacter.pose.rootX : -evaluatedCharacter.pose.rootX}, ${charGroundedY + (workspace === 'scene' ? evaluatedCharacter.pose.rootY : -evaluatedCharacter.pose.rootY)})`}
                    >
                      <g transform={`translate(0, ${breathY})`}>
                      <CharacterSvg
                        character={liveCharacter}
                        view={activeView}
                        showBones={project.settings.showBones || workspace === 'rig'}
                        showAnchors={project.settings.showAnchors}
                        showWeightHeatmap={project.settings.showWeightHeatmap || activeTool === 'weight_paint'}
                        selectedBoneKey={selectedBoneKey}
                        selectedPartId={selectedPartId}
                        onSelectBone={onSelectBone}
                        onSelectPart={onSelectPart}
                      />
                      </g>
                    </g>
                  )}

                  {/* Midground & Foreground Props (live behavior evaluated) */}
                  {(workspace === 'scene' || workspace === 'animate') &&
                    project.scene.props
                      .filter((pr) => pr.layer === 'fg')
                      .map((pr, idx) => {
                        const ev = evaluateBehaviorTransform(pr.behavior, liveTimeSec, project.scene.vfxWind, idx + 10);
                        const kf = evaluateObjectTransformAtFrame(project.tracks, pr.id, pr.x, pr.y, pr.rotation, currentFrame);
                        const linkRefs = sceneLinkRefs;
                    const lk = pr.parentId || pr.followGoalId ? resolveParentFollowOffset(pr.id, linkRefs, project.tracks, currentFrame) : { dx: 0, dy: 0, dRot: 0 };
                        const isPrSel = selectedPropId === pr.id;
                        const propWidth = pr.width || 200;
                        const propHeight = pr.height || 180;
                        const propRotation = kf.rotation + ev.dRot + lk.dRot;
                        const propScaleX = pr.scale * ev.dScaleX;
                        const propScaleY = pr.scale * ev.dScaleY;
                        const isGroundLocked = (pr.grounded === true || pr.behavior?.grounded === true) &&
                          !pr.unglued && !pr.behavior?.unglued && !pr.parentId && !pr.followGoalId;
                        const propX = kf.x + ev.dx + lk.dx;
                        const propY = isGroundLocked
                          ? getGroundedPropCenterY(project.settings.groundY ?? 190, propWidth, propHeight, propScaleX, propScaleY, propRotation)
                          : kf.y + ev.dy + lk.dy;
                        return (
                          <g
                            key={pr.id}
                            data-scene-prop-id={pr.id}
                            data-grounded={isGroundLocked ? 'true' : 'false'}
                            transform={`translate(${propX}, ${propY}) rotate(${propRotation}) scale(${propScaleX}, ${propScaleY})`}
                            opacity={pr.opacity}
                            style={ev.filterCss ? { filter: ev.filterCss } : undefined}
                            className="cursor-pointer"
                            onMouseDown={(e) => {
                              if (activeTool === 'select' || activeTool === 'move') {
                                e.stopPropagation();
                                onSelectProp?.(pr.id);
                              }
                            }}
                          >
                            {pr.svgContent ? (
                              <g dangerouslySetInnerHTML={{ __html: sanitizeSvg(pr.svgContent).safeSvg }} transform={`translate(${-propWidth / 2}, ${-propHeight / 2})`} />
                            ) : pr.imageDataUrl ? (
                              <image href={pr.imageDataUrl} x={-propWidth / 2} y={-propHeight / 2} width={propWidth} height={propHeight} preserveAspectRatio="xMidYMid meet" />
                            ) : null}
                            {isPrSel && <rect x={-propWidth / 2 - 8} y={-propHeight / 2 - 2} width={propWidth + 16} height={propHeight + 4} fill="none" stroke="#D6B64C" strokeWidth="1.5" strokeDasharray="4 3" />}
                          </g>
                        );
                      })}

                  {/* Interactive IK Handles in Rig Mode */}
                  {renderIkHandles()}
                </>
              )}

              {/* User Vector Drawing Layer (100% pure vector nodes) */}
              {project.shapes.map((s) => renderShape(s))}
              {draftShape && renderShape(draftShape, true)}

              {/* Active Pen Path Preview */}
              {renderPenPreview()}

              {/* Editable Node & Bézier Handle Overlay */}
              {renderNodeOverlay()}

              {/* Lazy Draw Stabilizer Radius & Tether Overlay */}
              {(activeTool === 'pencil' || activeTool === 'brush') && lazyDraw.enabled && lazyCursor && (
                <g className="editor-only-overlay" pointerEvents="none">
                  <circle
                    cx={lazyCursor.brushX}
                    cy={lazyCursor.brushY}
                    r={lazyDraw.radius}
                    fill="none"
                    stroke="#D6B64C"
                    strokeWidth={1 / Math.max(0.5, zoom)}
                    strokeDasharray="4 3"
                    opacity={0.7}
                  />
                  <line
                    x1={lazyCursor.brushX}
                    y1={lazyCursor.brushY}
                    x2={lazyCursor.pointerX}
                    y2={lazyCursor.pointerY}
                    stroke="#D6B64C"
                    strokeWidth={1.3 / Math.max(0.5, zoom)}
                  />
                  <circle cx={lazyCursor.brushX} cy={lazyCursor.brushY} r={2.5 / Math.max(0.5, zoom)} fill="#D6B64C" />
                  <circle cx={lazyCursor.pointerX} cy={lazyCursor.pointerY} r={2 / Math.max(0.5, zoom)} fill="#F4F5F6" />
                </g>
              )}
            </g>

            {/* Camera Safe-Area Frame */}
            {project.settings.showSafeArea && (
              <g className="editor-only-overlay" pointerEvents="none">
                <rect x={-stageW / 2 + 24} y={-stageH / 2 + 24} width={stageW - 48} height={stageH - 48} fill="none" stroke="#D6B64C" strokeWidth="1" strokeDasharray="8 6" opacity="0.45" />
                <text x={-stageW / 2 + 30} y={-stageH / 2 + 18} fill="#9AA2AE" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                  {project.settings.width}x{project.settings.height} · {project.settings.fps} FPS · {activeCam?.name || 'Main Cam'}
                </text>
              </g>
            )}
          </svg>

          {/* Live Particle & VFX Overlay */}
          {(workspace === 'scene' || project.scene.activeVfx !== 'none') && (
            <ParticleCanvas
              effect={project.scene.activeVfx}
              intensity={project.scene.vfxIntensity}
              wind={project.scene.vfxWind}
              color={project.scene.vfxColor}
              playing={isPlaying || workspace === 'scene'}
            />
          )}
        </div>

        {/* Custom Flat Charcoal Context Menu (Right-Click / Ctrl+Right-Click) */}
        {contextMenu && (
          <div
            className="absolute z-50 w-48 border border-[#3E434B] bg-[#282B30] py-1 text-[11px] text-[#F4F5F6] shadow-2xl"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            {contextMenu.target === 'node' && ctxShape && contextMenu.nodeIndex !== undefined && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    handleRevealHandles(contextMenu.nodeIndex, ctxShape);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]"
                >
                  <span>Reveal Handles</span>
                  <span className="font-mono text-[9.5px] text-[#5FA8D3]">Bézier</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleToggleSmoothNode(contextMenu.nodeIndex, ctxShape);
                    setContextMenu(null);
                  }}
                  className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]"
                >
                  Toggle Smooth / Corner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleAddNode(contextMenu.nodeIndex, ctxShape);
                    setContextMenu(null);
                  }}
                  className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]"
                >
                  Add Point After
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDeleteNodes(contextMenu.nodeIndex, ctxShape);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[#E07A5F] hover:bg-[#383D44]"
                >
                  <span>Delete Point</span>
                  <span className="font-mono text-[9.5px] text-[#8C939E]">Del</span>
                </button>
                <div className="my-1 border-t border-[#3E434B]" />
              </>
            )}

            {ctxShape && ctxShape.type !== 'text' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    handleAddNode(contextMenu.segIdx, ctxShape);
                    onChangeTool?.('select_points');
                    setContextMenu(null);
                  }}
                  className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]"
                >
                  Add Point Here
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleToggleClosedPath(ctxShape);
                    setContextMenu(null);
                  }}
                  className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]"
                >
                  {ctxShape.closed ? 'Open Path' : 'Close Shape (3+ pts)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleMergeNearbyOnShape(ctxShape);
                    setContextMenu(null);
                  }}
                  className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]"
                >
                  Merge Close Points
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectShape(ctxShape.id);
                    onChangeTool?.('select_points');
                    setContextMenu(null);
                  }}
                  className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]"
                >
                  Edit Points (A)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteShape(ctxShape.id);
                    onSelectShape(null);
                    onSelectNodes([]);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[#E07A5F] hover:bg-[#383D44]"
                >
                  <span>Delete Shape</span>
                  <span className="font-mono text-[9.5px] text-[#8C939E]">Del</span>
                </button>
                <div className="my-1 border-t border-[#3E434B]" />
              </>
            )}

            <button
              type="button"
              onClick={() => {
                onChangeTool?.('pen');
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]"
            >
              <span>Pen Tool</span>
              <span className="font-mono text-[9.5px] text-[#8C939E]">P</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeTool?.('select_points');
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]"
            >
              <span>Select Points</span>
              <span className="font-mono text-[9.5px] text-[#8C939E]">A</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleSetting('showGrid');
                setContextMenu(null);
              }}
              className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]"
            >
              Toggle Grid
            </button>
            <button
              type="button"
              onClick={() => {
                resetView();
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]"
            >
              <span>Reset View (100%)</span>
              <span className="font-mono text-[9.5px] text-[#8C939E]">Ctrl+Mid</span>
            </button>
          </div>
        )}

        {/* Contextual Hint Chip (minimal, bottom-left) */}
        {isCharacterVisible && (workspace === 'rig' || activeTool === 'test_rig') && (
          <div className="pointer-events-none absolute bottom-2 left-2 border border-[#3E434B] bg-[#202226]/90 px-2 py-1 text-[10.5px] text-[#B8BDC4]">
            Drag colored hand/foot IK handles to bend limbs in real time
          </div>
        )}
      </div>
    </div>
  );
};
