# Royalty 2D Studio — Shared Cloud Backend

## Access model

The Studio is intentionally a public, no-login workspace. Workmates can open the Render URL without invitations, personal accounts, or owner approval. Every visitor uses the same shared project and asset library.

This is public internet access, not a building-only network boundary. Anyone who obtains the URL can read, change, or delete shared work. Do not store confidential material here. If the service must be technically restricted to the building later, use a network boundary such as a building VPN or fixed-IP access rule rather than adding user accounts and collaboration roles.

## Runtime connections

The Express server connects to Neon. No database password, storage key, or Neon API credential is sent to the browser.

Required Render environment variables:

- `DATABASE_URL`: PostgreSQL connection string for the restricted `royalty_studio_app` role, database `royalty_2d_studio`.
- `STUDIO_OWNER_ID`: shared workspace owner-record UUID. This record is not used for interactive sign-in.
- `AWS_ACCESS_KEY_ID`: Neon Object Storage credential token ID.
- `AWS_SECRET_ACCESS_KEY`: matching S3 secret.
- `AWS_ENDPOINT_URL_S3`: branch-specific Neon S3 endpoint.
- `AWS_REGION`: `eu-central-1`.

Optional:
- `GEMINI_API_KEY`: enables the existing Gemini character parser and reference-image analysis.

## Connected resources

PostgreSQL tables:
- `public.studio_projects`: shared project JSON and metadata.
- `public.studio_project_versions`: manual-save snapshots.
- `public.studio_assets`: private object metadata and ownership references.

Private Neon Object Storage buckets:
- `project-files`: imported video and project media.
- `imported-assets`: reusable user-imported Studio library assets.
- `audio-assets`: imported audio and timeline sound.
- `exports`: available for cloud export artifacts.

## Data flow

- Local IndexedDB remains the fast local-first cache.
- Project autosaves write locally and then sync to the shared PostgreSQL workspace.
- The Projects Manager merges cloud projects with the local cache.
- Manual Save creates a version-history snapshot.
- Imported video and audio use short-lived signed upload/download URLs; the storage credentials stay on the server.
- Reusable imported library assets are serialized as small JSON objects and uploaded through the same short-lived signed PUT flow; `kind` and `assetId` metadata allow clean cross-browser library hydration.
- Signed upload URLs default to 300 seconds and may be shortened (1–300 seconds); `imported-assets` uploads are capped at 8 MiB and media uploads at 100 MiB.
- Library asset updates keep the previous object until the replacement PUT succeeds, then remove older versions; hydration chooses the newest version if cleanup is interrupted.
- The client removes presign metadata when a PUT fails; deletion also tolerates an object that is already absent, so a handled upload failure cannot block project cleanup.
- If the network is unavailable, local editing and local saves continue. Cloud sync retries on later saves/opening the project list.

## API

- `GET /api/cloud/status`
- `GET /api/cloud/projects`
- `PUT /api/cloud/projects`
- `DELETE /api/cloud/projects/:id`
- `GET /api/cloud/projects/:id/versions`
- `POST /api/cloud/projects/:id/versions`
- `POST /api/cloud/assets/presign` (creates metadata and returns a short-lived signed PUT URL; accepts optional `metadata` and `expiresInSeconds`)
- `GET /api/cloud/assets`
- `GET /api/cloud/assets/:id/download`
- `DELETE /api/cloud/assets/:id`

The API is deliberately unauthenticated to match the requested no-login shared-workspace experience. Keep server secrets in Render environment variables only.
