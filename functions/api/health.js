import { json } from "../_shared/http.js";

export function onRequestGet({ env }) {
  return json({
    ok: true,
    imageGenerationWorkerConfigured: Boolean(env.AI_WORKER_URL),
    generationStyles: ["2d", "3d", "auto"]
  });
}
