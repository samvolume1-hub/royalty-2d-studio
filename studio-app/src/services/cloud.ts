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
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || `Cloud request failed (HTTP ${response.status}).`);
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

export function saveCloudProject(project: StudioProject): Promise<{ ok: boolean; updatedAt: string }> {
  return cloudRequest('/projects', {
    method: 'PUT',
    body: JSON.stringify({ project }),
  });
}

export function deleteCloudProject(id: string): Promise<{ ok: boolean; deleted: boolean }> {
  return cloudRequest(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function uploadCloudAsset(input: {
  bucket: 'project-files' | 'imported-assets' | 'audio-assets' | 'exports';
  fileName: string;
  mimeType: string;
  data: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ ok: boolean; asset: { id: string; file_name: string; bucket_name: string } }> {
  return cloudRequest('/assets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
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
  const uploaded = await fetch(prepared.url, {
    method: 'PUT',
    headers: prepared.headers,
    body: file,
  });
  if (!uploaded.ok) {
    await cloudRequest(`/assets/${encodeURIComponent(prepared.asset.id)}`, { method: 'DELETE' }).catch(() => undefined);
    throw new Error(`Cloud upload failed (HTTP ${uploaded.status}).`);
  }
  return { id: prepared.asset.id };
}
