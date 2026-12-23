import { errorResponse, gemini, json, readJson } from "../../../_shared/gemini.js";

const SPEC_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    summary: { type: "string" },
    category: { type: "string", enum: ["mascot"] },
    archetype: { type: "string", enum: ["mascot"] },
    ageGroup: { type: "string", enum: ["child", "teen", "adult", "elder"] },
    artStyle: { type: "string", enum: ["cute", "classic", "wacky", "storybook"] },
    build: { type: "string", enum: ["slim", "average", "round", "tall", "short"] },
    skinTone: { type: "string" },
    hairStyle: { type: "string" },
    hairColor: { type: "string" },
    eyeColor: { type: "string" },
    primaryColor: { type: "string" },
    secondaryColor: { type: "string" },
    accentColor: { type: "string" },
    shoeColor: { type: "string" },
    footStyle: { type: "string" },
    outfitTop: { type: "string" },
    outfitBottom: { type: "string" },
    accessory: { type: "string" },
    facialHair: { type: "string" },
    freckles: { type: "boolean" },
    missingTooth: { type: "boolean" },
    expression: { type: "string" },
    headScale: { type: "number" },
    bodyWidth: { type: "number" },
    eyeScale: { type: "number" },
    negativeGuards: { type: "array", items: { type: "string" } },
    optimizedImagePrompt: { type: "string" }
  },
  required: ["name", "summary", "category", "archetype", "ageGroup", "artStyle", "build", "skinTone", "hairStyle", "hairColor", "eyeColor", "primaryColor", "secondaryColor", "accentColor", "shoeColor", "footStyle", "outfitTop", "outfitBottom", "accessory", "facialHair", "freckles", "missingTooth", "expression", "headScale", "bodyWidth", "eyeScale", "negativeGuards", "optimizedImagePrompt"]
};

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return json({ success: false, error: "Request body must be valid JSON." }, 400);

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const style = typeof body.style === "string" ? body.style : "classic";
  if (!prompt || prompt.length > 1500) {
    return json({ success: false, error: "Please provide a character description between 1 and 1500 characters." }, 400);
  }

  try {
    const result = await gemini(env).interactions.create({
      model: "gemini-helium",
      system_instruction: [
        "You are a senior 2D character designer for Royalty 2D Studio.",
        "Use the studio's mascot base Pip: a charming smooth pear-shaped cartoon mascot with a rounded dome head blending into a plump belly, thick curved eyebrows, dot eyes, one cute buck tooth, stubby mitten arms and short rounded legs.",
        "Always set category and archetype to mascot. Match requested body colour (default #f58624), hairstyle, clothing, footwear, accessories, build and expression. Use valid #rrggbb hex values for all colour fields.",
        "Do not invent extra limbs, horns, fangs or unrelated creature features. Respect the user's explicit brief.",
        `Requested art direction: ${style}.`
      ].join(" "),
      input: `Analyze this character brief and return a locked design specification plus a clear external image-generation prompt:\n\n"${prompt}"`,
      generation_config: { thinking_level: "low" },
      response_format: { type: "text", mime_type: "application/json", schema: SPEC_SCHEMA },
      store: false
    });

    const raw = result.output_text?.trim();
    if (!raw) return json({ success: false, error: "AI returned an empty response. Please try again." }, 502);
    return json({ success: true, source: "gemini-helium", spec: JSON.parse(raw) });
  } catch (error) {
    return errorResponse(error, "Failed to analyze character prompt.");
  }
}
