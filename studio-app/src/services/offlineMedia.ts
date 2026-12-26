import { uploadCloudFile } from './cloud';

const DB_NAME = 'Royalty2DStudioOfflineMedia';
const DB_VERSION = 1;
const STORE_MEDIA = 'media';

export type OfflineMediaBucket = 'project-files' | 'audio-assets';

export interface OfflineMediaRecord {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  bucket: OfflineMediaBucket;
  blob: Blob;
  cloudAssetId?: string;
  metadataSynced?: boolean;
  deletionPending?: boolean;
  createdAt: string;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error || new Error('Unable to open offline media storage.'));
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export async function saveLocalMediaBlob(
  projectId: string,
  id: string,
  file: File,
  bucket: OfflineMediaBucket,
): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).put({
        id,
        projectId,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        bucket,
        blob: file,
        createdAt: new Date().toISOString(),
      } satisfies OfflineMediaRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to preserve imported media on this device.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to preserve imported media on this device.'));
    });
  } finally {
    db.close();
  }
}

export async function markLocalMediaUploaded(id: string, cloudAssetId: string): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const request = store.get(id);
      request.onsuccess = () => {
        const record = request.result as OfflineMediaRecord | undefined;
        if (record) store.put({ ...record, cloudAssetId });
      };
      request.onerror = () => reject(request.error || new Error('Unable to update local media sync status.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to update local media sync status.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to update local media sync status.'));
    });
  } finally {
    db.close();
  }
}

export async function markLocalMediaMetadataSaved(id: string): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const request = store.get(id);
      request.onsuccess = () => {
        const record = request.result as OfflineMediaRecord | undefined;
        if (record) store.put({ ...record, metadataSynced: true });
      };
      request.onerror = () => reject(request.error || new Error('Unable to mark local media metadata as saved.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to mark local media metadata as saved.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to mark local media metadata as saved.'));
    });
  } finally {
    db.close();
  }
}

export async function getLocalMediaBlob(id: string): Promise<Blob | null> {
  const db = await openMediaDb();
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const request = tx.objectStore(STORE_MEDIA).get(id);
      request.onsuccess = () => resolve((request.result as OfflineMediaRecord | undefined)?.blob || null);
      request.onerror = () => reject(request.error || new Error('Unable to restore local media.'));
    });
  } finally {
    db.close();
  }
}

export async function readPendingLocalMedia(): Promise<OfflineMediaRecord[]> {
  const db = await openMediaDb();
  try {
    return await new Promise<OfflineMediaRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const request = tx.objectStore(STORE_MEDIA).getAll();
      request.onsuccess = () => resolve((request.result as OfflineMediaRecord[]).filter((record) => !record.metadataSynced && !record.deletionPending));
      request.onerror = () => reject(request.error || new Error('Unable to read pending media uploads.'));
    });
  } finally {
    db.close();
  }
}

export async function listLocalMediaForProject(projectId: string): Promise<OfflineMediaRecord[]> {
  const db = await openMediaDb();
  try {
    return await new Promise<OfflineMediaRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const request = tx.objectStore(STORE_MEDIA).getAll();
      request.onsuccess = () => resolve((request.result as OfflineMediaRecord[]).filter((record) => record.projectId === projectId));
      request.onerror = () => reject(request.error || new Error('Unable to list local project media.'));
    });
  } finally {
    db.close();
  }
}

export async function markLocalMediaPendingDeletion(id: string): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const request = store.get(id);
      request.onsuccess = () => {
        const record = request.result as OfflineMediaRecord | undefined;
        if (record) store.put({ ...record, deletionPending: true });
      };
      request.onerror = () => reject(request.error || new Error('Unable to retain media for undo.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to retain media for undo.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to retain media for undo.'));
    });
  } finally {
    db.close();
  }
}

export async function clearLocalMediaPendingDeletion(id: string): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const request = store.get(id);
      request.onsuccess = () => {
        const record = request.result as OfflineMediaRecord | undefined;
        if (record?.deletionPending) {
          const restored: OfflineMediaRecord = { ...record };
          delete restored.deletionPending;
          store.put(restored);
        }
      };
      request.onerror = () => reject(request.error || new Error('Unable to restore media after undo.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to restore media after undo.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to restore media after undo.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteLocalMediaBlob(id: string): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to remove local media.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to remove local media.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteLocalMediaForProject(projectId: string): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const request = store.getAll();
      request.onsuccess = () => {
        for (const record of request.result as OfflineMediaRecord[]) {
          if (record.projectId === projectId) store.delete(record.id);
        }
      };
      request.onerror = () => reject(request.error || new Error('Unable to find local project media.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to remove local project media.'));
      tx.onabort = () => reject(tx.error || new Error('Unable to remove local project media.'));
    });
  } finally {
    db.close();
  }
}

export async function restoreLocalMediaUrls<T extends {
  id: string;
  kind: string;
  objectUrl?: string;
  cloudAssetId?: string;
}>(items: T[]): Promise<T[]> {
  return Promise.all(items.map(async (item) => {
    if (item.objectUrl && !item.objectUrl.startsWith('blob:')) return item;
    const blob = await getLocalMediaBlob(item.id).catch(() => null);
    return blob ? { ...item, objectUrl: URL.createObjectURL(blob) } : item;
  }));
}

export async function uploadPendingLocalMedia(record: OfflineMediaRecord): Promise<string> {
  if (record.cloudAssetId) return record.cloudAssetId;
  const file = new File([record.blob], record.name, { type: record.mimeType });
  const uploaded = await uploadCloudFile(file, record.bucket, record.projectId);
  await markLocalMediaUploaded(record.id, uploaded.id);
  return uploaded.id;
}
