# Next AI Continuation Prompt — Royalty 2D Studio

Paste this prompt into any AI coding agent after unzipping `royalty-2d-studio-source.zip`:

---

You are continuing development of **Royalty 2D Studio**, a single-window, vector-first 2D illustration, character rigging, VFX, lip-sync, scene composition, animation, and export studio built with **React 19, TypeScript, Vite 8, Tailwind CSS v4, Express 4, Zod, JSZip, and `@google/genai`**.

Before writing any code, read these three files in the project root:
1. `ARCHITECTURE_BLUEPRINT.md` — System design, layout, module map, and data flows.
2. `SOFTWARE_SCHEMA.json` — Machine-readable schema of entities, docks, tools, library rules, persistence, and API endpoints.
3. `package.json` — Scripts and dependencies.

## Quick Start Commands
```bash
npm install
npx tsc --noEmit      # Type check (alias: npm run lint)
npm run dev           # Starts Express + Vite dev server on http://localhost:3000
npm run build         # Production build (automatically runs postbuild ZIP update)
npm run zip           # Manually refreshes exports/royalty-2d-studio-source.zip
```

## Non-Negotiable Invariants (DO NOT BREAK)
1. **Single-window workspace**: Keep all workflows (Draw, Character, Rig, Animate, Scene, Audio, Assets, Export) inside one window with dockable/movable/resizable panels (`DockablePanel.tsx`). Do not launch separate browser windows.
2. **Flat charcoal/graphite aesthetic**: Preserve `#202226`–`#30343A` panels, `1px` `#3E434B` borders, and muted gold `#D6B64C` accent.
3. **Pure vector-first drawing**: Drawn shapes and lines must always remain editable vector nodes (`points[]` + Bézier handles `cx1/cy1/cx2/cy2` + SVG `d`), with Lazy Draw, Add/Delete point, Auto-Merge toggle, and Close Shape at 3+ points.
4. **No built-in base characters**: Do NOT re-add starter characters (`Clara`, `Kwame`, `Zuri`, `Lucia`). Keep the Character Rig layer hidden by default.
5. **Cascade deletion**: Whenever ANY animated entity is deleted (shape, prop, layer + children, media item, or custom library asset + its placed prop instances), ALL associated animation tracks and keyframes MUST be deleted together, and dangling `parentId`/`followGoalId` links must be cleared.
6. **Real controls only**: No fake sliders, placeholder exports, or decorative buttons. Every visible button must mutate real state or export real verified data.
7. **Honest interoperability claims**: Never claim that generic SVG/JSON exports contain native proprietary `.moho` or `.ctActor` binary rigs (`nativeMohoRigIncluded: false`, `nativeCartoonAnimatorSkeletonIncluded: false`).
8. **Security & clean ZIP**: Never hardcode API keys or include `.env`, `node_modules`, `dist`, `.git`, or `exports` inside `exports/royalty-2d-studio-source.zip`. Always run `npm run zip` after major upgrades and verify the archive contents.

## Current Verified Capabilities
- Full keyframe editability in `BottomTimeline.tsx` (drag-to-retime, inline Frame/Value/Viseme/Easing inspector bar, Copy/Paste/Duplicate/Nudge, inline track rename, quick-key `+` button, interactive Motion Curve Graph Editor).
- Runtime evaluation of keyframed `:x`/`:y`/`:rotation` transforms for shapes and scene props (`evaluateObjectTransformAtFrame`) plus cycle-safe `parentId` / `followGoalId` evaluation (`resolveParentFollowOffset`) in both `ViewportCanvas.tsx` and baked frame rendering (`App.tsx`).
- Full cascade deletion across shapes, props, layers, media items, and custom library assets.
- Dockable & floating panel persistence in `localStorage` (`storage.ts` preserves all dock edges and float rects across reloads).
- Library rules & live auto-behaviors (`libraryBehaviors.ts`) including grass waving, water flow, lights ON/OFF/flicker/glow, cars, animals, fire/explosion/rain/wind, cloth sway, 5-view hair adapt, auto eye blink, breathing, and grounded No-Floating rule with Unglue toggle.
- Smart Component auto-conversion (`smartComponent.ts`) with global and per-asset switches (ON by default).
- Live mouse & keyboard preview HUD (`InputPreviewHud.tsx`), full Select functions, and panel Reset (`R`) buttons.
- Complete 16-bone rig + custom bones, 2-bone IK/FK, skin weights, Smart Bone drivers, 5-view turnarounds, and editable rig package exports.
- Server-side rate-limited, Zod-validated Gemini endpoints (`/api/ai/parse-character`, `/api/ai/analyze-reference`) with offline local fallbacks.

## Known Limitations & Recommended Next Roadmap
1. **Automated test suite**: Add Vitest unit tests (`rigMath.ts`, `vectorNodes.ts`, `libraryBehaviors.ts`, `storage.ts`, cascade deletion) and Playwright end-to-end smoke tests.
2. **True Bézier tangent handles in Curve Editor**: Upgrade `BottomTimeline.tsx` curve graph dots from easing-preset curves to draggable cubic Bézier tangent handles (`cp1`/`cp2`).
3. **Native video encoding (MP4 / MOV)**: Add optional server-side `ffmpeg` pipeline or WebCodecs/WASM encoder for true MP4/MOV video exports (currently outputs PNG sequences, sprite sheets, SVGs, and ZIP packages honestly without faking MP4).
4. **Layered PSD & native rig bridges**: Implement genuine layered PSD writer (preserving named G3 Cartoon Animator / Moho group hierarchies) and validate import inside Moho and Reallusion Cartoon Animator where installed.
5. **Expanded vector reconstruction**: Enhance `vectorizer.ts` with color-region quantization and Bezier curve fitting so imported raster references convert into multi-layer editable vector components instead of single contour paths.
6. **Multi-character scene rigs**: Extend `scene.extraCharacters` with full independent timeline tracks, per-character rig selection, and independent IK/lip-sync controls.

Please begin by inspecting the codebase, running `npx tsc --noEmit` and `npm run build` to confirm your baseline, proposing a focused prioritized plan for the next upgrade, implementing it cleanly without breaking any invariants above, and refreshing `exports/royalty-2d-studio-source.zip` when done.
