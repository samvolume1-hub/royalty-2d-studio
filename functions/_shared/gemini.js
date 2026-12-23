import { GoogleGenAI } from "@google/genai";

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

export function gemini(env) {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured in Cloudflare Pages environment variables.");
  }
  return new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY,
    httpOptions: { headers: { "User-Agent": "royalty-2d-studio" } }
  });
}

export function errorResponse(error, fallback, defaultStatus = 500) {
  const message = error instanceof Error ? error.message : fallback;
  const status = /RESOURCE_EXHAUSTED|429/i.test(message)
    ? 429
    : /API_KEY|GEMINI_API_KEY|PERMISSION_DENIED/i.test(message)
      ? 401
      : defaultStatus;
  return json({ success: false, error: message || fallback }, status);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
