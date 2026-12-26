import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createCloudProjectVersion, deleteCloudProjectAsset, uploadCloudFile } from './services/cloud';
import { deleteLocalMediaBlob, markLocalMediaUploaded, saveLocalMediaBlob } from './services/offlineMedia';
import { collectRetainedMediaReferences, deleteObjectsAndAnimationsFromProject } from './services/projectMutations';
import { cloneSceneCharacter, deleteSceneCharacterFromProject, getSceneCharacterById, updateSceneCharacterById } from './services/sceneCharacters';
import { getCharacterAudioState, updateCharacterAudioState, updateAudioMutedForMediaItem } from './services/characterAudio';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AccessoryId,
  AnchorId,
  AnimationTrack,
  AssetRecord,
  CharacterSpec,
  EasingType,
  ImportedMediaItem,
  Keyframe,
  LazyDrawSettings,
  NodeEditorSettings,
  PanelLayout,
  ParticleEffectType,
  ScenePropInstance,
  SmartAttachment,
  StudioProject,
  ToolId,
  TurnaroundView,
  VectorLayer,
  VectorShape,
  VisemeId,
  WorkspaceMode,
} from './types/studio';
import {
  createDefaultProject,
  INITIAL_ASSETS,
  MOTION_PRESETS,
  stripDeletedBaseCharacters,
} from './data/presets';
import {
  DEFAULT_LAYOUT,
  deleteCustomAssetFromDb,
  deleteProjectFromDb,
  estimateStorageUsage,
  getActiveProjectId,
  getPendingProjectSyncCount,
  syncPendingProjects,
  listCustomAssetsFromDb,
  listProjectsFromDb,
  loadPanelLayout,
  loadProjectFromDb,
  saveCustomAssetToDb,
  savePanelLayout,
  saveProjectToDb,
  validateProjectImport,
} from './services/storage';
import { DEFAULT_POSE, evaluateObjectTransformAtFrame } from './services/rigMath';
import { evaluateCharacterAtFrame, exportProjectJson } from './services/exporter';
import { sanitizeSvg } from './services/svgSanitizer';
import {
  buildPathFromPoints,
  ensureShapePoints,
  getPointsBounds,
  parseSvgToVectorShapes,
} from './services/vectorNodes';
import {
  buildGroundedSceneProp,
  convertAssetToSmartComponent,
} from './services/smartComponent';
import { ViewportCanvas } from './components/ViewportCanvas';
import { RightInspector } from './components/RightInspector';
import { BottomTimeline } from './components/BottomTimeline';
import { AudioLipSyncView } from './components/AudioLipSyncView';
import { AssetLibraryView } from './components/AssetLibraryView';
import { ExportCentreView } from './components/ExportCentreView';
import { VectorizeModal } from './components/VectorizeModal';
import { CharacterSvg } from './components/CharacterSvg';
import { InputPreviewHud } from './components/InputPreviewHud';
import { DockablePanel } from './components/DockablePanel';
import { NodeGraphPanel } from './components/NodeGraphPanel';
import {
  Crown,
  MousePointer2,
  MousePointerClick,
  PenTool,
  Move,
  Pencil,
  Paintbrush,
  Eraser,
  Minus,
  Square,
  Circle,
  Hexagon,
  PaintBucket,
  Pipette,
  Type,
  Bone,
  Hand,
  ZoomIn,
  Undo2,
  Redo2,
  Save,
  FolderOpen,
  Wand2,
  PanelRightClose,
  PanelRightOpen,
  PanelBottomClose,
  PanelBottomOpen,
  Crosshair,
  Palette,
  Trash2,
  Plus,
  X,
  Upload,
  Download,
  Keyboard,
  Network,
} from 'lucide-react';

const WORKSPACES: Array<{ id: WorkspaceMode; label: string }> = [
  { id: 'draw', label: 'Draw' },
  { id: 'character', label: 'Character' },
  { id: 'rig', label: 'Rig' },
  { id: 'animate', label: 'Animate' },
  { id: 'scene', label: 'Scene' },
  { id: 'audio', label: 'Audio' },
  { id: 'assets', label: 'Assets' },
  { id: 'export', label: 'Export' },
];

const TOOLS: Array<{ id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'select', label: 'Select (V)', icon: MousePointer2 },
  { id: 'select_points', label: 'Select Points / Nodes (A)', icon: MousePointerClick },
  { id: 'move', label: 'Move Object', icon: Move },
  { id: 'pen', label: 'Pen Tool / Bézier (P)', icon: PenTool },
  { id: 'pencil', label: 'Vector Pencil (N)', icon: Pencil },
  { id: 'brush', label: 'Vector Brush (B)', icon: Paintbrush },
  { id: 'eraser', label: 'Eraser (E)', icon: Eraser },
  { id: 'line', label: 'Vector Line', icon: Minus },
  { id: 'rect', label: 'Vector Rectangle', icon: Square },
  { id: 'ellipse', label: 'Vector Ellipse', icon: Circle },
  { id: 'polygon', label: 'Vector Polygon', icon: Hexagon },
  { id: 'fill', label: 'Fill Tool (G)', icon: PaintBucket },
  { id: 'eyedropper', label: 'Eyedropper (I)', icon: Pipette },
  { id: 'text', label: 'Vector Text', icon: Type },
  { id: 'test_rig', label: 'Test Rig (2-Bone IK)', icon: Crosshair },
  { id: 'bone', label: 'Show Skeleton Bones', icon: Bone },
  { id: 'weight_paint', label: 'Weight Heatmap', icon: Palette },
  { id: 'pan', label: 'Pan Canvas', icon: Hand },
  { id: 'zoom', label: 'Zoom Tool', icon: ZoomIn },
];

export default function App() {
  const [project, setProject] = useState<StudioProject>(() => createDefaultProject());
  const projectRef = useRef(project);
  const [historyPast, setHistoryPast] = useState<StudioProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<StudioProject[]>([]);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);
  const [workspace, setWorkspace] = useState<WorkspaceMode>('character');
  const [activeView, setActiveView] = useState<TurnaroundView>('front');
  const [activeTool, setActiveTool] = useState<ToolId>('select');
  const [activeColor, setActiveColor] = useState('#D6B64C');
  const [activeStrokeWidth, setActiveStrokeWidth] = useState(3);
  const [lazyDraw, setLazyDraw] = useState<LazyDrawSettings>({
    enabled: true,
    radius: 18,
    smoothing: 0.45,
    catchUp: true,
  });
  const [nodeEditor, setNodeEditor] = useState<NodeEditorSettings>({
    autoMerge: true,
    mergeThreshold: 14,
  });
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [layout, setLayout] = useState<PanelLayout>(() => loadPanelLayout());

  // Selection & Playback State
  const [currentFrame, setCurrentFrame] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPlayback, setLoopPlayback] = useState(true);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [selectedBoneKey, setSelectedBoneKey] = useState<string | null>('torsoRot');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [selectedShapeIds, setSelectedShapeIds] = useState<string[]>([]);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);
  const [selectedNodeIndices, setSelectedNodeIndices] = useState<number[]>([]);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [selectedKeyframes, setSelectedKeyframes] = useState<Array<{ trackId: string; kfId: string }>>([]);
  const [timelineFocused, setTimelineFocused] = useState(false);

  const activeCharacterId =
    selectedCharacterId && getSceneCharacterById(project, selectedCharacterId)
      ? selectedCharacterId
      : project.character.id;
  const activeCharacter = getSceneCharacterById(project, activeCharacterId) || project.character;

  useEffect(() => {
    setSelectedCharacterId(project.character.id);
  }, [project.id, project.character.id]);

  // Asset Library State
  const [customAssets, setCustomAssets] = useState<AssetRecord[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(INITIAL_ASSETS.filter((a) => a.favorite).map((a) => a.id)));

  // Modals & Menus
  const [openMenu, setOpenMenu] = useState<'file' | 'edit' | 'view' | null>(null);
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [savedProjects, setSavedProjects] = useState<StudioProject[]>([]);
  const [storageInfo, setStorageInfo] = useState<{ usageBytes: number; quotaBytes: number } | null>(null);
  const [vectorizerPayload, setVectorizerPayload] = useState<{ imageUrl?: string; name?: string } | null>(null);

  // Save state & toast
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty' | 'local'>('saved');
  const [projectHydrated, setProjectHydrated] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'warning' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const unifiedImportRef = useRef<HTMLInputElement | null>(null);
  const characterAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});

  // Splitter Dragging
  const [resizing, setResizing] = useState<'inspector' | 'timeline' | null>(null);

  const notify = useCallback((msg: string, tone: 'info' | 'warning' | 'error' = 'info') => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const persistProject = useCallback(async (projectToSave: StudioProject) => {
    const startingUpdatedAt = projectRef.current.id === projectToSave.id ? projectRef.current.updatedAt : null;
    const isStillCurrent = () =>
      projectRef.current.id === projectToSave.id && projectRef.current.updatedAt === startingUpdatedAt;
    const result = await saveProjectToDb(projectToSave);
    if (!isStillCurrent()) return result;
    if (!result.ok || result.warning) {
      setSaveStatus(!result.ok ? 'dirty' : 'local');
      return result;
    }

    // Undo can restore a media item whose upload was paused by a deletion tombstone.
    // Once its project reference is safely saved, retry pending local media uploads.
    if ((projectToSave.mediaItems || []).some((media) => !media.cloudAssetId)) {
      const sync = await syncPendingProjects();
      const refreshed = await loadProjectFromDb(projectToSave.id);
      if (!isStillCurrent()) return result;
      if (refreshed) {
        projectRef.current = refreshed;
        setProject(refreshed);
      }
      setSaveStatus(sync.pending > 0 || sync.failed > 0 ? 'local' : 'saved');
    } else {
      setSaveStatus('saved');
    }
    return result;
  }, []);

  // Load saved project & custom assets from IndexedDB on boot
  useEffect(() => {
    let mounted = true;
    (async () => {
      const startupSync = await syncPendingProjects();
      if (startupSync.conflicts > 0) {
        notify('A newer cloud version exists. Your local copy is preserved on this device; the cloud copy was not overwritten.', 'warning');
      }
      const assets = await listCustomAssetsFromDb();
      if (mounted) setCustomAssets(assets);

      const cloudProjects = await listProjectsFromDb();
      const lastId = getActiveProjectId() || cloudProjects[0]?.id || null;
      if (lastId) {
        const loaded = await loadProjectFromDb(lastId);
        if (mounted && loaded) {
          const sanitized = stripDeletedBaseCharacters(loaded);
          setProject(sanitized.project);
          if (sanitized.changed) {
            await persistProject(sanitized.project);
          }
          const pendingSyncCount = await getPendingProjectSyncCount();
          setSaveStatus(pendingSyncCount > 0 ? 'local' : 'saved');
        }
      }
      if (mounted) setProjectHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);


  // Retry durable local-first project saves whenever connectivity returns.
  useEffect(() => {
    const retryPendingCloudSync = async () => {
      setSaveStatus((current) => current === 'local' ? 'saving' : current);
      const activeProjectId = projectRef.current.id;
      const activeUpdatedAt = projectRef.current.updatedAt;
      const result = await syncPendingProjects();
      const refreshed = await loadProjectFromDb(activeProjectId);
      if (refreshed && projectRef.current.id === activeProjectId && projectRef.current.updatedAt === activeUpdatedAt && result.pending === 0 && result.failed === 0) {
        projectRef.current = refreshed;
        setProject(refreshed);
      }
      if (result.pending === 0 && result.failed === 0) {
        setSaveStatus((current) => current === 'dirty' ? current : 'saved');
        if (result.synced > 0) notify('Cloud sync restored. Your local changes are now backed up.', 'info');
      } else if (result.pending > 0 || result.failed > 0) {
        setSaveStatus((current) => current === 'dirty' ? current : 'local');
        if (result.conflicts > 0) {
          notify('A newer cloud version exists. Your local copy is preserved on this device; the cloud copy was not overwritten.', 'warning');
        } else if (result.failed > 0) {
          notify('Connection returned, but cloud sync is still pending. Your local changes remain saved on this device.', 'warning');
        }
      }
    };
    window.addEventListener('online', retryPendingCloudSync);
    return () => window.removeEventListener('online', retryPendingCloudSync);
  }, [notify]);

  // Persist panel layout preferences
  useEffect(() => {
    savePanelLayout(layout);
  }, [layout]);

  // Debounced IndexedDB autosave
  useEffect(() => {
    if (saveStatus !== 'dirty') return;
    const timer = window.setTimeout(async () => {
      setSaveStatus('saving');
      const res = await persistProject(project);
      if (res.ok) {
        setSaveStatus(res.warning ? 'local' : 'saved');
      } else {
        setSaveStatus('dirty');
        notify(res.error || 'Autosave failed — check browser storage quota.', 'error');
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [project, saveStatus, notify]);

  // Media asset tombstones are persisted with the project. Keep them while undo/redo
  // history can restore the media; once history is gone, delete the cloud object and
  // local Blob, then remove the tombstone from the saved project.
  useEffect(() => {
    if (!projectHydrated || saveStatus !== 'saved' || !(project.pendingMediaAssetDeletes || []).length) return;
    const retained = collectRetainedMediaReferences([project, ...historyPast, ...historyFuture], project.id);
    let cancelled = false;

    const cleanupDeletedMedia = async () => {
      const completedMediaIds = new Set<string>();
      for (const deletion of project.pendingMediaAssetDeletes || []) {
        if (cancelled) return;
        if (retained.mediaIds.has(deletion.mediaId) || (deletion.cloudAssetId && retained.cloudAssetIds.has(deletion.cloudAssetId))) continue;

        try {
          if (deletion.cloudAssetId) await deleteCloudProjectAsset(deletion.cloudAssetId, project.id);
          await deleteLocalMediaBlob(deletion.mediaId);
          completedMediaIds.add(deletion.mediaId);
        } catch {
          if (!cancelled) notify('A deleted media asset is still awaiting safe cleanup. It will be retried on the next save or reload.', 'warning');
        }
      }

      if (cancelled || completedMediaIds.size === 0) return;
      const latestProject = projectRef.current;
      if (latestProject.id !== project.id) return;
      const nextProject: StudioProject = {
        ...latestProject,
        pendingMediaAssetDeletes: (latestProject.pendingMediaAssetDeletes || []).filter((item) => !completedMediaIds.has(item.mediaId)),
        updatedAt: new Date().toISOString(),
      };
      const saved = await persistProject(nextProject);
      if (!saved.ok) {
        notify('Media files were cleaned, but the project cleanup record could not be saved yet.', 'warning');
        return;
      }
      const latest = projectRef.current;
      if (latest.id === project.id) {
        const cleanedProject: StudioProject = {
          ...latest,
          updatedAt: latest.updatedAt === project.updatedAt ? nextProject.updatedAt : latest.updatedAt,
          pendingMediaAssetDeletes: (latest.pendingMediaAssetDeletes || []).filter((item) => !completedMediaIds.has(item.mediaId)),
        };
        projectRef.current = cleanedProject;
        setProject(cleanedProject);
      }
    };

    void cleanupDeletedMedia().catch(() => {
      if (!cancelled) notify('Media cleanup could not finish. Referenced media and undo history were preserved.', 'warning');
    });
    return () => { cancelled = true; };
  }, [projectHydrated, project.id, project.mediaItems, project.audio.cloudAssetId, project.pendingMediaAssetDeletes, historyPast, historyFuture, saveStatus, notify, persistProject]);

  // Mutator with Undo/Redo snapshot history
  const mutateProject = useCallback((updater: (prev: StudioProject) => StudioProject, pushHistory = true) => {
    setProject((prev) => {
      if (pushHistory) {
        setHistoryPast((p) => [...p.slice(-30), prev]);
        setHistoryFuture([]);
      }
      const next = updater(prev);
      setSaveStatus('dirty');
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((f) => [project, ...f.slice(0, 30)]);
      setProject(previous);
      setSaveStatus('dirty');
      return past.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setHistoryPast((p) => [...p.slice(-30), project]);
      setProject(next);
      setSaveStatus('dirty');
      return future.slice(1);
    });
  }, [project]);

  const handleSelectShapeSingle = useCallback((id: string | null) => {
    setSelectedShapeId(id);
    setSelectedShapeIds(id ? [id] : []);
    if (id) setSelectedPropId(null);
  }, []);

  const handleSelectShapesMulti = useCallback((ids: string[]) => {
    setSelectedShapeIds(ids);
    setSelectedShapeId(ids.length > 0 ? ids[ids.length - 1] : null);
    if (ids.length > 0) setSelectedPropId(null);
  }, []);

  const handleSelectProp = useCallback((id: string | null) => {
    setSelectedPropId(id);
    if (id) {
      setSelectedShapeId(null);
      setSelectedShapeIds([]);
      setSelectedNodeIndices([]);
    }
  }, []);

  // Cascade delete is implemented as a pure project transformation so it can be regression-tested.
  const deleteObjectsAndAnimations = useCallback(
    (kind: 'shape' | 'prop' | 'layer' | 'media', ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      let removedTracks = 0;
      let removedKeyframes = 0;

      mutateProject((prev) => {
        const result = deleteObjectsAndAnimationsFromProject(prev, kind, ids);
        removedTracks = result.removedTracks;
        removedKeyframes = result.removedKeyframes;
        return result.project;
      }, true);

      if (kind === 'shape') {
        setSelectedShapeIds((prev) => prev.filter((id) => !idSet.has(id)));
        setSelectedShapeId((prev) => (prev && idSet.has(prev) ? null : prev));
        setSelectedNodeIndices([]);
      } else if (kind === 'prop') {
        setSelectedPropId((prev) => (prev && idSet.has(prev) ? null : prev));
      } else if (kind === 'layer') {
        setSelectedShapeId(null);
        setSelectedShapeIds([]);
        setSelectedNodeIndices([]);
      }

      if (removedTracks > 0) {
        notify(
          `Deleted ${ids.length} ${kind}${ids.length === 1 ? '' : 's'} + ${removedTracks} animation track(s) (${removedKeyframes} keyframe(s)).`,
          'info'
        );
      } else {
        notify(`Deleted ${ids.length} ${kind}${ids.length === 1 ? '' : 's'}.`, 'info');
      }
    },
    [mutateProject, notify]
  );

  const handleDuplicateSelected = useCallback(() => {
    const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const stamp = Date.now();
    const newIds: string[] = [];
    mutateProject((prev) => {
      const clones: VectorShape[] = [];
      prev.shapes.forEach((s, idx) => {
        if (!idSet.has(s.id)) return;
        const newId = `shp_${stamp}_${idx}_${Math.floor(Math.random() * 999)}`;
        newIds.push(newId);
        const clonedPoints = s.points?.map((pt) => ({
          ...pt,
          x: pt.x + 16,
          y: pt.y + 16,
          cx1: pt.cx1 !== undefined ? pt.cx1 + 16 : undefined,
          cy1: pt.cy1 !== undefined ? pt.cy1 + 16 : undefined,
          cx2: pt.cx2 !== undefined ? pt.cx2 + 16 : undefined,
          cy2: pt.cy2 !== undefined ? pt.cy2 + 16 : undefined,
        }));
        clones.push({
          ...s,
          id: newId,
          name: `${s.name} Copy`,
          x: s.x + 16,
          y: s.y + 16,
          points: clonedPoints,
          d: clonedPoints ? buildPathFromPoints(clonedPoints, Boolean(s.closed)) : s.d,
        });
      });
      return { ...prev, shapes: [...prev.shapes, ...clones] };
    }, true);
    if (newIds.length > 0) {
      setSelectedShapeIds(newIds);
      setSelectedShapeId(newIds[newIds.length - 1]);
      notify(`Duplicated ${newIds.length} shape(s).`, 'info');
    }
  }, [selectedShapeIds, selectedShapeId, mutateProject, notify]);

  const handleGroupSelected = useCallback(() => {
    const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
    if (ids.length < 2) {
      notify('Select 2 or more shapes (Shift/Ctrl+Click) to group.', 'warning');
      return;
    }
    const groupId = `grp_${Date.now()}`;
    const idSet = new Set(ids);
    mutateProject(
      (prev) => ({
        ...prev,
        shapes: prev.shapes.map((s) => (idSet.has(s.id) ? { ...s, groupId } : s)),
      }),
      true
    );
    notify(`Grouped ${ids.length} shapes.`, 'info');
  }, [selectedShapeIds, selectedShapeId, mutateProject, notify]);

  const handleUngroupSelected = useCallback(() => {
    const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    mutateProject(
      (prev) => ({
        ...prev,
        shapes: prev.shapes.map((s) => (idSet.has(s.id) ? { ...s, groupId: undefined } : s)),
      }),
      true
    );
    notify('Ungrouped selected shapes.', 'info');
  }, [selectedShapeIds, selectedShapeId, mutateProject, notify]);

  const handleAlignSelected = useCallback(
    (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
      const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      mutateProject((prev) => {
        const targets = prev.shapes.filter((s) => idSet.has(s.id));
        if (targets.length === 0) return prev;
        const minX = targets.length > 1 ? Math.min(...targets.map((t) => t.x)) : -160;
        const maxX = targets.length > 1 ? Math.max(...targets.map((t) => t.x + t.width)) : 160;
        const midX = targets.length > 1 ? (minX + maxX) / 2 : 0;
        const minY = targets.length > 1 ? Math.min(...targets.map((t) => t.y)) : -120;
        const maxY = targets.length > 1 ? Math.max(...targets.map((t) => t.y + t.height)) : (prev.settings.groundY ?? 190);
        const midY = targets.length > 1 ? (minY + maxY) / 2 : 0;

        return {
          ...prev,
          shapes: prev.shapes.map((s) => {
            if (!idSet.has(s.id)) return s;
            let dx = 0;
            let dy = 0;
            if (mode === 'left') dx = minX - s.x;
            else if (mode === 'center') dx = midX - (s.x + s.width / 2);
            else if (mode === 'right') dx = maxX - (s.x + s.width);
            else if (mode === 'top') dy = minY - s.y;
            else if (mode === 'middle') dy = midY - (s.y + s.height / 2);
            else if (mode === 'bottom') dy = maxY - (s.y + s.height);
            if (dx === 0 && dy === 0) return s;
            const nextPts = s.points?.map((pt) => ({
              ...pt,
              x: pt.x + dx,
              y: pt.y + dy,
              cx1: pt.cx1 !== undefined ? pt.cx1 + dx : undefined,
              cy1: pt.cy1 !== undefined ? pt.cy1 + dy : undefined,
              cx2: pt.cx2 !== undefined ? pt.cx2 + dx : undefined,
              cy2: pt.cy2 !== undefined ? pt.cy2 + dy : undefined,
            }));
            return {
              ...s,
              x: s.x + dx,
              y: s.y + dy,
              points: nextPts,
              d: nextPts ? buildPathFromPoints(nextPts, Boolean(s.closed)) : s.d,
            };
          }),
        };
      }, true);
      notify(`Aligned ${ids.length} shape(s) (${mode}).`, 'info');
    },
    [selectedShapeIds, selectedShapeId, mutateProject, notify]
  );

  const handleReorderSelected = useCallback(
    (dir: 'front' | 'back') => {
      const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      mutateProject((prev) => {
        const picked = prev.shapes.filter((s) => idSet.has(s.id));
        const rest = prev.shapes.filter((s) => !idSet.has(s.id));
        return { ...prev, shapes: dir === 'front' ? [...rest, ...picked] : [...picked, ...rest] };
      }, true);
      notify(`Moved selected shape(s) to ${dir}.`, 'info');
    },
    [selectedShapeIds, selectedShapeId, mutateProject, notify]
  );

  const handleResetSelectedTransform = useCallback(() => {
    const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    mutateProject(
      (prev) => ({
        ...prev,
        shapes: prev.shapes.map((s) =>
          idSet.has(s.id) ? { ...s, rotation: 0, opacity: 1 } : s
        ),
      }),
      true
    );
    notify('Reset selected shape rotation & opacity.', 'info');
  }, [selectedShapeIds, selectedShapeId, mutateProject, notify]);

  const handleDeleteSelectedShapes = useCallback(() => {
    const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
    if (ids.length > 0) deleteObjectsAndAnimations('shape', ids);
  }, [selectedShapeIds, selectedShapeId, deleteObjectsAndAnimations]);

  const handleUpdateProp = useCallback(
    (id: string, patch: Partial<ScenePropInstance>) => {
      mutateProject((prev) => ({
        ...prev,
        scene: {
          ...prev.scene,
          props: prev.scene.props.map((sp) => (sp.id === id ? { ...sp, ...patch } : sp)),
        },
      }));
    },
    [mutateProject]
  );

  const handleSelectSceneCharacter = useCallback((characterId: string) => {
    const character = getSceneCharacterById(projectRef.current, characterId);
    if (!character) return;
    setSelectedCharacterId(characterId);
    setSelectedBoneKey('torsoRot');
    setSelectedPartId(null);
    const belongsToCharacter = (track: AnimationTrack) =>
      track.characterId ? track.characterId === characterId : characterId === projectRef.current.character.id;
    const isCharacterTrack = (track: AnimationTrack) =>
      track.targetType === 'bone' || track.targetType === 'morph' || track.targetType === 'viseme';
    const firstTrack =
      projectRef.current.tracks.find((track) => belongsToCharacter(track) && isCharacterTrack(track)) ||
      projectRef.current.tracks.find(belongsToCharacter);
    setSelectedTrackId(firstTrack?.id ?? null);
    setSelectedKeyframeId(null);
    setSelectedKeyframes([]);
  }, []);

  const handleAddSceneCharacter = useCallback(() => {
    const source = getSceneCharacterById(projectRef.current, activeCharacterId);
    if (!source) return;
    const newId = `scene_char_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const nextNumber = (projectRef.current.scene.extraCharacters || []).length + 2;
    const sourceTrack = projectRef.current.tracks.find((track) => {
      const isCharacterTrack = track.targetType === 'bone' || track.targetType === 'morph' || track.targetType === 'viseme';
      if (!isCharacterTrack) return false;
      return track.characterId ? track.characterId === activeCharacterId : activeCharacterId === projectRef.current.character.id;
    });
    mutateProject((prev) => cloneSceneCharacter(prev, activeCharacterId, newId, `${source.name} ${nextNumber}`));
    setSelectedCharacterId(newId);
    setSelectedTrackId(sourceTrack ? `${newId}_${sourceTrack.id}` : null);
    setSelectedKeyframeId(null);
    setSelectedKeyframes([]);
    setSelectedBoneKey('torsoRot');
    notify(`Added independent character: ${source.name} ${nextNumber}.`, 'info');
  }, [activeCharacterId, mutateProject, notify]);

  const handleDeleteSceneCharacter = useCallback((characterId: string) => {
    const character = getSceneCharacterById(projectRef.current, characterId);
    if (!character || characterId === projectRef.current.character.id) return;
    mutateProject((prev) => deleteSceneCharacterFromProject(prev, characterId).project);
    if (selectedCharacterId === characterId) {
      setSelectedCharacterId(projectRef.current.character.id);
      setSelectedBoneKey('torsoRot');
    }
    setSelectedTrackId(null);
    setSelectedKeyframeId(null);
    setSelectedKeyframes([]);
    notify(`Deleted ${character.name} and its independent animation tracks.`, 'info');
  }, [selectedCharacterId, mutateProject, notify]);

  const handleDeleteProp = useCallback(
    (id: string) => {
      deleteObjectsAndAnimations('prop', [id]);
    },
    [deleteObjectsAndAnimations]
  );

  const handleKeyObjectTransform = useCallback(
    (ownerKind: 'shape' | 'prop', ownerId: string, prop: 'x' | 'y' | 'rotation', value: number, label: string) => {
      const targetKey = `${ownerId}:${prop}`;
      mutateProject((prev) => {
        const existing = prev.tracks.find((t) => t.ownerId === ownerId && t.targetKey === targetKey);
        if (existing) {
          const kfExists = existing.keyframes.some((k) => k.frame === currentFrame);
          return {
            ...prev,
            tracks: prev.tracks.map((t) =>
              t.id === existing.id
                ? {
                    ...t,
                    keyframes: kfExists
                      ? t.keyframes.map((k) => (k.frame === currentFrame ? { ...k, value } : k))
                      : [
                          ...t.keyframes,
                          { id: `kf_${Date.now()}`, frame: currentFrame, easing: 'easeInOut' as EasingType, value },
                        ].sort((a, b) => a.frame - b.frame),
                  }
                : t
            ),
          };
        }
        const newTrack: AnimationTrack = {
          id: `trk_obj_${Date.now()}_${Math.floor(Math.random() * 999)}`,
          name: `${label} (${prop.toUpperCase()})`,
          targetType: ownerKind,
          targetKey,
          ownerId,
          visible: true,
          locked: false,
          color: ownerKind === 'prop' ? '#63B3ED' : '#81C784',
          keyframes: [{ id: `kf_${Date.now()}`, frame: currentFrame, easing: 'easeInOut', value }],
        };
        return { ...prev, tracks: [...prev.tracks, newTrack] };
      }, true);
      notify(`Keyframed ${label} ${prop.toUpperCase()} = ${Math.round(value)} at frame ${currentFrame}.`, 'info');
    },
    [currentFrame, mutateProject, notify]
  );

  const handleManualSave = useCallback(async () => {
    setSaveStatus('saving');
    const res = await persistProject(project);
    if (res.ok) {
      setSaveStatus(res.warning ? 'local' : 'saved');
      if (!res.warning) {
        try {
          await createCloudProjectVersion(project, 'Manual save');
        } catch {
          // The project itself is safely saved; version history can retry on the next manual save.
        }
      }
      notify(res.warning ? `Saved locally. Cloud sync pending: ${res.warning}` : `Saved "${project.name}" to this device and the shared cloud workspace.`, res.warning ? 'warning' : 'info');
    } else {
      setSaveStatus('dirty');
      notify(res.error || 'Save failed.', 'error');
    }
  }, [project, notify]);

  const handleDownloadSourceZip = useCallback(async () => {
    if (isDownloadingZip) return;
    setIsDownloadingZip(true);
    try {
      const res = await fetch('/api/download-source-zip', { cache: 'no-store' });
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) detail = data.error;
        } catch {
          // ignore json parse error
        }
        notify(`Could not download source ZIP: ${detail}`, 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'royalty-2d-studio-source.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
      notify(`Downloaded royalty-2d-studio-source.zip (${sizeMb} MB).`, 'info');
    } catch {
      notify('Could not download source ZIP — server unavailable.', 'error');
    } finally {
      setIsDownloadingZip(false);
    }
  }, [isDownloadingZip, notify]);

  // Real-time requestAnimationFrame playback loop with proper cleanup
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();
    const frameDurationMs = 1000 / Math.max(6, project.settings.fps);

    const tick = (now: number) => {
      if (now - lastTime >= frameDurationMs) {
        lastTime = now;
        setCurrentFrame((f) => {
          if (f >= project.settings.endFrame) {
            if (loopPlayback) return project.settings.startFrame;
            setIsPlaying(false);
            return f;
          }
          return f + 1;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, loopPlayback, project.settings.fps, project.settings.startFrame, project.settings.endFrame]);

  // Sync every character's own audio source with the shared scene timeline.
  useEffect(() => {
    const audioStates = [
      [project.character.id, project.audio] as const,
      ...Object.entries(project.characterAudio || {}),
    ];
    const targetTime = Math.max(0, (currentFrame - 1) / Math.max(1, project.settings.fps));
    for (const [characterId, audio] of audioStates) {
      const element = characterAudioRefs.current[characterId];
      if (!element || !audio.audioUrl) {
        element?.pause();
        continue;
      }
      element.muted = audio.muted;
      element.volume = Math.max(0, Math.min(1, audio.volume));
      if (isPlaying) {
        if (Math.abs(element.currentTime - targetTime) > 0.3 && element.readyState >= 1) {
          element.currentTime = targetTime;
        }
        void element.play().catch(() => {
          // Autoplay policy fallback
        });
      } else {
        element.pause();
        if (element.readyState >= 1) element.currentTime = targetTime;
      }
    }
  }, [isPlaying, currentFrame, project.settings.fps, project.character.id, project.audio, project.characterAudio]);

  const handleSelectKeyframes = useCallback((items: Array<{ trackId: string; kfId: string }>) => {
    const dedup = new Map<string, { trackId: string; kfId: string }>();
    for (const it of items) dedup.set(`${it.trackId}::${it.kfId}`, it);
    const list = Array.from(dedup.values());
    setSelectedKeyframes(list);
    if (list.length > 0) {
      const last = list[list.length - 1];
      setSelectedTrackId(last.trackId);
      setSelectedKeyframeId(last.kfId);
    } else {
      setSelectedKeyframeId(null);
    }
  }, []);

  const handleUpdateKeyframe = useCallback(
    (trackId: string, kfId: string, patch: Partial<Keyframe>) => {
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => {
          if (t.id !== trackId || t.locked) return t;
          const target = t.keyframes.find((k) => k.id === kfId);
          if (!target) return t;
          const nextFrame =
            patch.frame !== undefined
              ? Math.min(prev.settings.endFrame, Math.max(prev.settings.startFrame, Math.round(patch.frame)))
              : target.frame;
          const cleaned = t.keyframes
            .filter((k) => (patch.frame !== undefined && k.id !== kfId ? k.frame !== nextFrame : true))
            .map((k) => (k.id === kfId ? { ...k, ...patch, frame: nextFrame } : k))
            .sort((a, b) => a.frame - b.frame);
          return { ...t, keyframes: cleaned };
        }),
      }), true);
    },
    [mutateProject]
  );

  const handleMoveKeyframes = useCallback(
    (items: Array<{ trackId: string; kfId: string }>, deltaFrames: number) => {
      if (items.length === 0 || deltaFrames === 0) return;
      const selectedByTrack = new Map<string, Set<string>>();
      for (const it of items) {
        if (!selectedByTrack.has(it.trackId)) selectedByTrack.set(it.trackId, new Set());
        selectedByTrack.get(it.trackId)!.add(it.kfId);
      }
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => {
          const kfIds = selectedByTrack.get(t.id);
          if (!kfIds || t.locked) return t;
          const movedFrames = new Set<number>();
          const moved = t.keyframes.map((k) => {
            if (!kfIds.has(k.id)) return k;
            const nf = Math.min(prev.settings.endFrame, Math.max(prev.settings.startFrame, Math.round(k.frame + deltaFrames)));
            movedFrames.add(nf);
            return { ...k, frame: nf };
          });
          const kept = moved.filter((k) => kfIds.has(k.id) || !movedFrames.has(k.frame));
          const finalByFrame = new Map<number, Keyframe>();
          for (const k of kept) finalByFrame.set(k.frame, k);
          return { ...t, keyframes: Array.from(finalByFrame.values()).sort((a, b) => a.frame - b.frame) };
        }),
      }), true);
    },
    [mutateProject]
  );

  const handleDeleteKeyframes = useCallback(
    (items: Array<{ trackId: string; kfId: string }>) => {
      if (items.length === 0) return;
      const selectedByTrack = new Map<string, Set<string>>();
      for (const it of items) {
        if (!selectedByTrack.has(it.trackId)) selectedByTrack.set(it.trackId, new Set());
        selectedByTrack.get(it.trackId)!.add(it.kfId);
      }
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => {
          const kfIds = selectedByTrack.get(t.id);
          if (!kfIds || t.locked) return t;
          return { ...t, keyframes: t.keyframes.filter((k) => !kfIds.has(k.id)) };
        }),
      }), true);
      setSelectedKeyframes([]);
      setSelectedKeyframeId(null);
      notify(`Deleted ${items.length} keyframe${items.length === 1 ? '' : 's'}.`, 'info');
    },
    [mutateProject, notify]
  );

  const handleSetKeyframesEasing = useCallback(
    (items: Array<{ trackId: string; kfId: string }>, easing: EasingType) => {
      if (items.length === 0) return;
      const selectedByTrack = new Map<string, Set<string>>();
      for (const it of items) {
        if (!selectedByTrack.has(it.trackId)) selectedByTrack.set(it.trackId, new Set());
        selectedByTrack.get(it.trackId)!.add(it.kfId);
      }
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => {
          const kfIds = selectedByTrack.get(t.id);
          if (!kfIds || t.locked) return t;
          return {
            ...t,
            keyframes: t.keyframes.map((k) => (kfIds.has(k.id) ? { ...k, easing } : k)),
          };
        }),
      }), true);
    },
    [mutateProject]
  );

  const handleDuplicateKeyframes = useCallback(
    (items: Array<{ trackId: string; kfId: string }>) => {
      if (items.length === 0) return;
      const created: Array<{ trackId: string; kfId: string }> = [];
      const selectedByTrack = new Map<string, Set<string>>();
      for (const it of items) {
        if (!selectedByTrack.has(it.trackId)) selectedByTrack.set(it.trackId, new Set());
        selectedByTrack.get(it.trackId)!.add(it.kfId);
      }
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => {
          const kfIds = selectedByTrack.get(t.id);
          if (!kfIds || t.locked) return t;
          const used = new Set(t.keyframes.map((k) => k.frame));
          const additions: Keyframe[] = [];
          for (const src of t.keyframes) {
            if (!kfIds.has(src.id)) continue;
            let targetF = Math.min(prev.settings.endFrame, src.frame + 2);
            while (used.has(targetF) && targetF < prev.settings.endFrame) targetF += 1;
            if (used.has(targetF)) {
              targetF = Math.max(prev.settings.startFrame, src.frame - 1);
              while (used.has(targetF) && targetF > prev.settings.startFrame) targetF -= 1;
            }
            if (used.has(targetF)) continue;
            used.add(targetF);
            const dupId = `kf_${Date.now()}_${Math.floor(Math.random() * 99999)}`;
            created.push({ trackId: t.id, kfId: dupId });
            additions.push({
              id: dupId,
              frame: targetF,
              value: src.value,
              easing: src.easing,
              handleIn: src.handleIn ? { ...src.handleIn } : undefined,
              handleOut: src.handleOut ? { ...src.handleOut } : undefined,
              handlesBroken: src.handlesBroken,
            });
          }
          if (additions.length === 0) return t;
          return { ...t, keyframes: [...t.keyframes, ...additions].sort((a, b) => a.frame - b.frame) };
        }),
      }), true);
      if (created.length > 0) {
        setSelectedKeyframes(created);
        setSelectedTrackId(created[created.length - 1].trackId);
        setSelectedKeyframeId(created[created.length - 1].kfId);
        notify(`Duplicated ${created.length} keyframe${created.length === 1 ? '' : 's'}.`, 'info');
      } else {
        notify('No open frame available to duplicate keyframe(s).', 'warning');
      }
    },
    [mutateProject, notify]
  );

  const handleDuplicateKeyframe = useCallback(
    (trackId: string, kfId: string) => {
      handleDuplicateKeyframes([{ trackId, kfId }]);
    },
    [handleDuplicateKeyframes]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleManualSave();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (timelineFocused) {
          const allKeys: Array<{ trackId: string; kfId: string }> = [];
          for (const t of project.tracks) {
            if (t.locked) continue;
            for (const k of t.keyframes) allKeys.push({ trackId: t.id, kfId: k.id });
          }
          handleSelectKeyframes(allKeys);
          notify(`Selected all ${allKeys.length} keyframe(s).`, 'info');
        } else {
          const allIds = project.shapes.filter((s) => s.visible && !s.locked).map((s) => s.id);
          setSelectedShapeIds(allIds);
          setSelectedShapeId(allIds.length > 0 ? allIds[allIds.length - 1] : null);
          setSelectedPropId(null);
          notify(`Selected all ${allIds.length} shape(s).`, 'info');
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (timelineFocused && selectedKeyframes.length > 0) {
          handleDuplicateKeyframes(selectedKeyframes);
        } else {
          handleDuplicateSelected();
        }
      } else if (e.key === 'Escape') {
        if (timelineFocused) {
          setSelectedKeyframes([]);
          setSelectedKeyframeId(null);
        } else {
          setSelectedShapeId(null);
          setSelectedShapeIds([]);
          setSelectedNodeIndices([]);
          setSelectedPropId(null);
          setSelectedKeyframes([]);
          setSelectedKeyframeId(null);
        }
      } else if (timelineFocused && selectedKeyframes.length > 0 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        handleMoveKeyframes(selectedKeyframes, e.key === 'ArrowLeft' ? -step : step);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (timelineFocused && selectedKeyframes.length > 0) {
          e.preventDefault();
          handleDeleteKeyframes(selectedKeyframes);
        } else if (activeTool === 'select_points' && selectedShapeId && selectedNodeIndices.length > 0) {
          e.preventDefault();
          const shape = project.shapes.find((s) => s.id === selectedShapeId);
          if (!shape) return;
          const { points, closed } = ensureShapePoints(shape);
          const toRemove = new Set(selectedNodeIndices);
          const remaining = points.filter((_, idx) => !toRemove.has(idx));
          if (remaining.length < 2) {
            deleteObjectsAndAnimations('shape', [selectedShapeId]);
          } else {
            const nextClosed = remaining.length >= 3 ? closed : false;
            const bounds = getPointsBounds(remaining);
            const nextD = buildPathFromPoints(remaining, nextClosed);
            mutateProject(
              (p) => ({
                ...p,
                shapes: p.shapes.map((s) =>
                  s.id === selectedShapeId
                    ? {
                        ...s,
                        type: 'path',
                        points: remaining,
                        closed: nextClosed,
                        d: nextD,
                        x: bounds.x,
                        y: bounds.y,
                        width: bounds.width,
                        height: bounds.height,
                      }
                    : s
                ),
              }),
              true
            );
            setSelectedNodeIndices([]);
            notify(`Deleted ${toRemove.size} point${toRemove.size === 1 ? '' : 's'}.`, 'info');
          }
        } else if (selectedPropId) {
          e.preventDefault();
          deleteObjectsAndAnimations('prop', [selectedPropId]);
        } else if (selectedShapeIds.length > 0 || selectedShapeId) {
          e.preventDefault();
          const ids = selectedShapeIds.length > 0 ? selectedShapeIds : selectedShapeId ? [selectedShapeId] : [];
          deleteObjectsAndAnimations('shape', ids);
        }
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'v') setActiveTool('select');
        else if (k === 'a') setActiveTool('select_points');
        else if (k === 'p') setActiveTool('pen');
        else if (k === 'n') setActiveTool('pencil');
        else if (k === 'b') setActiveTool('brush');
        else if (k === 'e') setActiveTool('eraser');
        else if (k === 'g') setActiveTool('fill');
        else if (k === 'i') setActiveTool('eyedropper');
        else if (k === 'r') {
          if (selectedShapeIds.length > 0 || selectedShapeId) {
            handleResetSelectedTransform();
          } else {
            mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({ ...character, pose: { ...DEFAULT_POSE } })));
            notify('Reset active pose parameters (R).', 'info');
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleManualSave,
    handleDuplicateSelected,
    handleResetSelectedTransform,
    handleSelectKeyframes,
    handleDuplicateKeyframes,
    handleDeleteKeyframes,
    handleMoveKeyframes,
    deleteObjectsAndAnimations,
    activeTool,
    selectedShapeId,
    selectedShapeIds,
    selectedPropId,
    selectedNodeIndices,
    selectedKeyframes,
    timelineFocused,
    project.shapes,
    project.tracks,
    activeCharacterId,
    mutateProject,
    notify,
  ]);

  // Splitter Drag Listener
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      if (resizing === 'inspector') {
        const w = Math.min(460, Math.max(250, window.innerWidth - e.clientX));
        setLayout((l) => ({ ...l, inspectorWidth: w, inspectorCollapsed: false }));
      } else if (resizing === 'timeline') {
        const h = Math.min(380, Math.max(135, window.innerHeight - e.clientY));
        setLayout((l) => ({ ...l, timelineHeight: h, timelineCollapsed: false }));
      }
    };
    const onUp = () => setResizing(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizing]);

  const evaluatedCharacter = useMemo(
    () => evaluateCharacterAtFrame(project, currentFrame, activeCharacterId),
    [project, currentFrame, activeCharacterId]
  );

  const evaluatedExtraCharacters = useMemo(
    () => [project.character, ...(project.scene.extraCharacters || [])]
      .filter((character) => character.id !== activeCharacterId)
      .map((character) => evaluateCharacterAtFrame(project, currentFrame, character.id)),
    [project, currentFrame, activeCharacterId]
  );

  const timelineProject = useMemo(
    () => ({
      ...project,
      tracks: project.tracks.filter((track) =>
        track.characterId ? track.characterId === activeCharacterId : activeCharacterId === project.character.id
      ),
    }),
    [project, activeCharacterId]
  );

  const activeCharacterProject = useMemo(
    () => ({
      ...project,
      character: activeCharacter,
      audio: getCharacterAudioState(project, activeCharacterId),
    }),
    [project, activeCharacter, activeCharacterId]
  );

  const prevGhostCharacter = useMemo(
    () =>
      project.settings.showOnionSkin && currentFrame > project.settings.startFrame
        ? evaluateCharacterAtFrame(project, Math.max(project.settings.startFrame, currentFrame - project.settings.onionBefore))
        : null,
    [project, currentFrame]
  );

  const nextGhostCharacter = useMemo(
    () =>
      project.settings.showOnionSkin && currentFrame < project.settings.endFrame
        ? evaluateCharacterAtFrame(project, Math.min(project.settings.endFrame, currentFrame + project.settings.onionAfter))
        : null,
    [project, currentFrame]
  );

  const allAssets = useMemo(() => {
    return [...customAssets, ...INITIAL_ASSETS].map((a) => ({
      ...a,
      favorite: favoriteIds.has(a.id),
    }));
  }, [customAssets, favoriteIds]);

  const openProjectsModal = async () => {
    const list = await listProjectsFromDb();
    setSavedProjects(list);
    const est = await estimateStorageUsage();
    setStorageInfo(est);
    setShowProjectsModal(true);
    setOpenMenu(null);
  };

  const handleImportProjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      const validated = validateProjectImport(json);
      if (!validated.ok || !validated.project) {
        notify(validated.error || 'Invalid project JSON file.', 'error');
        return;
      }
      const sanitized = stripDeletedBaseCharacters(validated.project);
      setProject(sanitized.project);
      await persistProject(sanitized.project);
      setHistoryPast([]);
      setHistoryFuture([]);
      setShowProjectsModal(false);
      notify(`Imported project "${sanitized.project.name}".`, 'info');
    } catch {
      notify('Could not parse project JSON file.', 'error');
    }
    e.target.value = '';
  };

  // Unified Multi-Format Importer: SVG, EPS, AI, PDF, PNG/JPG/WebP/GIF, MP4/MOV/WebM, MP3/WAV/OGG/M4A, JSON
  const handleUnifiedImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const vecLayer = project.layers.find((l) => l.kind === 'vector') || project.layers[0];
    const defaultLayerId = vecLayer?.id || 'lyr_vec';

    for (const file of files) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      try {
        if (ext === 'svg') {
          const raw = await file.text();
          const { safeSvg, warnings } = sanitizeSvg(raw);
          if (!safeSvg) {
            notify(`Could not parse SVG "${file.name}".`, 'error');
            continue;
          }
          const parsedShapes = parseSvgToVectorShapes(safeSvg, defaultLayerId);
          if (parsedShapes.length > 0) {
            mutateProject((p) => ({
              ...p,
              shapes: [...p.shapes, ...parsedShapes],
            }));
            setSelectedShapeId(parsedShapes[0].id);
            setSelectedNodeIndices([]);
            setWorkspace('draw');
            setActiveTool('select_points');
            notify(
              `Imported ${parsedShapes.length} editable vector shape(s) from "${file.name}".${warnings.length ? ` (${warnings[0]})` : ''}`,
              warnings.length ? 'warning' : 'info'
            );
          } else {
            const rawAsset: AssetRecord = {
              id: `imp_${Date.now()}`,
              name: file.name,
              category: 'props',
              subcategory: 'Imported SVG',
              kind: 'imported_svg',
              source: 'User Import',
              license: 'User Owned',
              tags: ['svg', 'imported'],
              favorite: false,
              collections: [],
              dimensions: { width: 180, height: 180 },
              rigReady: false,
              views: ['front', 'three_quarter', 'side', 'back', 'top'],
              fileFormat: 'SVG',
              svgContent: safeSvg,
              autoConvertEnabled: true,
              createdAt: new Date().toISOString(),
            };
            // Keep the complete sanitized SVG intact when it cannot be represented as editable nodes.
            // Partial conversion would silently discard unsupported path commands or subpaths.
            const finalAsset = rawAsset;
            const placed = buildGroundedSceneProp(
              finalAsset,
              project.settings.groundY ?? 190,
              project.settings.autoGroundAssets !== false,
              0
            );
            mutateProject((p) => ({
              ...p,
              scene: {
                ...p.scene,
                props: [...p.scene.props, placed],
              },
            }));
            setSelectedPropId(placed.id);
            setWorkspace('scene');
            notify(
              `Preserved "${file.name}" as a complete SVG scene asset. Its geometry was not converted into editable nodes.`,
              'warning'
            );
          }
        } else if (ext === 'mp4' || ext === 'mov' || ext === 'webm') {
          const url = URL.createObjectURL(file);
          const itemId = `med_vid_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
          const probe = document.createElement('video');
          probe.preload = 'metadata';
          probe.src = url;
          const canPlay = probe.canPlayType(file.type || (ext === 'mov' ? 'video/quicktime' : `video/${ext}`));

          await new Promise<void>((resolve) => {
            const timeout = window.setTimeout(() => resolve(), 1500);
            probe.onloadedmetadata = () => {
              window.clearTimeout(timeout);
              resolve();
            };
            probe.onerror = () => {
              window.clearTimeout(timeout);
              resolve();
            };
          });

          const dur = Number.isFinite(probe.duration) ? Number(probe.duration.toFixed(2)) : undefined;
          await saveLocalMediaBlob(project.id, itemId, file, 'project-files');
          let cloudAssetId: string | undefined;
          try {
            await persistProject(project);
            cloudAssetId = (await uploadCloudFile(file, 'project-files', project.id)).id;
            await markLocalMediaUploaded(itemId, cloudAssetId);
          } catch (err) {
            notify(`Video imported locally; cloud copy could not be uploaded: ${err instanceof Error ? err.message : 'upload failed'}`, 'warning');
          }
          const newItem: ImportedMediaItem = {
            id: itemId,
            cloudAssetId,
            name: file.name,
            kind: 'video',
            mimeType: file.type || `video/${ext}`,
            objectUrl: url,
            durationSec: dur,
            width: probe.videoWidth || undefined,
            height: probe.videoHeight || undefined,
            visible: true,
            opacity: 0.9,
            x: 0,
            y: 0,
            scale: 1,
            muted: false,
            notes:
              ext === 'mov' && !canPlay
                ? 'QuickTime codec may not decode natively in this browser — convert to H.264 MP4/WebM if preview is blank.'
                : 'Synced to timeline playback (session media).',
          };
          mutateProject((p) => {
            const neededEnd = dur ? Math.min(600, Math.max(p.settings.endFrame, Math.ceil(dur * p.settings.fps))) : p.settings.endFrame;
            return {
              ...p,
              settings: { ...p.settings, endFrame: neededEnd },
              mediaItems: [...(p.mediaItems || []), newItem],
            };
          });
          setWorkspace('draw');
          notify(
            `Imported video "${file.name}"${dur ? ` (${dur}s)` : ''}.${ext === 'mov' && !canPlay ? ' Note: browser MOV codec support may be limited.' : ''}`,
            ext === 'mov' && !canPlay ? 'warning' : 'info'
          );
        } else if (ext === 'mp3' || ext === 'wav' || ext === 'ogg' || ext === 'm4a') {
          const arrayBuf = await file.arrayBuffer();
          const audioUrl = URL.createObjectURL(file);
          const ctx = new AudioContext();
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          const ch = decoded.getChannelData(0);
          const buckets = 180;
          const blockSize = Math.max(1, Math.floor(ch.length / buckets));
          const peaks: number[] = [];
          for (let i = 0; i < buckets; i++) {
            let maxVal = 0;
            const start = i * blockSize;
            for (let j = 0; j < blockSize && start + j < ch.length; j++) {
              maxVal = Math.max(maxVal, Math.abs(ch[start + j]));
            }
            peaks.push(Math.min(1, maxVal));
          }
          await ctx.close();
          const dur = Number(decoded.duration.toFixed(2));
          const audioItemId = `med_aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
          await saveLocalMediaBlob(project.id, audioItemId, file, 'audio-assets');
          let cloudAssetId: string | undefined;
          try {
            await persistProject(project);
            cloudAssetId = (await uploadCloudFile(file, 'audio-assets', project.id)).id;
            await markLocalMediaUploaded(audioItemId, cloudAssetId);
          } catch (err) {
            notify(`Audio imported locally; cloud copy could not be uploaded: ${err instanceof Error ? err.message : 'upload failed'}`, 'warning');
          }
          const audioItem: ImportedMediaItem = {
            id: audioItemId,
            cloudAssetId,
            name: file.name,
            kind: 'audio',
            mimeType: file.type || `audio/${ext}`,
            objectUrl: audioUrl,
            durationSec: dur,
            samplePeaks: peaks,
            visible: true,
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            muted: false,
            notes: 'Decoded waveform & synced to timeline playback (session media).',
          };
          mutateProject((p) => ({
            ...updateCharacterAudioState(p, activeCharacterId, {
              fileName: file.name,
              durationSec: dur,
              samplePeaks: peaks,
              markers: [],
              audioUrl,
              cloudAssetId,
              mediaItemId: audioItemId,
              muted: false,
            }),
            mediaItems: [...(p.mediaItems || []), audioItem],
          }));
          notify(`Imported audio "${file.name}" (${dur}s) & decoded waveform.`, 'info');
        } else if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp' || ext === 'gif') {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('File read failed'));
            reader.readAsDataURL(file);
          });
          const refLayer: VectorLayer = {
            id: `lyr_ref_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            name: `Ref: ${file.name}`,
            visible: true,
            locked: false,
            opacity: 0.9,
            blendMode: 'normal',
            order: project.layers.length + 1,
            kind: 'reference',
            imageDataUrl: dataUrl,
          };
          mutateProject((p) => ({ ...p, layers: [refLayer, ...p.layers] }));
          notify(`Imported image "${file.name}" as reference layer.`, 'info');
        } else if (ext === 'json') {
          const json = JSON.parse(await file.text());
          const validated = validateProjectImport(json);
          if (!validated.ok || !validated.project) {
            notify(validated.error || 'Invalid project JSON file.', 'error');
            continue;
          }
          const sanitized = stripDeletedBaseCharacters(validated.project);
          setProject(sanitized.project);
          await persistProject(sanitized.project);
          setHistoryPast([]);
          setHistoryFuture([]);
          notify(`Imported project "${sanitized.project.name}".`, 'info');
        } else if (ext === 'ai' || ext === 'eps' || ext === 'pdf') {
          const docItem: ImportedMediaItem = {
            id: `med_doc_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            name: file.name,
            kind: 'document',
            mimeType: file.type || `application/${ext}`,
            visible: true,
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            notes: `Attached ${ext.toUpperCase()} file. Export as SVG to edit individual Bézier nodes directly inside the viewport.`,
          };
          mutateProject((p) => ({ ...p, mediaItems: [...(p.mediaItems || []), docItem] }));
          notify(`Imported "${file.name}" metadata. Export as SVG to edit individual vector nodes.`, 'warning');
        } else {
          notify(`Unsupported format ".${ext}" — try SVG, AI, EPS, PDF, PNG/JPG/WebP, MP4, MOV, MP3, WAV, or JSON.`, 'warning');
        }
      } catch {
        notify(`Could not import "${file.name}".`, 'error');
      }
    }
    e.target.value = '';
  };

  const handleAddAttachment = (accessoryId: AccessoryId, customLabel?: string) => {
    const anchor: AnchorId =
      accessoryId === 'earrings_hoop' ? 'ear_l' :
      accessoryId === 'glasses' || accessoryId === 'hair_bow' || accessoryId === 'cap' ? 'head_center' :
      accessoryId === 'necklace' || accessoryId === 'scarf' ? 'neck' :
      accessoryId === 'satchel' ? 'shoulder_r' : 'chest';
    const att: SmartAttachment = {
      id: `att_${Date.now()}`,
      accessoryId,
      label: customLabel || accessoryId.replace('_', ' '),
      anchor,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      scale: 1,
      fitMode: 'auto',
      locked: false,
      visible: true,
      inheritRotation: true,
      inheritScale: true,
      inheritDeformation: false,
      color: accessoryId === 'earrings_hoop' || accessoryId === 'necklace' ? '#D6B64C' : '#7E4BA6',
    };
    mutateProject((prev) => updateSceneCharacterById(prev, activeCharacterId, (character) => ({
      ...character,
      attachments: [...character.attachments, att],
    })));
    notify(`Auto-fitted ${att.label} to ${anchor} anchor.`, 'info');
  };

  const handleRenderFrameSvg = useCallback(
    async (frame: number): Promise<string> => {
      const charVisible = project.layers.some((l) => l.kind === 'character' && l.visible);
      const charAtFrame = evaluateCharacterAtFrame(project, frame);
      const markup = renderToStaticMarkup(
        <svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="-480 -300 960 600">
          {project.scene.props
            .filter((pr) => pr.opacity > 0)
            .map((pr) => {
              const kf = evaluateObjectTransformAtFrame(project.tracks, pr.id, pr.x, pr.y, pr.rotation, frame);
              return (
                <g
                  key={pr.id}
                  transform={`translate(${kf.x}, ${kf.y}) rotate(${kf.rotation}) scale(${pr.scale})`}
                  opacity={pr.opacity}
                >
                  {pr.imageDataUrl && (
                    <image href={pr.imageDataUrl} x="-90" y="-90" width="180" height="180" preserveAspectRatio="xMidYMid meet" />
                  )}
                </g>
              );
            })}
          {charVisible && (
            <g transform="translate(0, 48)">
              <CharacterSvg character={charAtFrame} view={activeView} />
            </g>
          )}
          {project.shapes
            .filter((s) => s.visible)
            .map((s) => {
              const kf = evaluateObjectTransformAtFrame(project.tracks, s.id, s.x, s.y, s.rotation || 0, frame);
              const cx = s.x + s.width / 2;
              const cy = s.y + s.height / 2;
              const transform =
                kf.dx !== 0 || kf.dy !== 0 || kf.rotation !== 0
                  ? `translate(${kf.dx.toFixed(1)}, ${kf.dy.toFixed(1)}) rotate(${kf.rotation.toFixed(1)}, ${cx}, ${cy})`
                  : undefined;
              const { points, closed } = ensureShapePoints(s);
              const d = s.points && s.points.length > 0 ? buildPathFromPoints(s.points, Boolean(s.closed)) : s.d || buildPathFromPoints(points, closed);
              return (
                <path
                  key={s.id}
                  d={d}
                  fill={s.fill}
                  stroke={s.stroke}
                  strokeWidth={s.strokeWidth}
                  opacity={s.opacity}
                  transform={transform}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
        </svg>
      );
      return markup;
    },
    [project, activeView]
  );

  const handleRenderViewSvg = useCallback(
    async (view: TurnaroundView): Promise<string> => {
      const charAtFrame = evaluateCharacterAtFrame(project, currentFrame);
      return renderToStaticMarkup(
        <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="-150 -210 300 410">
          <CharacterSvg character={charAtFrame} view={view} />
        </svg>
      );
    },
    [project, currentFrame]
  );

  const handleSyncAudioMarkers = () => {
    const activeAudio = getCharacterAudioState(project, activeCharacterId);
    const kfs = activeAudio.markers.map((m, i) => ({
      id: `lip_kf_${activeCharacterId}_${i}_${m.frame}`,
      frame: m.frame,
      easing: 'step' as EasingType,
      value: m.viseme,
    }));
    const newTrackId = `trk_lipsync_${activeCharacterId}_${Date.now()}`;
    mutateProject((prev) => {
      const others = prev.tracks.filter((track) => {
        if (track.targetType !== 'viseme') return true;
        return track.characterId
          ? track.characterId !== activeCharacterId
          : activeCharacterId !== prev.character.id;
      });
      return {
        ...prev,
        tracks: [
          ...others,
          {
            id: newTrackId,
            name: `${activeCharacter.name} Audio Lip-Sync`,
            targetType: 'viseme',
            targetKey: 'viseme',
            ...(activeCharacterId === prev.character.id ? {} : { characterId: activeCharacterId }),
            visible: true,
            locked: false,
            color: '#E07A5F',
            keyframes: kfs,
          },
        ],
      };
    });
    setSelectedTrackId(newTrackId);
    notify(`Synced ${kfs.length} viseme keyframes for ${activeCharacter.name}.`, 'info');
  };

  const handleAddKeyframe = (trackId?: string) => {
    const targetId = trackId || selectedTrackId || timelineProject.tracks[0]?.id;
    if (!targetId) return;
    mutateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => {
        if (t.id !== targetId || t.locked) return t;
        const character = getSceneCharacterById(prev, activeCharacterId);
        if (!character) return t;
        let val: number | string = 0;
        if (t.targetType === 'bone') {
          val = character.pose[t.targetKey as keyof typeof character.pose] ?? 0;
        } else if (t.targetType === 'morph') {
          val = character.morphs[t.targetKey as keyof typeof character.morphs] ?? 0;
        } else if (t.targetType === 'shape') {
          const ownerId = t.ownerId || t.targetKey.split(':')[0];
          const prop = t.targetKey.split(':')[1] || 'x';
          const shp = prev.shapes.find((s) => s.id === ownerId);
          val = shp ? (prop === 'y' ? shp.y : prop === 'rotation' ? shp.rotation || 0 : shp.x) : 0;
        } else if (t.targetType === 'prop') {
          const ownerId = t.ownerId || t.targetKey.split(':')[0];
          const prop = t.targetKey.split(':')[1] || 'x';
          const pr = prev.scene.props.find((p) => p.id === ownerId);
          val = pr ? (prop === 'y' ? pr.y : prop === 'rotation' ? pr.rotation || 0 : pr.x) : 0;
        } else {
          val = character.viseme;
        }
        const existing = t.keyframes.find((k) => k.frame === currentFrame);
        if (existing) {
          return {
            ...t,
            keyframes: t.keyframes.map((k) => (k.frame === currentFrame ? { ...k, value: val } : k)),
          };
        }
        return {
          ...t,
          keyframes: [
            ...t.keyframes,
            { id: `kf_${Date.now()}_${Math.floor(Math.random() * 999)}`, frame: currentFrame, easing: 'easeInOut' as EasingType, value: val },
          ].sort((a, b) => a.frame - b.frame),
        };
      }),
    }));
  };

  const handleAddKeyframeAtFrame = useCallback(
    (trackId: string, frame: number, value: number | string, easing: EasingType = 'easeInOut') => {
      const clampedF = Math.min(project.settings.endFrame, Math.max(project.settings.startFrame, Math.round(frame)));
      const newKfId = `kf_${Date.now()}_${Math.floor(Math.random() * 999)}`;
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => {
          if (t.id !== trackId || t.locked) return t;
          const exists = t.keyframes.some((k) => k.frame === clampedF);
          return {
            ...t,
            keyframes: exists
              ? t.keyframes.map((k) => (k.frame === clampedF ? { ...k, value, easing } : k))
              : [...t.keyframes, { id: newKfId, frame: clampedF, value, easing }].sort((a, b) => a.frame - b.frame),
          };
        }),
      }), true);
      setSelectedTrackId(trackId);
      setSelectedKeyframeId(newKfId);
    },
    [project.settings.startFrame, project.settings.endFrame, mutateProject]
  );


  const handlePasteKeyframes = useCallback(
    (
      clips: Array<{ trackId: string; frameOffset: number; value: number | string; easing: EasingType; handleIn?: Keyframe['handleIn']; handleOut?: Keyframe['handleOut']; handlesBroken?: boolean }>,
      anchorFrame: number,
      fallbackTrackId?: string
    ) => {
      if (clips.length === 0) return;
      const created: Array<{ trackId: string; kfId: string }> = [];
      mutateProject((prev) => {
        const visibleTrackIds = new Set(timelineProject.tracks.map((track) => track.id));
        const fallbackId = fallbackTrackId && visibleTrackIds.has(fallbackTrackId)
          ? fallbackTrackId
          : timelineProject.tracks[0]?.id;
        const byTrack = new Map<string, typeof clips>();
        for (const c of clips) {
          const destId = visibleTrackIds.has(c.trackId) ? c.trackId : fallbackId;
          if (!destId) continue;
          if (!byTrack.has(destId)) byTrack.set(destId, []);
          byTrack.get(destId)!.push(c);
        }
        return {
          ...prev,
          tracks: prev.tracks.map((t) => {
            const list = byTrack.get(t.id);
            if (!list || t.locked) return t;
            const nextMap = new Map<number, Keyframe>();
            for (const k of t.keyframes) nextMap.set(k.frame, k);
            for (const c of list) {
              const targetF = Math.min(prev.settings.endFrame, Math.max(prev.settings.startFrame, Math.round(anchorFrame + c.frameOffset)));
              const existing = nextMap.get(targetF);
              const kfId = existing ? existing.id : `kf_${Date.now()}_${Math.floor(Math.random() * 99999)}`;
              created.push({ trackId: t.id, kfId });
              nextMap.set(targetF, {
                id: kfId,
                frame: targetF,
                value: c.value,
                easing: c.easing,
                handleIn: c.handleIn ? { ...c.handleIn } : undefined,
                handleOut: c.handleOut ? { ...c.handleOut } : undefined,
                handlesBroken: c.handlesBroken,
              });
            }
            return { ...t, keyframes: Array.from(nextMap.values()).sort((a, b) => a.frame - b.frame) };
          }),
        };
      }, true);
      if (created.length > 0) {
        setSelectedKeyframes(created);
        setSelectedTrackId(created[created.length - 1].trackId);
        setSelectedKeyframeId(created[created.length - 1].kfId);
        notify(`Pasted ${created.length} keyframe${created.length === 1 ? '' : 's'} at frame ${anchorFrame}.`, 'info');
      }
    },
    [mutateProject, notify, timelineProject]
  );

  const handleRenameTrack = useCallback(
    (trackId: string, newName: string) => {
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, name: newName } : t)),
      }), true);
    },
    [mutateProject]
  );

  const showViewportWorkspace = workspace === 'draw' || workspace === 'character' || workspace === 'rig' || workspace === 'animate' || workspace === 'scene';

  return (
    <div
      data-project-hydrated={projectHydrated ? 'true' : 'false'}
      data-project-id={project.id}
      className="flex h-screen w-screen flex-col bg-[#202226] text-[#F4F5F6] overflow-hidden"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Top Menu & Command Bar */}
      <header className="relative z-30 flex h-10 shrink-0 items-center justify-between border-b border-[#181A1D] bg-[#282B30] px-2.5 text-[11.5px]">
        {/* Left: Brand + Menus + Project Name */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0 pr-2 border-r border-[#3E434B]">
            <Crown className="h-4 w-4 text-[#D6B64C]" />
            <span className="font-semibold tracking-tight text-[#F4F5F6] text-[12.5px]">Royalty 2D Studio</span>
          </div>

          {/* Interactive Menus */}
          <div className="flex items-center gap-0.5 relative">
            {(['file', 'edit', 'view'] as const).map((menuId) => (
              <div key={menuId} className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === menuId ? null : menuId)}
                  className={`px-2 py-1 capitalize text-[11px] hover:bg-[#383D44] ${openMenu === menuId ? 'bg-[#383D44] text-[#D6B64C]' : 'text-[#B8BDC4]'}`}
                >
                  {menuId}
                </button>
                {openMenu === menuId && (
                  <div className="absolute left-0 top-full mt-0.5 w-48 border border-[#3E434B] bg-[#282B30] py-1 shadow-xl z-50 text-[11px]">
                    {menuId === 'file' && (
                      <>
                        <button type="button" onClick={() => { setProject(createDefaultProject()); setHistoryPast([]); setOpenMenu(null); notify('Created new project.', 'info'); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]">New Project</button>
                        <button type="button" onClick={openProjectsModal} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]">Open Projects…</button>
                        <button type="button" onClick={() => { handleManualSave(); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]"><span>Save</span><span className="text-[#7D8590] font-mono text-[10px]">Ctrl+S</span></button>
                        <div className="my-1 border-t border-[#3E434B]" />
                        <button type="button" onClick={() => { unifiedImportRef.current?.click(); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]">Import Vector / Media…</button>
                        <button type="button" onClick={() => { setVectorizerPayload({}); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]">Vectorize Image…</button>
                        <button type="button" onClick={() => { exportProjectJson(project); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]">Export Project JSON</button>
                        <div className="my-1 border-t border-[#3E434B]" />
                        <button type="button" onClick={() => { void handleDownloadSourceZip(); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[#D6B64C] hover:bg-[#383D44]">Download Software ZIP</button>
                      </>
                    )}
                    {menuId === 'edit' && (
                      <>
                        <button type="button" disabled={historyPast.length === 0} onClick={() => { handleUndo(); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44] disabled:opacity-40"><span>Undo</span><span className="text-[#7D8590] font-mono text-[10px]">Ctrl+Z</span></button>
                        <button type="button" disabled={historyFuture.length === 0} onClick={() => { handleRedo(); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44] disabled:opacity-40"><span>Redo</span><span className="text-[#7D8590] font-mono text-[10px]">Ctrl+Shift+Z</span></button>
                        <div className="my-1 border-t border-[#3E434B]" />
                        <button type="button" onClick={() => { mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({ ...character, pose: { ...DEFAULT_POSE } }))); setOpenMenu(null); }} className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#383D44]">Reset Character Pose</button>
                      </>
                    )}
                    {menuId === 'view' && (
                      <>
                        <button type="button" onClick={() => { setLayout((l) => ({ ...l, inspectorCollapsed: !l.inspectorCollapsed })); setOpenMenu(null); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]">Toggle Inspector</button>
                        <button type="button" onClick={() => { setLayout((l) => ({ ...l, timelineCollapsed: !l.timelineCollapsed })); setOpenMenu(null); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]">Toggle Timeline</button>
                        <button type="button" onClick={() => { setLayout((l) => ({ ...l, nodeGraphFloating: !l.nodeGraphFloating })); setOpenMenu(null); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]">Toggle Floating Node Graph</button>
                        <button type="button" onClick={() => { setLayout((l) => ({ ...l, showInputPreview: l.showInputPreview === false })); setOpenMenu(null); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]">Toggle Live Input Preview</button>
                        <div className="my-1 border-t border-[#3E434B]" />
                        <button type="button" onClick={() => { setLayout(DEFAULT_LAYOUT); setOpenMenu(null); notify('Workspace layout reset.', 'info'); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[#383D44]">Reset Workspace Layout</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <input
            type="text"
            aria-label="Project name"
            data-testid="active-project-name"
            value={project.name}
            onChange={(e) => mutateProject((p) => ({ ...p, name: e.target.value }), false)}
            className="hidden xl:block w-40 border border-transparent bg-transparent px-1.5 py-0.5 text-[11px] text-[#B8BDC4] hover:border-[#3E434B] focus:border-[#D6B64C] focus:bg-[#1E2126] focus:text-[#F4F5F6]"
          />
        </div>

        {/* Center: Workspace Mode Tabs */}
        <nav data-testid="workspace-tabs" className="flex items-center gap-0.5 overflow-x-auto mx-2">
          {WORKSPACES.map((ws) => (
            <button
              key={ws.id}
              type="button"
              data-testid={`workspace-tab-${ws.id}`}
              data-active={workspace === ws.id ? 'true' : 'false'}
              onClick={() => setWorkspace(ws.id)}
              className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                workspace === ws.id
                  ? 'border-[#D6B64C] bg-[#30343A] text-[#F4F5F6]'
                  : 'border-transparent text-[#9AA2AE] hover:bg-[#30343A]/60 hover:text-[#F4F5F6]'
              }`}
            >
              {ws.label}
            </button>
          ))}
        </nav>

        {/* Right: Quick Actions & Save Status */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={historyPast.length === 0}
            onClick={handleUndo}
            className="p-1 text-[#B8BDC4] hover:bg-[#383D44] disabled:opacity-35"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={historyFuture.length === 0}
            onClick={handleRedo}
            className="p-1 text-[#B8BDC4] hover:bg-[#383D44] disabled:opacity-35"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => unifiedImportRef.current?.click()}
            className="flex items-center gap-1 border border-[#3E434B] bg-[#30343A] px-2 py-0.5 text-[10.5px] text-[#F4F5F6] hover:bg-[#383D44]"
            title="Import SVG, EPS, AI, PDF, Images, MP4, MOV, MP3, WAV, or JSON"
          >
            <Upload className="h-3 w-3 text-[#D6B64C]" /> Import
          </button>
          <button
            type="button"
            onClick={() => setVectorizerPayload({})}
            className="hidden sm:flex items-center gap-1 border border-[#3E434B] bg-[#30343A] px-2 py-0.5 text-[10.5px] text-[#F4F5F6] hover:bg-[#383D44]"
            title="Raster-to-Vector Reconstruction"
          >
            <Wand2 className="h-3 w-3 text-[#D6B64C]" /> Vectorize
          </button>
          <button
            type="button"
            disabled={isDownloadingZip}
            onClick={() => void handleDownloadSourceZip()}
            className="flex items-center gap-1 border border-[#D6B64C]/60 bg-[#30343A] px-2 py-0.5 text-[10.5px] text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-50"
            title="Download complete Royalty 2D Studio software source ZIP (auto-updated)"
          >
            <Download className="h-3 w-3 text-[#D6B64C]" /> {isDownloadingZip ? 'Zipping…' : 'Download ZIP'}
          </button>
          <button
            type="button"
            onClick={openProjectsModal}
            className="p-1 text-[#B8BDC4] hover:bg-[#383D44]"
            title="Projects Manager"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleManualSave}
            data-testid="manual-save-button"
            className="flex items-center gap-1 bg-[#D6B64C] px-2.5 py-1 text-[10.5px] font-semibold text-[#181A1D] hover:bg-[#E5C965]"
            title={saveStatus === 'local' ? 'Saved on this device; cloud sync pending' : 'Save to this device and the shared cloud workspace'}
          >
            <Save className="h-3 w-3" />
            <span>{saveStatus === 'saving' ? 'Saving' : saveStatus === 'dirty' ? 'Save*' : saveStatus === 'local' ? 'Local' : 'Saved'}</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout((l) => ({ ...l, nodeGraphFloating: !l.nodeGraphFloating }))}
            className={`p-1 hover:bg-[#383D44] ${layout.nodeGraphFloating ? 'text-[#D6B64C]' : 'text-[#9AA2AE] hover:text-[#F4F5F6]'}`}
            title="Toggle Floating Node Graph"
          >
            <Network className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setLayout((l) => ({ ...l, showInputPreview: l.showInputPreview === false }))}
            className={`p-1 hover:bg-[#383D44] ${layout.showInputPreview !== false ? 'text-[#D6B64C]' : 'text-[#9AA2AE] hover:text-[#F4F5F6]'}`}
            title="Toggle Live Mouse & Keyboard Preview HUD"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setLayout((l) => ({ ...l, inspectorCollapsed: !l.inspectorCollapsed }))}
            className="p-1 text-[#9AA2AE] hover:bg-[#383D44] hover:text-[#F4F5F6]"
            title="Toggle Right Inspector"
          >
            {layout.inspectorCollapsed ? <PanelRightOpen className="h-3.5 w-3.5" /> : <PanelRightClose className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setLayout((l) => ({ ...l, timelineCollapsed: !l.timelineCollapsed }))}
            className="p-1 text-[#9AA2AE] hover:bg-[#383D44] hover:text-[#F4F5F6]"
            title="Toggle Bottom Timeline"
          >
            {layout.timelineCollapsed ? <PanelBottomOpen className="h-3.5 w-3.5" /> : <PanelBottomClose className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Docked / Movable Studio Shell */}
      {(() => {
        const toolsDock = layout.toolsDock || 'left';
        const inspectorDock = layout.inspectorDock || 'right';
        const timelineDock = layout.timelineDock || 'bottom';

        const toolsPanel = (
          <DockablePanel
            title="Tools"
            dock={toolsDock}
            floatRect={layout.toolsFloat || DEFAULT_LAYOUT.toolsFloat!}
            allowedDocks={['left', 'right', 'float']}
            compactHeader
            onDockChange={(dock) => setLayout((l) => ({ ...l, toolsDock: dock as 'left' | 'right' | 'float' }))}
            onFloatRectChange={(rect) => setLayout((l) => ({ ...l, toolsFloat: rect }))}
            onReset={() => {
              setActiveTool('select');
              setActiveColor('#D6B64C');
              setActiveStrokeWidth(3);
              setLayout((l) => ({ ...l, toolsDock: 'left', toolsFloat: DEFAULT_LAYOUT.toolsFloat }));
              notify('Tools panel reset.', 'info');
            }}
            className={
              toolsDock === 'float'
                ? ''
                : `w-12 shrink-0 bg-[#282B30] ${toolsDock === 'left' ? 'border-r' : 'border-l'} border-[#3E434B]`
            }
          >
            <aside className="flex flex-1 flex-col items-center gap-0.5 bg-[#282B30] py-1.5 overflow-y-auto">
              {TOOLS.map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.label}
                    onClick={() => {
                      setActiveTool(tool.id);
                      if (tool.id === 'bone') {
                        mutateProject((p) => ({ ...p, settings: { ...p.settings, showBones: !p.settings.showBones } }), false);
                      } else if (tool.id === 'weight_paint') {
                        mutateProject((p) => ({ ...p, settings: { ...p.settings, showWeightHeatmap: !p.settings.showWeightHeatmap } }), false);
                      }
                    }}
                    className={`flex h-7 w-7 items-center justify-center border transition-colors ${
                      active
                        ? 'border-[#D6B64C] bg-[#383D44] text-[#D6B64C]'
                        : 'border-transparent text-[#9AA2AE] hover:bg-[#30343A] hover:text-[#F4F5F6]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
              <div className="my-1.5 h-px w-6 bg-[#3E434B]" />
              <input
                type="color"
                value={activeColor}
                onChange={(e) => setActiveColor(e.target.value)}
                title="Active Draw Color"
                className="h-6 w-6 cursor-pointer border border-[#3E434B] bg-transparent"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={activeStrokeWidth}
                onChange={(e) => setActiveStrokeWidth(Math.max(1, Math.min(20, Number(e.target.value) || 2)))}
                title="Stroke Width (px)"
                className="mt-1 w-7 border border-[#3E434B] bg-[#1E2126] py-0.5 text-center font-mono text-[9.5px] text-[#F4F5F6] tabular-nums"
              />
            </aside>
          </DockablePanel>
        );

        const timelinePanel = !layout.timelineCollapsed && (
          <DockablePanel
            title="Timeline"
            dock={timelineDock}
            floatRect={layout.timelineFloat || DEFAULT_LAYOUT.timelineFloat!}
            allowedDocks={['bottom', 'top', 'float']}
            compactHeader
            onDockChange={(dock) => setLayout((l) => ({ ...l, timelineDock: dock as 'bottom' | 'top' | 'float' }))}
            onFloatRectChange={(rect) => setLayout((l) => ({ ...l, timelineFloat: rect }))}
            onReset={() => {
              mutateProject((p) => ({
                ...p,
                settings: { ...p.settings, startFrame: 1, endFrame: 48, fps: 24, showOnionSkin: false },
              }));
              setCurrentFrame(1);
              setLayout((l) => ({ ...l, timelineDock: 'bottom', timelineHeight: DEFAULT_LAYOUT.timelineHeight, timelineFloat: DEFAULT_LAYOUT.timelineFloat }));
              notify('Timeline panel reset.', 'info');
            }}
            onClose={() => setLayout((l) => ({ ...l, timelineCollapsed: true }))}
            className={timelineDock === 'float' ? '' : 'h-full w-full'}
          >
            <div className="h-full w-full" onMouseDown={() => setTimelineFocused(true)}>
            <BottomTimeline
              project={timelineProject}
              activeTool={activeTool}
              onSelectTool={setActiveTool}
              currentFrame={currentFrame}
              isPlaying={isPlaying}
              loopPlayback={loopPlayback}
              selectedTrackId={selectedTrackId}
              selectedKeyframeId={selectedKeyframeId}
              selectedKeyframes={selectedKeyframes}
              onChangeFrame={setCurrentFrame}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onToggleLoop={() => setLoopPlayback((l) => !l)}
              onUpdateSettings={(patch) => mutateProject((p) => ({ ...p, settings: { ...p.settings, ...patch } }))}
              onSelectTrack={setSelectedTrackId}
              onSelectKeyframe={(tid, kfid) => {
                setSelectedTrackId(tid);
                setSelectedKeyframeId(kfid);
                setSelectedKeyframes([{ trackId: tid, kfId: kfid }]);
              }}
              onSelectKeyframes={handleSelectKeyframes}
              onAddKeyframeAtCurrent={handleAddKeyframe}
              onAddKeyframeAtFrame={handleAddKeyframeAtFrame}
              onUpdateKeyframe={handleUpdateKeyframe}
              onMoveKeyframes={handleMoveKeyframes}
              onDeleteKeyframes={handleDeleteKeyframes}
              onDuplicateKeyframe={handleDuplicateKeyframe}
              onDuplicateKeyframes={handleDuplicateKeyframes}
              onSetKeyframesEasing={handleSetKeyframesEasing}
              onPasteKeyframes={handlePasteKeyframes}
              onRenameTrack={handleRenameTrack}
              onDeleteSelectedKeyframe={() => {
                if (selectedKeyframes.length > 0) {
                  handleDeleteKeyframes(selectedKeyframes);
                  return;
                }
                if (!selectedTrackId || !selectedKeyframeId) return;
                handleDeleteKeyframes([{ trackId: selectedTrackId, kfId: selectedKeyframeId }]);
              }}
              onUpdateKeyframeEasing={(easing) => {
                if (selectedKeyframes.length > 0) {
                  handleSetKeyframesEasing(selectedKeyframes, easing);
                  return;
                }
                if (!selectedTrackId || !selectedKeyframeId) return;
                handleSetKeyframesEasing([{ trackId: selectedTrackId, kfId: selectedKeyframeId }], easing);
              }}
              onToggleTrackVis={(tid) =>
                mutateProject((p) => ({
                  ...p,
                  tracks: p.tracks.map((t) => (t.id === tid ? { ...t, visible: !t.visible } : t)),
                }))
              }
              onToggleTrackLock={(tid) =>
                mutateProject((p) => ({
                  ...p,
                  tracks: p.tracks.map((t) => (t.id === tid ? { ...t, locked: !t.locked } : t)),
                }))
              }
              onApplyMotionPreset={(presetId) => {
                const preset = MOTION_PRESETS.find((mp) => mp.id === presetId);
                if (!preset) return;
                const replacementTracks = (JSON.parse(JSON.stringify(preset.tracks)) as AnimationTrack[]).map((track) => {
                  const isCharacterTrack = track.targetType === 'bone' || track.targetType === 'morph' || track.targetType === 'viseme';
                  return {
                    ...track,
                    id: `${activeCharacterId}_${track.id}`,
                    name: isCharacterTrack ? `${activeCharacter.name}: ${track.name}` : track.name,
                    ...(isCharacterTrack
                      ? (activeCharacterId === project.character.id ? { characterId: undefined, ownerId: activeCharacterId } : { characterId: activeCharacterId, ownerId: activeCharacterId })
                      : {}),
                    keyframes: track.keyframes.map((keyframe) => ({
                      ...keyframe,
                      id: `${activeCharacterId}_${keyframe.id}`,
                    })),
                  };
                });
                mutateProject((p) => {
                  const preservedTracks = p.tracks.filter((track) => {
                    const isCharacterTrack = track.targetType === 'bone' || track.targetType === 'morph' || track.targetType === 'viseme';
                    if (!isCharacterTrack) return true;
                    return track.characterId
                      ? track.characterId !== activeCharacterId
                      : activeCharacterId !== p.character.id;
                  });
                  return {
                    ...p,
                    settings: { ...p.settings, endFrame: Math.max(p.settings.endFrame, preset.endFrame) },
                    tracks: [...preservedTracks, ...replacementTracks],
                  };
                });
                setSelectedTrackId(replacementTracks[0]?.id ?? null);
                setSelectedKeyframes([]);
                setSelectedKeyframeId(null);
                setCurrentFrame(1);
                setIsPlaying(true);
                notify(`Applied motion preset: ${preset.name} to ${activeCharacter.name}.`, 'info');
              }}
              onAddTrack={(targetKey, name, targetType) => {
                const timestamp = Date.now();
                const newTrackId = `trk_${activeCharacterId}_${timestamp}`;
                mutateProject((p) => {
                  const character = getSceneCharacterById(p, activeCharacterId);
                  const initialValue = targetType === 'bone'
                    ? character?.pose[targetKey as keyof typeof character.pose] ?? 0
                    : targetType === 'morph'
                      ? character?.morphs[targetKey as keyof typeof character.morphs] ?? 0
                      : targetType === 'viseme'
                        ? character?.viseme ?? 'Rest'
                        : 0;
                  return {
                    ...p,
                    tracks: [
                      ...p.tracks,
                      {
                        id: newTrackId,
                        name,
                        targetType,
                        targetKey,
                        ...(targetType === 'bone' || targetType === 'morph' || targetType === 'viseme'
                          ? (activeCharacterId === p.character.id ? {} : { characterId: activeCharacterId })
                          : {}),
                        visible: true,
                        locked: false,
                        color: '#D6B64C',
                        keyframes: [{ id: `kf_${activeCharacterId}_${timestamp}`, frame: currentFrame, easing: 'easeInOut', value: initialValue }],
                      },
                    ],
                  };
                });
                setSelectedTrackId(newTrackId);
              }}
              onDeleteTrack={(tid) => {
                mutateProject((p) => ({ ...p, tracks: p.tracks.filter((t) => t.id !== tid) }));
                setSelectedKeyframes((prev) => prev.filter((item) => item.trackId !== tid));
                if (selectedTrackId === tid) {
                  setSelectedTrackId(null);
                  setSelectedKeyframeId(null);
                }
              }}
            />
            </div>
          </DockablePanel>
        );

        const inspectorPanel = !layout.inspectorCollapsed && (
          <DockablePanel
            title="Inspector"
            dock={inspectorDock}
            floatRect={layout.inspectorFloat || DEFAULT_LAYOUT.inspectorFloat!}
            allowedDocks={['left', 'right', 'float']}
            compactHeader
            onDockChange={(dock) => setLayout((l) => ({ ...l, inspectorDock: dock as 'left' | 'right' | 'float' }))}
            onFloatRectChange={(rect) => setLayout((l) => ({ ...l, inspectorFloat: rect }))}
            onReset={() => {
              setLayout((l) => ({
                ...l,
                inspectorDock: 'right',
                inspectorWidth: DEFAULT_LAYOUT.inspectorWidth,
                inspectorFloat: DEFAULT_LAYOUT.inspectorFloat,
              }));
              notify('Inspector dock reset.', 'info');
            }}
            onClose={() => setLayout((l) => ({ ...l, inspectorCollapsed: true }))}
            className={inspectorDock === 'float' ? '' : 'h-full w-full'}
          >
            <RightInspector
              project={project}
              activeCharacter={activeCharacter}
              selectedCharacterId={activeCharacterId}
              onSelectSceneCharacter={handleSelectSceneCharacter}
              onAddSceneCharacter={handleAddSceneCharacter}
              onDeleteSceneCharacter={handleDeleteSceneCharacter}
              workspace={workspace}
              selectedBoneKey={selectedBoneKey}
              selectedShapeId={selectedShapeId}
              selectedPropId={selectedPropId}
              onSelectBone={setSelectedBoneKey}
              onSelectProp={handleSelectProp}
              onUpdateCharacter={(patch) =>
                mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({ ...character, ...patch })))
              }
              onUpdateProportions={(patch) =>
                mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                  ...character,
                  proportions: { ...character.proportions, ...patch },
                })))
              }
              onUpdatePose={(patch) =>
                mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                  ...character,
                  pose: { ...character.pose, ...patch },
                })))
              }
              onUpdateMorphs={(patch) =>
                mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                  ...character,
                  morphs: { ...character.morphs, ...patch },
                })))
              }
              onUpdateScene={(patch) => mutateProject((p) => ({ ...p, scene: { ...p.scene, ...patch } }))}
              onUpdateSettings={(patch) => mutateProject((p) => ({ ...p, settings: { ...p.settings, ...patch } }))}
              onUpdateLayer={(id, patch) =>
                mutateProject((p) => ({ ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }))
              }
              onAddLayer={(kind) => {
                const layer: VectorLayer = {
                  id: `lyr_${Date.now()}`,
                  name: `${kind === 'reference' ? 'Reference' : 'Vector'} Layer ${project.layers.length + 1}`,
                  visible: true,
                  locked: false,
                  opacity: 1,
                  blendMode: 'normal',
                  order: project.layers.length + 1,
                  kind,
                };
                mutateProject((p) => ({ ...p, layers: [layer, ...p.layers] }));
              }}
              onDeleteLayer={(id) => deleteObjectsAndAnimations('layer', [id])}
              onUpdateShape={(id, patch) =>
                mutateProject((p) => ({ ...p, shapes: p.shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))
              }
              onDeleteShape={(id) => deleteObjectsAndAnimations('shape', [id])}
              onUpdateProp={handleUpdateProp}
              onDeleteProp={handleDeleteProp}
              onKeyObjectTransform={handleKeyObjectTransform}
              onUpdateMediaItem={(id, patch) => {
                mutateProject((p) => {
                  const updatedItems = (p.mediaItems || []).map((m) => (m.id === id ? { ...m, ...patch } : m));
                  const target = updatedItems.find((m) => m.id === id);
                  const withUpdatedMedia = { ...p, mediaItems: updatedItems };
                  return target && target.kind === 'audio' && patch.muted !== undefined
                    ? updateAudioMutedForMediaItem(withUpdatedMedia, id, patch.muted)
                    : withUpdatedMedia;
                }, false);
              }}
              onDeleteMediaItem={(id) => deleteObjectsAndAnimations('media', [id])}
              onSwitchToSelectPoints={() => {
                setWorkspace('draw');
                setActiveTool('select_points');
              }}
              onAddAttachment={handleAddAttachment}
              onUpdateAttachment={(id, patch) =>
                mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                  ...character,
                  attachments: character.attachments.map((attachment) => (attachment.id === id ? { ...attachment, ...patch } : attachment)),
                })))
              }
              onDeleteAttachment={(id) =>
                mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                  ...character,
                  attachments: character.attachments.filter((attachment) => attachment.id !== id),
                })))
              }
              onLoadCharacterPreset={(preset) => {
                mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                  ...JSON.parse(JSON.stringify(preset)),
                  id: character.id,
                  masterId: character.masterId,
                })));
                notify(`Loaded editable rig: ${preset.name}.`, 'info');
              }}
              onToggleSetting={(key) =>
                mutateProject((p) => ({ ...p, settings: { ...p.settings, [key]: !p.settings[key] } }), false)
              }
              onNotify={notify}
            />
          </DockablePanel>
        );

        const inspectorDockedSlot = !layout.inspectorCollapsed && inspectorDock !== 'float' && (
          <>
            {inspectorDock === 'right' && (
              <div
                onMouseDown={() => setResizing('inspector')}
                className="w-1 shrink-0 cursor-ew-resize bg-[#181A1D] hover:bg-[#D6B64C]/70 transition-colors"
                title="Drag to resize inspector"
              />
            )}
            <div style={{ width: `${layout.inspectorWidth}px` }} className="shrink-0 overflow-hidden">
              {inspectorPanel}
            </div>
            {inspectorDock === 'left' && (
              <div
                onMouseDown={() => setResizing('inspector')}
                className="w-1 shrink-0 cursor-ew-resize bg-[#181A1D] hover:bg-[#D6B64C]/70 transition-colors"
                title="Drag to resize inspector"
              />
            )}
          </>
        );

        return (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {toolsDock === 'left' && toolsPanel}
            {inspectorDock === 'left' && inspectorDockedSlot}

            {/* Central Viewport + Top/Bottom Timeline Column */}
            <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
              {!layout.timelineCollapsed && timelineDock === 'top' && (
                <>
                  <div style={{ height: `${layout.timelineHeight}px` }} className="shrink-0 overflow-hidden">
                    {timelinePanel}
                  </div>
                  <div
                    onMouseDown={() => setResizing('timeline')}
                    className="h-1 shrink-0 cursor-ns-resize bg-[#181A1D] hover:bg-[#D6B64C]/70 transition-colors"
                    title="Drag to resize timeline"
                  />
                </>
              )}

              <div className="relative flex-1 min-h-0 overflow-hidden" onMouseDown={() => setTimelineFocused(false)}>
                {showViewportWorkspace && (
                  <ViewportCanvas
                    project={project}
                    evaluatedCharacter={evaluatedCharacter}
                    evaluatedExtraCharacters={evaluatedExtraCharacters}
                    onSelectSceneCharacter={handleSelectSceneCharacter}
                    prevGhostCharacter={prevGhostCharacter}
                    nextGhostCharacter={nextGhostCharacter}
                    workspace={workspace}
                    activeView={activeView}
                    onChangeView={setActiveView}
                    activeTool={activeTool}
                    onChangeTool={setActiveTool}
                    activeColor={activeColor}
                    onChangeActiveColor={setActiveColor}
                    activeStrokeWidth={activeStrokeWidth}
                    lazyDraw={lazyDraw}
                    onUpdateLazyDraw={(patch) => setLazyDraw((prev) => ({ ...prev, ...patch }))}
                    nodeEditor={nodeEditor}
                    onUpdateNodeEditor={(patch) => setNodeEditor((prev) => ({ ...prev, ...patch }))}
                    selectedBoneKey={selectedBoneKey}
                    selectedPartId={selectedPartId}
                    selectedShapeId={selectedShapeId}
                    selectedShapeIds={selectedShapeIds}
                    selectedPropId={selectedPropId}
                    selectedNodeIndices={selectedNodeIndices}
                    onSelectNodes={setSelectedNodeIndices}
                    currentFrame={currentFrame}
                    isPlaying={isPlaying}
                    onSelectBone={setSelectedBoneKey}
                    onSelectPart={setSelectedPartId}
                    onSelectShape={handleSelectShapeSingle}
                    onSelectShapes={handleSelectShapesMulti}
                    onSelectProp={handleSelectProp}
                    onDuplicateSelected={handleDuplicateSelected}
                    onGroupSelected={handleGroupSelected}
                    onUngroupSelected={handleUngroupSelected}
                    onAlignSelected={handleAlignSelected}
                    onReorderSelected={handleReorderSelected}
                    onResetSelectedTransform={handleResetSelectedTransform}
                    onDeleteSelectedShapes={handleDeleteSelectedShapes}
                    showInputPreview={layout.showInputPreview !== false}
                    onToggleInputPreview={() => setLayout((l) => ({ ...l, showInputPreview: l.showInputPreview === false }))}
                    onToggleAutoGround={() =>
                      mutateProject((p) => ({
                        ...p,
                        settings: { ...p.settings, autoGroundAssets: p.settings.autoGroundAssets === false },
                      }))
                    }
                    onAddShape={(s) => mutateProject((p) => ({ ...p, shapes: [...p.shapes, s] }))}
                    onUpdateShape={(id, patch, recordHistory = false) =>
                      mutateProject(
                        (p) => ({
                          ...p,
                          shapes: p.shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
                        }),
                        recordHistory
                      )
                    }
                    onDeleteShape={(id) => deleteObjectsAndAnimations('shape', [id])}
                    onUpdatePose={(patch) =>
                      mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                        ...character,
                        pose: { ...character.pose, ...patch },
                      })), false)
                    }
                    onToggleSetting={(key) =>
                      mutateProject((p) => ({ ...p, settings: { ...p.settings, [key]: !p.settings[key] } }), false)
                    }
                    onNotify={notify}
                    svgRef={svgRef}
                  />
                )}

                {workspace === 'audio' && (
                  <AudioLipSyncView
                    project={activeCharacterProject}
                    currentFrame={currentFrame}
                    onUpdateAudio={(patch) => mutateProject((p) => updateCharacterAudioState(p, activeCharacterId, patch))}
                    onChangeFrame={setCurrentFrame}
                    onPreviewViseme={(v: VisemeId) => mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({ ...character, viseme: v })), false)}
                    onSyncMarkersToTrack={handleSyncAudioMarkers}
                    onNotify={notify}
                  />
                )}

                {workspace === 'assets' && (
                  <AssetLibraryView
                    assets={allAssets}
                    autoConvertGlobal={project.settings.autoConvertLibraryAssets !== false}
                    onToggleAutoConvertGlobal={(enabled) =>
                      mutateProject((p) => ({
                        ...p,
                        settings: { ...p.settings, autoConvertLibraryAssets: enabled },
                      }))
                    }
                    onToggleAssetAutoConvert={async (id, enabled) => {
                      const existing = customAssets.find((a) => a.id === id);
                      if (!existing) return;
                      const updated: AssetRecord = { ...existing, autoConvertEnabled: enabled };
                      setCustomAssets((prev) => prev.map((a) => (a.id === id ? updated : a)));
                      await saveCustomAssetToDb(updated);
                    }}
                    onToggleFavorite={(id) => {
                      setFavoriteIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(id)) next.delete(id);
                        else next.add(id);
                        return next;
                      });
                    }}
                    onImportAsset={async (asset) => {
                      const shouldConvert =
                        project.settings.autoConvertLibraryAssets !== false && asset.autoConvertEnabled !== false;
                      const finalAsset =
                        shouldConvert && !asset.smartMeta?.converted
                          ? convertAssetToSmartComponent(asset, project.layers[0]?.id || 'lyr_vec').smartAsset
                          : asset;
                      setCustomAssets((prev) => [finalAsset, ...prev]);
                      await saveCustomAssetToDb(finalAsset);
                    }}
                    onDeleteCustomAsset={async (id) => {
                      const linkedPropIds = project.scene.props.filter((sp) => sp.assetId === id).map((sp) => sp.id);
                      if (linkedPropIds.length > 0) {
                        deleteObjectsAndAnimations('prop', linkedPropIds);
                      }
                      setCustomAssets((prev) => prev.filter((a) => a.id !== id));
                      await deleteCustomAssetFromDb(id);
                      notify(
                        linkedPropIds.length > 0
                          ? `Deleted imported asset, ${linkedPropIds.length} placed scene instance(s), and all linked animation keyframes.`
                          : 'Deleted imported asset.',
                        'info'
                      );
                    }}
                    onLoadCharacter={(spec) => {
                      mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                        ...JSON.parse(JSON.stringify(spec)),
                        id: character.id,
                        masterId: character.masterId,
                      })));
                      setWorkspace('character');
                      notify(`Loaded editable rig: ${spec.name}.`, 'info');
                    }}
                    onApplyHair={(hairId) => {
                      mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({ ...character, hairStyle: hairId })));
                      setWorkspace('character');
                      notify(`Auto-fitted hairstyle across all 5 views: ${hairId.replace('_', ' ')}.`, 'info');
                    }}
                    onApplyTop={(topId) => {
                      mutateProject((p) => updateSceneCharacterById(p, activeCharacterId, (character) => ({
                        ...character,
                        topStyle: topId,
                        bottomStyle: topId === 'chitenge_dress' || topId === 'robe' ? 'none' : character.bottomStyle === 'none' ? 'jeans' : character.bottomStyle,
                      })));
                      setWorkspace('character');
                      notify(`Fitted garment: ${topId.replace('_', ' ')}.`, 'info');
                    }}
                    onFitAccessory={(accId, label) => {
                      handleAddAttachment(accId, label);
                      setWorkspace('character');
                    }}
                    onPlacePropOnScene={(asset) => {
                      const shouldConvert =
                        project.settings.autoConvertLibraryAssets !== false && asset.autoConvertEnabled !== false;
                      const resolved =
                        shouldConvert && !asset.smartMeta?.converted
                          ? convertAssetToSmartComponent(asset, project.layers[0]?.id || 'lyr_vec').smartAsset
                          : asset;
                      const placed = buildGroundedSceneProp(
                        resolved,
                        project.settings.groundY ?? 190,
                        project.settings.autoGroundAssets !== false,
                        Math.round((Math.random() - 0.5) * 260)
                      );
                      mutateProject((p) => ({
                        ...p,
                        scene: {
                          ...p.scene,
                          props: [...p.scene.props, placed],
                        },
                      }));
                      setSelectedPropId(placed.id);
                      setWorkspace('scene');
                      notify(
                        `Placed "${placed.name}" (${placed.grounded ? 'Grounded' : 'Unglued'} · ${placed.behavior?.type || 'static'}).`,
                        'info'
                      );
                    }}
                    onApplyVfx={(vfx: ParticleEffectType) => {
                      mutateProject((p) => ({ ...p, scene: { ...p.scene, activeVfx: vfx } }));
                      setWorkspace('scene');
                      notify(`Activated VFX emitter: ${vfx}.`, 'info');
                    }}
                    onOpenVectorizerWithImage={(dataUrl, name) => setVectorizerPayload({ imageUrl: dataUrl, name })}
                    onNotify={notify}
                  />
                )}

                {workspace === 'export' && (
                  <ExportCentreView
                    project={project}
                    svgRef={svgRef}
                    onRenderFrameSvg={handleRenderFrameSvg}
                    onRenderViewSvg={handleRenderViewSvg}
                    onNotify={notify}
                  />
                )}
              </div>

              {!layout.timelineCollapsed && timelineDock === 'bottom' && (
                <>
                  <div
                    onMouseDown={() => setResizing('timeline')}
                    className="h-1 shrink-0 cursor-ns-resize bg-[#181A1D] hover:bg-[#D6B64C]/70 transition-colors"
                    title="Drag to resize timeline"
                  />
                  <div style={{ height: `${layout.timelineHeight}px` }} className="shrink-0 overflow-hidden">
                    {timelinePanel}
                  </div>
                </>
              )}
            </div>

            {inspectorDock === 'right' && inspectorDockedSlot}
            {toolsDock === 'right' && toolsPanel}

            {/* Floating dockable windows */}
            {toolsDock === 'float' && toolsPanel}
            {!layout.timelineCollapsed && timelineDock === 'float' && timelinePanel}
            {!layout.inspectorCollapsed && inspectorDock === 'float' && inspectorPanel}
            {layout.nodeGraphFloating && (
              <DockablePanel
                title="Node Graph"
                dock="float"
                floatRect={layout.nodeGraphFloat || DEFAULT_LAYOUT.nodeGraphFloat!}
                allowedDocks={['float']}
                onDockChange={() => {}}
                onFloatRectChange={(rect) => setLayout((l) => ({ ...l, nodeGraphFloat: rect }))}
                onReset={() => setLayout((l) => ({ ...l, nodeGraphFloat: DEFAULT_LAYOUT.nodeGraphFloat }))}
                onClose={() => setLayout((l) => ({ ...l, nodeGraphFloating: false }))}
              >
                <NodeGraphPanel
                  character={evaluatedCharacter}
                  selectedBoneKey={selectedBoneKey}
                  onSelectBone={setSelectedBoneKey}
                />
              </DockablePanel>
            )}
          </div>
        );
      })()}

      {/* In-Window Projects Manager Modal */}
      {showProjectsModal && (
        <div onClick={() => setShowProjectsModal(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="flex max-h-[85vh] w-full max-w-2xl flex-col border border-[#3E434B] bg-[#282B30]">
            <div className="flex items-center justify-between border-b border-[#3E434B] bg-[#202226] px-4 py-2.5">
              <div>
                <h3 className="text-[13px] font-semibold text-[#F4F5F6]">Shared Cloud Projects</h3>
                {storageInfo && (
                  <p className="text-[10px] font-mono text-[#9AA2AE] tabular-nums">
                    Used {(storageInfo.usageBytes / 1024 / 1024).toFixed(2)} MB / {(storageInfo.quotaBytes / 1024 / 1024).toFixed(0)} MB browser quota
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setShowProjectsModal(false)} className="text-[#9AA2AE] hover:text-[#F4F5F6]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 border-b border-[#3E434B] bg-[#24272C] px-4 py-2 text-[11px]">
              <button
                type="button"
                onClick={async () => {
                  const np = createDefaultProject();
                  await persistProject(np);
                  setProject(np);
                  setShowProjectsModal(false);
                  notify('Created and saved new studio project.', 'info');
                }}
                className="flex items-center gap-1 bg-[#D6B64C] px-2.5 py-1 font-semibold text-[#181A1D] hover:bg-[#E5C965]"
              >
                <Plus className="h-3.5 w-3.5" /> New Project
              </button>
              <label className="flex cursor-pointer items-center gap-1 border border-[#3E434B] bg-[#30343A] px-2.5 py-1 hover:bg-[#383D44]">
                <Upload className="h-3.5 w-3.5 text-[#D6B64C]" /> Import .royalty2d.json
                <input type="file" accept=".json" onChange={handleImportProjectJson} className="hidden" />
              </label>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {savedProjects.length === 0 ? (
                <div className="border border-dashed border-[#3E434B] p-6 text-center text-[11.5px] text-[#7D8590]">
                  No saved projects yet. Click "Save" or "New Project" to save to the shared workspace.
                </div>
              ) : (
                savedProjects.map((sp) => (
                  <div key={sp.id} className="flex items-center justify-between border border-[#3E434B] bg-[#22252A] px-3 py-2 text-[11.5px]">
                    <div>
                      <div className="font-medium text-[#F4F5F6]">{sp.name}</div>
                      <div className="text-[10px] text-[#8C949E] font-mono tabular-nums">
                        {sp.character.name} · Updated {new Date(sp.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const loaded = await loadProjectFromDb(sp.id);
                          const sanitized = stripDeletedBaseCharacters(loaded || sp);
                          setProject(sanitized.project);
                          if (sanitized.changed) {
                            void persistProject(sanitized.project);
                          }
                          setHistoryPast([]);
                          setHistoryFuture([]);
                          setShowProjectsModal(false);
                          notify(`Opened "${sp.name}".`, 'info');
                        }}
                        className="border border-[#3E434B] bg-[#30343A] px-2.5 py-1 text-[10.5px] hover:bg-[#383D44]"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteProjectFromDb(sp.id);
                          setSavedProjects((prev) => prev.filter((x) => x.id !== sp.id));
                          notify(`Deleted "${sp.name}".`, 'info');
                        }}
                        className="p-1 text-[#9AA2AE] hover:text-[#E07A5F]"
                        title="Delete project"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Raster-to-Vector Reconstruction Modal */}
      {vectorizerPayload && (
        <VectorizeModal
          initialImageUrl={vectorizerPayload.imageUrl}
          initialName={vectorizerPayload.name}
          layerId={(project.layers.find((l) => l.kind === 'vector') || project.layers[0]).id}
          onClose={() => setVectorizerPayload(null)}
          onInsertVectorShapes={(shapes) => {
            mutateProject((p) => ({ ...p, shapes: [...p.shapes, ...shapes] }));
            setWorkspace('draw');
            notify(`Inserted ${shapes.length} editable SVG vector paths.`, 'info');
          }}
          onNotify={notify}
        />
      )}

      {/* Subtle Toast Banner */}
      {toast && (
        <div
          data-testid="studio-toast"
          className={`fixed bottom-3 right-3 z-50 border px-3 py-2 text-[11px] shadow-lg ${
            toast.tone === 'error'
              ? 'border-[#E07A5F] bg-[#2D1F1D] text-[#F4F5F6]'
              : toast.tone === 'warning'
              ? 'border-[#D6B64C] bg-[#2D2A1F] text-[#F4F5F6]'
              : 'border-[#3E434B] bg-[#282B30] text-[#F4F5F6]'
          }`}
        >
          {toast.msg}
        </div>
      )}
      {/* Hidden Unified Multi-Format File Input */}
      <input
        ref={unifiedImportRef}
        type="file"
        multiple
        accept=".svg,.eps,.ai,.pdf,.png,.jpg,.jpeg,.webp,.gif,.mp4,.mov,.webm,.mp3,.wav,.ogg,.m4a,.json"
        onChange={handleUnifiedImport}
        className="hidden"
      />

      {/* Live Mouse & Keyboard Input Preview HUD */}
      <InputPreviewHud
        visible={layout.showInputPreview !== false}
        onClose={() => setLayout((l) => ({ ...l, showInputPreview: false }))}
        activeTool={activeTool}
      />

      {/* Global Timeline-Synced Audio Element */}
      {project.audio.audioUrl && (
        <audio
          ref={(element) => { characterAudioRefs.current[project.character.id] = element; }}
          src={project.audio.audioUrl}
          className="hidden"
        />
      )}
      {Object.entries(project.characterAudio || {}).map(([characterId, audio]) =>
        audio.audioUrl ? (
          <audio
            key={characterId}
            ref={(element) => { characterAudioRefs.current[characterId] = element; }}
            src={audio.audioUrl}
            className="hidden"
          />
        ) : null
      )}
    </div>
  );
}
