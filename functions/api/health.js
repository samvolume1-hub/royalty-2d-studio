import { json } from "../_shared/http.js";

export function onRequestGet({ env }) {
  const workerConfigured = Boolean(env.AI_WORKER_URL);
  return json({
    ok: true,
    externalWorkerConfigured: workerConfigured,
    imageGenerationWorkerConfigured: workerConfigured,
    generationStyles: ["2d", "3d", "auto"]
  });
}
