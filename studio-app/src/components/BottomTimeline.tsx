import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimationTrack,
  EasingType,
  Keyframe,
  KeyframeHandle,
  StudioProject,
  ToolId,
  VisemeId,
} from '../types/studio';
import { MOTION_PRESETS } from '../data/presets';
import { clamp, getSegmentBezierControlPoints } from '../services/rigMath';
import {
  SkipBack,
  ChevronLeft,
  Play,
  Pause,
  ChevronRight,
  SkipForward,
  Repeat,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Diamond,
  RotateCcw,
  Copy,
  ClipboardPaste,
  Files,
  MousePointer2,
  Spline,
  Link2,
  Unlink2,
} from 'lucide-react';

const VISEME_OPTIONS: VisemeId[] = ['Rest', 'AI', 'E', 'O', 'U', 'FV', 'L', 'MBP', 'WQ'];

export interface KeyframeRef {
  trackId: string;
  kfId: string;
}

export interface KeyframeClipboardItem {
  trackId: string;
  frameOffset: number;
  value: number | string;
  easing: EasingType;
  handleIn?: KeyframeHandle;
  handleOut?: KeyframeHandle;
  handlesBroken?: boolean;
}

interface BottomTimelineProps {
  project: StudioProject;
  activeTool?: ToolId;
  onSelectTool?: (tool: ToolId) => void;
  currentFrame: number;
  isPlaying: boolean;
  loopPlayback: boolean;
  selectedTrackId: string | null;
  selectedKeyframeId: string | null;
  selectedKeyframes?: KeyframeRef[];
  onChangeFrame: (frame: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onUpdateSettings: (patch: Partial<StudioProject['settings']>) => void;
  onSelectTrack: (trackId: string) => void;
  onSelectKeyframe: (trackId: string, kfId: string) => void;
  onSelectKeyframes?: (items: KeyframeRef[]) => void;
  onAddKeyframeAtCurrent: (trackId?: string) => void;
  onAddKeyframeAtFrame?: (trackId: string, frame: number, value: number | string, easing?: EasingType) => void;
  onUpdateKeyframe?: (trackId: string, kfId: string, patch: Partial<Keyframe>) => void;
  onMoveKeyframes?: (items: KeyframeRef[], deltaFrames: number) => void;
  onDeleteKeyframes?: (items: KeyframeRef[]) => void;
  onDuplicateKeyframe?: (trackId: string, kfId: string) => void;
  onDuplicateKeyframes?: (items: KeyframeRef[]) => void;
  onSetKeyframesEasing?: (items: KeyframeRef[], easing: EasingType) => void;
  onPasteKeyframes?: (clips: KeyframeClipboardItem[], anchorFrame: number, fallbackTrackId?: string) => void;
  onDeleteSelectedKeyframe: () => void;
  onUpdateKeyframeEasing: (easing: EasingType) => void;
  onToggleTrackVis: (trackId: string) => void;
  onToggleTrackLock: (trackId: string) => void;
  onRenameTrack?: (trackId: string, newName: string) => void;
  onApplyMotionPreset: (presetId: string) => void;
  onAddTrack: (targetKey: string, name: string, targetType: AnimationTrack['targetType']) => void;
  onDeleteTrack: (trackId: string) => void;
}

const kfKey = (trackId: string, kfId: string) => `${trackId}::${kfId}`;

export const BottomTimeline: React.FC<BottomTimelineProps> = ({
  project,
  activeTool = 'select',
  onSelectTool,
  currentFrame,
  isPlaying,
  loopPlayback,
  selectedTrackId,
  selectedKeyframeId,
  selectedKeyframes = [],
  onChangeFrame,
  onTogglePlay,
  onToggleLoop,
  onUpdateSettings,
  onSelectTrack,
  onSelectKeyframe,
  onSelectKeyframes,
  onAddKeyframeAtCurrent,
  onAddKeyframeAtFrame,
  onUpdateKeyframe,
  onMoveKeyframes,
  onDeleteKeyframes,
  onDuplicateKeyframe,
  onDuplicateKeyframes,
  onSetKeyframesEasing,
  onPasteKeyframes,
  onDeleteSelectedKeyframe,
  onUpdateKeyframeEasing,
  onToggleTrackVis,
  onToggleTrackLock,
  onRenameTrack,
  onApplyMotionPreset,
  onAddTrack,
  onDeleteTrack,
}) => {
  const [subTab, setSubTab] = useState<'timeline' | 'graph'>('timeline');
  const [cellW, setCellW] = useState(18);
  const [clipboardKfs, setClipboardKfs] = useState<KeyframeClipboardItem[]>([]);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingTrackName, setEditingTrackName] = useState('');
  const [revealedBezierIds, setRevealedBezierIds] = useState<Set<string>>(() => new Set());
  const [curveSize, setCurveSize] = useState({ width: 640, height: 140 });

  // Refs for accurate marquee & drag math
  const gridBodyRef = useRef<HTMLDivElement | null>(null);
  const curveContainerRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);

  // Timeline drag-to-retime (single or multi-selected keyframes)
  const [dragKf, setDragKf] = useState<{
    items: KeyframeRef[];
    startX: number;
    deltaFrames: number;
    anchorOrigFrame: number;
  } | null>(null);

  // Timeline marquee drag-select box
  const [timelineMarquee, setTimelineMarquee] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    additive: boolean;
    baseSelected: KeyframeRef[];
  } | null>(null);

  // Curve Editor dot drag (horizontal = frame, vertical = value)
  const [dragCurveKf, setDragCurveKf] = useState<{
    trackId: string;
    kfId: string;
    origFrame: number;
    origVal: number;
    previewFrame: number;
    previewVal: number;
    rect: DOMRect;
  } | null>(null);

  // Curve Editor Bezier tangent handle drag
  const [dragHandle, setDragHandle] = useState<{
    trackId: string;
    kfId: string;
    side: 'in' | 'out';
    span: number;
    kfFrame: number;
    kfVal: number;
    prevSpan: number;
    nextSpan: number;
    previewDt: number;
    previewDv: number;
    rect: DOMRect;
    broken: boolean;
  } | null>(null);

  // Curve Editor marquee drag-select box
  const [curveMarquee, setCurveMarquee] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    additive: boolean;
    baseSelected: KeyframeRef[];
  } | null>(null);

  const { startFrame, endFrame, fps } = project.settings;
  const totalFrames = Math.max(1, endFrame - startFrame + 1);

  // Canonical effective selection list
  const effectiveSelected: KeyframeRef[] = useMemo(() => {
    if (selectedKeyframes.length > 0) return selectedKeyframes;
    if (selectedTrackId && selectedKeyframeId) return [{ trackId: selectedTrackId, kfId: selectedKeyframeId }];
    return [];
  }, [selectedKeyframes, selectedTrackId, selectedKeyframeId]);

  const selectedSet = useMemo(() => {
    const s = new Set<string>();
    for (const item of effectiveSelected) s.add(kfKey(item.trackId, item.kfId));
    return s;
  }, [effectiveSelected]);

  const activeTrack = project.tracks.find((t) => t.id === selectedTrackId) || project.tracks[0];
  const activeKf = activeTrack?.keyframes.find((k) => k.id === selectedKeyframeId);

  const isSelected = useCallback((trackId: string, kfId: string) => selectedSet.has(kfKey(trackId, kfId)), [selectedSet]);

  const setSelection = useCallback(
    (items: KeyframeRef[]) => {
      if (onSelectKeyframes) {
        onSelectKeyframes(items);
      } else if (items.length > 0) {
        const last = items[items.length - 1];
        onSelectKeyframe(last.trackId, last.kfId);
      }
    },
    [onSelectKeyframes, onSelectKeyframe]
  );

  // Observe curve container dimensions for crisp 1:1 SVG coordinates
  useEffect(() => {
    if (subTab !== 'graph') return;
    const el = curveContainerRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) {
        setCurveSize({ width: Math.round(r.width), height: Math.round(r.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [subTab]);

  // Vertical scaling for Curve Editor
  const numericValues = (activeTrack?.keyframes || [])
    .map((k) => (typeof k.value === 'number' ? k.value : NaN))
    .filter((n) => Number.isFinite(n));
  const maxAbsVal = Math.max(
    activeTrack?.targetType === 'morph' ? 1 : 90,
    ...numericValues.map((v) => Math.abs(v) * 1.25)
  );

  const padX = 24;
  const padY = 16;
  const plotW = Math.max(40, curveSize.width - padX * 2);
  const plotH = Math.max(40, curveSize.height - padY * 2);
  const frameSpanTotal = Math.max(1, endFrame - startFrame);

  const frameToSvgX = useCallback(
    (f: number) => padX + ((f - startFrame) / frameSpanTotal) * plotW,
    [startFrame, frameSpanTotal, plotW]
  );
  const valToSvgY = useCallback(
    (v: number) => padY + plotH * 0.5 - (v / Math.max(0.01, maxAbsVal)) * (plotH * 0.44),
    [plotH, maxAbsVal]
  );
  const svgXToFrame = useCallback(
    (x: number) => startFrame + ((x - padX) / Math.max(1, plotW)) * frameSpanTotal,
    [startFrame, plotW, frameSpanTotal]
  );
  const svgYToVal = useCallback(
    (y: number) => ((padY + plotH * 0.5 - y) / Math.max(1, plotH * 0.44)) * maxAbsVal,
    [plotH, maxAbsVal]
  );

  // Computes initial smooth Bezier handles matching current easing curve for a keyframe
  const computeInitialHandles = useCallback((track: AnimationTrack, kf: Keyframe): { handleIn: KeyframeHandle; handleOut: KeyframeHandle } => {
    const sorted = [...track.keyframes].sort((a, b) => a.frame - b.frame);
    const idx = sorted.findIndex((k) => k.id === kf.id);
    const val = typeof kf.value === 'number' ? kf.value : 0;
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;

    let handleOut: KeyframeHandle = kf.handleOut ? { ...kf.handleOut } : { dt: 0.33, dv: 0 };
    if (!kf.handleOut && next && typeof next.value === 'number') {
      const cp = getSegmentBezierControlPoints(kf, next);
      handleOut = { dt: Number(clamp(cp.t1, 0.05, 0.95).toFixed(3)), dv: Number((cp.v1 - val).toFixed(2)) };
    }

    let handleIn: KeyframeHandle = kf.handleIn ? { ...kf.handleIn } : { dt: -0.33, dv: 0 };
    if (!kf.handleIn && prev && typeof prev.value === 'number') {
      const cp = getSegmentBezierControlPoints(prev, kf);
      handleIn = { dt: Number(clamp(cp.t2 - 1, -0.95, -0.05).toFixed(3)), dv: Number((cp.v2 - val).toFixed(2)) };
    }
    return { handleIn, handleOut };
  }, []);

  // Reveal Bezier handles on a keyframe (double-click in timeline OR curve view)
  const revealBezierHandles = useCallback(
    (track: AnimationTrack, kf: Keyframe, toggleIfAlreadyInCurve = false) => {
      onSelectTrack(track.id);
      setSelection([{ trackId: track.id, kfId: kf.id }]);
      onChangeFrame(kf.frame);
      if (track.targetType === 'viseme' || typeof kf.value !== 'number') return;

      const idKey = kfKey(track.id, kf.id);
      const alreadyShown = revealedBezierIds.has(idKey);

      setSubTab('graph');
      setRevealedBezierIds((prev) => {
        const next = new Set(prev);
        if (toggleIfAlreadyInCurve && alreadyShown) {
          next.delete(idKey);
        } else {
          next.add(idKey);
        }
        return next;
      });

      if (!track.locked && onUpdateKeyframe && (!kf.handleIn || !kf.handleOut || kf.easing !== 'bezier')) {
        const { handleIn, handleOut } = computeInitialHandles(track, kf);
        onUpdateKeyframe(track.id, kf.id, {
          easing: 'bezier',
          handleIn: kf.handleIn || handleIn,
          handleOut: kf.handleOut || handleOut,
        });
      }
    },
    [onSelectTrack, setSelection, onChangeFrame, revealedBezierIds, onUpdateKeyframe, computeInitialHandles]
  );

  // Timeline horizontal drag-to-retime (supports multi-selection)
  useEffect(() => {
    if (!dragKf) return;
    const onMove = (e: MouseEvent) => {
      const df = Math.round((e.clientX - dragKf.startX) / cellW);
      if (df !== 0) didDragRef.current = true;
      setDragKf((prev) => (prev ? { ...prev, deltaFrames: df } : null));
    };
    const onUp = () => {
      if (dragKf.deltaFrames !== 0) {
        if (onMoveKeyframes) {
          onMoveKeyframes(dragKf.items, dragKf.deltaFrames);
        } else if (dragKf.items.length === 1 && onUpdateKeyframe) {
          const nf = clamp(dragKf.anchorOrigFrame + dragKf.deltaFrames, startFrame, endFrame);
          onUpdateKeyframe(dragKf.items[0].trackId, dragKf.items[0].kfId, { frame: nf });
        }
        onChangeFrame(clamp(dragKf.anchorOrigFrame + dragKf.deltaFrames, startFrame, endFrame));
      }
      setDragKf(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragKf, cellW, startFrame, endFrame, onMoveKeyframes, onUpdateKeyframe, onChangeFrame]);

  // Timeline marquee drag-select listener
  useEffect(() => {
    if (!timelineMarquee) return;
    const onMove = (e: MouseEvent) => {
      const el = gridBodyRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setTimelineMarquee((prev) =>
        prev
          ? {
              ...prev,
              curX: e.clientX - r.left,
              curY: e.clientY - r.top,
            }
          : null
      );
    };
    const onUp = () => {
      const minX = Math.min(timelineMarquee.startX, timelineMarquee.curX);
      const maxX = Math.max(timelineMarquee.startX, timelineMarquee.curX);
      const minY = Math.min(timelineMarquee.startY, timelineMarquee.curY);
      const maxY = Math.max(timelineMarquee.startY, timelineMarquee.curY);
      const dragged = maxX - minX > 4 || maxY - minY > 4;
      if (dragged) {
        const hits: KeyframeRef[] = timelineMarquee.additive ? [...timelineMarquee.baseSelected] : [];
        project.tracks.forEach((track, rowIdx) => {
          const rowTop = rowIdx * 28;
          const rowBot = rowTop + 28;
          if (rowBot < minY || rowTop > maxY) return;
          for (const kf of track.keyframes) {
            const kx = (kf.frame - startFrame) * cellW + cellW / 2;
            const ky = rowTop + 14;
            if (kx >= minX && kx <= maxX && ky >= minY && ky <= maxY) {
              hits.push({ trackId: track.id, kfId: kf.id });
            }
          }
        });
        setSelection(hits);
      } else if (!timelineMarquee.additive) {
        setSelection([]);
      }
      setTimelineMarquee(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [timelineMarquee, project.tracks, startFrame, cellW, setSelection]);

  // Curve Editor dot drag listener
  useEffect(() => {
    if (!dragCurveKf) return;
    const onMove = (e: MouseEvent) => {
      const localX = e.clientX - dragCurveKf.rect.left;
      const localY = e.clientY - dragCurveKf.rect.top;
      const nextFrame = clamp(Math.round(svgXToFrame(localX)), startFrame, endFrame);
      const rawVal = svgYToVal(localY);
      const roundedVal = maxAbsVal <= 2 ? Number(rawVal.toFixed(2)) : Math.round(rawVal);
      setDragCurveKf((prev) => (prev ? { ...prev, previewFrame: nextFrame, previewVal: roundedVal } : null));
    };
    const onUp = () => {
      if (onUpdateKeyframe) {
        onUpdateKeyframe(dragCurveKf.trackId, dragCurveKf.kfId, {
          frame: dragCurveKf.previewFrame,
          value: dragCurveKf.previewVal,
        });
        onChangeFrame(dragCurveKf.previewFrame);
      }
      setDragCurveKf(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragCurveKf, svgXToFrame, svgYToVal, startFrame, endFrame, maxAbsVal, onUpdateKeyframe, onChangeFrame]);

  // Curve Editor Bezier tangent handle drag listener
  useEffect(() => {
    if (!dragHandle) return;
    const onMove = (e: MouseEvent) => {
      const localX = e.clientX - dragHandle.rect.left;
      const localY = e.clientY - dragHandle.rect.top;
      const hoverFrame = svgXToFrame(localX);
      const hoverVal = svgYToVal(localY);
      const span = Math.max(0.5, dragHandle.span);
      const dt =
        dragHandle.side === 'out'
          ? clamp((hoverFrame - dragHandle.kfFrame) / span, 0.03, 0.98)
          : clamp((hoverFrame - dragHandle.kfFrame) / span, -0.98, -0.03);
      const dv = hoverVal - dragHandle.kfVal;
      const roundedDv = maxAbsVal <= 2 ? Number(dv.toFixed(2)) : Number(dv.toFixed(1));
      setDragHandle((prev) =>
        prev
          ? {
              ...prev,
              previewDt: Number(dt.toFixed(3)),
              previewDv: roundedDv,
              broken: e.altKey ? true : prev.broken,
            }
          : null
      );
    };
    const onUp = () => {
      if (onUpdateKeyframe) {
        const patch: Partial<Keyframe> = { easing: 'bezier' };
        if (dragHandle.side === 'out') {
          patch.handleOut = { dt: dragHandle.previewDt, dv: dragHandle.previewDv };
          if (!dragHandle.broken) {
            const slope = dragHandle.previewDv / Math.max(0.05, dragHandle.previewDt * dragHandle.nextSpan);
            patch.handleIn = {
              dt: Number((-Math.min(0.95, dragHandle.previewDt)).toFixed(3)),
              dv: Number((-slope * Math.min(0.95, dragHandle.previewDt) * dragHandle.prevSpan).toFixed(maxAbsVal <= 2 ? 2 : 1)),
            };
          }
        } else {
          patch.handleIn = { dt: dragHandle.previewDt, dv: dragHandle.previewDv };
          if (!dragHandle.broken) {
            const slope = dragHandle.previewDv / Math.min(-0.05, dragHandle.previewDt * dragHandle.prevSpan);
            patch.handleOut = {
              dt: Number(Math.min(0.95, -dragHandle.previewDt).toFixed(3)),
              dv: Number((slope * Math.min(0.95, -dragHandle.previewDt) * dragHandle.nextSpan).toFixed(maxAbsVal <= 2 ? 2 : 1)),
            };
          }
        }
        if (dragHandle.broken) patch.handlesBroken = true;
        onUpdateKeyframe(dragHandle.trackId, dragHandle.kfId, patch);
      }
      setDragHandle(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragHandle, svgXToFrame, svgYToVal, maxAbsVal, onUpdateKeyframe]);

  // Curve Editor marquee drag-select listener
  useEffect(() => {
    if (!curveMarquee || !activeTrack) return;
    const onMove = (e: MouseEvent) => {
      const el = curveContainerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setCurveMarquee((prev) =>
        prev
          ? {
              ...prev,
              curX: e.clientX - r.left,
              curY: e.clientY - r.top,
            }
          : null
      );
    };
    const onUp = () => {
      const minX = Math.min(curveMarquee.startX, curveMarquee.curX);
      const maxX = Math.max(curveMarquee.startX, curveMarquee.curX);
      const minY = Math.min(curveMarquee.startY, curveMarquee.curY);
      const maxY = Math.max(curveMarquee.startY, curveMarquee.curY);
      if (maxX - minX > 4 || maxY - minY > 4) {
        const hits: KeyframeRef[] = curveMarquee.additive ? [...curveMarquee.baseSelected] : [];
        for (const kf of activeTrack.keyframes) {
          const val = typeof kf.value === 'number' ? kf.value : 0;
          const kx = frameToSvgX(kf.frame);
          const ky = valToSvgY(val);
          if (kx >= minX && kx <= maxX && ky >= minY && ky <= maxY) {
            hits.push({ trackId: activeTrack.id, kfId: kf.id });
          }
        }
        setSelection(hits);
      } else if (!curveMarquee.additive) {
        setSelection([]);
      }
      setCurveMarquee(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [curveMarquee, activeTrack, frameToSvgX, valToSvgY, setSelection]);

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left + e.currentTarget.scrollLeft;
    const f = clamp(startFrame + Math.floor(x / cellW), startFrame, endFrame);
    onChangeFrame(f);
  };

  const commitTrackRename = () => {
    if (editingTrackId && editingTrackName.trim() && onRenameTrack) {
      onRenameTrack(editingTrackId, editingTrackName.trim());
    }
    setEditingTrackId(null);
  };

  const handleSelectAllKeys = () => {
    const all: KeyframeRef[] = [];
    for (const t of project.tracks) {
      if (t.locked) continue;
      for (const k of t.keyframes) all.push({ trackId: t.id, kfId: k.id });
    }
    setSelection(all);
  };

  const handleInvertKeys = () => {
    const inv: KeyframeRef[] = [];
    for (const t of project.tracks) {
      if (t.locked) continue;
      for (const k of t.keyframes) {
        if (!selectedSet.has(kfKey(t.id, k.id))) inv.push({ trackId: t.id, kfId: k.id });
      }
    }
    setSelection(inv);
  };

  const handleCopySelected = () => {
    if (effectiveSelected.length === 0) return;
    const entries: Array<{ trackId: string; kf: Keyframe }> = [];
    for (const ref of effectiveSelected) {
      const tr = project.tracks.find((t) => t.id === ref.trackId);
      const kf = tr?.keyframes.find((k) => k.id === ref.kfId);
      if (tr && kf) entries.push({ trackId: tr.id, kf });
    }
    if (entries.length === 0) return;
    const minFrame = Math.min(...entries.map((e) => e.kf.frame));
    setClipboardKfs(
      entries.map(({ trackId, kf }) => ({
        trackId,
        frameOffset: kf.frame - minFrame,
        value: kf.value,
        easing: kf.easing,
        handleIn: kf.handleIn ? { ...kf.handleIn } : undefined,
        handleOut: kf.handleOut ? { ...kf.handleOut } : undefined,
        handlesBroken: kf.handlesBroken,
      }))
    );
  };

  const handlePaste = () => {
    if (clipboardKfs.length === 0) return;
    if (onPasteKeyframes) {
      onPasteKeyframes(clipboardKfs, currentFrame, activeTrack?.id);
    } else if (activeTrack && onAddKeyframeAtFrame) {
      onAddKeyframeAtFrame(activeTrack.id, currentFrame, clipboardKfs[0].value, clipboardKfs[0].easing);
    }
  };

  const valStep = activeTrack?.targetType === 'morph' ? 0.05 : 1;

  // Build exact SVG path string for the Curve Editor matching rigMath cubic Bezier evaluation
  const curveSortedKfs = useMemo(() => {
    if (!activeTrack) return [];
    return [...activeTrack.keyframes]
      .map((kf) => {
        const isDraggingDot = dragCurveKf?.trackId === activeTrack.id && dragCurveKf?.kfId === kf.id;
        const isDraggingIn = dragHandle?.trackId === activeTrack.id && dragHandle?.kfId === kf.id && dragHandle.side === 'in';
        const isDraggingOut = dragHandle?.trackId === activeTrack.id && dragHandle?.kfId === kf.id && dragHandle.side === 'out';
        return {
          ...kf,
          frame: isDraggingDot ? dragCurveKf.previewFrame : kf.frame,
          value: isDraggingDot ? dragCurveKf.previewVal : typeof kf.value === 'number' ? kf.value : 0,
          handleIn: isDraggingIn ? { dt: dragHandle.previewDt, dv: dragHandle.previewDv } : kf.handleIn,
          handleOut: isDraggingOut ? { dt: dragHandle.previewDt, dv: dragHandle.previewDv } : kf.handleOut,
        };
      })
      .sort((a, b) => a.frame - b.frame);
  }, [activeTrack, dragCurveKf, dragHandle]);

  const curvePathD = useMemo(() => {
    if (curveSortedKfs.length === 0) return '';
    const first = curveSortedKfs[0];
    let d = `M ${frameToSvgX(first.frame).toFixed(2)} ${valToSvgY(first.value as number).toFixed(2)}`;
    for (let i = 0; i < curveSortedKfs.length - 1; i++) {
      const a = curveSortedKfs[i];
      const b = curveSortedKfs[i + 1];
      const x0 = frameToSvgX(a.frame);
      const y0 = valToSvgY(a.value as number);
      const x3 = frameToSvgX(b.frame);
      const y3 = valToSvgY(b.value as number);
      if (a.easing === 'step') {
        d += ` L ${x3.toFixed(2)} ${y0.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)}`;
      } else if (a.easing === 'linear' && !a.handleOut && !b.handleIn) {
        d += ` L ${x3.toFixed(2)} ${y3.toFixed(2)}`;
      } else {
        const { t1, v1, t2, v2 } = getSegmentBezierControlPoints(a, b);
        const spanF = b.frame - a.frame;
        const x1 = frameToSvgX(a.frame + t1 * spanF);
        const y1 = valToSvgY(v1);
        const x2 = frameToSvgX(a.frame + t2 * spanF);
        const y2 = valToSvgY(v2);
        d += ` C ${x1.toFixed(2)} ${y1.toFixed(2)}, ${x2.toFixed(2)} ${y2.toFixed(2)}, ${x3.toFixed(2)} ${y3.toFixed(2)}`;
      }
    }
    return d;
  }, [curveSortedKfs, frameToSvgX, valToSvgY]);

  const activeIsBezierRevealed = activeTrack && activeKf ? revealedBezierIds.has(kfKey(activeTrack.id, activeKf.id)) : false;

  return (
    <div className="flex h-full w-full flex-col bg-[#24272C] border-t border-[#3E434B] select-none">
      {/* Transport & Controls Bar */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#3E434B] bg-[#2C3036] px-2 text-[11px]">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onChangeFrame(startFrame)} className="p-1 text-[#B8BDC4] hover:bg-[#383D44] hover:text-[#F4F5F6]" title="Go to start">
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onChangeFrame(Math.max(startFrame, currentFrame - 1))} className="p-1 text-[#B8BDC4] hover:bg-[#383D44] hover:text-[#F4F5F6]" title="Previous frame">
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className={`px-2 py-0.5 flex items-center gap-1 border ${isPlaying ? 'bg-[#D6B64C] text-[#181A1D] border-[#D6B64C]' : 'bg-[#383D44] text-[#F4F5F6] border-[#4A505A] hover:bg-[#444A54]'}`}
            title="Play / Pause (Space)"
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <button type="button" onClick={() => onChangeFrame(Math.min(endFrame, currentFrame + 1))} className="p-1 text-[#B8BDC4] hover:bg-[#383D44] hover:text-[#F4F5F6]" title="Next frame">
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onChangeFrame(endFrame)} className="p-1 text-[#B8BDC4] hover:bg-[#383D44] hover:text-[#F4F5F6]" title="Go to end">
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            className={`ml-0.5 p-1 border ${loopPlayback ? 'text-[#D6B64C] border-[#D6B64C]/50 bg-[#34383F]' : 'text-[#7D8590] border-transparent hover:bg-[#383D44]'}`}
            title="Loop Playback"
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[#3E434B]" />

          <button
            type="button"
            onClick={() => onSelectTool?.('select')}
            title="Select Tool for keyframes (click, Shift/Ctrl toggle, drag marquee box, double-click key for Bezier handles)"
            className={`flex items-center gap-1 border px-1.5 py-0.5 text-[10px] ${
              activeTool === 'select'
                ? 'border-[#D6B64C] bg-[#D6B64C]/20 text-[#D6B64C]'
                : 'border-[#3E434B] bg-[#24272C] text-[#B8BDC4] hover:text-[#F4F5F6]'
            }`}
          >
            <MousePointer2 className="h-3 w-3" />
            Select
          </button>

          <div className="mx-1 h-4 w-px bg-[#3E434B]" />

          <label className="flex items-center gap-1 text-[#B8BDC4]">
            <span>F</span>
            <input
              type="number"
              min={startFrame}
              max={endFrame}
              value={currentFrame}
              aria-label="Current frame"
              onChange={(e) => onChangeFrame(clamp(Number(e.target.value) || startFrame, startFrame, endFrame))}
              className="w-11 border border-[#3E434B] bg-[#1C1F23] px-1 py-0.5 font-mono text-[11px] text-[#D6B64C] tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1 text-[#B8BDC4] ml-0.5">
            <span>End</span>
            <input
              type="number"
              min={12}
              max={480}
              value={endFrame}
              onChange={(e) => onUpdateSettings({ endFrame: clamp(Number(e.target.value) || 48, 12, 480) })}
              className="w-11 border border-[#3E434B] bg-[#1C1F23] px-1 py-0.5 font-mono text-[11px] text-[#F4F5F6] tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1 text-[#B8BDC4] ml-0.5">
            <span>FPS</span>
            <input
              type="number"
              min={6}
              max={60}
              value={fps}
              onChange={(e) => onUpdateSettings({ fps: clamp(Number(e.target.value) || 24, 6, 60) })}
              className="w-10 border border-[#3E434B] bg-[#1C1F23] px-1 py-0.5 font-mono text-[11px] text-[#F4F5F6] tabular-nums"
            />
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={handleSelectAllKeys} className="border border-[#3E434B] bg-[#25282E] px-1.5 py-0.5 text-[9.5px] text-[#B8BDC4] hover:text-[#D6B64C]" title="Select all unlocked keyframes (Ctrl+A)">
            All
          </button>
          <button type="button" onClick={handleInvertKeys} className="border border-[#3E434B] bg-[#25282E] px-1.5 py-0.5 text-[9.5px] text-[#B8BDC4] hover:text-[#D6B64C]" title="Invert keyframe selection">
            Inv
          </button>
          {effectiveSelected.length > 0 && (
            <button type="button" onClick={() => setSelection([])} className="border border-[#3E434B] bg-[#25282E] px-1.5 py-0.5 text-[9.5px] text-[#B8BDC4] hover:text-[#D6B64C]" title="Clear keyframe selection (Esc)">
              Clr
            </button>
          )}

          <select
            aria-label="Apply motion preset"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                onApplyMotionPreset(e.target.value);
                e.target.value = '';
              }
            }}
            className="border border-[#3E434B] bg-[#1E2126] px-1 py-0.5 text-[10px] text-[#F4F5F6]"
          >
            <option value="">Motion…</option>
            {MOTION_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onAddKeyframeAtCurrent(selectedTrackId || undefined)}
            className="flex items-center gap-1 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#F4F5F6] hover:bg-[#383D44]"
            title="Insert keyframe at current frame"
            disabled={Boolean(activeTrack?.locked)}
          >
            <Diamond className="h-3 w-3 text-[#D6B64C]" />
            Key
          </button>

          {clipboardKfs.length > 0 && (
            <button
              type="button"
              onClick={handlePaste}
              className="flex items-center gap-0.5 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#D6B64C] hover:bg-[#383D44]"
              title={`Paste ${clipboardKfs.length} copied keyframe(s) at frame ${currentFrame}`}
            >
              <ClipboardPaste className="h-3 w-3" /> Paste
            </button>
          )}

          <div className="mx-0.5 h-4 w-px bg-[#3E434B]" />

          <button
            type="button"
            onClick={() => setSubTab('timeline')}
            className={`px-2 py-0.5 text-[10px] border ${subTab === 'timeline' ? 'border-[#D6B64C]/60 bg-[#383D44] text-[#D6B64C]' : 'border-transparent text-[#B8BDC4] hover:text-[#F4F5F6]'}`}
          >
            Timeline
          </button>
          <button
            type="button"
            onClick={() => setSubTab('graph')}
            className={`px-2 py-0.5 text-[10px] border ${subTab === 'graph' ? 'border-[#D6B64C]/60 bg-[#383D44] text-[#D6B64C]' : 'border-transparent text-[#B8BDC4] hover:text-[#F4F5F6]'}`}
          >
            Curve
          </button>
          <button
            type="button"
            title="Reset timeline range, FPS, frame & zoom"
            onClick={() => {
              onUpdateSettings({ startFrame: 1, endFrame: 48, fps: 24, showOnionSkin: false });
              onChangeFrame(1);
              setCellW(18);
            }}
            className="ml-0.5 flex items-center gap-0.5 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] text-[#B8BDC4] hover:text-[#D6B64C]"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        </div>
      </div>

      {/* Inline Editable Keyframe Inspector Bar (Single OR Multi-Selection!) */}
      {effectiveSelected.length > 0 && (
        <div className="flex h-7 shrink-0 items-center justify-between border-b border-[#3E434B] bg-[#202328] px-2 text-[10px] text-[#B8BDC4] overflow-x-auto">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <span className="text-[#D6B64C] font-semibold uppercase tracking-wide shrink-0">
              {effectiveSelected.length > 1 ? `${effectiveSelected.length} Keys` : 'KF Edit'}
            </span>

            {effectiveSelected.length === 1 && activeTrack && activeKf && (
              <>
                <span className="truncate text-[#8C949E] max-w-[110px]" title={activeTrack.name}>
                  {activeTrack.name}
                </span>
                <label className="flex items-center gap-1 shrink-0">
                  <span>F</span>
                  <input
                    type="number"
                    min={startFrame}
                    max={endFrame}
                    value={activeKf.frame}
                    aria-label="Selected keyframe frame"
                    onChange={(e) => {
                      const nextF = clamp(Math.round(Number(e.target.value) || startFrame), startFrame, endFrame);
                      onUpdateKeyframe?.(activeTrack.id, activeKf.id, { frame: nextF });
                      onChangeFrame(nextF);
                    }}
                    className="w-11 border border-[#3E434B] bg-[#17191C] px-1 py-0.5 font-mono text-[10px] text-[#D6B64C] tabular-nums"
                  />
                </label>

                <label className="flex items-center gap-1 shrink-0">
                  <span>Val</span>
                  {activeTrack.targetType === 'viseme' || typeof activeKf.value === 'string' ? (
                    <select
                      value={String(activeKf.value)}
                      onChange={(e) => onUpdateKeyframe?.(activeTrack.id, activeKf.id, { value: e.target.value })}
                      className="border border-[#3E434B] bg-[#17191C] px-1 py-0.5 font-mono text-[10px] text-[#F4F5F6]"
                    >
                      {VISEME_OPTIONS.map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      step={valStep}
                      value={activeKf.value}
                      aria-label="Selected keyframe value"
                      onChange={(e) => {
                        const num = Number(e.target.value);
                        if (Number.isFinite(num)) {
                          onUpdateKeyframe?.(activeTrack.id, activeKf.id, { value: num });
                        }
                      }}
                      className="w-14 border border-[#3E434B] bg-[#17191C] px-1 py-0.5 font-mono text-[10px] text-[#F4F5F6] tabular-nums"
                    />
                  )}
                </label>
              </>
            )}

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                title="Nudge selected keyframe(s) left (-1 frame)"
                onClick={() => {
                  if (onMoveKeyframes) onMoveKeyframes(effectiveSelected, -1);
                  else if (activeTrack && activeKf) onUpdateKeyframe?.(activeTrack.id, activeKf.id, { frame: Math.max(startFrame, activeKf.frame - 1) });
                }}
                className="border border-[#3E434B] bg-[#2C3036] px-1 py-0.5 hover:text-[#D6B64C]"
              >
                ←
              </button>
              <button
                type="button"
                title="Nudge selected keyframe(s) right (+1 frame)"
                onClick={() => {
                  if (onMoveKeyframes) onMoveKeyframes(effectiveSelected, 1);
                  else if (activeTrack && activeKf) onUpdateKeyframe?.(activeTrack.id, activeKf.id, { frame: Math.min(endFrame, activeKf.frame + 1) });
                }}
                className="border border-[#3E434B] bg-[#2C3036] px-1 py-0.5 hover:text-[#D6B64C]"
              >
                →
              </button>
            </div>

            <label className="flex items-center gap-1 shrink-0">
              <span>Ease</span>
              <select
                aria-label="Keyframe easing"
                value={activeKf?.easing || 'easeInOut'}
                onChange={(e) => {
                  const nextEase = e.target.value as EasingType;
                  if (onSetKeyframesEasing) onSetKeyframesEasing(effectiveSelected, nextEase);
                  else onUpdateKeyframeEasing(nextEase);
                }}
                className="border border-[#3E434B] bg-[#17191C] px-1 py-0.5 text-[10px] text-[#D6B64C]"
              >
                <option value="linear">Linear</option>
                <option value="easeIn">Ease In</option>
                <option value="easeOut">Ease Out</option>
                <option value="easeInOut">Ease In-Out</option>
                <option value="step">Step</option>
                <option value="bezier">Bézier</option>
              </select>
            </label>

            {effectiveSelected.length === 1 && activeTrack && activeKf && typeof activeKf.value === 'number' && (
              <>
                <button
                  type="button"
                  onClick={() => revealBezierHandles(activeTrack, activeKf, true)}
                  title="Reveal/toggle cubic Bezier tangent handles (or double-click keyframe)"
                  className={`flex items-center gap-0.5 border px-1.5 py-0.5 ${
                    activeIsBezierRevealed
                      ? 'border-[#D6B64C] bg-[#D6B64C]/20 text-[#D6B64C]'
                      : 'border-[#3E434B] bg-[#2C3036] text-[#B8BDC4] hover:text-[#D6B64C]'
                  }`}
                >
                  <Spline className="h-2.5 w-2.5" /> Handles
                </button>
                {activeIsBezierRevealed && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateKeyframe?.(activeTrack.id, activeKf.id, { handlesBroken: !activeKf.handlesBroken })
                      }
                      title={activeKf.handlesBroken ? 'Handles broken (independent) — click to link smoothly' : 'Handles linked smoothly — click to break'}
                      className="flex items-center gap-0.5 border border-[#3E434B] bg-[#2C3036] px-1.5 py-0.5 text-[#D6B64C] hover:bg-[#383D44]"
                    >
                      {activeKf.handlesBroken ? <Unlink2 className="h-2.5 w-2.5" /> : <Link2 className="h-2.5 w-2.5" />}
                      {activeKf.handlesBroken ? 'Broken' : 'Smooth'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const { handleIn, handleOut } = computeInitialHandles(activeTrack, { ...activeKf, handleIn: undefined, handleOut: undefined, easing: 'easeInOut' });
                        onUpdateKeyframe?.(activeTrack.id, activeKf.id, { easing: 'bezier', handleIn, handleOut, handlesBroken: false });
                      }}
                      title="Reset Bezier handles to smooth default"
                      className="border border-[#3E434B] bg-[#2C3036] px-1.5 py-0.5 hover:text-[#D6B64C]"
                    >
                      Reset H
                    </button>
                  </>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-2">
            <button type="button" title="Copy selected keyframe(s)" onClick={handleCopySelected} className="flex items-center gap-0.5 border border-[#3E434B] bg-[#2C3036] px-1.5 py-0.5 hover:text-[#D6B64C]">
              <Copy className="h-2.5 w-2.5" /> Copy
            </button>
            <button
              type="button"
              title="Duplicate selected keyframe(s) (Ctrl+D)"
              onClick={() => {
                if (onDuplicateKeyframes) onDuplicateKeyframes(effectiveSelected);
                else if (activeTrack && activeKf) onDuplicateKeyframe?.(activeTrack.id, activeKf.id);
              }}
              className="flex items-center gap-0.5 border border-[#3E434B] bg-[#2C3036] px-1.5 py-0.5 hover:text-[#D6B64C]"
            >
              <Files className="h-2.5 w-2.5" /> Dup
            </button>
            <button
              type="button"
              onClick={() => {
                if (onDeleteKeyframes) onDeleteKeyframes(effectiveSelected);
                else onDeleteSelectedKeyframe();
              }}
              className="flex items-center gap-0.5 border border-[#3E434B] bg-[#2C3036] px-1.5 py-0.5 text-[#E07A5F] hover:bg-[#383D44]"
              title="Delete selected keyframe(s) (Delete)"
            >
              <Trash2 className="h-2.5 w-2.5" /> Del
            </button>
          </div>
        </div>
      )}

      {/* Main Timeline Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Track Tree */}
        <div className="flex w-56 shrink-0 flex-col border-r border-[#3E434B] bg-[#26292E]">
          <div className="flex h-6 shrink-0 items-center justify-between border-b border-[#3E434B] bg-[#2C3036] px-2 text-[10.5px] text-[#B8BDC4]">
            <span>Tracks ({project.tracks.length})</span>
            <button type="button" onClick={() => onAddTrack('headRot', 'Head Rotation', 'bone')} className="hover:text-[#D6B64C]" title="Add bone track" aria-label="Add bone track">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {project.tracks.map((track) => {
              const isSel = selectedTrackId === track.id;
              const isEditing = editingTrackId === track.id;
              return (
                <div
                  key={track.id}
                  onClick={() => onSelectTrack(track.id)}
                  className={`flex h-7 items-center justify-between border-b border-[#30343A] px-2 text-[11px] cursor-pointer ${
                    isSel ? 'bg-[#363B43] text-[#F4F5F6]' : 'text-[#B8BDC4] hover:bg-[#2E3238]'
                  }`}
                >
                  <div className="flex items-center gap-1 min-w-0 flex-1 mr-1">
                    <span className="h-2 w-2 shrink-0" style={{ backgroundColor: track.color }} />
                    <span className="text-[7.5px] font-mono px-1 bg-[#1D2024] border border-[#3E434B] text-[#D6B64C] uppercase shrink-0">
                      {track.targetType === 'viseme' ? 'VIS' : track.targetType.slice(0, 4)}
                    </span>
                    {isEditing ? (
                      <input
                        autoFocus
                        value={editingTrackName}
                        onChange={(e) => setEditingTrackName(e.target.value)}
                        onBlur={commitTrackRename}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitTrackRename();
                          if (e.key === 'Escape') setEditingTrackId(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Rename track ${track.name}`}
                        className="w-full bg-[#17191C] border border-[#D6B64C] px-1 text-[10px] text-[#F4F5F6]"
                      />
                    ) : (
                      <span
                        className="truncate text-[10.5px]"
                        title={`${track.name} (double-click to rename)`}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingTrackId(track.id);
                          setEditingTrackName(track.name);
                        }}
                      >
                        {track.name}
                      </span>
                    )}
                    <span className="text-[8.5px] font-mono text-[#7D8590] shrink-0">{track.keyframes.length}</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTrack(track.id);
                        onAddKeyframeAtCurrent(track.id);
                      }}
                      className="p-0.5 text-[#7D8590] hover:text-[#D6B64C]"
                      title={`Add keyframe at frame ${currentFrame}`}
                      aria-label={`Add keyframe to ${track.name} at frame ${currentFrame}`}
                      disabled={track.locked}
                    >
                      <Plus className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTrackVis(track.id);
                      }}
                      className="p-0.5 text-[#7D8590] hover:text-[#F4F5F6]"
                      aria-label={track.visible ? `Hide ${track.name}` : `Show ${track.name}`}
                    >
                      {track.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-[#E07A5F]" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTrackLock(track.id);
                      }}
                      className="p-0.5 text-[#7D8590] hover:text-[#F4F5F6]"
                      aria-label={track.locked ? `Unlock ${track.name}` : `Lock ${track.name}`}
                    >
                      {track.locked ? <Lock className="h-3 w-3 text-[#D6B64C]" /> : <Unlock className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTrack(track.id);
                      }}
                      className="p-0.5 text-[#7D8590] hover:text-[#E07A5F]"
                      title="Delete track & all its keyframes"
                      aria-label={`Delete ${track.name} track and keyframes`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Frame Grid OR Cubic Bezier Curve Graph Editor */}
        {subTab === 'timeline' ? (
          <div className="relative flex-1 overflow-auto bg-[#1E2024]">
            <div style={{ width: `${Math.max(700, totalFrames * cellW + 40)}px` }} className="relative min-h-full">
              {/* Frame Ruler */}
              <div
                onClick={handleRulerClick}
                className="sticky top-0 z-10 flex h-6 cursor-pointer border-b border-[#3E434B] bg-[#282B30]"
              >
                {Array.from({ length: totalFrames }, (_, i) => {
                  const frameNum = startFrame + i;
                  const isMajor = frameNum === 1 || frameNum % 5 === 0;
                  return (
                    <div
                      key={frameNum}
                      style={{ width: `${cellW}px` }}
                      className={`relative shrink-0 border-r border-[#333840] text-center font-mono text-[9px] tabular-nums ${
                        frameNum === currentFrame ? 'bg-[#D6B64C]/25 text-[#D6B64C] font-semibold' : 'text-[#8C949E]'
                      }`}
                    >
                      {isMajor ? frameNum : ''}
                    </div>
                  );
                })}
              </div>

              {/* Marquee-Selectable Track Rows & Draggable Keyframe Diamonds */}
              <div
                ref={gridBodyRef}
                className="relative"
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const sx = e.clientX - r.left;
                  const sy = e.clientY - r.top;
                  setTimelineMarquee({
                    startX: sx,
                    startY: sy,
                    curX: sx,
                    curY: sy,
                    additive: e.shiftKey || e.ctrlKey || e.metaKey,
                    baseSelected: effectiveSelected,
                  });
                }}
              >
                {project.tracks.map((track) => {
                  const isSel = selectedTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      onClick={() => onSelectTrack(track.id)}
                      className={`relative flex h-7 border-b border-[#292D33] ${isSel ? 'bg-[#2B3038]' : ''}`}
                    >
                      {Array.from({ length: totalFrames }, (_, i) => (
                        <div
                          key={i}
                          style={{ width: `${cellW}px` }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (track.locked) return;
                            const targetF = startFrame + i;
                            onChangeFrame(targetF);
                            if (onAddKeyframeAtFrame) {
                              const fallback = track.targetType === 'viseme' ? 'Rest' : 0;
                              const lastVal = track.keyframes[track.keyframes.length - 1]?.value ?? fallback;
                              onAddKeyframeAtFrame(track.id, targetF, lastVal, 'easeInOut');
                            } else {
                              onAddKeyframeAtCurrent(track.id);
                            }
                          }}
                          className="shrink-0 border-r border-[#25282D]"
                        />
                      ))}
                      {track.keyframes.map((kf) => {
                        const kfSel = isSelected(track.id, kf.id);
                        const isDraggingThis = Boolean(dragKf && dragKf.items.some((it) => it.trackId === track.id && it.kfId === kf.id));
                        const displayFrame = isDraggingThis && dragKf ? clamp(kf.frame + dragKf.deltaFrames, startFrame, endFrame) : kf.frame;
                        const left = (displayFrame - startFrame) * cellW + cellW / 2;
                        const isBezier = kf.easing === 'bezier' || Boolean(kf.handleIn) || Boolean(kf.handleOut);
                        return (
                          <button
                            key={kf.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              didDragRef.current = false;
                              const additive = e.shiftKey || e.ctrlKey || e.metaKey;
                              let nextItems: KeyframeRef[];
                              if (additive) {
                                if (kfSel) {
                                  nextItems = effectiveSelected.filter((it) => !(it.trackId === track.id && it.kfId === kf.id));
                                } else {
                                  nextItems = [...effectiveSelected, { trackId: track.id, kfId: kf.id }];
                                }
                                setSelection(nextItems);
                                return;
                              }
                              if (kfSel && effectiveSelected.length > 1) {
                                nextItems = effectiveSelected;
                              } else {
                                nextItems = [{ trackId: track.id, kfId: kf.id }];
                                setSelection(nextItems);
                              }
                              onChangeFrame(kf.frame);
                              if (track.locked || (!onUpdateKeyframe && !onMoveKeyframes)) return;
                              setDragKf({
                                items: nextItems,
                                startX: e.clientX,
                                deltaFrames: 0,
                                anchorOrigFrame: kf.frame,
                              });
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              revealBezierHandles(track, kf, false);
                            }}
                            title={`F${displayFrame} · Val ${kf.value} · ${kf.easing}${isBezier ? ' (Bézier)' : ''}\nClick/Shift-click select · Drag to move · Double-click to reveal Bézier handles`}
                            style={{ left: `${left - 5}px`, top: '9px' }}
                            className={`absolute h-2.5 w-2.5 rotate-45 border cursor-ew-resize transition-transform ${
                              kfSel || isDraggingThis
                                ? 'bg-[#D6B64C] border-[#FFFFFF] scale-125 z-10'
                                : isBezier
                                ? 'bg-[#E5C965] border-[#181A1D] hover:scale-110'
                                : 'bg-[#C9A93E] border-[#181A1D] hover:scale-110'
                            }`}
                          />
                        );
                      })}
                    </div>
                  );
                })}

                {/* Drag-Select Marquee Box */}
                {timelineMarquee && (
                  <div
                    style={{
                      left: `${Math.min(timelineMarquee.startX, timelineMarquee.curX)}px`,
                      top: `${Math.min(timelineMarquee.startY, timelineMarquee.curY)}px`,
                      width: `${Math.abs(timelineMarquee.curX - timelineMarquee.startX)}px`,
                      height: `${Math.abs(timelineMarquee.curY - timelineMarquee.startY)}px`,
                    }}
                    className="pointer-events-none absolute z-30 border border-dashed border-[#D6B64C] bg-[#D6B64C]/15"
                  />
                )}
              </div>

              {/* Playhead Line */}
              <div
                style={{ left: `${(currentFrame - startFrame) * cellW + cellW / 2}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-[#D6B64C]"
              >
                <div className="absolute -top-0 -left-1.5 h-2.5 w-3 bg-[#D6B64C] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
              </div>
            </div>
          </div>
        ) : (
          /* Interactive Cubic Bezier Motion Curve Graph Editor */
          <div className="flex flex-1 flex-col bg-[#1E2024] p-2">
            <div className="mb-1 flex items-center justify-between text-[10.5px] text-[#B8BDC4]">
              <span className="flex items-center gap-2">
                <span>
                  Curve: <strong className="text-[#F4F5F6]">{activeTrack?.name || 'None'}</strong>
                </span>
                {dragCurveKf && (
                  <span className="font-mono text-[10px] text-[#D6B64C]">
                    F{dragCurveKf.previewFrame} · Val {dragCurveKf.previewVal}
                  </span>
                )}
                {dragHandle && (
                  <span className="font-mono text-[10px] text-[#5FA8D3]">
                    {dragHandle.side.toUpperCase()} dt={dragHandle.previewDt} dv={dragHandle.previewDv}
                    {dragHandle.broken ? ' (broken)' : ' (smooth)'}
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2 text-[10px]">
                <span className="text-[#7D8590]">Drag box to select · Double-click key for Bézier handles · Alt+drag breaks tangent</span>
                <label className="flex items-center gap-1">
                  Zoom
                  <input type="range" min={12} max={32} value={cellW} onChange={(e) => setCellW(Number(e.target.value))} className="w-16" />
                </label>
              </div>
            </div>
            <div ref={curveContainerRef} className="relative flex-1 min-h-[84px] border border-[#3E434B] bg-[#181A1D]">
              {activeTrack && activeTrack.keyframes.length > 0 && typeof activeTrack.keyframes[0].value === 'number' ? (
                <svg
                  className="h-full w-full cursor-crosshair"
                  viewBox={`0 0 ${curveSize.width} ${curveSize.height}`}
                  onMouseDown={(e) => {
                    if (e.button !== 0) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const sx = e.clientX - r.left;
                    const sy = e.clientY - r.top;
                    setCurveMarquee({
                      startX: sx,
                      startY: sy,
                      curX: sx,
                      curY: sy,
                      additive: e.shiftKey || e.ctrlKey || e.metaKey,
                      baseSelected: effectiveSelected,
                    });
                  }}
                  onDoubleClick={(e) => {
                    if (activeTrack.locked || !onAddKeyframeAtFrame) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const lx = e.clientX - r.left;
                    const ly = e.clientY - r.top;
                    const f = clamp(Math.round(svgXToFrame(lx)), startFrame, endFrame);
                    const rawVal = svgYToVal(ly);
                    const val = maxAbsVal <= 2 ? Number(rawVal.toFixed(2)) : Math.round(rawVal);
                    onAddKeyframeAtFrame(activeTrack.id, f, val, 'bezier');
                    onChangeFrame(f);
                  }}
                >
                  {/* Zero baseline & vertical playhead */}
                  <line x1="0" y1={valToSvgY(0)} x2={curveSize.width} y2={valToSvgY(0)} stroke="#2D3138" strokeWidth="1" />
                  <line
                    x1={frameToSvgX(currentFrame)}
                    y1="0"
                    x2={frameToSvgX(currentFrame)}
                    y2={curveSize.height}
                    stroke="#D6B64C"
                    strokeOpacity="0.35"
                    strokeDasharray="3 3"
                  />

                  {/* True Cubic Bezier Curve Path */}
                  <path d={curvePathD} fill="none" stroke={activeTrack.color} strokeWidth="2.2" />

                  {/* Bezier Tangent Handles for revealed keyframes */}
                  {curveSortedKfs.map((kf, idx) => {
                    if (!revealedBezierIds.has(kfKey(activeTrack.id, kf.id))) return null;
                    const prev = idx > 0 ? curveSortedKfs[idx - 1] : null;
                    const next = idx < curveSortedKfs.length - 1 ? curveSortedKfs[idx + 1] : null;
                    const prevSpan = Math.max(1, prev ? kf.frame - prev.frame : 6);
                    const nextSpan = Math.max(1, next ? next.frame - kf.frame : 6);
                    const kfVal = typeof kf.value === 'number' ? kf.value : 0;
                    const cx = frameToSvgX(kf.frame);
                    const cy = valToSvgY(kfVal);

                    const inHandle = kf.handleIn || { dt: -0.33, dv: 0 };
                    const outHandle = kf.handleOut || { dt: 0.33, dv: 0 };
                    const hxIn = frameToSvgX(kf.frame + inHandle.dt * prevSpan);
                    const hyIn = valToSvgY(kfVal + inHandle.dv);
                    const hxOut = frameToSvgX(kf.frame + outHandle.dt * nextSpan);
                    const hyOut = valToSvgY(kfVal + outHandle.dv);

                    return (
                      <g key={`bh_${kf.id}`}>
                        {prev && (
                          <>
                            <line x1={cx} y1={cy} x2={hxIn} y2={hyIn} stroke="#5FA8D3" strokeWidth="1.2" strokeDasharray="2 2" />
                            <circle
                              cx={hxIn}
                              cy={hyIn}
                              r={4.2}
                              fill="#5FA8D3"
                              stroke="#181A1D"
                              strokeWidth="1.1"
                              className="cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                if (activeTrack.locked || !onUpdateKeyframe) return;
                                const svgEl = e.currentTarget.ownerSVGElement;
                                if (!svgEl) return;
                                setDragHandle({
                                  trackId: activeTrack.id,
                                  kfId: kf.id,
                                  side: 'in',
                                  span: prevSpan,
                                  kfFrame: kf.frame,
                                  kfVal,
                                  prevSpan,
                                  nextSpan,
                                  previewDt: inHandle.dt,
                                  previewDv: inHandle.dv,
                                  rect: svgEl.getBoundingClientRect(),
                                  broken: Boolean(kf.handlesBroken) || e.altKey,
                                });
                              }}
                            />
                          </>
                        )}
                        {next && (
                          <>
                            <line x1={cx} y1={cy} x2={hxOut} y2={hyOut} stroke="#E5C965" strokeWidth="1.2" strokeDasharray="2 2" />
                            <circle
                              cx={hxOut}
                              cy={hyOut}
                              r={4.2}
                              fill="#E5C965"
                              stroke="#181A1D"
                              strokeWidth="1.1"
                              className="cursor-grab active:cursor-grabbing"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                if (activeTrack.locked || !onUpdateKeyframe) return;
                                const svgEl = e.currentTarget.ownerSVGElement;
                                if (!svgEl) return;
                                setDragHandle({
                                  trackId: activeTrack.id,
                                  kfId: kf.id,
                                  side: 'out',
                                  span: nextSpan,
                                  kfFrame: kf.frame,
                                  kfVal,
                                  prevSpan,
                                  nextSpan,
                                  previewDt: outHandle.dt,
                                  previewDv: outHandle.dv,
                                  rect: svgEl.getBoundingClientRect(),
                                  broken: Boolean(kf.handlesBroken) || e.altKey,
                                });
                              }}
                            />
                          </>
                        )}
                      </g>
                    );
                  })}

                  {/* Keyframe Dots */}
                  {curveSortedKfs.map((kf) => {
                    const kfSel = isSelected(activeTrack.id, kf.id);
                    const isD = dragCurveKf?.trackId === activeTrack.id && dragCurveKf?.kfId === kf.id;
                    const x = frameToSvgX(kf.frame);
                    const y = valToSvgY(typeof kf.value === 'number' ? kf.value : 0);
                    const hasHandles = revealedBezierIds.has(kfKey(activeTrack.id, kf.id));
                    return (
                      <circle
                        key={kf.id}
                        cx={x}
                        cy={y}
                        r={kfSel || isD ? 5.8 : 4.2}
                        fill={kfSel || isD ? '#D6B64C' : '#C9A93E'}
                        stroke={hasHandles ? '#FFFFFF' : '#181A1D'}
                        strokeWidth={hasHandles ? 1.8 : 1.2}
                        className="cursor-move"
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          const additive = e.shiftKey || e.ctrlKey || e.metaKey;
                          if (additive) {
                            const nextItems = kfSel
                              ? effectiveSelected.filter((it) => !(it.trackId === activeTrack.id && it.kfId === kf.id))
                              : [...effectiveSelected, { trackId: activeTrack.id, kfId: kf.id }];
                            setSelection(nextItems);
                            return;
                          }
                          setSelection([{ trackId: activeTrack.id, kfId: kf.id }]);
                          onChangeFrame(kf.frame);
                          if (activeTrack.locked || !onUpdateKeyframe) return;
                          const svgEl = e.currentTarget.ownerSVGElement;
                          if (!svgEl) return;
                          setDragCurveKf({
                            trackId: activeTrack.id,
                            kfId: kf.id,
                            origFrame: kf.frame,
                            origVal: typeof kf.value === 'number' ? kf.value : 0,
                            previewFrame: kf.frame,
                            previewVal: typeof kf.value === 'number' ? kf.value : 0,
                            rect: svgEl.getBoundingClientRect(),
                          });
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          revealBezierHandles(activeTrack, kf, true);
                        }}
                      />
                    );
                  })}

                  {/* Curve Marquee Selection Box */}
                  {curveMarquee && (
                    <rect
                      x={Math.min(curveMarquee.startX, curveMarquee.curX)}
                      y={Math.min(curveMarquee.startY, curveMarquee.curY)}
                      width={Math.abs(curveMarquee.curX - curveMarquee.startX)}
                      height={Math.abs(curveMarquee.curY - curveMarquee.startY)}
                      fill="rgba(214,182,76,0.15)"
                      stroke="#D6B64C"
                      strokeDasharray="4 3"
                      strokeWidth="1"
                      pointerEvents="none"
                    />
                  )}
                </svg>
              ) : (
                <div className="flex h-full items-center justify-center text-[11px] text-[#7D8590]">
                  Select a numeric bone, morph, shape, or prop track to edit its Bézier curve.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
