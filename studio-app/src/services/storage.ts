import { AssetRecord, PanelLayout, StudioProject } from '../types/studio';
import { deleteCloudAsset, deleteCloudProject, deleteCloudProjectAsset, getCloudAssetDownloadUrl, listCloudAssets, listCloudProjects, saveCloudProject, uploadCloudAsset } from './cloud';
import { deleteLocalMediaBlob, deleteLocalMediaForProject, markLocalMediaMetadataSaved, readPendingLocalMedia, restoreLocalMediaUrls, uploadPendingLocalMedia } from './offlineMedia';

const DB_NAME = 'Royalty2DStudioDB';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';
const STORE_META = 'meta';
const LAYOUT_KEY = 'royalty2d_panel_layout_v1';
const ACTIVE_PROJECT_KEY = 'royalty2d_active_project_id_v1';

/** Returns the IndexedDB-safe project payload without transient object URLs. */
/** Resolves the existing timestamp-based cloud/local sync policy deterministically. */
export function getProjectSyncDecision(
  local: StudioProject | undefined,
  remote: StudioProject
): 'download' | 'upload' | 'unchanged' {
  if (!local) return 'download';
  const localTime = new Date(local.updatedAt).getTime();
  const remoteTime = new Date(remote.updatedAt).getTime();
  if (remoteTime > localTime) return 'download';
  if (localTime > remoteTime) return 'upload';
  return 'unchanged';
}

export function preserveCloudMediaReferences(
  incoming: StudioProject,
  existing?: StudioProject | null,
): StudioProject {
  if (!existing) return incoming;
  const existingMedia = new Map((existing.mediaItems || []).map((item) => [item.id, item]));
  const mediaItems = incoming.mediaItems?.map((item) => {
    const previous = existingMedia.get(item.id);
    return !item.cloudAssetId && previous?.cloudAssetId
      ? { ...item, cloudAssetId: previous.cloudAssetId }
      : item;
  });
  const sameAudio = incoming.audio.mediaItemId
    ? incoming.audio.mediaItemId === existing.audio.mediaItemId
    : Boolean(incoming.audio.fileName) && incoming.audio.fileName === existing.audio.fileName;
  const audio = sameAudio && !incoming.audio.cloudAssetId && existing.audio.cloudAssetId
    ? { ...incoming.audio, cloudAssetId: existing.audio.cloudAssetId }
    : incoming.audio;
  const incomingCharacterAudio = incoming.characterAudio ?? existing.characterAudio;
  const characterAudio = Object.fromEntries(
    Object.entries(incomingCharacterAudio || {}).map(([characterId, audioState]) => {
      const previous = existing.characterAudio?.[characterId];
      const sameAudio = audioState.mediaItemId
        ? audioState.mediaItemId === previous?.mediaItemId
        : audioState.fileName === previous?.fileName;
      return [
        characterId,
        sameAudio && !audioState.cloudAssetId && previous?.cloudAssetId
          ? { ...audioState, cloudAssetId: previous.cloudAssetId }
          : audioState,
      ];
    })
  );
  return { ...incoming, mediaItems, audio, characterAudio };
}

export function serializeProjectForStorage(project: StudioProject): StudioProject {
  return {
    ...project,
    audio: project.audio.audioUrl?.startsWith('blob:')
      ? { ...project.audio, audioUrl: undefined }
      : project.audio,
    characterAudio: Object.fromEntries(
      Object.entries(project.characterAudio || {}).map(([characterId, audioState]) => [
        characterId,
        audioState.audioUrl?.startsWith('blob:')
          ? { ...audioState, audioUrl: undefined }
          : audioState,
      ])
    ),
    mediaItems: project.mediaItems?.map((media) =>
      media.objectUrl?.startsWith('blob:') ? { ...media, objectUrl: undefined } : media
    ),
    schemaVersion: 1,
  };
}

export const DEFAULT_LAYOUT: PanelLayout = {
  inspectorWidth: 310,
  inspectorCollapsed: false,
  inspectorDock: 'right',
  inspectorFloat: { x: 900, y: 56, width: 320, height: 500 },
  timelineHeight: 215,
  timelineCollapsed: false,
  timelineDock: 'bottom',
  timelineFloat: { x: 80, y: 460, width: 780, height: 220 },
  toolsDock: 'left',
  toolsFloat: { x: 16, y: 64, width: 52, height: 520 },
  showNodeGraphInViewport: false,
  nodeGraphFloating: false,
  nodeGraphFloat: { x: 260, y: 72, width: 520, height: 390 },
  showInputPreview: true,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
}

async function writeProjectLocally(project: StudioProject): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
    const payload = serializeProjectForStorage(project);
    const projectStore = tx.objectStore(STORE_PROJECTS);
    const existingRequest = projectStore.get(project.id);
    existingRequest.onsuccess = () => {
      // React state can lag behind an offline-media retry. Preserve completed
      // cloud asset references for matching media IDs/audio files on every local write.
      const merged = preserveCloudMediaReferences(payload, existingRequest.result as StudioProject | undefined);
      projectStore.put(merged);
      tx.objectStore(STORE_META).put({
        key: 'lastSavedProjectId',
        value: project.id,
        updatedAt: merged.updatedAt,
      });
    };
    existingRequest.onerror = () => reject(existingRequest.error || new Error('Unable to reconcile local media metadata.'));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    tx.onabort = () => reject(tx.error || new Error('Storage quota may be exceeded'));
  });
  db.close();
}

type PendingProjectSync = {
  projectId: string;
  updatedAt: string;
  expectedUpdatedAt: string | null;
};

const pendingProjectSyncKey = (projectId: string) => `pendingProjectSync:${projectId}`;

const cloudProjectRevisionKey = (projectId: string) => `cloudProjectRevision:${projectId}`;

// Per-tab revision snapshots are intentionally separate from shared IndexedDB.
// Another tab may advance the shared revision, but an already-open stale tab
// must keep its old CAS token and receive a conflict instead of overwriting.
const tabCloudProjectRevisions = new Map<string, string | null>();

type PendingProjectDeletion = { projectId: string };
const pendingProjectDeletionKey = (projectId: string) => `pendingProjectDelete:${projectId}`;

async function writePendingProjectDeletion(projectId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({
      key: pendingProjectDeletionKey(projectId),
      value: { projectId } satisfies PendingProjectDeletion,
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Unable to queue project deletion.'));
    tx.onabort = () => reject(tx.error || new Error('Unable to queue project deletion.'));
  });
  db.close();
}

async function clearPendingProjectDeletion(projectId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).delete(pendingProjectDeletionKey(projectId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Unable to clear project deletion queue.'));
    tx.onabort = () => reject(tx.error || new Error('Unable to clear project deletion queue.'));
  });
  db.close();
}

async function readPendingProjectDeletions(): Promise<PendingProjectDeletion[]> {
  const db = await openDb();
  const entries = await new Promise<PendingProjectDeletion[]>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const request = tx.objectStore(STORE_META).getAll();
    request.onsuccess = () => resolve((request.result as Array<{ key: string; value?: PendingProjectDeletion }>)
      .filter((entry) => entry.key.startsWith('pendingProjectDelete:') && entry.value?.projectId)
      .map((entry) => entry.value!));
    request.onerror = () => reject(request.error || new Error('Unable to read project deletion queue.'));
  });
  db.close();
  return entries;
}


async function readCloudProjectRevision(projectId: string): Promise<string | null> {
  const db = await openDb();
  const revision = await new Promise<string | null>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const request = tx.objectStore(STORE_META).get(cloudProjectRevisionKey(projectId));
    request.onsuccess = () => resolve(typeof request.result?.value === 'string' ? request.result.value : null);
    request.onerror = () => reject(request.error || new Error('Unable to read cloud project revision.'));
  });
  db.close();
  return revision;
}

async function writeCloudProjectRevision(projectId: string, revision: string, updateTabSnapshot = true): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key: cloudProjectRevisionKey(projectId), value: revision });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Unable to store cloud project revision.'));
    tx.onabort = () => reject(tx.error || new Error('Unable to store cloud project revision.'));
  });
  db.close();
  if (updateTabSnapshot) tabCloudProjectRevisions.set(projectId, revision);
}

async function getExpectedCloudProjectRevision(projectId: string): Promise<string | null> {
  if (tabCloudProjectRevisions.has(projectId)) return tabCloudProjectRevisions.get(projectId) ?? null;
  const revision = await readCloudProjectRevision(projectId);
  tabCloudProjectRevisions.set(projectId, revision);
  return revision;
}


async function writePendingProjectSync(projectId: string, updatedAt: string, expectedUpdatedAt: string | null): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({
      key: pendingProjectSyncKey(projectId),
      value: { projectId, updatedAt, expectedUpdatedAt } satisfies PendingProjectSync,
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Unable to queue cloud sync.'));
    tx.onabort = () => reject(tx.error || new Error('Unable to queue cloud sync.'));
  });
  db.close();
}

async function clearPendingProjectSync(projectId: string, expectedUpdatedAt?: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    const request = store.get(pendingProjectSyncKey(projectId));
    request.onsuccess = () => {
      const value = request.result?.value as PendingProjectSync | undefined;
      if (!expectedUpdatedAt || value?.updatedAt === expectedUpdatedAt) store.delete(pendingProjectSyncKey(projectId));
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Unable to clear cloud sync queue.'));
    tx.onabort = () => reject(tx.error || new Error('Unable to clear cloud sync queue.'));
  });
  db.close();
}

async function readPendingProjectSyncEntries(): Promise<PendingProjectSync[]> {
  const db = await openDb();
  const entries = await new Promise<PendingProjectSync[]>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const request = tx.objectStore(STORE_META).getAll();
    request.onsuccess = () => {
      const pending = (request.result as Array<{ key: string; value?: PendingProjectSync }>)
        .filter((entry) => entry.key.startsWith('pendingProjectSync:') && entry.value?.projectId && entry.value.updatedAt)
        .map((entry) => ({ ...entry.value!, expectedUpdatedAt: typeof entry.value?.expectedUpdatedAt === 'string' ? entry.value.expectedUpdatedAt : null }));
      resolve(pending);
    };
    request.onerror = () => reject(request.error || new Error('Unable to read cloud sync queue.'));
  });
  db.close();
  return entries;
}

async function readProjectLocally(projectId: string): Promise<StudioProject | null> {
  const db = await openDb();
  const project = await new Promise<StudioProject | null>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const request = tx.objectStore(STORE_PROJECTS).get(projectId);
    request.onsuccess = () => resolve((request.result as StudioProject) || null);
    request.onerror = () => reject(request.error || new Error('Unable to read local project.'));
  });
  db.close();
  return project;
}

// Serialize every cloud write for a project across tabs, then fall back to a
// per-runtime promise queue in browsers without the Web Locks API.
const projectSaveQueues = new Map<string, Promise<void>>();

export async function withProjectCloudSaveLock<T>(projectId: string, operation: () => Promise<T>): Promise<T> {
  const lockName = `royalty-2d-cloud-project:${projectId}`;
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(lockName, { mode: 'exclusive' }, operation);
  }

  const previous = projectSaveQueues.get(projectId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  projectSaveQueues.set(projectId, current);
  await previous.catch(() => undefined);
  try {
    return await operation();
  } finally {
    release();
    if (projectSaveQueues.get(projectId) === current) projectSaveQueues.delete(projectId);
  }
}

async function saveLatestProjectToCloud(
  projectId: string,
  fallbackProject?: StudioProject,
): Promise<void> {
  await withProjectCloudSaveLock(projectId, async () => {
    // Read after acquiring the lock: a queued save must publish the newest
    // durable local snapshot, not the stale object captured by its caller.
    const project = await readProjectLocally(projectId) || fallbackProject;
    if (!project) throw new Error('Local project is unavailable for cloud sync.');
    const expectedUpdatedAt = await getExpectedCloudProjectRevision(projectId);
    const result = await saveCloudProject(project, expectedUpdatedAt);
    await writeCloudProjectRevision(projectId, result.updatedAt);
    await clearPendingProjectSync(projectId, project.updatedAt);
  });
}


export async function getPendingProjectSyncCount(): Promise<number> {
  try {
    const [projects, deletions] = await Promise.all([readPendingProjectSyncEntries(), readPendingProjectDeletions()]);
    return projects.length + deletions.length;
  } catch {
    return 0;
  }
}

/** Retry only projects durably queued after a successful local IndexedDB save. */
async function runPendingProjectsSync(): Promise<{ synced: number; pending: number; failed: number; conflicts: number }> {
  let synced = 0;
  let failed = 0;
  let conflicts = 0;
  // Process deletion tombstones before project uploads so a removed project cannot be resurrected.
  let deletions: PendingProjectDeletion[] = [];
  try {
    deletions = await readPendingProjectDeletions();
  } catch {
    failed += 1;
  }
  for (const deletion of deletions) {
    try {
      await deleteCloudProject(deletion.projectId);
      await clearPendingProjectDeletion(deletion.projectId);
      await clearPendingProjectSync(deletion.projectId);
    } catch {
      failed += 1;
    }
  }

  // Restore each pending project's original per-tab CAS baseline before retrying.
  // This prevents a different tab from adopting a newer shared revision and overwriting
  // work that was queued offline in the original tab.
  try {
    const queuedProjects = await readPendingProjectSyncEntries();
    for (const entry of queuedProjects) {
      if (!tabCloudProjectRevisions.has(entry.projectId)) {
        tabCloudProjectRevisions.set(entry.projectId, entry.expectedUpdatedAt);
      }
    }
  } catch {
    failed += 1;
  }

  // Upload locally preserved media before project sync so cloud metadata can reference
  // the completed object upload. The source Blob remains local for offline playback.
  try {
    const pendingMedia = await readPendingLocalMedia();
    for (const media of pendingMedia) {
      try {
        if (deletions.some((entry) => entry.projectId === media.projectId)) {
          await deleteLocalMediaBlob(media.id);
          continue;
        }
        const project = await readProjectLocally(media.projectId);
        if (!project) continue;
        const mediaItem = project.mediaItems?.find((item) => item.id === media.id);
        const pendingDeletion = project.pendingMediaAssetDeletes?.some((item) => item.mediaId === media.id);
        if (pendingDeletion) continue;
        if (!mediaItem) {
          if (media.cloudAssetId) await deleteCloudProjectAsset(media.cloudAssetId, media.projectId);
          await deleteLocalMediaBlob(media.id);
          continue;
        }
        if (mediaItem.cloudAssetId) {
          await markLocalMediaMetadataSaved(media.id);
          continue;
        }
        const cloudAssetId = await uploadPendingLocalMedia(media);
        const mediaItems = (project.mediaItems || []).map((item) =>
          item.id === media.id ? { ...item, cloudAssetId } : item
        );
        const audioItem = mediaItems.find((item) => item.id === media.id && item.kind === 'audio');
        const updatedProject: StudioProject = {
          ...project,
          mediaItems,
          audio: audioItem && project.audio.mediaItemId === media.id
            ? { ...project.audio, cloudAssetId }
            : project.audio,
          characterAudio: Object.fromEntries(
            Object.entries(project.characterAudio || {}).map(([characterId, audioState]) => [
              characterId,
              audioItem && audioState.mediaItemId === media.id
                ? { ...audioState, cloudAssetId }
                : audioState,
            ])
          ),
        };
        const saved = await saveProjectToDb(updatedProject);
        if (!saved.ok) throw new Error(saved.error || 'Unable to save media cloud reference.');
        // A local save with a cloud warning is still pending; do not report it as synced.
        if (!saved.warning) synced += 1;
      } catch {
        failed += 1;
      }
    }
  } catch {
    failed += 1;
  }

  let entries: PendingProjectSync[];
  try {
    entries = await readPendingProjectSyncEntries();
  } catch {
    return { synced, pending: await getPendingProjectSyncCount(), failed: failed + 1, conflicts };
  }

  const deletedIds = new Set(deletions.map((entry) => entry.projectId));
  for (const entry of entries) {
    if (deletedIds.has(entry.projectId)) continue;
    try {
      const project = await readProjectLocally(entry.projectId);
      if (!project) {
        await clearPendingProjectSync(entry.projectId, entry.updatedAt);
        continue;
      }
      await saveLatestProjectToCloud(entry.projectId, project);
      synced += 1;
    } catch (error) {
      failed += 1;
      if (error instanceof Error && error.message.includes('Cloud project changed')) conflicts += 1;
    }
  }

  return { synced, pending: await getPendingProjectSyncCount(), failed, conflicts };
}

// A single cross-tab sync lock prevents duplicate retries of the same IndexedDB media queue.
export function syncPendingProjects(): Promise<{ synced: number; pending: number; failed: number; conflicts: number }> {
  return withProjectCloudSaveLock('__pending-project-sync__', runPendingProjectsSync);
}

export async function saveProjectToDb(project: StudioProject): Promise<{ ok: boolean; error?: string; warning?: string }> {
  try {
    const payload = serializeProjectForStorage({ ...project, updatedAt: new Date().toISOString() });
    await writeProjectLocally(payload);
    // The local project metadata is durable now. If cloud sync is still pending,
    // the project retry queue will carry the cloudAssetId forward after reconnect.
    for (const media of payload.mediaItems || []) {
      if (media.cloudAssetId) await markLocalMediaMetadataSaved(media.id).catch(() => undefined);
    }
    try {
      localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
    } catch {
      // ignore localStorage fallback errors
    }

    let queueWarning: string | undefined;
    try {
      const expectedUpdatedAt = await getExpectedCloudProjectRevision(payload.id);
      await writePendingProjectSync(payload.id, payload.updatedAt, expectedUpdatedAt);
    } catch (err: unknown) {
      queueWarning = err instanceof Error ? err.message : 'Cloud retry could not be queued.';
    }

    try {
      await saveLatestProjectToCloud(payload.id, payload);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: true,
        warning: queueWarning
          ? `Cloud sync is unavailable and retry could not be queued: ${queueWarning}`
          : err instanceof Error ? err.message : 'Cloud sync is currently unavailable.',
      };
    }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save project.' };
  }
}

export async function listProjectsFromDb(): Promise<StudioProject[]> {
  try {
    const db = await openDb();
    const localList = await new Promise<StudioProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as StudioProject[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    try {
      const remoteList = await listCloudProjects();
      const pendingIds = new Set((await readPendingProjectSyncEntries()).map((entry) => entry.projectId));
      const deletedIds = new Set((await readPendingProjectDeletions()).map((entry) => entry.projectId));
      for (const remote of remoteList) {
        if (deletedIds.has(remote.id)) continue;
        const local = localList.find((item) => item.id === remote.id);
        if (!local) {
          await writeProjectLocally(remote);
          await writeCloudProjectRevision(remote.id, remote.updatedAt, false);
          continue;
        }
        // Never replace a local draft that is already queued for cloud sync.
        if (pendingIds.has(remote.id)) continue;

        const decision = getProjectSyncDecision(local, remote);
        if (decision === 'download') {
          await writeProjectLocally(remote);
          await writeCloudProjectRevision(remote.id, remote.updatedAt, false);
        } else if (decision === 'upload') {
          const expectedUpdatedAt = await getExpectedCloudProjectRevision(local.id);
          await writePendingProjectSync(local.id, local.updatedAt, expectedUpdatedAt);
          try {
            await saveLatestProjectToCloud(local.id, local);
          } catch {
            // Preserve the local draft and its queue marker when the remote revision changed.
          }
        } else {
          await writeCloudProjectRevision(remote.id, remote.updatedAt, false);
        }
      }
    } catch {
      // Local projects remain available when the cloud is offline.
    }

    const refreshedDb = await openDb();
    const refreshed = await new Promise<StudioProject[]>((resolve, reject) => {
      const tx = refreshedDb.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as StudioProject[]) || []);
      req.onerror = () => reject(req.error);
    });
    refreshedDb.close();
    const deletedIds = new Set((await readPendingProjectDeletions()).map((entry) => entry.projectId));
    return refreshed.filter((project) => !deletedIds.has(project.id))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  } catch {
    return [];
  }
}

function restoreCharacterAudioUrls(project: StudioProject): StudioProject {
  const audioItems = (project.mediaItems || []).filter((item) => item.kind === 'audio');
  const resolveAudio = (audioState: StudioProject['audio'], allowLegacyFallback = false) => {
    const media = audioState.mediaItemId
      ? audioItems.find((item) => item.id === audioState.mediaItemId)
      : audioState.cloudAssetId
        ? audioItems.find((item) => item.cloudAssetId === audioState.cloudAssetId)
        : allowLegacyFallback
          ? audioItems.find((item) => item.name === audioState.fileName)
          : undefined;
    return media?.objectUrl ? { ...audioState, audioUrl: media.objectUrl } : audioState;
  };
  return {
    ...project,
    audio: resolveAudio(project.audio, true),
    characterAudio: Object.fromEntries(
      Object.entries(project.characterAudio || {}).map(([characterId, audioState]) => [
        characterId,
        resolveAudio(audioState),
      ])
    ),
  };
}

async function hydrateProjectCloudMedia(project: StudioProject): Promise<StudioProject> {
  if (!project.mediaItems?.some((item) => item.cloudAssetId)) return restoreCharacterAudioUrls(project);
  const mediaItems = await Promise.all((project.mediaItems || []).map(async (item) => {
    if (!item.cloudAssetId) return item;
    try {
      const url = await getCloudAssetDownloadUrl(item.cloudAssetId);
      const response = await fetch(url);
      if (!response.ok) return item;
      const blob = await response.blob();
      return { ...item, objectUrl: URL.createObjectURL(blob) };
    } catch {
      return item;
    }
  }));
  return restoreCharacterAudioUrls({ ...project, mediaItems });
}

export async function loadProjectFromDb(id: string): Promise<StudioProject | null> {
  try {
    const db = await openDb();
    const item = await new Promise<StudioProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve((req.result as StudioProject) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!item) return null;
    // Capture this tab's base revision when the project is opened. Never refresh
    // it from shared IndexedDB on every save: another tab may have newer work.
    tabCloudProjectRevisions.set(id, await readCloudProjectRevision(id));
    const mediaItems = await restoreLocalMediaUrls(item.mediaItems || []);
    const restored = restoreCharacterAudioUrls({ ...item, mediaItems });
    return await hydrateProjectCloudMedia(restored);
  } catch {
    return null;
  }
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  // Persist the tombstone first. If the browser closes or the network is down,
  // project listing and reconnect sync will still know not to restore this project.
  await writePendingProjectDeletion(id);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.objectStore(STORE_META).delete(pendingProjectSyncKey(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Unable to delete local project.'));
    tx.onabort = () => reject(tx.error || new Error('Unable to delete local project.'));
  });
  db.close();
  await deleteLocalMediaForProject(id).catch(() => undefined);
  try {
    await deleteCloudProject(id);
    await clearPendingProjectDeletion(id);
    const cleanupDb = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = cleanupDb.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).delete(cloudProjectRevisionKey(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to clear deleted project revision.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to clear deleted project revision.'));
    });
    cleanupDb.close();
    tabCloudProjectRevisions.delete(id);
  } catch {
    // The tombstone remains durable and will retry on startup or reconnect.
  }
}

async function writeAssetLocally(asset: AssetRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put(asset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

function encodeBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export async function saveCustomAssetToDb(asset: AssetRecord): Promise<{ ok: boolean; error?: string; warning?: string }> {
  try {
    await writeAssetLocally(asset);
    try {
      await uploadCloudAsset({
        bucket: 'imported-assets',
        fileName: `${asset.id}.json`,
        mimeType: 'application/json',
        data: encodeBase64(JSON.stringify(asset)),
        metadata: { kind: 'studio-library', assetId: asset.id },
      });
      return { ok: true };
    } catch (err: unknown) {
      return { ok: true, warning: err instanceof Error ? err.message : 'Cloud asset sync is currently unavailable.' };
    }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save asset.' };
  }
}

export async function listCustomAssetsFromDb(): Promise<AssetRecord[]> {
  try {
    const db = await openDb();
    const local = await new Promise<AssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).getAll();
      req.onsuccess = () => resolve((req.result as AssetRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    try {
      const remote = await listCloudAssets();
      const seenLibraryAssetIds = new Set<string>();
      // Cloud assets are returned newest-first; ignore stale duplicate versions of the same library asset.
      for (const row of remote) {
        const metadata = row.metadata as Record<string, unknown> | undefined;
        const libraryAssetId = typeof metadata?.assetId === 'string' ? metadata.assetId : '';
        if (metadata?.kind !== 'studio-library' || !row.id || !libraryAssetId || seenLibraryAssetIds.has(libraryAssetId)) continue;
        const downloadUrl = await getCloudAssetDownloadUrl(String(row.id));
        const response = await fetch(downloadUrl);
        if (!response.ok) continue;
        const asset = await response.json() as AssetRecord;
        if (!asset.id || asset.id !== libraryAssetId) continue;
        seenLibraryAssetIds.add(libraryAssetId);
        const localAsset = local.find((item) => item.id === asset.id);
        if (!localAsset || new Date(asset.createdAt).getTime() >= new Date(localAsset.createdAt).getTime()) {
          await writeAssetLocally(asset);
        }
      }
    } catch {
      // Local assets remain available if the cloud is offline.
    }

    const refreshedDb = await openDb();
    const refreshed = await new Promise<AssetRecord[]>((resolve, reject) => {
      const tx = refreshedDb.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).getAll();
      req.onsuccess = () => resolve((req.result as AssetRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    refreshedDb.close();
    return refreshed;
  } catch {
    return [];
  }
}

export async function deleteCustomAssetFromDb(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  try {
    const remote = await listCloudAssets();
    const match = remote.find((row) => (row.metadata as Record<string, unknown> | undefined)?.assetId === id);
    if (match?.id) await deleteCloudAsset(String(match.id));
  } catch {
    // Keep local deletion available when the cloud is offline.
  }
}

export async function estimateStorageUsage(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: est.usage || 0,
        quotaBytes: est.quota || 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function loadPanelLayout(): PanelLayout {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<PanelLayout>;
    return {
      inspectorWidth: Math.min(460, Math.max(240, parsed.inspectorWidth ?? DEFAULT_LAYOUT.inspectorWidth)),
      inspectorCollapsed: Boolean(parsed.inspectorCollapsed),
      inspectorDock: parsed.inspectorDock ?? DEFAULT_LAYOUT.inspectorDock,
      inspectorFloat: parsed.inspectorFloat ?? DEFAULT_LAYOUT.inspectorFloat,
      timelineHeight: Math.min(380, Math.max(130, parsed.timelineHeight ?? DEFAULT_LAYOUT.timelineHeight)),
      timelineCollapsed: Boolean(parsed.timelineCollapsed),
      timelineDock: parsed.timelineDock ?? DEFAULT_LAYOUT.timelineDock,
      timelineFloat: parsed.timelineFloat ?? DEFAULT_LAYOUT.timelineFloat,
      toolsDock: parsed.toolsDock ?? DEFAULT_LAYOUT.toolsDock,
      toolsFloat: parsed.toolsFloat ?? DEFAULT_LAYOUT.toolsFloat,
      showNodeGraphInViewport: Boolean(parsed.showNodeGraphInViewport),
      nodeGraphFloating: Boolean(parsed.nodeGraphFloating),
      nodeGraphFloat: parsed.nodeGraphFloat ?? DEFAULT_LAYOUT.nodeGraphFloat,
      showInputPreview: parsed.showInputPreview ?? DEFAULT_LAYOUT.showInputPreview,
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function savePanelLayout(layout: PanelLayout): void {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // ignore quota errors for layout prefs
  }
}

export function validateProjectImport(data: unknown): { ok: boolean; project?: StudioProject; error?: string } {
  if (!data || typeof data !== 'object') {
    return { ok: false, error: 'Project file must be a valid JSON object.' };
  }
  const obj = data as Partial<StudioProject>;
  if (!obj.id || !obj.name || !obj.character || !obj.settings) {
    return { ok: false, error: 'Missing required project fields (id, name, character, settings).' };
  }
  if (!Array.isArray(obj.layers) || !Array.isArray(obj.shapes) || !Array.isArray(obj.tracks)) {
    return { ok: false, error: 'Project layers, shapes, or tracks arrays are invalid.' };
  }
  return {
    ok: true,
    project: {
      ...(obj as StudioProject),
      // Internal cloud-cleanup tombstones must never be imported from user files.
      pendingMediaAssetDeletes: [],
      schemaVersion: obj.schemaVersion || 1,
      updatedAt: new Date().toISOString(),
    },
  };
}
