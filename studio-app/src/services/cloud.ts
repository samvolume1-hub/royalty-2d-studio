import type { StudioProject } from '../types/studio';

export interface CloudStatus {
  ok: boolean;
  databaseConfigured: boolean;
  databaseConnected: boolean;
  storageConfigured: boolean;
  workspace: string;
  buckets: string[];
}

async function cloudRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/cloud${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => null);
  if (!payload || typeof payload !== 'object' || typeof payload.ok !== 'boolean') {
    throw new Error('Cloud service returned an invalid response. Check the connection and try again.');
  }
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || `Cloud request failed (HTTP ${response.status}).`);
  }
  return payload as T;
}

export function getCloudStatus(): Promise<CloudStatus> {
  return cloudRequest<CloudStatus>('/status');
}

export async function listCloudProjects(): Promise<StudioProject[]> {
  const result = await cloudRequest<{ projects: StudioProject[] }>('/projects');
  return Array.isArray(result.projects) ? result.projects : [];
}

export function saveCloudProject(project: StudioProject, expectedUpdatedAt: string | null = null): Promise<{ ok: boolean; updatedAt: string }> {
  return cloudRequest('/projects', {
    method: 'PUT',
    body: JSON.stringify({ project, expectedUpdatedAt }),
  });
}

export function deleteCloudProject(id: string): Promise<{ ok: boolean; deleted: boolean }> {
  return cloudRequest(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

async function uploadPresignedAsset(
  assetId: string,
  url: string,
  headers: Record<string, string>,
  body: BodyInit,
): Promise<void> {
  try {
    const uploaded = await fetch(url, {
      method: 'PUT',
      headers,
      body,
    });
    if (!uploaded.ok) {
      throw new Error(`Cloud upload failed (HTTP ${uploaded.status}).`);
    }
  } catch (error) {
    // A failed or interrupted PUT leaves a presign metadata row unless it is explicitly removed.
    await deleteCloudAsset(assetId).catch(() => undefined);
    throw error instanceof Error ? error : new Error('Cloud upload failed.');
  }
}

export async function uploadCloudAsset(input: {
  bucket: 'project-files' | 'imported-assets' | 'audio-assets' | 'exports';
  fileName: string;
  mimeType: string;
  data: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ ok: boolean; asset: { id: string; file_name: string; bucket_name: string } }> {
  const libraryAssetId = input.bucket === 'imported-assets' && input.metadata?.kind === 'studio-library' && typeof input.metadata.assetId === 'string'
    ? input.metadata.assetId
    : null;
  // Keep local-first uploads moving if the listing endpoint is temporarily unavailable.
  const previousAssets = libraryAssetId ? await listCloudAssets().catch(() => []) : [];
  const previousAssetIds = [...new Set(previousAssets
    .filter((row) => {
      const metadata = row.metadata as Record<string, unknown> | undefined;
      return metadata?.kind === 'studio-library'
        && metadata.assetId === libraryAssetId
        && typeof row.id === 'string';
    })
    .map((row) => String(row.id)))];

  const base64 = input.data.replace(/^data:[^;]+;base64,/, '');
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new Error('Asset data must be base64 encoded.');
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const body = new Blob([bytes.buffer as ArrayBuffer], { type: input.mimeType });
  const prepared = await cloudRequest<{
    asset: { id: string; file_name: string; bucket_name: string };
    url: string;
    headers: Record<string, string>;
  }>('/assets/presign', {
    method: 'POST',
    body: JSON.stringify({
      bucket: input.bucket,
      fileName: input.fileName,
      mimeType: input.mimeType,
      byteSize: bytes.byteLength,
      projectId: input.projectId,
      metadata: input.metadata,
    }),
  });
  await uploadPresignedAsset(prepared.asset.id, prepared.url, prepared.headers, body);
  // Replace old library versions only after the new object is safely uploaded.
  await Promise.all(previousAssetIds.map((id) => deleteCloudAsset(id).catch(() => undefined)));
  return { ok: true, asset: prepared.asset };
}
export async function listCloudAssets(): Promise<Array<Record<string, unknown>>> {
  const result = await cloudRequest<{ assets: Array<Record<string, unknown>> }>('/assets');
  return Array.isArray(result.assets) ? result.assets : [];
}

export async function getCloudAssetDownloadUrl(id: string): Promise<string> {
  const result = await cloudRequest<{ url: string }>(`/assets/${encodeURIComponent(id)}/download`);
  return result.url;
}

export function deleteCloudAsset(id: string): Promise<{ ok: boolean; deleted: boolean }> {
  return cloudRequest(`/assets/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function deleteCloudProjectAsset(id: string, projectId: string): Promise<{ ok: boolean; deleted: boolean }> {
  return cloudRequest(`/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function createCloudProjectVersion(project: StudioProject, note = 'Manual save'): Promise<{ ok: boolean; version: { id: string; version_number: number; created_at: string } }> {
  return cloudRequest(`/projects/${encodeURIComponent(project.id)}/versions`, {
    method: 'POST',
    body: JSON.stringify({ project, note }),
  });
}

export async function uploadCloudFile(
  file: File,
  bucket: 'project-files' | 'imported-assets' | 'audio-assets' | 'exports',
  projectId?: string,
): Promise<{ id: string }> {
  const prepared = await cloudRequest<{ asset: { id: string }; url: string; headers: Record<string, string> }>('/assets/presign', {
    method: 'POST',
    body: JSON.stringify({
      bucket,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      byteSize: file.size,
      projectId,
    }),
  });
  await uploadPresignedAsset(prepared.asset.id, prepared.url, prepared.headers, file);
  return { id: prepared.asset.id };
}
