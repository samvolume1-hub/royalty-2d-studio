import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { buildSourceZip } from './scripts/update-source-zip.mjs';
import cloudRouter from './server/cloud';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Rate limiter (per IP, sliding 1-minute window)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const history = (rateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (history.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateBuckets.set(ip, history);
    return false;
  }
  history.push(now);
  rateBuckets.set(ip, history);
  return true;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const parsePromptSchema = z.object({
  prompt: z.string().trim().min(2).max(1200),
});

const analyzeImageSchema = z.object({
  imageDataUrl: z.string().min(30).max(8_000_000),
  note: z.string().max(400).optional(),
});

const characterSpecOutputSchema = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    category: {
      type: 'string',
      enum: ['adult', 'youth', 'child', 'elder', 'stylized'],
    },
    description: { type: 'string' },
    skinTone: { type: 'string' },
    hairColor: { type: 'string' },
    hairStyle: {
      type: 'string',
      enum: ['afro_puffs', 'afro', 'locs', 'braids', 'fade', 'wavy_long', 'bun', 'straight_bob', 'curly_short', 'bald'],
    },
    eyeColor: { type: 'string' },
    eyeStyle: {
      type: 'string',
      enum: ['almond', 'round', 'expressive', 'sharp'],
    },
    facialHair: {
      type: 'string',
      enum: ['none', 'stubble', 'beard', 'mustache', 'goatee'],
    },
    expression: {
      type: 'string',
      enum: ['neutral', 'happy', 'laugh', 'sad', 'angry', 'surprised', 'thinking', 'proud'],
    },
    topStyle: {
      type: 'string',
      enum: ['tshirt', 'hoodie', 'blouse', 'blazer', 'chitenge_dress', 'jacket', 'tank', 'robe'],
    },
    topColor: { type: 'string' },
    topAccentColor: { type: 'string' },
    bottomStyle: {
      type: 'string',
      enum: ['jeans', 'shorts', 'skirt', 'trousers', 'none'],
    },
    bottomColor: { type: 'string' },
    shoeStyle: {
      type: 'string',
      enum: ['sneakers', 'boots', 'flats', 'sandals', 'barefoot'],
    },
    shoeColor: { type: 'string' },
    accessories: {
      type: 'array',
      items: {
        type: 'string',
        enum: ['backpack', 'glasses', 'earrings_hoop', 'hair_bow', 'cap', 'necklace', 'scarf', 'satchel'],
      },
    },
    proportions: {
      type: 'object',
      properties: {
        height: { type: 'number' },
        headScale: { type: 'number' },
        shoulderWidth: { type: 'number' },
        torsoLength: { type: 'number' },
        waistWidth: { type: 'number' },
        hipWidth: { type: 'number' },
        armLength: { type: 'number' },
        legLength: { type: 'number' },
      },
      required: ['height', 'headScale', 'shoulderWidth', 'torsoLength', 'waistWidth', 'hipWidth', 'armLength', 'legLength'],
    },
    suggestedComponents: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'name',
    'category',
    'skinTone',
    'hairColor',
    'hairStyle',
    'eyeColor',
    'topStyle',
    'topColor',
    'bottomStyle',
    'bottomColor',
    'shoeStyle',
    'shoeColor',
    'accessories',
    'proportions',
  ],
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));
  app.use('/api/cloud', cloudRouter);

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      service: 'royalty-2d-studio',
      version: process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || null,
      aiConfigured: hasKey,
      timestamp: new Date().toISOString(),
    });
  });

  // Always-fresh zipped software archive (excludes node_modules, dist, .git, exports, and secrets)
  const SOURCE_ZIP_PATH = path.resolve(__dirname, 'exports', 'royalty-2d-studio-source.zip');
  const SOURCE_MANIFEST_PATH = path.resolve(__dirname, 'exports', 'source-manifest.json');

  const getLatestSourceMtime = (dir: string): number => {
    let latest = 0;
    const skip = new Set(['node_modules', 'dist', '.git', 'exports', '.vite', '.cache']);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (skip.has(entry.name)) continue;
        latest = Math.max(latest, getLatestSourceMtime(path.join(dir, entry.name)));
      } else if (entry.isFile()) {
        if (entry.name === '.env' || (entry.name.startsWith('.env.') && entry.name !== '.env.example')) continue;
        if (entry.name.endsWith('.zip') || entry.name.endsWith('.log')) continue;
        latest = Math.max(latest, fs.statSync(path.join(dir, entry.name)).mtimeMs);
      }
    }
    return latest;
  };

  const ensureFreshSourceZip = async () => {
    const latestMtime = getLatestSourceMtime(__dirname);
    let needsBuild = !fs.existsSync(SOURCE_ZIP_PATH) || !fs.existsSync(SOURCE_MANIFEST_PATH);
    if (!needsBuild) {
      const zipMtime = fs.statSync(SOURCE_ZIP_PATH).mtimeMs;
      if (latestMtime > zipMtime) needsBuild = true;
    }
    if (needsBuild) {
      await buildSourceZip();
    }
  };

  app.get('/api/source-zip-info', async (_req, res) => {
    try {
      await ensureFreshSourceZip();
      const raw = fs.readFileSync(SOURCE_MANIFEST_PATH, 'utf-8');
      res.json({ ok: true, ...JSON.parse(raw) });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to prepare source archive.' });
    }
  });

  app.get('/api/download-source-zip', async (_req, res) => {
    try {
      await ensureFreshSourceZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="royalty-2d-studio-source.zip"');
      res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(SOURCE_ZIP_PATH).pipe(res);
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to generate software ZIP download.' });
    }
  });

  app.post('/api/ai/parse-character', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before trying again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const parsed = parsePromptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter a valid character description (2–1200 characters).',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI service key is not configured on the server. Use the local keyword parser or set GEMINI_API_KEY in Settings > Secrets.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a character technical director for Royalty 2D Studio. Convert natural-language character descriptions into structured, respectful, accurate 2D vector character parameters using realistic hex colors and normalized proportion multipliers (typically 0.75 to 1.25). Avoid stereotypes. Never invent unsupported enum values.',
        input: `Character description: ${parsed.data.prompt}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: characterSpecOutputSchema,
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The AI returned an empty specification.', code: 'EMPTY_RESPONSE' });
        return;
      }

      const spec = JSON.parse(raw);
      res.json({ ok: true, source: 'gemini-helium', spec });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error calling AI service';
      const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 502;
      res.status(status).json({
        error: status === 429
          ? 'AI quota exceeded. Please check your API billing tier in Settings > Secrets.'
          : 'Failed to interpret character description via Gemini API.',
        code: status === 429 ? 'QUOTA_EXCEEDED' : 'AI_ERROR',
      });
    }
  });

  app.post('/api/ai/analyze-reference', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before trying again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const parsed = analyzeImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reference image payload.', code: 'INVALID_INPUT' });
      return;
    }

    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(parsed.data.imageDataUrl);
    if (!match) {
      res.status(400).json({ error: 'Supported reference formats: PNG, JPEG, WebP data URLs.', code: 'INVALID_FORMAT' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI vision analysis requires GEMINI_API_KEY in Settings > Secrets. Local canvas contour vectorization remains available.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const [, mimeType, base64Data] = match;
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Analyze the character reference image carefully for a 2D animation vector rig. Return accurate hex colors, hairstyle, clothing, facial expression, accessories, normalized proportions (0.75–1.25), and suggested separate body/clothing components for rigging.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: parsed.data.note?.trim() || 'Analyze this character reference and extract editable 2D vector rig parameters.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: characterSpecOutputSchema,
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The AI returned an empty analysis.', code: 'EMPTY_RESPONSE' });
        return;
      }

      const spec = JSON.parse(raw);
      res.json({ ok: true, source: 'gemini-helium', spec });
    } catch {
      res.status(502).json({
        error: 'Unable to analyze reference image with Gemini API right now.',
        code: 'AI_ERROR',
      });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Royalty 2D Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Royalty 2D Studio server:', err);
  process.exit(1);
});
