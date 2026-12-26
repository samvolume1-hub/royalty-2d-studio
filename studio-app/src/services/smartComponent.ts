import {
  AnchorId,
  AssetCategory,
  AssetRecord,
  ScenePropInstance,
  SmartConversionMeta,
} from '../types/studio';
import { inferBehaviorForAsset, LIBRARY_RULES } from './libraryBehaviors';
import { parseSvgToVectorShapes } from './vectorNodes';

/**
 * Analyzes an asset's name, tags, category, and SVG markup to classify it
 * into the right library category and convert it into an Intelligent Smart Component
 * with auto-fit, auto-scale, grounding, and auto-behavior rules.
 */
export function detectAssetCategory(name: string, currentCategory?: AssetCategory, tags: string[] = []): AssetCategory {
  const hay = `${name} ${tags.join(' ')}`.toLowerCase();
  if (/(hair|afro|braid|loc|wig|ponytail|bangs|fade|bun)/.test(hay)) return 'hair';
  if (/(shirt|dress|hoodie|jacket|coat|skirt|jeans|trouser|pants|shoe|boot|chitenge|robe|cloth|outfit|blazer|blouse)/.test(hay)) return 'clothing';
  if (/(face|eye|mouth|brow|nose|lip|viseme|expression)/.test(hay)) return 'faces';
  if (/(hand|fist|finger|palm|gesture)/.test(hay)) return 'hands';
  if (/(car|sedan|bus|truck|van|bike|train|boat|ship|plane|helicopter|ufo|vehicle|taxi)/.test(hay)) return 'vehicles';
  if (/(lion|cat|dog|bird|eagle|horse|cow|elephant|zebra|giraffe|animal|monkey|fish|butterfly|dragon)/.test(hay)) return 'animals';
  if (/(house|hut|building|church|school|hospital|office|tower|city|bridge|barn|castle|palace|shop)/.test(hay)) return 'buildings';
  if (/(tree|grass|bush|plant|flower|water|river|lake|ocean|waterfall|palm|acacia|cloud|sun|moon|mountain|rock|planet|star|savanna|forest)/.test(hay)) return 'environments';
  if (/(fire|explosion|rain|snow|spark|smoke|magic|lightning|wind|storm|vfx|blast)/.test(hay)) return 'vfx';
  if (/(character|girl|boy|man|woman|person|hero|villain|king|queen|rig)/.test(hay)) return 'characters';
  return currentCategory || 'props';
}

function detectSmartAnchor(category: AssetCategory, name: string): AnchorId | 'ground' {
  const n = name.toLowerCase();
  if (category === 'hair' || /(hat|cap|crown|bow|glasses)/.test(n)) return 'head_center';
  if (/(earring)/.test(n)) return 'ear_l';
  if (/(necklace|scarf)/.test(n)) return 'neck';
  if (/(backpack|satchel|cape|bag)/.test(n)) return 'chest';
  if (category === 'hands' || /(watch|bracelet|glove)/.test(n)) return 'wrist_r';
  if (category === 'clothing') return 'chest';
  return 'ground';
}

export function convertAssetToSmartComponent(asset: AssetRecord, defaultLayerId = 'lyr_vec'): {
  smartAsset: AssetRecord;
  meta: SmartConversionMeta;
} {
  const detectedCategory = detectAssetCategory(asset.name, asset.category, asset.tags);
  const rule = LIBRARY_RULES[detectedCategory] || LIBRARY_RULES.props;
  const behavior = inferBehaviorForAsset({
    name: asset.name,
    category: detectedCategory,
    subcategory: asset.subcategory,
    tags: asset.tags,
    vfxType: asset.vfxType,
  });

  let nodeCount = 0;
  if (asset.svgContent) {
    try {
      const shapes = parseSvgToVectorShapes(asset.svgContent, defaultLayerId);
      nodeCount = shapes.reduce((acc, s) => acc + (s.points?.length || 0), 0);
    } catch {
      nodeCount = 0;
    }
  }

  // Auto-scale normalized to studio stage proportions (target ~160–240px)
  const maxDim = Math.max(asset.dimensions.width || 180, asset.dimensions.height || 180);
  const autoScaleFactor = Number(
    Math.max(0.45, Math.min(2.0, (190 / Math.max(60, maxDim)) * rule.recommendedScale)).toFixed(2)
  );
  const autoFitAnchor = detectSmartAnchor(detectedCategory, asset.name);

  const summary = `Smart ${detectedCategory.toUpperCase()} · ${
    behavior.type === 'none' ? 'Grounded Static' : behavior.type.replace('_', ' ')
  } · Scale ${autoScaleFactor}x · ${autoFitAnchor === 'ground' ? 'Auto-Grounded' : `Anchor: ${autoFitAnchor}`}`;

  const meta: SmartConversionMeta = {
    converted: true,
    convertedAt: new Date().toISOString(),
    detectedCategory,
    detectedBehavior: behavior.type,
    autoFitAnchor,
    autoScaleFactor,
    nodeCount,
    summary,
  };

  const smartAsset: AssetRecord = {
    ...asset,
    category: detectedCategory,
    kind: asset.kind === 'imported_svg' || asset.kind === 'vector_master' ? 'smart_component' : asset.kind,
    fileFormat: asset.fileFormat.includes('Smart') ? asset.fileFormat : `Smart ${asset.fileFormat}`,
    autoConvertEnabled: asset.autoConvertEnabled ?? true,
    behavior: { ...behavior, autoScale: autoScaleFactor },
    smartMeta: meta,
    tags: Array.from(new Set([...(asset.tags || []), 'smart-component', detectedCategory])),
    notes: `${summary}${nodeCount ? ` · ${nodeCount} editable vector nodes` : ''}`,
  };

  return { smartAsset, meta };
}

/**
 * Places an AssetRecord onto the scene stage, applying its library rules, auto-behavior,
 * smart scaling, and grounding so it NEVER floats accidentally (unless explicitly unglued).
 */
export function getGroundedPropCenterY(
  groundY: number,
  width: number,
  height: number,
  scaleX = 1,
  scaleY = 1,
  rotation = 0
): number {
  const halfWidth = (Math.abs(width * scaleX)) / 2;
  const halfHeight = (Math.abs(height * scaleY)) / 2;
  const radians = (rotation * Math.PI) / 180;
  const verticalExtent = Math.abs(Math.sin(radians)) * halfWidth + Math.abs(Math.cos(radians)) * halfHeight;
  return Math.round((groundY - verticalExtent) * 1000) / 1000;
}

export function buildGroundedSceneProp(
  asset: AssetRecord,
  groundY: number,
  autoGround: boolean,
  offsetX = 0
): ScenePropInstance {
  const category = asset.category || detectAssetCategory(asset.name, undefined, asset.tags);
  const rule = LIBRARY_RULES[category] || LIBRARY_RULES.props;
  const behavior = asset.behavior
    ? { ...asset.behavior }
    : inferBehaviorForAsset({
        name: asset.name,
        category,
        subcategory: asset.subcategory,
        tags: asset.tags,
        vfxType: asset.vfxType,
      });

  const scale = behavior.autoScale || asset.smartMeta?.autoScaleFactor || rule.recommendedScale || 1;
  const isFloatingAllowed = behavior.type === 'wind_sway' && /(cloud|planet|star|space|ufo)/.test(asset.name.toLowerCase());
  const grounded = autoGround && rule.groundByDefault && !isFloatingAllowed;

  // Approximate prop height so its bottom sits cleanly on groundY (no floating!)
  const width = asset.dimensions?.width || 200;
  const height = asset.dimensions?.height || 180;
  const y = isFloatingAllowed ? -160 : getGroundedPropCenterY(groundY, width, height, scale, scale, 0);

  return {
    id: `sp_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    assetId: asset.id,
    name: asset.name,
    category,
    x: offsetX,
    y,
    width,
    height,
    scale,
    rotation: 0,
    opacity: 1,
    layer: rule.defaultLayer,
    svgContent: asset.svgContent,
    imageDataUrl: asset.thumbnailUrl,
    grounded,
    unglued: !grounded,
    isSmartComponent: Boolean(asset.smartMeta?.converted || asset.kind === 'smart_component'),
    behavior: {
      ...behavior,
      grounded,
      unglued: !grounded,
    },
    smartMeta: asset.smartMeta,
  };
}
