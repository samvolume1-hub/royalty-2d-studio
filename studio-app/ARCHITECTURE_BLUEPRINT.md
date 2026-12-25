# Royalty 2D Studio — Architecture Blueprint & System Design

## 1. Overview & Design Philosophy

**Royalty 2D Studio** is a single-window, vector-first 2D illustration, character rigging, scene composition, VFX, lip-sync, animation, and export production application built with **React 19 + TypeScript + Vite 8 + Express 4 + Tailwind CSS v4 + JSZip + Zod + `@google/genai`**.

### Strict Core Principles
- **Single-Window Workspace**: Every studio workflow (Draw, Character Forge, Rig, Animate, Scene, Audio/Lip-Sync, Asset Library, Export Centre) operates inside one unified application window. No separate browser windows are opened for routine work.
- **Flat Professional Visual Identity**: Charcoal/graphite UI (`#202226`, `#282B30`, `#30343A`), crisp `1px` borders (`#3E434B`), muted gold accent (`#D6B64C`), and high-contrast white/cool-grey typography. Zero glassmorphism or gratuitous neon effects.
- **Pure Vector-First Drawing**: All drawn lines and shapes are stored as editable vector node paths (`VectorShape` with `points[]` and optional Bézier handles `cx1/cy1/cx2/cy2` + serialized SVG `d`), never flattened rasters.
- **No Built-In Base Characters**: Default starter characters (`Clara`, `Kwame`, `Zuri`, `Lucia`) are removed, and the Character Rig layer starts hidden by default so users start from a clean vector canvas.
- **Cascade Deletion Integrity**: Deleting any animated asset (shape, multi-selection, scene prop, layer + child shapes, media item, or custom library asset with linked placed props) deletes all associated animation tracks and keyframes together.
- **Honest Interoperability**: Exports for Moho and Reallusion Cartoon Animator clearly separate editable artwork, separated body-part SVGs, turnaround sheets, and `rig_and_properties.json` documentation, and explicitly flag `nativeMohoRigIncluded: false` and `nativeCartoonAnimatorSkeletonIncluded: false`.
- **Self-Contained Source Distribution**: `scripts/update-source-zip.mjs` packages the entire application source (plus this blueprint, `SOFTWARE_SCHEMA.json`, and `NEXT_AI_CONTINUATION_PROMPT.md`) into `exports/royalty-2d-studio-source.zip`, excluding `node_modules`, `dist`, `.git`, `exports`, `.vite`, `.cache`, `coverage`, `.env*` (except `.env.example`), `*.zip`, and `*.log`.

---

## 2. Single-Window Layout Architecture

```
+-----------------------------------------------------------------------------+
| TOP COMMAND / MENU BAR                                                      |
| Brand | File/Project | Undo/Redo | Workspace Tabs | Play/Stop/FPS | Zip DL  |
+--------+------------------------------------------------------+-------------+
|        |                                                      |             |
| TOOLS  |               CENTRAL VIEWPORT CANVAS                |   RIGHT     |
| SHELF  |  - Vector SVG stage (Zoom/Pan, Grid, Axes, Safe Area)|  INSPECTOR  |
| (Dock: |  - 5-View Turnaround (Front/3-4/Side/Back/Top)       |   (Dock:    |
|  L/R/  |  - Ground Baseline (No-Floating Rule + Unglue)       |    L/R/     |
|  Float)|  - Node Editor (Add/Delete/Handles/Auto-Merge/Close) |    Float)   |
|        |  - Live VFX ParticleCanvas + Onion Skinning          |             |
|        |  - Optional Floating NodeGraphPanel                  |             |
|        |  - InputPreviewHud (Live mouse buttons & keys)       |             |
+--------+------------------------------------------------------+-------------+
| BOTTOM TIMELINE & CURVE EDITOR (Dock: Bottom / Top / Float)                 |
| Transport | KF Edit Inspector Bar | Track Headers | Keyframe Ruler / Curve  |
+-----------------------------------------------------------------------------+
```

### Dockable Window System (`src/components/DockablePanel.tsx`)
- Supports docking to edges (`left`/`right` for Tools and Inspector; `bottom`/`top` for Timeline) or detaching as **movable, resizable floating panels** inside the same browser window.
- Panel layout (`PanelLayout`) persists in `localStorage` under `royalty2d_panel_layout_v1`, including dimensions, collapsed state, dock edge, floating coordinates (`x, y, width, height`), Node Graph float state, and `showInputPreview`.
- Every panel includes a **Reset (`R`)** action to restore default parameters.

---

## 3. Repository & Module Map

```
/
├── index.html                        # HTML entry point & SEO metadata
├── metadata.json                     # App metadata & capabilities
├── package.json                      # Dependencies & scripts (dev/start/build/postbuild/zip/lint)
├── server.ts                         # Express backend + Vite middleware + AI proxy + ZIP download
├── tsconfig.json                     # TypeScript configuration
├── vite.config.ts                    # Vite build config
├── ARCHITECTURE_BLUEPRINT.md         # This blueprint document
├── SOFTWARE_SCHEMA.json              # Machine-readable system & data schema
├── NEXT_AI_CONTINUATION_PROMPT.md    # Continuation prompt for downstream AI models
├── .env.example                      # Safe env template (no secrets)
├── scripts/
│   └── update-source-zip.mjs         # Source ZIP packager (auto-runs on postbuild & npm run zip)
├── public/                           # Static reference images/assets bundled locally
└── src/
    ├── main.tsx                      # React root mount
    ├── index.css                     # Tailwind CSS v4 entry (@import "tailwindcss";)
    ├── App.tsx                       # Central state orchestrator, shortcuts, cascade delete, handlers
    ├── types/
    │   └── studio.ts                 # Canonical TypeScript interfaces & types
    ├── data/
    │   └── presets.ts                # Presets, starter palettes, visemes, library categories
    ├── components/
    │   ├── DockablePanel.tsx         # Dockable/movable/resizable panel container
    │   ├── InputPreviewHud.tsx       # Live mouse button + modifier + keyboard preview HUD
    │   ├── ViewportCanvas.tsx        # Main SVG vector stage, node editor, props, character, rig overlay
    │   ├── CharacterSvg.tsx          # Parametric 5-view vector character renderer & anchors
    │   ├── ParticleCanvas.tsx        # Real-time HTML5 canvas VFX particle emitter
    │   ├── BottomTimeline.tsx        # Timeline, drag-to-retime, KF inspector, Curve Graph Editor
    │   ├── RightInspector.tsx        # Context-sensitive inspector (props, rig, smart fitting, behaviors)
    │   ├── NodeGraphPanel.tsx        # Rig/hierarchy & parent-child visual node graph
    │   ├── AssetLibraryView.tsx      # Searchable asset library, rules, auto-conversion switch, batch import
    │   ├── AudioLipSyncView.tsx      # Audio waveform, markers, viseme lip-sync mapping
    │   ├── ExportCentreView.tsx      # Character packages, Moho/CTA exports, baked animation, artwork export
    │   └── VectorizeModal.tsx        # Raster-to-vector contour reconstruction dialog
    └── services/
        ├── storage.ts                # IndexedDB (`Royalty2DStudioDB`) + localStorage layout persistence
        ├── rigMath.ts                # Character geometry, 2-bone IK, easing, track & parent/follow evaluation
        ├── libraryBehaviors.ts       # Per-library default rules, keyword inference, live motion/light eval
        ├── smartComponent.ts         # Auto-conversion to intelligent Smart Components
        ├── vectorNodes.ts            # Pure vector node creation, Bézier handles, merge, close, SVG path I/O
        ├── vectorizer.ts             # Canvas-based raster silhouette/contour vectorizer
        ├── svgSanitizer.ts           # SVG XSS sanitization for imported vectors
        ├── localPromptParser.ts      # Deterministic offline character prompt parser fallback
        └── exporter.ts               # JSZip package builder, SVG/PNG/sprite sheet/JSON manifest exports
```

---

## 4. Core Data Flows & Engines

### A. Pure Vector Drawing & Node Engine (`src/services/vectorNodes.ts`, `ViewportCanvas.tsx`)
- Tools: `select`, `select_points`, `move`, `rotate`, `pen`, `pencil`, `brush`, `eraser`, `line`, `rect`, `ellipse`, `polygon`, `text`, `fill`, `eyedropper`, `bone`, `test_rig`, `weight_paint`, `anchor`, `pan`, `zoom`.
- **Lazy Draw**: Pull-string radius (`4..80px`), smoothing (`0..0.95`), and catch-up on stroke release.
- **Node Editing (`select_points`)**:
  - Select individual or multiple anchor points.
  - Add new points on path segments or delete selected points (`Delete` key).
  - Toggle/reveal and drag cubic Bézier control handles (`cx1, cy1, cx2, cy2`).
  - **Auto-Merge**: Merges two endpoints/points within `mergeThreshold` px when `autoMerge` is ON (can be toggled OFF).
  - **Close Shape**: Any path with `3+` points can be closed into a filled vector polygon/curve.
- **Selection Functions**: Select All (`Ctrl+A`), Deselect (`Esc`), Duplicate (`Ctrl+D`), Delete (`Delete`), multi-select, marquee/box selection, align/order/group controls.

### B. Rigging & 5-View Character Engine (`src/services/rigMath.ts`, `CharacterSvg.tsx`)
- 16-bone base hierarchy (`Pelvis/Root`, `Spine/Torso`, `Neck`, `Head`, left/right `Upper Arm`, `Forearm`, `Hand`, `Thigh`, `Shin`, `Foot`) plus `customBones`.
- Analytic 2-bone Inverse Kinematics solver (`solveTwoBoneIK`) for `arm_l`, `arm_r`, `leg_l`, `leg_r` with FK/IK toggle per limb.
- Skin weights (`boneWeights`) with normalization (`normalizeSkinWeights`), smoothing (`smoothSkinWeights`), L/R mirroring (`mirrorSkinWeightsLR`), and `protectFace` lock.
- **Smart Bone Drivers** (`smartBoneDrivers`): Bone rotation ranges drive facial morph targets in real time.
- **5 Turnaround Views**: `front`, `three_quarter`, `side`, `back`, `top` share identical identity, proportions, and universal attachment anchors (`head_center`, `ear_l`, `ear_r`, `neck`, `shoulder_l`, `shoulder_r`, `chest`, `waist`, `hip`, `wrist_l`, `wrist_r`, `ankle_l`, `ankle_r`).

### C. Smart Component Auto-Conversion & Library Auto-Behaviors
- **`src/services/libraryBehaviors.ts`**: Defines `LIBRARY_RULES` for all 12 `AssetCategory` values (`characters`, `hair`, `clothing`, `faces`, `hands`, `props`, `environments`, `buildings`, `vehicles`, `animals`, `vfx`, `references`).
- `inferBehaviorForAsset()` detects asset intent by name, subcategory, tags, and `vfxType` (e.g., grass/tree waving, water flowing with direction & speed, street lamps/lights with ON/OFF/flicker/glow, cars with wheel spin & headlights, animals with idle bob, fire/explosion/rain/wind, cloth sway, hair 5-view adapt, auto eye blink, breathing).
- **`evaluateBehaviorTransform()`** computes real-time `dx, dy, dRot, dScaleX, dScaleY, glowOpacity, glowRadius, isLit, filterCss` at any time `timeSec`.
- **No-Floating Rule**: Grounded categories snap to `settings.groundY` by default (`grounded: true`, `unglued: false`); users can explicitly toggle **Unglue** per object.
- **Smart Component Conversion (`src/services/smartComponent.ts`)**: Global toggle (`settings.autoConvertLibraryAssets`) + per-asset switch (`asset.autoConvertEnabled`, ON by default) convert imported/loaded vectors into intelligent Smart Components with confirmation feedback.

### D. Animation Timeline, Keyframe Editability & Runtime Evaluation
- **`src/components/BottomTimeline.tsx`**:
  - Track headers support inline rename (double-click), track type badges (`BONE`, `MORP`, `VIS`, `SHAP`, `PROP`), keyframe count badge, visibility/lock toggles, per-track `+` quick-key button, and delete track.
  - **Drag-to-retime keyframes** horizontally along the timeline frame ruler.
  - **Inline KF Edit Inspector Bar**: Exact frame input, `←`/`→` nudge buttons, numeric Value input (or Viseme dropdown), Easing selector (`linear`, `easeIn`, `easeOut`, `easeInOut`, `step`), Copy, Paste at playhead, Duplicate to next open frame, and Delete.
  - **Interactive Motion Curve Graph Editor**: Drag keyframe dots vertically (value) and horizontally (frame), live `F# · Val #` readout, double-click graph canvas to insert keyframe.
- **Live Evaluation (`src/services/rigMath.ts`)**:
  - `evaluateTrackAtFrame(keyframes, frame)` applies easing interpolation.
  - `evaluateObjectTransformAtFrame(tracks, ownerId, baseX, baseY, baseRotation, frame)` evaluates keyframed `:x`, `:y`, and `:rotation` for shapes and scene props in both `ViewportCanvas.tsx` and baked frame exports (`handleRenderFrameSvg` in `App.tsx`).
  - `resolveParentFollowOffset(id, refsById, tracks, frame)` performs cycle-safe evaluation of `parentId` (100% delta inheritance) and `followGoalId` (`followStrength` 0..1).

### E. Cascade Deletion Contract
Deleting any animated entity automatically removes every linked animation track and keyframe:
- **Vector Shape(s)** (single or multi-selected): deletes tracks matching `ownerId === shapeId` or `targetKey.startsWith(shapeId + ':')`.
- **Scene Prop(s)**: deletes tracks matching `ownerId === propId` or `targetKey.startsWith(propId + ':')`, and clears dangling `parentId` / `followGoalId` references.
- **Vector Layer**: deletes the layer, its child shapes, and all tracks owned by the layer or any removed shape.
- **Imported Media Item**: removes the media entry and any linked animation tracks.
- **Custom Library Asset**: finds all placed `ScenePropInstance` items referencing `sp.assetId === assetId` and cascade-deletes both those instances and their linked animation tracks/keyframes.

### F. Storage & Persistence (`src/services/storage.ts`)
- **IndexedDB (`Royalty2DStudioDB` v1)** stores large projects and assets across three object stores: `projects`, `assets`, and `meta`. Blob URLs (`blob:`) are stripped before persisting to avoid broken references after reload.
- **localStorage** stores lightweight UI preferences:
  - `royalty2d_panel_layout_v1`: Full `PanelLayout` (widths, heights, collapsed flags, dock edges, floating rects, Node Graph state, `showInputPreview`).
  - `royalty2d_active_project_id_v1`: Last active project ID.
- `validateProjectImport()` validates JSON structure before replacing active state.

### G. Backend API & Security (`server.ts`)
Express serves both the API and the Vite middleware (dev) or static `dist/` (production) on port `3000`:
- `GET /api/health` — Returns `{ ok, service, aiConfigured, timestamp }`.
- `GET /api/source-zip-info` — Ensures `exports/royalty-2d-studio-source.zip` is up to date and returns `source-manifest.json`.
- `GET /api/download-source-zip` — Streams `exports/royalty-2d-studio-source.zip` with `Cache-Control: no-store`.
- `POST /api/ai/parse-character` — Rate-limited (20 req/min/IP), Zod-validated (`2..1200` chars), calls `gemini-helium` via `@google/genai` server-side Interactions API with strict JSON schema. Returns `503` if `GEMINI_API_KEY` is unconfigured (client falls back to `localPromptParser.ts`).
- `POST /api/ai/analyze-reference` — Rate-limited, Zod-validated (`image/png|jpeg|webp` data URL, max 8 MB), analyzes character reference via `gemini-helium` server-side.
- Request body limit: `10mb`. Secrets stay strictly server-side in `process.env.GEMINI_API_KEY`.
