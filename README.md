# Royalty 2D Studio

Royalty 2D Studio is a browser-based creative production hub with three connected workspaces:

- **Character & Animation Forge** — the full character editor in `standalone.html`, mounted inside the studio shell. It includes editable vector character artwork, turnaround views, drawing controls, PNG import, starter rigging, body-part preparation, animation timeline, playback, audio-assisted mouth blocking, and export tools.
- **Film Animation** — local film projects, editable scene sheets, scene order, duration controls, storyboard preview and timed WebM animatic export. Characters from the Forge can be added to a film and its scenes.
- **Game Development** — local game worlds, a 12 × 8 tilemap, terrain and object placement, player start selection, keyboard playtesting, solid-terrain collision and treasure collection. A shared Forge character can be assigned as the world character and appears as the playtest avatar.

## Shared character pipeline

The Character Forge publishes the current editable vector character artwork and its design metadata to the studio shell. Film and Game share a local character library: add a character to the selected film and its existing scenes, or assign it to the selected game world. Shared character artwork and scene assignments are included in workspace JSON backups. This first bridge transfers the Forge's current vector artwork; generated AI images and imported PNGs still need their own dedicated asset-import workflow before they become fully layered animation/game assets.

## AI architecture

The studio uses the existing Royalty Cloudflare AI Worker for image generation. The active application does not require Gemini, Google AI Studio, the Google GenAI SDK or Google API keys.

- Pages API: `POST /api/character/generate`
- Worker route: `POST /api/character/generate`
- Server-side Pages setting: `AI_WORKER_URL`
- Supported generation styles: `2d`, `3d`, `auto`
- Worker AI binding: `AI`

The Pages frontend never receives provider credentials. Configure `AI_WORKER_URL` as a server-side Cloudflare Pages variable. For local Vite development, create a local `.env` file using `.env.example` as a template. Never commit secrets.

**3D clarification:** the current Worker produces a stylized 3D-looking image. It does not create an editable 3D mesh or native Blender project. The Character Forge's 3D-style preview is a separate presentation feature.

## Run locally

Requires Node.js 22 or a compatible current LTS release.

```bash
cp .env.example .env
# Set AI_WORKER_URL in .env to the deployed Royalty AI Worker URL
npm install
npm run dev
```

Open the Vite local URL, normally `http://localhost:5173`.

## Cloudflare Pages

- Build command: `npm run build`
- Build output directory: `dist`
- Server-side environment variable: `AI_WORKER_URL`

Pages Functions are stored under `functions/`. The image-generation Worker is a separate Cloudflare Worker and must retain its existing Workers AI binding named `AI`.

## Saving and exports

Character projects and workspace projects save in browser-local storage. Use the character project export, data ZIP and the studio's **Export workspace backup** control to keep portable backups. Film and Game JSON data can be exported and imported separately through the workspace backup.

Film WebM output is a timed storyboard animatic, not yet a finished multi-layer film compositor or audio-mixed final render. Game playtesting is an early 2D prototype: full physics, quest progression, NPC dialogue, combat, enemy AI, level transitions and packaged game builds remain future milestones.

## Validation

```bash
npm test
npm run build
```

A passing CI build does not replace a live browser test of the deployed Worker and preview application.
## Preview acceptance checklist

After each preview deployment, verify these flows in a real browser:

1. Open Character & AI Forge; draw and edit a character, switch turnaround views, import a PNG, inspect rig controls, play an animation and export a character asset.
2. Open the AI image prompt drawer; generate one 2D image and one 3D-style image through the existing Worker, then load an output into the character canvas.
3. Create a film, add two scenes with different durations, switch the preview scene and export a short WebM animatic.
4. Create a shared character in the Forge, confirm it appears in both Film and Game libraries, add it to a film and its scenes, then assign it to a game world and verify it appears as the playtest avatar.
5. Create a game level; paint a wall of water or mountains, place a treasure, start playtest, move with WASD/arrows, verify collision and collect the treasure.
6. Export a workspace backup, reload the preview, and import the backup to confirm shared characters and assignments persist.
7. Repeat layout and interaction checks at desktop, tablet and mobile widths.

Keep a portable workspace backup before testing imports. Browser-local projects do not automatically sync between devices.

## Animation engine — first production pipeline layer

The shared animation engine provides:
- Numeric, vector and nested character-property keyframe interpolation.
- Linear, ease-in, ease-out, ease-in-out and step easing.
- Looping and clamped playback.
- Layered tracks with blend weights, disabled tracks and additive numeric channels.
- Reusable neutral, walk, run, jump and wave pose clips.

The **Animation Engine** workspace exposes a starter motion library, procedural pose preview, and assignment controls for selected Film scenes and Game worlds. The Character Forge timeline now supports editing individual keyframe times and six joint-angle channels; adding or editing keyframes publishes a reusable character-specific clip into the shared animation library, where Film and Game can select it. The same clip data is sampled by the Film storyboard preview and Game player-avatar presentation, and is preserved in portable workspace backups.

This is an integration foundation, not yet a full animation editor: editable timeline/keyframe controls, full skeletal-rig binding, layered character animation and synchronized real-time runtime playback remain next milestones. The current preview uses a procedural stick-character renderer. Multi-layer film composition, audio mixing, NPC/quest systems and packaged game builds are also still in development.
