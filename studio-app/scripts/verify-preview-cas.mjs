const baseUrl = (process.env.T4_PREVIEW_URL || 'https://royalty-2d-studio-t4-preview.onrender.com').replace(/\/$/, '');
const projectId = `t4-cas-smoke-${crypto.randomUUID()}`;
const projectName = `T4 CAS smoke ${projectId}`;
const request = async (path, init = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { throw new Error(`Non-JSON response from ${path}: HTTP ${response.status}: ${text.slice(0, 500)}`); }
  return { response, data };
};
let created = false;
try {
  let healthy = false;
  let lastHealthFailure = 'No health-check response was received.';
  for (let attempt = 0; attempt < 24; attempt += 1) {
    try {
      const health = await request('/api/health', { signal: AbortSignal.timeout(8000) });
      if (health.response.ok && health.data.ok) { healthy = true; break; }
      lastHealthFailure = `HTTP ${health.response.status}: ${JSON.stringify(health.data).slice(0, 500)}`;
    } catch (error) {
      lastHealthFailure = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  if (!healthy) throw new Error(`T4 preview did not become healthy within 2 minutes. Last health-check result: ${lastHealthFailure}`);

  const status = await request('/api/cloud/status');
  if (!status.response.ok || !status.data.databaseConnected) {
    throw new Error(`T4 preview database is not connected: HTTP ${status.response.status}`);
  }

  const project = {
    id: projectId,
    name: projectName,
    schemaVersion: 1,
    settings: {},
    character: {},
    layers: [],
  };
  const create = await request('/api/cloud/projects', {
    method: 'PUT',
    body: JSON.stringify({ project, expectedUpdatedAt: null }),
  });
  if (!create.response.ok || !create.data.ok || !create.data.updatedAt) {
    throw new Error(`Disposable project creation failed: HTTP ${create.response.status} ${JSON.stringify(create.data)}`);
  }
  created = true;
  const firstRevision = create.data.updatedAt;

  const validUpdate = await request('/api/cloud/projects', {
    method: 'PUT',
    body: JSON.stringify({
      project: { ...project, name: `${projectName} updated` },
      expectedUpdatedAt: firstRevision,
    }),
  });
  if (!validUpdate.response.ok || !validUpdate.data.ok || !validUpdate.data.updatedAt) {
    throw new Error(`Valid revision update failed: HTTP ${validUpdate.response.status} ${JSON.stringify(validUpdate.data)}`);
  }
  if (typeof firstRevision !== 'string' || validUpdate.data.updatedAt <= firstRevision) {
    throw new Error(`A successful cloud update must advance its CAS revision: ${firstRevision} -> ${validUpdate.data.updatedAt}`);
  }

  const staleUpdate = await request('/api/cloud/projects', {
    method: 'PUT',
    body: JSON.stringify({
      project: { ...project, name: `${projectName} stale overwrite` },
      expectedUpdatedAt: firstRevision,
    }),
  });
  if (staleUpdate.response.status !== 409 || staleUpdate.data.code !== 'PROJECT_REVISION_CONFLICT') {
    throw new Error(`Stale revision was not rejected correctly: HTTP ${staleUpdate.response.status} ${JSON.stringify(staleUpdate.data)}`);
  }

  const readback = await request('/api/cloud/projects');
  const saved = readback.data.projects?.find(item => item.id === projectId);
  if (!readback.response.ok || !saved || saved.name !== `${projectName} updated` || saved.updatedAt !== validUpdate.data.updatedAt) {
    throw new Error('Read-back failed: the valid latest revision was not preserved.');
  }
  console.log('PASS: preview DB connected; create succeeded; valid CAS update succeeded; stale CAS update returned 409 PROJECT_REVISION_CONFLICT; latest revision read back intact.');
} finally {
  if (created) {
    const cleanup = await request(`/api/cloud/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });
    if (!cleanup.response.ok || !cleanup.data.ok) {
      throw new Error(`Disposable fixture cleanup failed: HTTP ${cleanup.response.status} ${JSON.stringify(cleanup.data)}`);
    }
    console.log('PASS: disposable preview project deleted.');
  }
}
