import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { saveCloudProject, uploadCloudAsset, uploadCloudFile } from '../src/services/cloud';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('cloud media upload removes presign metadata after a network-level PUT failure', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    calls.push({ url, method });
    if (url === '/api/cloud/assets/presign') {
      return jsonResponse({
        ok: true,
        asset: { id: 'asset-network-failure', file_name: 'failure.wav', bucket_name: 'audio-assets' },
        url: 'https://storage.example.test/signed-put',
        headers: { 'Content-Type': 'audio/wav' },
      }, 201);
    }
    if (url === 'https://storage.example.test/signed-put') {
      throw new TypeError('Failed to fetch');
    }
    if (url === '/api/cloud/assets/asset-network-failure' && method === 'DELETE') {
      return jsonResponse({ ok: true, deleted: true });
    }
    throw new Error(`Unexpected mocked request: ${method} ${url}`);
  }) as typeof fetch;

  try {
    const file = new File([new Uint8Array([1, 2, 3, 4])], 'failure.wav', { type: 'audio/wav' });
    await assert.rejects(uploadCloudFile(file, 'audio-assets', 'project-test'), /Failed to fetch/);
    assert.deepEqual(calls.map((call) => call.url), [
      '/api/cloud/assets/presign',
      'https://storage.example.test/signed-put',
      '/api/cloud/assets/asset-network-failure',
    ]);
    assert.equal(calls[2].method, 'DELETE');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloud media upload removes presign metadata after an HTTP PUT failure', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url === '/api/cloud/assets/presign') {
      return jsonResponse({
        ok: true,
        asset: { id: 'asset-http-failure', file_name: 'failure.wav', bucket_name: 'audio-assets' },
        url: 'https://storage.example.test/signed-put',
        headers: { 'Content-Type': 'audio/wav' },
      }, 201);
    }
    if (url === 'https://storage.example.test/signed-put') {
      return new Response('synthetic storage failure', { status: 503 });
    }
    if (url === '/api/cloud/assets/asset-http-failure') {
      return jsonResponse({ ok: true, deleted: true });
    }
    throw new Error(`Unexpected mocked request: ${url}`);
  }) as typeof fetch;

  try {
    const file = new File([new Uint8Array([1, 2, 3])], 'failure.wav', { type: 'audio/wav' });
    await assert.rejects(uploadCloudFile(file, 'audio-assets', 'project-test'), /HTTP 503/);
    assert.deepEqual(calls, [
      '/api/cloud/assets/presign',
      'https://storage.example.test/signed-put',
      '/api/cloud/assets/asset-http-failure',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('library JSON assets use the signed PUT flow and preserve library metadata', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  const json = JSON.stringify({ id: 'custom-test', name: 'T3 Library Fixture' });
  const base64 = Buffer.from(json, 'utf8').toString('base64');
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url === '/api/cloud/assets') {
      return jsonResponse({ ok: true, assets: [] });
    }
    if (url === '/api/cloud/assets/presign') {
      const body = JSON.parse(String(init?.body)) as {
        bucket: string;
        fileName: string;
        mimeType: string;
        byteSize: number;
        metadata: Record<string, unknown>;
      };
      assert.equal(body.bucket, 'imported-assets');
      assert.equal(body.fileName, 'custom-test.json');
      assert.equal(body.mimeType, 'application/json');
      assert.equal(body.byteSize, Buffer.byteLength(json));
      assert.deepEqual(body.metadata, { kind: 'studio-library', assetId: 'custom-test' });
      return jsonResponse({
        ok: true,
        asset: { id: 'cloud-library-asset', file_name: body.fileName, bucket_name: body.bucket },
        url: 'https://storage.example.test/library-put',
        headers: { 'Content-Type': 'application/json' },
      }, 201);
    }
    if (url === 'https://storage.example.test/library-put') {
      const body = init?.body;
      assert.ok(body instanceof Blob);
      assert.equal(await body.text(), json);
      return new Response(null, { status: 200 });
    }
    throw new Error(`Unexpected mocked request: ${url}`);
  }) as typeof fetch;

  try {
    const result = await uploadCloudAsset({
      bucket: 'imported-assets',
      fileName: 'custom-test.json',
      mimeType: 'application/json',
      data: base64,
      metadata: { kind: 'studio-library', assetId: 'custom-test' },
    });
    assert.equal(result.ok, true);
    assert.equal(result.asset.id, 'cloud-library-asset');
    assert.deepEqual(calls, [
      '/api/cloud/assets',
      '/api/cloud/assets/presign',
      'https://storage.example.test/library-put',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('library asset updates replace old cloud versions only after the new PUT succeeds', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  const json = JSON.stringify({ id: 'custom-test', name: 'Updated library fixture' });
  const base64 = Buffer.from(json, 'utf8').toString('base64');
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url === '/api/cloud/assets') {
      return jsonResponse({
        ok: true,
        assets: [{ id: 'old-library-asset', metadata: { kind: 'studio-library', assetId: 'custom-test' } }],
      });
    }
    if (url === '/api/cloud/assets/presign') {
      return jsonResponse({
        ok: true,
        asset: { id: 'new-library-asset', file_name: 'custom-test.json', bucket_name: 'imported-assets' },
        url: 'https://storage.example.test/library-update',
        headers: { 'Content-Type': 'application/json' },
      }, 201);
    }
    if (url === 'https://storage.example.test/library-update') {
      const body = init?.body;
      assert.ok(body instanceof Blob);
      assert.equal(await body.text(), json);
      return new Response(null, { status: 200 });
    }
    if (url === '/api/cloud/assets/old-library-asset') {
      return jsonResponse({ ok: true, deleted: true });
    }
    throw new Error(`Unexpected mocked request: ${url}`);
  }) as typeof fetch;

  try {
    const result = await uploadCloudAsset({
      bucket: 'imported-assets',
      fileName: 'custom-test.json',
      mimeType: 'application/json',
      data: base64,
      metadata: { kind: 'studio-library', assetId: 'custom-test' },
    });
    assert.equal(result.asset.id, 'new-library-asset');
    assert.deepEqual(calls, [
      '/api/cloud/assets',
      '/api/cloud/assets/presign',
      'https://storage.example.test/library-update',
      '/api/cloud/assets/old-library-asset',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a failed library asset replacement preserves the previous cloud version', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  const json = JSON.stringify({ id: 'custom-test', name: 'Failed replacement' });
  const base64 = Buffer.from(json, 'utf8').toString('base64');
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url === '/api/cloud/assets') {
      return jsonResponse({
        ok: true,
        assets: [{ id: 'old-library-asset', metadata: { kind: 'studio-library', assetId: 'custom-test' } }],
      });
    }
    if (url === '/api/cloud/assets/presign') {
      return jsonResponse({
        ok: true,
        asset: { id: 'new-library-asset', file_name: 'custom-test.json', bucket_name: 'imported-assets' },
        url: 'https://storage.example.test/library-update',
        headers: { 'Content-Type': 'application/json' },
      }, 201);
    }
    if (url === 'https://storage.example.test/library-update') {
      throw new TypeError('Failed to fetch');
    }
    if (url === '/api/cloud/assets/new-library-asset') {
      return jsonResponse({ ok: true, deleted: true });
    }
    throw new Error(`Unexpected mocked request: ${url}`);
  }) as typeof fetch;

  try {
    await assert.rejects(uploadCloudAsset({
      bucket: 'imported-assets',
      fileName: 'custom-test.json',
      mimeType: 'application/json',
      data: base64,
      metadata: { kind: 'studio-library', assetId: 'custom-test' },
    }), /Failed to fetch/);
    assert.deepEqual(calls, [
      '/api/cloud/assets',
      '/api/cloud/assets/presign',
      'https://storage.example.test/library-update',
      '/api/cloud/assets/new-library-asset',
    ]);
    assert.equal(calls.includes('/api/cloud/assets/old-library-asset'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('cloud client rejects a successful HTML fallback instead of treating it as a saved project', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('<!doctype html><html></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  })) as typeof fetch;

  try {
    await assert.rejects(
      saveCloudProject({
        id: 'project-html-fallback',
        name: 'HTML fallback fixture',
      } as never, null),
      /invalid response/i,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
