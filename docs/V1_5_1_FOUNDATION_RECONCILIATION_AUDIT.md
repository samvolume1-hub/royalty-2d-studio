# Royalty 2D Studio — v1.5.1 Foundation Reconciliation Audit

Date: 2026-12-23

## Source-of-truth decision

The supplied `royalty-2d-studio-v1.5.1-2026-12-23.zip` is the newer application baseline. It is a React 19 + TypeScript + Vite + Express project (package version 1.5.1). The current GitHub `main` and `feat/royalty-studio-dual-workspaces` contain an older, separate Vite/vanilla-JavaScript implementation. The v1.5.1 source must be reconciled into the development branch before adding production workspace features. Do not replace v1.5.1 with the older branch implementation.

## v1.5.1 capabilities confirmed in the archive

- Character design and editing, turnaround views, rig and parts editing.
- Hierarchical rigging, normalized skin weights, weight painting and imported PNG mesh deformation.
- Animation timeline, playback and motion presets.
- Project library/autosave and SVG, PNG, data ZIP and source ZIP exports.
- React/TypeScript frontend and Express server.

## AI and 3D preservation contract — non-negotiable

The following existing integration points must remain available and be regression-tested after every major change:

1. **Gemini Prompt Director** — `POST /api/character/analyze`, using `GEMINI_API_KEY` and model `gemini-helium`.
2. **Gemini Vision Auto-Rig** — `POST /api/character/auto-rig`, using `GEMINI_API_KEY` and model `gemini-helium`.
3. **External image-generation worker** — `POST /api/character/generate`, proxying to `AI_WORKER_URL/api/character/generate`.
4. The generation proxy accepts `2d`, `3d`, and `auto` style values and supports one to four requested outputs. Preserve these request and response contracts.
5. Preserve the Cloudflare Worker deployment and its environment configuration. The archive intentionally excludes private environment files and does not include the Worker source; do not replace, rename, or silently clear the deployed Worker URL or secrets.

Important distinction: the v1.5.1 client exposes a 3D-style generation route through the external worker. The archive alone does not prove that this returns an editable 3D mesh/model; verify the live worker's actual output contract before describing it as native 3D model generation. Regardless, keep the 3D generation mode and its existing route intact.

## Gaps against the approved build mission

- A complete film production workspace is not yet present.
- The current animation timeline is character animation, not a complete multi-scene film editor.
- The archive documents image/vector/data/source exports; it does not establish a finished video render/export pipeline.
- A separate game-development workspace is not yet present.
- The archive does not include the external Cloudflare Worker source or private deployment configuration.

## Required integration sequence

1. Reconcile the complete v1.5.1 source into the development branch without changing live `main`.
2. Confirm the React/Vite build and TypeScript checks.
3. Run regression checks for Prompt Director, Gemini Vision Auto-Rig, and Cloudflare generation in `2d`, `3d`, and `auto` modes.
4. Integrate Film and Game as separate workspaces around the existing character/rig/animation engine; do not fork or replace that engine.
5. Build film scenes, backgrounds, props, multiple characters, camera, dialogue and audio.
6. Implement deterministic project save/reopen and a real video-render/export pipeline.
7. Build the separate Game Studio using shared creative assets where formats permit.
8. Test desktop, tablet and mobile before considering a preview release.

## Build integrity

No production deployment, merge to `main`, destructive change, AI endpoint replacement, or paid service addition is authorized by this audit. A dependency installation attempt in the working container timed out, so no successful production build or typecheck is claimed.
