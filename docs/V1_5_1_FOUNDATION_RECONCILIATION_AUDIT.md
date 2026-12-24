# Royalty 2D Studio — Foundation Reconciliation Audit

Date: 2026-12-24

## Active application entry point

The deployed studio shell is a Vite multi-page app. `index.html` loads `src/main.js` and `src/workspaces.js`; the Character & Animation Forge is mounted from `standalone.html` inside the Forge workspace. Vite explicitly builds both HTML entry points so the embedded editor is present in the Cloudflare Pages output.

The full Character Forge is the active character-production engine. It includes vector character drawing/editing, view controls, PNG import, local starter auto-rigging, body-part masks, animation timeline/playback, audio-assisted mouth blocking and character exports. Do not replace this with the smaller staged character-reference prototype.

## AI provider decision — Gemini removed

The active app does not use Gemini or Google AI Studio. Do not reintroduce:
- `GEMINI_API_KEY`
- `@google/genai`
- Gemini prompt analysis or Gemini vision auto-rig endpoints
- Google AI Studio secrets or server dependencies

The existing Cloudflare image-generation Worker is retained. Pages proxies `POST /api/character/generate` to `AI_WORKER_URL/api/character/generate`. The Worker keeps its Workers AI binding named `AI`, its existing model configuration and the `2d`, `3d`, and `auto` style contract.

The 3D generation option currently returns a stylized 3D-looking image, not a native editable 3D mesh. Do not describe it as a mesh exporter.

## Shared character engine

- The standalone Forge publishes its current vector character SVG and design metadata to the parent studio using a same-origin `postMessage` bridge.
- The studio stores a shared local character library and provides Film and Game assignment actions.
- Film assignment carries the selected character into the film's existing scenes and newly created scenes.
- Game assignment stores the selected character on the world and renders its SVG as the playtest player avatar.
- Workspace backups retain shared character SVG artwork, scene character IDs and game-world character assignments. The backup parser keeps old backups without these fields compatible.
- This bridge covers current Forge vector artwork. AI-generated image results and imported PNG assets are not yet automatically converted into layered shared assets.

## Film and Game workspaces

### Film
- Local film projects and editable scene sheets.
- Shared Forge character assignment at film and scene level.
- Per-scene duration, storyboard preview and previous/next scene controls.
- WebM export of a timed storyboard animatic.
- Final multi-layer character compositing, camera animation, audio mixing and finished film rendering remain future milestones.

### Game
- Local game worlds and 12 × 8 tile maps.
- Terrain plus treasure, NPC and portal object placement.
- Playtest board with WASD/arrow movement, solid-terrain collision, treasure collection and the assigned shared character as the player avatar.
- Full physics, vehicle systems, combat, enemy AI, quest progression, dialogue, level transitions and packaged builds remain future milestones.

Both workspaces support browser-local autosave and validated portable JSON backups. Browser-local storage is not cloud sync.

## Validation and release boundaries

- GitHub Actions run #38 passed dependency installation, source/workspace tests and the Vite production build for commit `62d6e52`.
- Cloudflare Pages confirmed a successful preview deployment for commit `62d6e52`.
- Real-browser interaction and live Worker generation tests remain required.
- Keep work on `feat/v151-react-foundation-migration`. Do not merge to `main`, deploy production, replace the existing Worker or add paid services without explicit approval.
