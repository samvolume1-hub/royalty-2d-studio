import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.join(ROOT_DIR, 'exports');
const OUT_ZIP = path.join(OUT_DIR, 'royalty-2d-studio-source.zip');
const OUT_MANIFEST = path.join(OUT_DIR, 'source-manifest.json');

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  'exports',
  '.vite',
  '.cache',
  'coverage',
]);

function shouldSkipFile(relPath, fileName) {
  // Never include secrets or local env files (keep .env.example)
  if (fileName === '.env' || (fileName.startsWith('.env.') && fileName !== '.env.example')) {
    return true;
  }
  if (fileName.endsWith('.zip') || fileName.endsWith('.log')) {
    return true;
  }
  if (relPath.startsWith('exports/') || relPath.startsWith('dist/') || relPath.startsWith('node_modules/')) {
    return true;
  }
  return false;
}

function walkDir(dir, baseDir, collector) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    // Skip symlinks for safety
    if (entry.isSymbolicLink()) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(baseDir, fullPath).split(path.sep).join('/');

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walkDir(fullPath, baseDir, collector);
    } else if (entry.isFile()) {
      if (shouldSkipFile(relPath, entry.name)) continue;
      collector.push({ fullPath, relPath });
    }
  }
}

export async function buildSourceZip() {
  const files = [];
  walkDir(ROOT_DIR, ROOT_DIR, files);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const zip = new JSZip();
  let totalRawBytes = 0;

  for (const f of files) {
    const data = fs.readFileSync(f.fullPath);
    totalRawBytes += data.byteLength;
    zip.file(f.relPath, data);
  }

  const updatedAt = new Date().toISOString();
  const manifest = {
    name: 'Royalty 2D Studio',
    archive: 'royalty-2d-studio-source.zip',
    updatedAt,
    fileCount: files.length,
    totalRawBytes,
  };
  zip.file('SOURCE_ARCHIVE_INFO.json', JSON.stringify(manifest, null, 2));

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  fs.writeFileSync(OUT_ZIP, buffer);
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify({ ...manifest, zipBytes: buffer.byteLength }, null, 2));

  return {
    zipPath: OUT_ZIP,
    zipBytes: buffer.byteLength,
    fileCount: files.length,
    updatedAt,
  };
}

// Allow running directly via CLI: `node scripts/update-source-zip.mjs`
const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isCli) {
  buildSourceZip()
    .then((info) => {
      console.log(
        `Updated ${info.zipPath} (${info.fileCount} files, ${(info.zipBytes / 1024).toFixed(1)} KB) at ${info.updatedAt}`
      );
    })
    .catch((err) => {
      console.error('Failed to build source ZIP:', err);
      process.exit(1);
    });
}
