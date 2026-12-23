import { json, readJson } from "../../../_shared/gemini.js";

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return json({ success: false, error: "Request body must be valid JSON." }, 400);

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const style = ["2d", "3d", "auto"].includes(body.style) ? body.style : "2d";
  const n = Math.max(1, Math.min(4, Number(body.n) || 1));
  const steps = Math.max(1, Math.min(4, Number(body.steps) || 4));
  if (!prompt) return json({ success: false, error: "Prompt is required." }, 400);
  if (prompt.length > 2000) return json({ success: false, error: "Keep the prompt under 2000 characters." }, 400);

  const workerUrl = String(env.AI_WORKER_URL || "").replace(/\/$/, "");
  if (!workerUrl) {
    return json({
      success: false,
      error: "AI_WORKER_URL is not configured. Connect the existing Royalty 2D Studio Cloudflare AI Worker in Pages environment variables."
    }, 503);
  }

  try {
    const upstream = await fetch(`${workerUrl}/api/character/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt, style, n, steps })
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return json({ success: false, error: payload.error || `AI Worker returned HTTP ${upstream.status}.` }, upstream.status);
    }
    return json(payload);
  } catch (error) {
    return json({ success: false, error: error instanceof Error ? error.message : "Failed to reach the AI Worker." }, 502);
  }
}
