# Royalty 2D Studio — Master Implementation & Verification Checklist

**Mission rule:** One task at a time. Do not start the next task until the current task is implemented, exercised through real application interactions, acceptance-tested, regression-checked, and recorded as VERIFIED.

**Workspace constraints**
- Keep the existing single-window Studio architecture.
- Keep the public, no-login shared workspace model. Do not add accounts, invitations, roles, or owner-only gates.
- Keep server credentials server-side and object-storage buckets private.
- Preserve local-first editing and optional cloud sync.
- Do not touch the user's local working copy unless explicitly asked.
- Protect existing projects/assets. Destructive tests must use disposable test fixtures and clean them up.
- Never claim native MP4/MOV, PSD, Moho, or Cartoon Animator compatibility unless the actual output is generated and validated in the target application.

## Status legend
- [ ] NOT STARTED
- [~] IN PROGRESS
- [x] VERIFIED — only after all required acceptance checks pass
- [!] BLOCKED — limitation and dependency must be documented

## Execution ledger

| Task | Status | Evidence |
|---|---|---|
| M0. Persist and maintain this mission checklist | [x] VERIFIED | Merged into `main` in commit `d2127cb0`; checklist is maintained here |
| T1. Establish automated test foundation and baseline | [x] VERIFIED | PR #19 merged as `11d899dc`; 9/9 unit tests, 3/3 Chromium E2E tests, TypeScript, production build, and existing root regression suite passed |
| T2. Verify cloud project lifecycle across clean browser/device contexts | [x] VERIFIED | PR #22 merged; live project lifecycle passed again in PR #23, #24, and #25 CI with PR-only execution |
| T3. Verify cloud asset upload, download, hydration, and deletion | [x] VERIFIED | PR #26 merged as `606a5787`; live asset lifecycle passed (2/2); database contains no T3 fixtures; all four private storage buckets are empty |
| T4. Verify offline/local-first behavior and conflict/retry safety | [x] VERIFIED | PR #28 merged as `d9734fed`; live isolated-preview CAS and full regression suite passed; production deployment is live |
| T5. Audit and test core drawing/vector editing | [x] VERIFIED | PR #39 merged as `b0b0046`; full PR CI and post-merge main CI passed; Render deployment is live |
| T6. Audit and test timeline/keyframe/curve editing; implement true Bézier tangents | [x] VERIFIED | PR #41 merged as `f6f2eec`; exact-head full CI passed; Render deployment is LIVE |
| T7. Audit and test character rigging, IK/FK, weights, smart bones, turnarounds | [x] VERIFIED | PRs #43, #45, #46, and #48 are merged. Live production rig acceptance passed on the deployed T7 implementation; exact-head CI run `51964724464` passed the full suite, live cloud lifecycle, production rigging test, T4 CAS, and production build. |
| T8. Audit and test scene composition, hierarchy, behaviors, cascade deletion | [x] VERIFIED | PR #50 implementation and PR #51 project-scoped deletion merged; PR #52 stabilized signed-media lifecycle acceptance; PR #54 stabilized hydrated rigging E2E. Main CI run `51975661952` passed 42 browser tests, TypeScript, unit/service tests, production build, deployed-commit wait, and production project-scoped deletion isolation. PR #52/#54 full CI also passed live cloud project/asset lifecycle, live rigging acceptance, and T4 CAS. Render is LIVE on `f27f18b`. |
| T9. Implement independent multi-character scene rigs and animation | [ ] NOT STARTED | Pending |
| T10. Audit audio import, waveform, lip-sync, visemes, and playback/export sync | [ ] NOT STARTED | Pending |
| T11. Audit export formats and package integrity | [ ] NOT STARTED | Pending |
| T12. Implement and validate genuine MP4 export | [ ] NOT STARTED | Pending |
| T13. Implement and validate genuine MOV export | [ ] NOT STARTED | Pending |
| T14. Implement and validate layered PSD export | [ ] NOT STARTED | Pending |
| T15. Audit Moho/Cartoon Animator interchange packages and document boundaries | [ ] NOT STARTED | Pending |
| T16. Implement/validate native Moho bridge, if technically and legally feasible | [ ] NOT STARTED | Pending |
| T17. Implement/validate native Cartoon Animator bridge, if technically and legally feasible | [ ] NOT STARTED | Pending |
| T18. Improve raster-to-vector reconstruction: color regions, layers, contour cleanup | [ ] NOT STARTED | Pending |
| T19. Implement curve fitting and editable Bézier reconstruction for vectorization | [ ] NOT STARTED | Pending |
| T20. Full integration, regression, deployment, and source-package verification | [ ] NOT STARTED | Pending |

## Task definitions and acceptance gates

### M0 — Persistent mission record
- Keep this checklist in the repository and update it after every verified task.
- Record task status, commit/PR, files changed, commands/checks, actual interaction tests, regression results, deployment evidence, and known limitations.
- Do not mark work VERIFIED based on static code review or CI alone.

### T1 — Automated test foundation and baseline
**Scope:** Add a suitable unit/component test runner and browser E2E framework without changing Studio behavior.
- Inspect existing TypeScript/Vite setup, CI workflows, and testable pure services first.
- Add unit tests for vector node operations, rig math/keyframe evaluation, library behavior transforms, cascade deletion, and storage serialization/sync logic.
- Add browser smoke coverage for app startup, workspace navigation, project create/open/save, core drawing interaction, timeline interaction, and export entry points.
- Run tests locally in CI/automation and on the deployed preview where supported.
**Acceptance:** deterministic tests pass in CI; E2E tests perform real browser interactions; baseline failures are documented rather than hidden; no feature behavior changes.

### T1 verification record — 2026-12-25 (PR #19)

**Result:** VERIFIED. The new tests exercise the `studio-app/` application rather than relying on the separate root-level legacy suite. The change preserves the existing user-facing workflows; cascade deletion and storage behavior were extracted into pure, testable functions without changing the existing policy.

**Files changed:**
- `studio-app/package.json` — `test` and `test:e2e` scripts.
- `.github/workflows/studio-ci.yml` — TypeScript, unit, Chromium browser E2E, and production-build gates; Playwright runner pinned to 1.56.1 and Ubuntu 24.04.
- `studio-app/src/App.tsx` and `studio-app/src/services/projectMutations.ts` — isolate cascade deletion as a pure project transformation.
- `studio-app/src/services/storage.ts` — isolate IndexedDB-safe serialization and timestamp-based cloud/local sync decision.
- `studio-app/tests/core-services.test.ts` — nine deterministic service tests.
- `studio-app/e2e/studio-smoke.spec.ts` and `studio-app/playwright.config.ts` — real-browser startup/navigation, project create/save/project manager, JSON export, timeline visibility, and pointer-driven drawing tests.

**Verification performed:**
- `npm run lint` — PASS.
- `npm test` — PASS, 9 tests.
- `npm run test:e2e` — PASS, 3 Chromium browser tests; real UI clicks, project save/manager, JSON download, and pointer drawing were exercised.
- `npm run build` — PASS; postbuild source ZIP generation completed (61 files, approximately 5.4 MB).
- Existing root-level regression workflow — PASS, 83 tests; this is additional coverage for the separate legacy root app, not a substitute for the `studio-app/` tests.
- GitHub Actions checks and Cloudflare Pages PR check — PASS.
- PR #19 merged into `main` as `11d899dc1d7a52ab7a5ab5b3db2423cfa0360a15`.

**Known baseline note:** the Studio production build reports a non-blocking large-chunk warning (main JS bundle approximately 909 kB, above the 500 kB advisory threshold). No performance optimization was included in T1. Cloud lifecycle, clean-browser round-trip, offline sync, and conflict tests remain in T2–T4; no destructive live cloud tests were run in T1.

### T2 — Cloud project lifecycle
- Use a disposable test project only.
- Verify status endpoint, create/save, list, refresh, open, edit/save, version snapshot/list, cross-browser retrieval, and delete.
- Confirm cloud state persists after browser storage is cleared in the test browser.
- Verify delete result and absence from the project list; confirm no unrelated project is affected.
**Acceptance:** a project created in Browser A can be opened in a clean Browser B using the shared public workspace; all content survives; delete is correctly scoped.

### T2 verification record — 2026-12-25 (PR #21)

**Result:** Initial live test passed against the live Render deployment using a uniquely named disposable project and three clean Chromium browser contexts. A later workflow rerun exposed a test-runner concurrency race: the `push` workflow and `pull_request` workflow both ran the live test at the same time. One run observed the other run's temporary T2 fixture disappear during the pre-existing-ID comparison. The Neon aggregate count after both runs was zero for projects, versions, and assets. No backend deletion defect is indicated; the test is being hardened to run live checks only on PR events and to exclude concurrent T2 fixtures from the pre-existing-project baseline. T2 remains IN PROGRESS until the corrected rerun passes.

**Preflight:** Render service `royalty-2d-studio` was live on commit `944d84d`. Neon project `hidden-wave-45738077`, production branch `br-polished-heart-bgpnwdba`, database `royalty_2d_studio` had one owner record and zero project, version, or asset rows before the test.

**Live interaction sequence:**
1. Browser A created and saved a uniquely named project through the Studio UI; the cloud API returned success and manual version 1 was listed.
2. Browser A drew a vector rectangle, renamed the project, saved again, and verified the cloud record contained the updated name and vector shape; manual version 2 was listed.
3. Browser B used a fresh browser profile, refreshed the live app, found the shared project in Projects Manager, opened it, and confirmed the name and vector content were hydrated from cloud.
4. Browser B deleted only the disposable fixture through the Projects Manager UI. The cloud project list no longer contained its ID and its version list was empty.
5. Browser C used another fresh profile and confirmed the deleted fixture did not reappear. The test compared pre-existing project IDs before/after and confirmed they were unchanged.
6. A final exact-ID cleanup request ran in `finally` as a safety net.

**Verification so far:** PR #21 live Playwright test passed (1/1); local Studio E2E passed (3/3); unit tests passed (9/9); TypeScript, production build, root regression workflow, and Cloudflare Pages check passed. A later PR #22 rerun failed only at the baseline-ID preservation assertion while the main-push live test was running concurrently. The database was checked afterward and still reported `projects=0`, `versions=0`, `assets=0`. The corrected PR #22 rerun is the final gate.

**Files changed:** `studio-app/package.json`, `.github/workflows/studio-ci.yml`, `studio-app/playwright.cloud.config.ts`, `studio-app/e2e-cloud/cloud-project-lifecycle.spec.ts`, and this checklist. No cloud backend or database schema changes were made.

**Merge:** PR #21 merged into `main` as `b3e92a5e92e5b8e1714f64ef62e659c998b0a7e5`.

**Known boundary:** this verifies project persistence and deletion for the current public shared-workspace design. It does not verify media/object-storage round trips (T3), offline/conflict behavior (T4), or simultaneous editing. The API remains intentionally unauthenticated, so the public URL is internet-accessible rather than building-network-only.

### T3 implementation record — BLOCKED

**Preflight:** Neon Object Storage confirms the four configured buckets (`project-files`, `imported-assets`, `audio-assets`, `exports`) exist and are private. The Render service has the required storage environment-variable names; the live cloud status reported storage configured without returning credential fields. The Neon Render credential is scoped for storage read/write on the production branch.

**Issues found by the first live test attempt:**
- The previous server-side base64 `POST /assets` library upload returned HTTP 500. The client library path has been moved to the same short-lived presigned PUT flow as media uploads; the old direct route was removed.
- A network-level failure during a presigned PUT left its metadata row behind because the client only cleaned up HTTP error responses. Both network and HTTP failures now use one cleanup helper.
- Neon Object Storage returns 404 for deletion of an object that was never created. Asset and project deletion now treat `NoSuchKey`/404 as already absent and continue removing the exact metadata/project row.
- Cloud hydration restored the audio blob URL into project state but the Audio workspace did not attach it to the playback element. The audio view now binds the hydrated URL to its element.

**Implementation in PR #23:**
- Library JSON and media uploads use `POST /assets/presign` and a browser PUT; the server stores whitelisted library metadata (`kind`, `assetId`) before returning the signed URL.
- Imported library JSON is capped at 8 MiB; other media uploads at 100 MiB. Signed upload expiry defaults to 300 seconds and can be shortened to 1–300 seconds.
- Library re-uploads retain the previous cloud object until the new PUT succeeds, then remove older rows; hydration chooses the newest row per `assetId` if cleanup is interrupted.
- Missing-object deletion is idempotent for the exact asset/project being removed.
- Unit tests cover presigned library upload, network failure cleanup, and HTTP failure cleanup.
- Live tests cover JSON library upload/download/private access/cross-browser hydration/deletion, real browser media upload and byte verification, audio hydration, upload-failure cleanup, expired URL rejection, and project/object deletion.

**Verification boundary:** PR CI runs the existing T2 live project lifecycle and all local tests. T3 live tests are deliberately run in a follow-up verification PR after PR #23 is merged and the new server/client code is confirmed deployed to Render. The exact disposable fixture left by the first failed test run is cleaned at the start of that post-deploy suite. T3 remains BLOCKED until the storage credential is corrected, the live suite passes, and the Neon/storage counts return to baseline.
### T3 external blocker — resolved 2026-12-25

**RESOLVED:** The Render S3 credential mapping was corrected. The live asset lifecycle suite subsequently passed against the deployed Render service, including object deletion and cleanup.

- Neon confirms the four storage buckets exist and are private.
- Correct S3 endpoint: `https://br-polished-heart-bgpnwdba.storage.c-9.eu-central-1.aws.neon.tech`.
- Correct region: `eu-central-1`.
- Render service has the environment variable names `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, and `AWS_REGION`.
- A fresh Neon credential scoped to branch `br-polished-heart-bgpnwdba` with `storage:read` and `storage:write` must be applied to Render's `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. Keep the endpoint and region aligned with the values above. Enter secret values directly in Render; do not paste them into chat.
- PR #24 retains the live T3 suite and will be rerun after the credential fix. Do not mark T3 VERIFIED or begin T4 until it passes and test-created database/storage records return to baseline.
### T3 — Cloud asset lifecycle
- Verify small JSON/library asset uploads and signed audio/video/media uploads.
- Verify object bytes, metadata, MIME type, size limits, signed download, browser hydration, and deletion.
- Test upload failure, expired signed URL, CORS behavior, and orphan metadata cleanup.
- Confirm private storage credentials never appear in browser responses.
**Acceptance:** asset round-trip works across clean browsers; failures leave no misleading metadata/orphaned objects; unauthorized bucket names and invalid sizes are rejected.

### T3 verification record — 2026-12-25 (PR #26)

**Result:** VERIFIED. The live shared-cloud asset lifecycle suite passed against the deployed Render service. The previous S3 `InvalidAccessKeyId` blocker was resolved by correcting the Render storage credential mapping. No application feature behavior or infrastructure was changed in PR #26; it adds a repeatable live verification gate and hardens BIGINT/audio-player assertions.

**Files changed in PR #26:**
- `.github/workflows/studio-ci.yml` — run the live cloud asset lifecycle suite on pull requests against the deployed Render service.
- `studio-app/e2e-cloud/cloud-asset-lifecycle.spec.ts` — handle PostgreSQL BIGINT values serialized as strings and target the visible hydrated audio player precisely.

**Verification performed:**
- GitHub Actions run #533 (`Royalty 2D Studio checks`) — PASS.
- GitHub Actions run #92 (`Royalty 2D Studio CI`) — PASS; TypeScript, unit/service regression, real-browser interactions, live shared-cloud project lifecycle, live shared-cloud asset lifecycle, and production build all succeeded.
- Live Playwright asset tests — PASS, 2/2: JSON library asset upload/private access/clean-browser hydration/deletion; signed media upload/byte verification/CORS/failure cleanup/clean-browser hydration/expiry/deletion.
- Post-test Neon audit on production branch `br-polished-heart-bgpnwdba`, database `royalty_2d_studio` — zero `T3-%` project or asset rows; aggregate `studio_projects=0`, `studio_assets=0`.
- Object-storage audit — `project-files`, `imported-assets`, `audio-assets`, and `exports` are all private and contain zero objects after the test run.
- PR #26 merged into `main` as `606a5787308c4b37eab25a429c0cd6c58bb61bcc`.

**Known boundary:** The live suite verifies the tested JSON/library and audio-media lifecycle paths. It does not establish offline/retry/conflict behavior (T4), which remains the next task. No production project or asset was deleted during this audit.

### T4 — Offline, local-first, and sync safety
- Verify editing and local save with network disabled.
- Verify visible cloud-sync warning and retry on reconnect.
- Test simultaneous/stale edits in separate browsers and define safe last-write/conflict behavior before enabling risky overwrite paths.
- Verify no local draft is silently lost and no cloud failure is reported as a successful cloud save.
**Acceptance:** local work remains available offline; sync status is truthful; reconnect behavior is deterministic and documented.

### T4 initial code audit — 2026-12-25

**Status:** IN PROGRESS. This records the initial inspection before the first implementation slice; subsequent work is recorded below.

**Files inspected:** `studio-app/src/services/storage.ts`, `studio-app/src/services/cloud.ts`, `studio-app/server/cloud.ts`, `studio-app/src/App.tsx`, `studio-app/tests/cloud-upload.test.ts`, `studio-app/tests/core-services.test.ts`, `studio-app/e2e-cloud/cloud-project-lifecycle.spec.ts`, and `studio-app/playwright.cloud.config.ts`.

**Findings requiring tests/fixes:**
- `saveProjectToDb` writes to IndexedDB before attempting cloud sync, which is a sound local-first foundation. It returns `{ ok: true, warning }` when the local write succeeds but cloud sync fails.
- The debounced autosave in `App.tsx` checks only `res.ok` and marks the UI `saved`, ignoring `res.warning`. Therefore a cloud outage can be presented as a successful save even though only the local copy is current.
- Manual save does surface a local-only/cloud-pending warning, but there is no dedicated reconnect listener or durable retry queue for pending project sync.
- `listProjectsFromDb` attempts a timestamp-based local/cloud reconciliation during listing and silently falls back to local data when cloud access fails. This is not a deliberate, observable retry mechanism.
- The cloud project PUT endpoint uses an unconditional `ON CONFLICT ... DO UPDATE`. The client sync decision compares timestamps, but the server does not reject stale writes or require a revision/ETag, so two browsers can overwrite newer cloud data.
- Existing tests cover cloud asset upload failure cleanup and basic sync-decision logic, but there is no focused IndexedDB offline-save/reconnect test or real-browser offline/conflict test.

**T4 implementation sequence:**
1. Make local-save success and cloud-sync state distinct in the UI; autosave must never label a local-only save as fully cloud-saved.
2. Add a durable, idempotent pending-sync/retry path that resumes on reconnect and reports retry failure without losing local edits.
3. Add server-enforced stale-write/conflict detection before allowing a browser to overwrite a newer cloud revision; preserve both local and remote copies until the conflict is resolved safely.
4. Add deterministic service tests and Playwright tests using network interruption and two independent browser contexts; verify data survives reload and reconnect.

**Safety boundary:** Use uniquely named disposable projects only. Do not clear IndexedDB, delete cloud projects, or overwrite existing user data as part of these tests.

### T4 project-save reliability slice — 2026-12-25 (PR #28, OPEN)

**Implementation status:** First project-save slice implemented on `feat/t4-offline-sync-safety`; not merged and not deployed to the Render production service.

**Changes in this slice:**
- `studio-app/src/services/storage.ts` — durable IndexedDB pending-project queue, retry on startup/reconnect, server revision metadata, and preservation of queued local drafts.
- `studio-app/src/services/cloud.ts` — sends the expected cloud revision on writes and rejects invalid/non-JSON API responses.
- `studio-app/server/cloud.ts` — compare-and-swap project updates; stale writes return HTTP 409 instead of overwriting a newer cloud revision.
- `studio-app/src/App.tsx` — truthful `Local` versus `Saved` status, retry feedback, and consistent status handling for autosave/manual save/import/new project flows.
- `studio-app/e2e/offline-local-first.spec.ts` — real-browser cloud-outage/reload/reconnect test and two-browser stale-write protection test.
- `studio-app/tests/cloud-upload.test.ts` — regression test for HTML fallback responses being rejected as cloud-save success.

**CI verification:**
- GitHub Actions run #103 (`Royalty 2D Studio CI`, run ID `51796223831`) — PASS: TypeScript, 15 service tests, 5 real-browser E2E tests (including offline retry and stale-write protection), live shared-cloud project lifecycle, live shared-cloud asset lifecycle, and production build.
- GitHub Actions run #569 (`Royalty 2D Studio checks`, run ID `51796223836`) — PASS: source/workspace tests and Vite build.
- The two-browser test confirmed that Browser B's stale save is rejected, Browser A's newer cloud copy remains unchanged, and Browser B's local draft survives reload.

**Verification boundary:** The live cloud lifecycle steps in this CI run target the currently deployed Render service, which does not yet contain the PR #28 server route. The compare-and-swap server behavior was exercised through the isolated Playwright mock, not yet against a deployed preview server. PR #28 remains OPEN and UNMERGED; do not deploy or merge it until server-side behavior has a safe live verification path.

**T4 follow-up implementation — 2026-12-25 (same PR #28 branch):**
- Added a separate IndexedDB media store in `studio-app/src/services/offlineMedia.ts` that preserves imported audio/video Blob bytes independently of transient object URLs.
- Video and audio import now persist source bytes before attempting cloud upload. Successfully uploaded media records retain the local Blob for offline playback; failed uploads remain queued.
- Project hydration restores object URLs from local Blob records. Reconnect sync uploads pending media, writes the resulting cloud asset ID into the project metadata, and queues/saves the updated project without discarding the local source bytes.
- Project/media deletion removes local media records; offline project deletion uses a durable tombstone and project listing suppresses tombstoned cloud copies until the delete retry succeeds.
- Added Playwright coverage for offline deletion/reload/reconnect and offline audio bytes surviving reload and uploading on reconnect.

**CI verification update — 2026-12-25:**
- CI run #116 at `4ba5504a920e2a9694e2f3a4b9d1bfe73974c94f` — PASS across TypeScript, 15 service tests, all 7 browser E2E tests, live shared-cloud project lifecycle, live shared-cloud asset lifecycle, and production build.
- CI run #117 at `b0ff76d1754a1c0bc7f1eca4e54ea757551f39cd` — PASS across the full same regression sequence.
- CI run #118 at `7d51850acacc4b2d636f24639e2edba73ea0417a` — final rerun PASS across the full same regression sequence, including all 7 browser E2E tests and both live shared-cloud lifecycle suites.
- The first run #118 attempt overlapped with another earlier CI run and its disposable T3 asset fixtures, causing preservation assertions to fail because another run cleaned up its own fixtures. After the earlier run completed, rerunning the job passed. Workflow-level concurrency now serializes future live-cloud CI runs; the T2 project preservation assertion excludes known disposable T2/T3 project fixtures.

**Remaining verification boundary:** The current Render production service does not contain PR #28's compare-and-swap server route. Existing live cloud lifecycle tests still target the production deployment and do not exercise this PR's new server implementation. Verify the PR route against an isolated preview deployment and disposable database fixture before merging. Do not point a preview at the production database or mutate existing user projects/assets. T4 remains IN PROGRESS until this server-side check passes.

### T4 verification record — 2026-12-25 (PR #28)

**Result:** VERIFIED. PR #28 was squash-merged into `main` as `d9734fedba0a401fc5eed98f7fea40578cb6c44e`. Render production deployment `dep-dcn9q2lckfvc738lld30` reached `live` on that exact commit.

**Live server-side CAS verification:** GitHub Actions run `51816041589` passed against the isolated Render preview `royalty-2d-studio-t4-preview` and Neon branch `t4-cas-preview`. It confirmed:
- Staging cloud database connected.
- Disposable project creation succeeded.
- Valid expected-revision update succeeded.
- Reusing the old revision returned HTTP 409 with `PROJECT_REVISION_CONFLICT`.
- Read-back preserved the newer project revision.
- Disposable project deletion succeeded.

**Staging setup correction:** The preview's dedicated owner UUID had no matching `neon_auth.user` row, violating the `studio_projects.owner_id` foreign key. A clearly named synthetic preview-owner row was added only to the staging branch. No production owner row or production project/asset data was changed. A read-only post-test query confirmed zero projects remain for the preview owner.

**Full regression:** GitHub Actions run `51816041456` — PASS: TypeScript, 15 service tests, all 7 browser E2E tests, live production project lifecycle, live production asset lifecycle, isolated-preview CAS, and production build. Separate source/workspace checks also passed.

### T5 initial drawing/vector audit — 2026-12-25

**Status:** IN PROGRESS. Read-only audit of the architecture blueprint, vector node engine, viewport interactions, sanitizer, and current tests is complete. No drawing behavior has been changed yet.

**Existing implementation found:**
- `vectorNodes.ts` provides primitive point generation, SVG path construction/parsing, Ramer–Douglas–Peucker simplification, Catmull–Rom-to-Bézier smoothing, point/handle translation, De Casteljau segment insertion, smooth/sharp toggling, handle reveal, segment hit-testing, point merge, and nearby-point merge.
- `ViewportCanvas.tsx` wires pen, pencil, brush, line, rectangle, ellipse, polygon, select/select-points, node/handle dragging, close/open path, Auto-Merge, Lazy Draw, and context-menu actions.
- SVG import passes through `sanitizeSvg`, which removes active-content elements, inline event handlers, and JavaScript URI attributes.

**Coverage gaps found:**
- The current unit suite has one combined vector test covering rectangle points, path generation, segment insertion, smoothing, and path parsing. Most node/handle/merge helpers have no dedicated assertions.
- The current browser smoke suite verifies one rectangle drawing interaction, but does not exercise pen/freehand tools, point/handle editing, add/delete, close shape, Auto-Merge, Lazy Draw, or vector editability after save/reload.
- No automated tests currently cover SVG sanitizer behavior or verify that a sanitized imported asset remains safe and usable.
- The current browser project-save/export smoke test does not assert that editable vector points and Bézier handles survive project persistence and export.

**Next implementation slice:** Add focused deterministic tests for the pure vector-node operations and browser tests for the highest-risk real interactions. Preserve the vector-first invariant: no flattening of native strokes. Test save/reload/export round-tripping before changing drawing algorithms.

### T5 — Drawing and vector editing
- Exercise every drawing tool and selection operation documented in the blueprint.
- Verify points/handles remain editable; Add/Delete point, Close Shape, Auto-Merge, Lazy Draw, smoothing, grouping, ordering, duplicate, align, undo/redo (where exposed), and SVG import sanitization.
- Verify no accidental raster flattening of native vector strokes.
**Acceptance:** representative drawings remain editable after save/reload and export; pointer/keyboard interactions work at supported viewport sizes.

### T5 verification record — 2026-12-26 (PR #39)

**Result:** VERIFIED. All T5 acceptance areas now have real-browser coverage, and the complete verification passed on the exact PR head before merge. The post-merge main workflow also passed and the production deployment is live.

**Verified interactions:**
- Line, rectangle, ellipse, and polygon drawing create editable vector geometry.
- Pencil, brush, Lazy Draw, smoothing, and Pen open/closed path workflows.
- Node selection, multi-selection, movement, addition, deletion, and editable Bézier handles.
- Auto-Merge enabled/disabled behavior and configured threshold.
- Duplicate, group, ungroup, align, reorder, undo, and redo.
- Fill on painted and unpainted closed paths without geometry loss; Eyedropper samples fill and stroke colors.
- SVG sanitization, unsupported-geometry fallback, inherited transforms, and editable geometry persistence.
- Save/reload/JSON export preserves editable vector points and handles.
- Pointer-to-stage coordinates verified at 110% and 91% zoom across 1440×900 and 1024×768 viewports.

**Evidence:**
- PR #39 merged as `b0b0046cc26a01588f65fbae66695969277eedff`.
- Exact-head full CI run `51897476372`: TypeScript, unit/service tests, browser E2E, live cloud project lifecycle, live cloud asset lifecycle, isolated-preview CAS, and production build all succeeded.
- Post-merge main CI run `51898064318` succeeded.
- Render deployment `dep-dcnkaih5efls73drdl7g` is LIVE on commit `b0b0046cc26a01588f65fbae66695969277eedff`; server startup was confirmed in application logs.

### T6 — Timeline, keyframes, and true Bézier tangents
- Verify track creation/rename/visibility/lock/delete; keyframe add, drag-retime, copy/paste, duplicate, nudge, edit, easing, and playback evaluation.
- Upgrade the curve editor from preset-only graph manipulation to draggable cubic Bézier tangent handles (cp1/cp2), with stable interpolation and clear handle semantics.
- Verify runtime preview and baked frame output use the same evaluation.
**Acceptance:** tangent edits alter interpolation predictably; saved/reopened animation preserves curves; preview and exported frames match.

### T6 verification record — 2026-12-26 (PR #41)

**Result:** VERIFIED. Timeline track/keyframe workflows and cubic Bézier tangent editing passed deterministic unit tests and real-browser acceptance tests. No database or cloud schema changes were made.

**Verified interactions and behavior**
- Track create, rename, visibility toggle, lock/unlock, and delete.
- Locked tracks reject keyframe insertion from both track-row and active-track controls.
- Keyframe add, value edit, easing selection, drag-retime, nudge, duplicate, copy/paste, and delete.
- Cubic Bézier tangent handles can be revealed and dragged; updated handle values survive save/reload.
- Unit tests cover endpoint clamping, sorting, linear/ease-in/ease-out/ease-in-out/step evaluation, discrete string values, explicit and broken Bézier handles, and owner-matched visible shape transform tracks.
- Viewport preview and baked-frame rendering call the shared `evaluateObjectTransformAtFrame` evaluator; character preview and export share `evaluateCharacterAtFrame`, which uses `evaluateTrackAtFrame`.
- Timeline controls now expose accessible names for frame, keyframe, track, visibility, lock, and delete actions.

**Verification evidence**
- PR #41 merged as `f6f2eec6bda96d35dc6c50aada806e6f99a32af6`.
- Exact-head full CI run `51899717530` succeeded: TypeScript, unit/service regression, real-browser interactions, live cloud project lifecycle, live cloud asset lifecycle, isolated-preview CAS, and production build.
- Cloudflare Pages preview for the exact PR head `0bafb443` deployed successfully.
- Render deployment `dep-dcnkl2fb9u1s73e1plv0` is LIVE on merge commit `f6f2eec6bda96d35dc6c50aada806e6f99a32af6`; application logs confirm server startup and the live service announcement.

### T7 — Character rigging
- Verify base/custom bones, hierarchy, FK/IK switching, 2-bone IK, skin weights, normalization/smoothing/mirroring, protected face region, smart bone drivers, and five turnaround views.
- Test rig save/reopen and editable rig package output.
**Acceptance:** rig edits persist, solve correctly, and do not corrupt vector artwork or animation.

### T7 verification record — 2026-12-26 (PR #43)

**Result:** T7 remains IN PROGRESS. PR #43 verified and fixed two real behavior gaps. No database schema or cloud data changes were made.

**Verified and fixed**
- IK/FK controls now gate the corresponding live IK target handles; FK mode hides its IK target and an active IK drag is stopped if the limb switches to FK.
- IK/FK controls and layer visibility controls expose accessible names.
- Enabled Smart Bone drivers are now included by `evaluateCharacterAtFrame`, so baked frame/SVG export receives the same driven morph values as the live preview.
- The browser acceptance test explicitly makes the default-hidden Character Rig layer visible before asserting IK targets.

**Verification evidence**
- PR #43 merged as `31d8e38a617d2e0ab2105032582478422e8dcc9d`.
- Exact-head full CI run `51901362251` succeeded: TypeScript, 36 unit/service tests, 30 real-browser tests, live cloud project lifecycle, live cloud asset lifecycle, isolated-preview CAS, and production build.
- Cloudflare Pages preview for exact head `6330d1ce` deployed successfully.
- Render deployment `dep-dcnkqru1egvs73aj6gh0` is LIVE on merge commit `31d8e38a617d2e0ab2105032582478422e8dcc9d`.

**T7 implementation follow-up — PR #45**
- Custom bones now have independent local pose state, parent-aware segment calculations, selectable rendered skeleton overlays, and inspector posing controls.
- Custom bone hierarchy and pose persistence have deterministic and browser save/reopen coverage.
- PR #45 merged into `main` as `bd10dd8bcfdacf306b119497986dad9b733f775a`.

**T7 implementation follow-up — PR #46**
- Component skin weights now scale torso, arm, leg, and head joint rotations; zero influence suppresses that component's local rotation and full influence preserves it.
- Custom-bone base skeleton calculations use the weighted base rig; smoothing follows anatomical neighbors to avoid left/right limb bleed.
- Face protection disables head-weight editing, preserves head weight during smoothing, and keeps the face at full head-bone influence.
- Browser tests cover visible deformation, local save/reopen, protected-face behavior, custom-bone rendering across turnaround views, and editable rig ZIP contents including custom pose, weights, protection state, and five turnaround SVGs.
- PR #46 merged into `main` as `8ec372042a716fb9bba68f95325168605a5f385a`.

**T7 production acceptance — PR #48**
- Added a real-browser acceptance test against `https://royalty-2d-studio.onrender.com`, using a uniquely named disposable cloud project and exact-ID cleanup.
- Verified IK/FK target switching; custom-bone parent hierarchy and independent pose; visible arm-weight deformation; Protect Face disabling head-weight editing while preserving the stored weight and enforcing full effective head influence; cloud save/reload; and editable rig ZIP contents including the custom bone, pose, weights, protection state, and all five turnaround SVGs.
- PR #48 merged into `main` as `f191cefa7da14264365192ac500351ee1d821819`; tested exact head `8206093f0abda8399e3a8e4a8f4acd4a61f57fb8`.
- Exact-head CI run `51964724464` succeeded: TypeScript, unit/service regression tests, 35 real-browser tests, live cloud project lifecycle, live cloud asset lifecycle, live production rigging acceptance, isolated T4 compare-and-swap verification, and production build. Source/workspace check run `51964724458` also succeeded.
- The live acceptance test completed against the deployed T7 implementation on production commit `8ec372042a716fb9bba68f95325168605a5f385a`; it created and removed only its disposable test project. No existing project or asset was edited.

### T8 — Scene composition and integrity
- Verify scene props, parenting/follow links, ground/unglue behavior, smart components, library auto-behaviors, VFX, layers, and cascade deletion.
- Test deletion of each animated entity type and confirm associated tracks/keyframes and dangling links are removed.
**Acceptance:** no orphaned tracks, props, media, or references remain after deletion; undo/reload behavior is consistent.

### T8 verification record — VERIFIED

**Result:** VERIFIED. Scene composition and integrity changes are merged to `main`; full CI, live cloud lifecycle acceptance, live production rigging regression, and post-deploy project-scoped deletion isolation passed.

**Completed implementation**
- Cascade deletion removes associated animation tracks/keyframes and dangling parent/follow references for props, media, shapes, and layers.
- Audio state is bound to the exact imported media identity, not a filename match; deleting that media clears its waveform, URL, markers, cloud reference, and identity without affecting duplicate-named files.
- Persistent project media-deletion tombstones preserve local/cloud media while undo/redo can restore it; cleanup occurs only after history no longer retains the asset, including after reload.
- Pending offline uploads respect deletion tombstones. Internal cleanup metadata is stripped from user imports and JSON exports.
- Project-scoped cloud deletion verifies owner and stable project UUID, preventing a project from deleting another project's asset or a shared-library object.
- Parent transforms rotate child offsets around the parent; follow-goal links use target movement deltas and guard cycles/ancestor double-counting.
- Smart-component grounding uses actual asset dimensions and keeps rotated/scaled props aligned to the floor; explicit floating/unglued behavior remains available.
- Particle VFX state is exposed for stable browser acceptance.

**Verification performed**
- PR #50 merged the T8 scene-integrity implementation; PR #51 added the ownership-scoped cloud deletion endpoint.
- PR #52 fixed the signed-media acceptance race by matching presigns to the requested filename and verifying the exact downloaded WAV bytes. Its full CI passed live cloud project/asset lifecycle, production rigging acceptance, T4 CAS, and production build.
- PR #54 made rigging browser acceptance wait for actual project hydration and visible skeleton rendering. Its full CI passed all 42 real-browser tests plus live cloud project/asset lifecycle, production rigging acceptance, T4 CAS, and production build.
- Post-merge main CI run `51975661952` passed TypeScript, unit/service tests, all 42 real-browser tests, production build, wait-for-production-deploy on commit `f27f18baf5d419f146dfa606f89048507d01704d`, and live production project-scoped asset deletion isolation.
- Main source/workspace check run `51975661950` passed.
- Render production deployment `dep-dcnunbi9lscs73c8ll40` is LIVE on commit `f27f18b`.
- All destructive acceptance checks used disposable projects/assets; no existing production project was edited.

**Known limitation:** this task verifies scene composition, hierarchy, behaviors, cascade deletion, and media cleanup. Independent multi-character rigs remain T9 and are not claimed as complete here.

### T9 — Multi-character scenes
- Extend scene model only after single-character rig/animation contracts are tested.
- Give each scene character independent rig identity, transforms, timeline tracks, IK controls, lip-sync/audio mapping, and export participation.
- Test two or more characters animating independently in the same scene.
**Acceptance:** editing one character never changes another character's rig, tracks, pose, or lip-sync; save/reopen and baked export preserve all characters.

### T10 — Audio and lip-sync
- Verify audio import, waveform, playback, markers, viseme mapping, timeline alignment, audio asset persistence, and media restoration across browsers.
- Test missing/unsupported audio, large files, network interruption, and export timing.
**Acceptance:** imported audio and lip-sync data survive save/reopen and remain synchronized with animation.

### T11 — Export audit
- Inventory every visible export control and map it to an actual generated artifact.
- Verify SVG, PNG, sprite sheet, JSON manifests, editable rig packages, ZIP packages, frame rendering, file naming, and archive contents.
- Ensure no decorative/nonfunctional export controls remain.
**Acceptance:** every visible export action generates a valid, inspectable artifact with honest format labels and no secrets or unwanted build/cache files in source ZIP.

### T12/T13 — Genuine MP4 and MOV
- Select a supported encoding route (server FFmpeg pipeline or browser WebCodecs/WASM) after deployment/runtime constraints are inspected.
- Implement actual video container encoding, codec/container compatibility checks, progress, cancellation, errors, and audio muxing where supported.
- Validate files with media probes and playback in independent players.
**Acceptance:** valid MP4/MOV files open and play in independent players; frame rate, dimensions, duration, and audio sync are verified. PNG sequences or ZIPs do not count.

### T14 — Layered PSD
- Implement real layered Photoshop-compatible output with named layers/groups and preserved dimensions/transparency.
- Validate opening in Photoshop or a compatible PSD parser/viewer and confirm layers are independently editable.
**Acceptance:** output is a genuine layered PSD, not a flattened PNG renamed to .psd.

### T15–T17 — Native interchange
- Preserve explicit truth flags for unsupported native rigs.
- Research documented formats/APIs and available validation environments before implementation.
- Build native Moho and Cartoon Animator bridges separately; never claim native skeleton/rig inclusion based only on SVG/JSON or separated artwork.
**Acceptance:** files open in the target application with the claimed native hierarchy/rig controls intact. If proprietary format access or target-app validation is unavailable, record BLOCKED and provide an honest interchange alternative.

### T18/T19 — Raster reconstruction
- Audit current contour vectorizer and existing modal workflow.
- Add color-region quantization, region/layer segmentation, contour cleanup, and editable vector output.
- Add Bézier fitting with controllable tolerance and point reduction.
- Preserve source reference and allow preview/undo before replacing artwork.
**Acceptance:** a multi-color raster reference becomes multiple editable vector regions/layers with measurable fidelity; source image remains unchanged until user confirms.

### T20 — Final integration
- Run all unit, component, browser E2E, cloud lifecycle, media, export, and regression suites.
- Verify deployment commit and live application behavior.
- Verify source ZIP exclusions and contents.
- Re-run critical project open/save and asset round-trip checks after the final deployment.
**Acceptance:** all non-blocked tasks are green with evidence; blocked items are explicitly listed; no unresolved critical regression; no unsupported compatibility claims.

## Initial repository inspection (2026-12-25)
- Stack: React 19, TypeScript, Vite 8, Express 4, Neon serverless PostgreSQL, S3-compatible object storage, JSZip, Zod.
- `package.json` currently exposes `dev`, `start`, `build`, `postbuild`, `zip`, `preview`, `clean`, and `lint`; no test script or test-runner dependency is declared.
- Existing test coverage was not found in the inspected repository root; test directory discovery remains part of T1.
- Existing documented roadmap already identifies automated tests, true curve tangents, MP4/MOV, layered PSD/native rig bridges, expanded vectorization, and multi-character rigs as gaps.
- Cloud backend and local-first storage code exist, but implementation presence is not proof of end-to-end operation.
- The cloud code currently attempts project deletion and associated object deletion; actual referential cleanup and failure behavior must be exercised before any deletion changes are proposed.
- No live destructive tests have been run as part of this initial inspection.

## Current task
**T5** — Drawing/vector editing VERIFIED. **T6** — Timeline/keyframes/Bézier tangents VERIFIED. **T7** — Character rigging VERIFIED. **T8** — Scene composition, hierarchy, behaviors, cascade deletion, and undo-safe media cleanup VERIFIED on `main` after PR #50/#51/#52/#54; post-merge production acceptance run `51975661952` passed and Render is live on `f27f18b`. **Current task: T9 — independent multi-character scene rigs and animation.**
