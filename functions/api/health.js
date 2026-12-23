import { json } from "../../_shared/gemini.js";

export function onRequestGet({ env }) {
  return json({
    ok: true,
    geminiConfigured: Boolean(env.GEMINI_API_KEY),
    externalWorkerConfigured: Boolean(env.AI_WORKER_URL),
    generationStyles: ["2d", "3d", "auto"]
  });
}
