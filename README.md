# ROYALTY 2D STUDIO — AI CHARACTER FORGE

A browser-based character concept and animation-preparation studio, connected to a separate Royalty Cloudflare Workers AI backend.

## Included in this package

- AI character image generation inside the studio interface.
- 2D, 3D-style image and automatic style selection.
- Prompt controls for full-body, portrait, dynamic-pose and concept-sheet framing.
- 1–4 sequential image variations per request (each variation is a separate model call).
- Generated-image previews, downloads and loading into the character canvas.
- Existing local vector character tools, project save/import, PNG import, starter rig preparation, animation lab, audio-driven mouth blocking and exports.
- Cloudflare Worker source in `worker/index.js`.

## AI architecture

Royalty 2D Studio does **not** use Gemini or the Google GenAI SDK.

The Pages API proxies character image-generation requests to the existing Royalty AI Worker using the server-side `AI_WORKER_URL` setting. The Worker uses its Cloudflare Workers AI binding named exactly `AI` and the configured image model. The Worker remains responsible for 2D, 3D-style and automatic prompt-style selection.

Only configure `AI_WORKER_URL` in the Cloudflare Pages environment. No Gemini API key, Google AI Studio secret, Google GenAI package or Gemini service is required.

The health endpoint reports whether the Royalty AI Worker URL is configured. It never requires or checks a Gemini credential.

## Image-generation limitations

- The configured model is `@cf/black-forest-labs/flux-1-schnell`.
- The Worker returns JPEG image data. The current model does not provide transparent-background output through this integration.
- “3D” currently means a stylized 3D-looking image, not a true editable 3D mesh. Use Blender or another 3D application to create actual geometry.
- Strong anatomy and full-body instructions improve prompts but cannot guarantee perfect hands, feet or limb placement. Image inspection and automatic regeneration are future enhancements.
- The current rigging workflow creates starter guides and approximate body-part masks. It is not a fully deformable production skeletal rig. Exact multi-view identity consistency and layered character editing remain future work.
- Cloudflare model availability, free allocations, account requirements and pricing can change. Check Cloudflare's current Workers AI pricing and model documentation before relying on a usage allowance. The project does not intentionally upgrade an account or add paid services.

## 1. Run the studio locally on Windows

1. Install Node.js LTS from https://nodejs.org/en/download.
2. Extract this repository into a folder such as `C:\Royalty2DStudio`.
3. Open that folder in PowerShell or VS Code terminal.
4. Set `AI_WORKER_URL` in your local environment to the deployed Royalty AI Worker URL.
5. Run:

```powershell
npm install
npm run dev
```

6. Open the local Vite address, normally `http://localhost:5173`.

## 2. Cloudflare Worker

The deployed Worker is named `royalty-2d-studio-ai`. Its Workers AI binding must remain named exactly `AI`.

The Worker source is `worker/index.js`. The Worker supports POST `/api/character/generate` with JSON fields `prompt`, `style` (`2d`, `3d` or `auto`), `steps` (1–4) and `n` (1–4). Variations are generated sequentially to avoid parallel bursts.

## 3. Host the frontend on Cloudflare Pages

This project uses Vite. Suggested Pages build settings:

- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `dist`

Set this server-side Pages environment variable:

`AI_WORKER_URL=https://royalty-2d-studio-ai.samvolume1.workers.dev`

Do not add Gemini credentials or Google AI Studio secrets. Keep the AI Worker and its `AI` binding intact.

## 4. Tests and build

Run source tests:

```powershell
npm test
```

Create the production frontend bundle:

```powershell
npm run build
```

A passing source test does not replace a live end-to-end browser test against the deployed Worker.

## 5. API test with PowerShell

```powershell
$uri = "https://royalty-2d-studio-ai.samvolume1.workers.dev/api/character/generate"
$body = @{
    prompt = "A cheerful African girl cartoon character, full body, wearing colourful clothes"
    style = "2d"
    steps = 4
    n = 1
} | ConvertTo-Json
$result = Invoke-RestMethod -Uri $uri -Method Post -ContentType "application/json" -Body $body
$result.success
$result.style
```

The response includes `images` (an array for the studio) and `imageBase64` / `imageDataUrl` for simple single-image tests.

## Film and Game workspace project backups

The dual-workspace shell keeps Film projects, scenes, Game worlds and levels in browser-local storage. Use **Export workspace backup** in the studio header to save a portable JSON backup. Use **Import workspace backup** to restore it in another browser or after clearing local site data.

Imports are limited to 1 MB and validate the project collections before replacing the current local workspace records. Keep an exported backup before importing another project's data. This planning layer does not yet represent a rendered film or a playable game build.

Film scene sheets capture the scene title, location, characters, background, props, camera direction, dialogue, audio cues and production notes. These are planning records; they do not yet render a multi-layer film or replace the Character Forge animation tools.

The Game Development workspace includes an interactive 12 × 8 top-down tilemap editor for each level. The first palette includes grass, water, road, building, tree and mountain tiles. Map edits are saved with the level in browser storage and included in workspace backups. This is a 2D level-layout prototype, not yet a playable runtime or game export pipeline.
