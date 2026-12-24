# Royalty 2D Studio — Production Build Plan

**Product promise:** One studio. One creative engine. Two worlds.

This document is the engineering acceptance plan for completing the actual software. A green Vite build is necessary but is not evidence that the creative workflows are complete.

## Current verified product boundary

The repository currently contains:
- Character & AI Forge as a browser-based editor, including drawing/vector tools, PNG import, starter auto-rig/body-part preparation, a limited timeline and export controls.
- A shared animation data engine with keyframe interpolation, easing, looping and layered track evaluation.
- Film workspace with project/scene planning and a timed WebM storyboard animatic.
- Game workspace with a 12×8 tile map and a basic keyboard playtest loop.
- Local browser persistence and JSON backup/restore.
- A Pages Function proxy to the existing Royalty AI Worker.

These are foundation implementations. They must not be described as a completed professional production suite.

## Build tracks and acceptance gates

### Track A — Character creation and asset pipeline
- Define a canonical character document schema: identity, layered artwork, vector/raster assets, pivots, hierarchy, constraints, rig definition, materials, metadata and version.
- Support editable layered imports; preserve original source and non-destructive edits.
- Build robust 2D skeletal hierarchy with parent-child transforms, pivots, inverse transforms, constraints and reusable rig templates.
- Bind vector and raster layers to bones; add skinning/deformation where appropriate and stable mesh/warp support for raster artwork.
- Add rig validation, undo/redo coverage, autosave/recovery, versioned import/export and asset thumbnails.
- Acceptance: create a character from scratch and from imported layered artwork, rig it, pose it, save/reopen it, and export a portable project without losing editable structure.

### Track B — Shared animation engine and editor
- Promote the shared engine from a clip sampler to a production timeline: tracks, layers, channels, keyframes, selection, multi-select, drag/snap, copy/paste, range selection, markers, onion-skin, playback range and zoom.
- Add rig-aware channels for translation, rotation, scale, visibility, shape/deform and facial controls.
- Add interpolation modes, easing curves, holds, retiming, clip blending, retargeting and reusable motion libraries.
- Add deterministic playback and a shared runtime adapter used by both Film and Game.
- Acceptance: animate a rigged character, save a clip, reuse it in a Film scene and a Game entity, and verify matching poses/timing.

### Track C — Film production
- Build a shot-based timeline and multi-track compositor: video/character layers, backgrounds, props, camera, transforms, masks, transitions and compositing.
- Add audio tracks, waveform display, trim, gain, fades, sync, dialogue/voice, music and sound effects.
- Add scene/shot sequencing, camera controls, preview quality settings, render queue, progress, cancellation and recoverable project state.
- Export a final video with synchronized mixed audio, plus project interchange and individual assets.
- Acceptance: create a multi-shot film with animated shared characters, camera moves, composited layers and synchronized audio; export and reopen the project.

### Track D — Game production
- Build a scene/entity editor with reusable prefabs, layers, tilemaps, collision shapes, triggers and a scene hierarchy.
- Implement a deterministic 2D runtime: physics, input mapping, animation state machines, camera, audio, particles, UI, save state and scene transitions.
- Add NPC behavior, dialogue, quests, inventory, interactions and configurable events as modular systems.
- Add debugging tools, performance profiling, asset packaging and playable web export; desktop packaging can follow.
- Acceptance: build and play a multi-scene game with collisions, NPC dialogue/quest flow, audio, transitions and a distributable build.

### Track E — AI and asset services
- Keep Gemini removed. Keep the existing Royalty AI Worker as the image-generation provider.
- Verify Worker availability, Pages proxy routing, authentication/rate limiting, input limits, error handling, timeout/retry and usage controls.
- Support generated image ingestion into the editable asset pipeline; distinguish generated flat images from layered assets and native 3D geometry.
- Never represent an image as a rigged model or native 3D mesh.
- Acceptance: generate an image through the production Pages endpoint, import it, preserve it in a project, and export the project safely.

### Track F — Project storage and reliability
- Move beyond browser-only storage for production collaboration: authenticated user projects, durable asset storage, version history, autosave, conflict handling, backup and restore.
- Define project ownership, access controls, quotas, retention, upload validation and recovery.
- Keep offline/local project workflows available where practical.
- Acceptance: projects survive browser/device changes and can be restored from a verified backup.

### Track G — Quality, accessibility and release
- Add real browser end-to-end tests for the critical flows above, not only source-text assertions.
- Test desktop, tablet and mobile layouts and interactions.
- Add accessibility checks, keyboard navigation, reduced motion, error/empty/loading states and performance budgets.
- Add CI on every feature branch and pull request to main.
- Add production smoke tests for Pages, AI Worker, persistence, imports, exports and asset delivery.
- Publish a known-limitations page and versioned release notes.

## Release gates

Do not label the studio production-ready until:
1. Each track has an agreed first production milestone and its acceptance tests pass.
2. Browser E2E tests pass on desktop and mobile viewports.
3. AI Worker and production environment configuration are verified.
4. Project persistence, backups and restore are verified.
5. Film export includes synchronized audio and game export produces a playable deliverable.
6. Monitoring, error reporting, security limits and recovery procedures are in place.

## Delivery discipline

- Work on feature branches; do not merge to main without explicit user authorization.
- Keep Gemini and its connections out.
- Preserve the existing Royalty AI Worker.
- Do not replace functional workflows with mockups or static demonstrations.
- Each milestone must include working code, tests, a preview deployment, and a concise acceptance report.
