import { errorResponse, gemini, json, readJson } from "../../../_shared/gemini.js";

const JOINTS = ["root", "head", "neck", "chest", "pelvis", "lShoulder", "lElbow", "lWrist", "rShoulder", "rElbow", "rWrist", "lHip", "lKnee", "lAnkle", "rHip", "rKnee", "rAnkle"];
const JOINT_SCHEMA = {
  type: "object",
  properties: {
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    notes: { type: "string" },
    joints: {
      type: "object",
      properties: Object.fromEntries(JOINTS.map((name) => [name, { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }])),
      required: JOINTS
    }
  },
  required: ["confidence", "notes", "joints"]
};

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return json({ success: false, error: "Request body must be valid JSON." }, 400);

  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.replace(/^data:image\/(png|jpeg|webp);base64,/i, "") : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/png";
  if (!imageBase64 || !/^image\/(png|jpeg|webp)$/i.test(mimeType)) {
    return json({ success: false, error: "Please provide a valid PNG, JPEG, or WebP image." }, 400);
  }
  if (imageBase64.length > 12_000_000) {
    return json({ success: false, error: "Image is too large for auto-rigging. Resize it under 8 MB and try again." }, 413);
  }

  try {
    const result = await gemini(env).interactions.create({
      model: "gemini-helium",
      system_instruction: "You are a 2D rigging technical director. Locate skeletal joints in normalized image coordinates from 0 to 1000, where [0,0] is top-left and [1000,1000] is bottom-right. Keep all l-prefixed joints on the LEFT side of the image and all r-prefixed joints on the RIGHT side so bone connections do not cross. If uncertain, estimate conservatively and lower confidence.",
      input: [
        { type: "image", mime_type: mimeType, data: imageBase64 },
        { type: "text", text: "Return normalized [x,y] coordinates for root, head, neck, chest, pelvis, both shoulders, elbows, wrists, hips, knees and ankles." }
      ],
      generation_config: { thinking_level: "low" },
      response_format: { type: "text", mime_type: "application/json", schema: JOINT_SCHEMA },
      store: false
    });

    const raw = result.output_text?.trim();
    if (!raw) return json({ success: false, error: "AI did not return joint coordinates. Use Silhouette Auto-Rig instead." }, 502);
    return json({ success: true, ...JSON.parse(raw) });
  } catch (error) {
    return errorResponse(error, "Auto-rig detection failed.");
  }
}
