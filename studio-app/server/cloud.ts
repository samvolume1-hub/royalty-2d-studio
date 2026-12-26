import { createHash, randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { neon } from '@neondatabase/serverless';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const router = Router();
const ownerId = process.env.STUDIO_OWNER_ID || '';
const databaseUrl = process.env.DATABASE_URL || '';
const storageEndpoint = process.env.AWS_ENDPOINT_URL_S3 || '';
const storageRegion = process.env.AWS_REGION || '';
const storageAccessKey = process.env.AWS_ACCESS_KEY_ID || '';
const storageSecret = process.env.AWS_SECRET_ACCESS_KEY || '';
const allowedBuckets = new Set(['project-files', 'imported-assets', 'audio-assets', 'exports']);
const maxAssetBytes = 8 * 1024 * 1024;
const maxMediaUploadBytes = 100 * 1024 * 1024;

const sql = databaseUrl ? neon(databaseUrl) : null;
const s3 = storageEndpoint && storageRegion && storageAccessKey && storageSecret
  ? new S3Client({
      region: storageRegion,
      endpoint: storageEndpoint,
      forcePathStyle: true,
      credentials: { accessKeyId: storageAccessKey, secretAccessKey: storageSecret },
      requestChecksumCalculation: 'WHEN_REQUIRED',
    })
  : null;

function stableProjectUuid(id: string): string {
  const bytes = createHash('sha256').update(id).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function ready(res: Response): boolean {
  if (!sql || !ownerId) {
    res.status(503).json({ ok: false, error: 'Cloud database is not configured.' });
    return false;
  }
  return true;
}

function cleanName(value: unknown, max = 255): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeErrorDetails(error: unknown): { code: string; statusCode: number | null } {
  const details = error as {
    name?: string;
    Code?: string;
    code?: string;
    statusCode?: number;
    $metadata?: { httpStatusCode?: number };
  };
  return {
    code: details.Code || details.code || details.name || 'UnknownError',
    statusCode: details.$metadata?.httpStatusCode ?? details.statusCode ?? null,
  };
}

async function deleteObjectIfPresent(bucket: string, key: string): Promise<void> {
  if (!s3) return;
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch (error) {
    const details = error as {
      name?: string;
      Code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    const code = details.name || details.Code;
    if (code === 'NoSuchBucket') throw error;
    if (
      details.$metadata?.httpStatusCode === 404
      || code === 'NoSuchKey'
      || code === 'NotFound'
    ) return;
    throw error;
  }
}

router.get('/status', async (_req, res) => {
  const databaseConfigured = Boolean(sql && ownerId);
  const storageConfigured = Boolean(s3);
  let databaseConnected = false;
  if (databaseConfigured) {
    try {
      await sql!`SELECT 1`;
      databaseConnected = true;
    } catch {
      databaseConnected = false;
    }
  }
  res.json({
    ok: databaseConnected,
    databaseConfigured,
    databaseConnected,
    storageConfigured,
    workspace: 'shared-public',
    buckets: Array.from(allowedBuckets),
    timestamp: new Date().toISOString(),
  });
});

router.get('/projects', async (_req, res) => {
  if (!ready(res)) return;
  try {
    const rows = await sql!`
      SELECT project_data, created_at,
             to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
      FROM public.studio_projects
      WHERE owner_id = ${ownerId}::uuid
      ORDER BY updated_at DESC
    `;
    res.json({ ok: true, projects: rows.map((row: any) => ({
      ...(row.project_data || {}),
      createdAt: row.project_data?.createdAt || row.created_at,
      updatedAt: row.updated_at,
    })) });
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to load cloud projects.' });
  }
});

router.put('/projects', async (req, res) => {
  if (!ready(res)) return;
  const project = req.body?.project;
  const expectedUpdatedAt = req.body?.expectedUpdatedAt;
  const projectId = cleanName(project?.id, 180);
  const projectName = cleanName(project?.name, 160);
  if (!projectId || !projectName || !project?.settings || !project?.character || !Array.isArray(project?.layers)) {
    res.status(400).json({ ok: false, error: 'Project data is incomplete.' });
    return;
  }
  if (
    expectedUpdatedAt !== null
    && (typeof expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(expectedUpdatedAt)))
  ) {
    res.status(400).json({ ok: false, error: 'A valid cloud revision is required.' });
    return;
  }
  try {
    const projectUuid = stableProjectUuid(projectId);
    const updatedAt = new Date().toISOString();
    const safeProject = { ...project, updatedAt };
    const values = {
      projectUuid,
      projectName,
      schemaVersion: Number(project.schemaVersion) || 1,
      projectData: JSON.stringify(safeProject),
      updatedAt,
    };

    let rows: Array<Record<string, any>>;
    if (expectedUpdatedAt === null) {
      rows = await sql!`
        INSERT INTO public.studio_projects
          (id, owner_id, name, schema_version, project_data, updated_at, last_synced_at)
        VALUES
          (${values.projectUuid}::uuid, ${ownerId}::uuid, ${values.projectName}, ${values.schemaVersion},
           ${values.projectData}::jsonb, ${values.updatedAt}::timestamptz, now())
        ON CONFLICT (owner_id, id) DO NOTHING
        RETURNING to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
      `;
    } else {
      // Advance the CAS token in the database, not with a millisecond JS timestamp.
      // The +1µs floor guarantees every accepted update changes the revision even
      // when two requests arrive within the same clock millisecond (or the DB clock stalls).
      rows = await sql!`
        WITH next_revision AS (
          SELECT GREATEST(
            clock_timestamp(),
            ${expectedUpdatedAt}::timestamptz + INTERVAL '1 microsecond'
          ) AS value
        )
        UPDATE public.studio_projects
        SET name = ${values.projectName},
            schema_version = ${values.schemaVersion},
            project_data = jsonb_set(
              ${values.projectData}::jsonb,
              '{updatedAt}',
              to_jsonb(to_char(next_revision.value AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
            ),
            updated_at = next_revision.value,
            last_synced_at = now()
        FROM next_revision
        WHERE owner_id = ${ownerId}::uuid
          AND id = ${values.projectUuid}::uuid
          AND updated_at = ${expectedUpdatedAt}::timestamptz
        RETURNING to_char(public.studio_projects.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
      `;
    }

    if (!rows.length) {
      res.status(409).json({
        ok: false,
        code: 'PROJECT_REVISION_CONFLICT',
        error: 'Cloud project changed in another session. Your local copy is preserved; the newer cloud copy was not overwritten.',
      });
      return;
    }
    res.json({ ok: true, id: projectId, updatedAt: rows[0].updated_at });
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to save project to the cloud.' });
  }
});

router.delete('/projects/:id', async (req, res) => {
  if (!ready(res)) return;
  const id = cleanName(req.params.id, 180);
  if (!id) {
    res.status(400).json({ ok: false, error: 'Project ID is required.' });
    return;
  }
  try {
    const projectUuid = stableProjectUuid(id);
    if (s3) {
      const assets = await sql!`
        SELECT bucket_name, object_key FROM public.studio_assets
        WHERE owner_id = ${ownerId}::uuid AND project_id = ${projectUuid}::uuid
      `;
      for (const asset of assets) {
        await deleteObjectIfPresent(asset.bucket_name, asset.object_key);
      }
    }
    const result = await sql!`
      DELETE FROM public.studio_projects
      WHERE owner_id = ${ownerId}::uuid AND id = ${projectUuid}::uuid
      RETURNING id
    `;
    res.json({ ok: true, deleted: result.length > 0 });
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to delete cloud project.' });
  }
});

router.delete('/projects/:projectId/assets/:id', async (req, res) => {
  if (!ready(res)) return;
  if (!s3) {
    res.status(503).json({ ok: false, error: 'Cloud asset storage is not configured.' });
    return;
  }
  const projectId = cleanName(req.params.projectId, 180);
  const assetId = cleanName(req.params.id, 64);
  if (!projectId || !/^[0-9a-f-]{36}$/i.test(assetId)) {
    res.status(400).json({ ok: false, error: 'A valid project and asset ID are required.' });
    return;
  }

  const projectUuid = stableProjectUuid(projectId);
  let stage = 'lookup';
  try {
    const rows = await sql!`
      SELECT bucket_name, object_key FROM public.studio_assets
      WHERE id = ${assetId}::uuid
        AND owner_id = ${ownerId}::uuid
        AND project_id = ${projectUuid}::uuid
    `;
    if (!rows.length) {
      res.json({ ok: true, deleted: false });
      return;
    }
    stage = 'delete-object';
    await deleteObjectIfPresent(rows[0].bucket_name, rows[0].object_key);
    stage = 'delete-metadata';
    await sql!`
      DELETE FROM public.studio_assets
      WHERE id = ${assetId}::uuid
        AND owner_id = ${ownerId}::uuid
        AND project_id = ${projectUuid}::uuid
    `;
    res.json({ ok: true, deleted: true });
  } catch (error) {
    const details = safeErrorDetails(error);
    console.error('[cloud] project asset deletion failed', { stage, ...details });
    res.status(500).json({
      ok: false,
      error: 'Unable to delete project cloud asset.',
      stage,
      ...details,
    });
  }
});


router.get('/projects/:id/versions', async (req, res) => {
  if (!ready(res)) return;
  try {
    const rows = await sql!`
      SELECT v.id, v.version_number, v.version_note, v.created_at
      FROM public.studio_project_versions v
      JOIN public.studio_projects p ON p.id = v.project_id AND p.owner_id = v.owner_id
      WHERE v.owner_id = ${ownerId}::uuid AND v.project_id = ${stableProjectUuid(cleanName(req.params.id, 180))}::uuid
      ORDER BY v.version_number DESC
      LIMIT 100
    `;
    res.json({ ok: true, versions: rows });
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to load project versions.' });
  }
});

router.post('/projects/:id/versions', async (req, res) => {
  if (!ready(res)) return;
  const projectId = cleanName(req.params.id, 180);
  const projectData = req.body?.project;
  if (!projectId || !projectData || typeof projectData !== 'object') {
    res.status(400).json({ ok: false, error: 'A project snapshot is required.' });
    return;
  }
  try {
    const projectUuid = stableProjectUuid(projectId);
    const inserted = await sql!`
      INSERT INTO public.studio_project_versions
        (project_id, owner_id, version_number, project_data, version_note)
      SELECT
        ${projectUuid}::uuid, ${ownerId}::uuid,
        COALESCE(MAX(version_number), 0) + 1,
        ${JSON.stringify(projectData)}::jsonb,
        ${cleanName(req.body?.note, 500) || 'Manual snapshot'}
      FROM public.studio_project_versions
      WHERE project_id = ${projectUuid}::uuid AND owner_id = ${ownerId}::uuid
      RETURNING id, version_number, created_at
    `;
    res.json({ ok: true, version: inserted[0] });
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to create project version.' });
  }
});

router.post('/assets/presign', async (req, res) => {
  if (!ready(res)) return;
  if (!s3) {
    res.status(503).json({ ok: false, error: 'Cloud asset storage is not configured.' });
    return;
  }
  const bucket = cleanName(req.body?.bucket, 40);
  const fileName = cleanName(req.body?.fileName, 255);
  const mimeType = cleanName(req.body?.mimeType, 120);
  const byteSize = Number(req.body?.byteSize);
  const projectId = cleanName(req.body?.projectId, 180);
  const expiresInSeconds = req.body?.expiresInSeconds === undefined ? 300 : Number(req.body.expiresInSeconds);
  const maxUploadBytes = bucket === 'imported-assets' ? maxAssetBytes : maxMediaUploadBytes;
  const requestedMetadata = req.body?.metadata && typeof req.body.metadata === 'object' && !Array.isArray(req.body.metadata)
    ? req.body.metadata as Record<string, unknown>
    : {};
  const kind = cleanName(requestedMetadata.kind, 40);
  const assetId = cleanName(requestedMetadata.assetId, 180);
  const metadata = {
    source: 'browser-upload',
    ...(kind ? { kind } : {}),
    ...(assetId ? { assetId } : {}),
  };
  if (
    !allowedBuckets.has(bucket)
    || !fileName
    || !/^[\w.+-]+\/[\w.+-]+$/.test(mimeType)
    || !Number.isInteger(byteSize)
    || byteSize < 1
    || byteSize > maxUploadBytes
    || !Number.isInteger(expiresInSeconds)
    || expiresInSeconds < 1
    || expiresInSeconds > 300
  ) {
    res.status(400).json({ ok: false, error: 'Choose a valid file size, type, bucket, and expiry (1–300 seconds).' });
    return;
  }
  const safeFileName = fileName.replace(/[^\w.-]/g, '_');
  const key = `${ownerId}/${projectId ? stableProjectUuid(projectId) : 'library'}/${randomUUID()}-${safeFileName}`;
  let insertedAssetId: string | undefined;
  try {
    const rows = await sql!`
      INSERT INTO public.studio_assets
        (owner_id, project_id, bucket_name, object_key, file_name, mime_type, byte_size, metadata)
      VALUES
        (${ownerId}::uuid, ${projectId ? stableProjectUuid(projectId) : null}::uuid,
         ${bucket}, ${key}, ${fileName}, ${mimeType}, ${byteSize},
         ${JSON.stringify(metadata)}::jsonb)
      RETURNING id, bucket_name, file_name, mime_type, byte_size, metadata
    `;
    insertedAssetId = String(rows[0].id);
    const url = await getSignedUrl(s3, new PutObjectCommand({
      Bucket: bucket, Key: key, ContentType: mimeType,
    }), { expiresIn: expiresInSeconds });
    res.status(201).json({
      ok: true,
      asset: rows[0],
      url,
      headers: { 'Content-Type': mimeType },
      expiresIn: expiresInSeconds,
    });
  } catch {
    if (insertedAssetId) {
      try {
        await sql!`
          DELETE FROM public.studio_assets
          WHERE id = ${insertedAssetId}::uuid AND owner_id = ${ownerId}::uuid
        `;
      } catch {
        // Keep the original upload-preparation error as the response.
      }
    }
    res.status(500).json({ ok: false, error: 'Unable to prepare cloud upload.' });
  }
});
router.get('/assets', async (_req, res) => {
  if (!ready(res)) return;
  try {
    const rows = await sql!`
      SELECT id, project_id, bucket_name, file_name, mime_type, byte_size, metadata, created_at, updated_at
      FROM public.studio_assets WHERE owner_id = ${ownerId}::uuid
      ORDER BY updated_at DESC LIMIT 500
    `;
    res.json({ ok: true, assets: rows });
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to list cloud assets.' });
  }
});

router.get('/assets/:id/download', async (req, res) => {
  if (!ready(res)) return;
  if (!s3) {
    res.status(503).json({ ok: false, error: 'Cloud asset storage is not configured.' });
    return;
  }
  try {
    const rows = await sql!`
      SELECT bucket_name, object_key, file_name, mime_type
      FROM public.studio_assets WHERE id = ${cleanName(req.params.id, 64)}::uuid
        AND owner_id = ${ownerId}::uuid
    `;
    if (!rows.length) {
      res.status(404).json({ ok: false, error: 'Asset not found.' });
      return;
    }
    const row = rows[0];
    const url = await getSignedUrl(s3, new GetObjectCommand({
      Bucket: row.bucket_name,
      Key: row.object_key,
      ResponseContentDisposition: `attachment; filename="${String(row.file_name).replace(/["\\\\]/g, '_')}"`,
      ResponseContentType: row.mime_type,
    }), { expiresIn: 300 });
    res.json({ ok: true, url, expiresIn: 300 });
  } catch {
    res.status(500).json({ ok: false, error: 'Unable to prepare asset download.' });
  }
});

router.delete('/assets/:id', async (req, res) => {
  if (!ready(res)) return;
  if (!s3) {
    res.status(503).json({ ok: false, error: 'Cloud asset storage is not configured.' });
    return;
  }
  let stage = 'lookup';
  try {
    const rows = await sql!`
      SELECT bucket_name, object_key FROM public.studio_assets
      WHERE id = ${cleanName(req.params.id, 64)}::uuid AND owner_id = ${ownerId}::uuid
    `;
    if (!rows.length) {
      res.json({ ok: true, deleted: false });
      return;
    }
    stage = 'delete-object';
    await deleteObjectIfPresent(rows[0].bucket_name, rows[0].object_key);
    stage = 'delete-metadata';
    await sql!`DELETE FROM public.studio_assets WHERE id = ${cleanName(req.params.id, 64)}::uuid AND owner_id = ${ownerId}::uuid`;
    res.json({ ok: true, deleted: true });
  } catch (error) {
    const details = safeErrorDetails(error);
    console.error('[cloud] asset deletion failed', { stage, ...details });
    res.status(500).json({
      ok: false,
      error: 'Unable to delete cloud asset.',
      stage,
      ...details,
    });
  }
});

export default router;
