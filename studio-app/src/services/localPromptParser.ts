import {
  AccessoryId,
  BottomStyleId,
  CharacterSpec,
  ExpressionId,
  HairStyleId,
  ShoeStyleId,
  TopStyleId,
} from '../types/studio';

const COLOR_MAP: Record<string, string> = {
  red: '#C83E37',
  crimson: '#A12A2A',
  orange: '#D97B29',
  yellow: '#F2C94C',
  gold: '#D6B64C',
  green: '#2E7D4F',
  emerald: '#2A7B62',
  teal: '#26A69A',
  blue: '#2D6CDF',
  navy: '#223354',
  sky: '#569FD6',
  purple: '#7E4BA6',
  violet: '#7B5EA7',
  pink: '#D86A93',
  brown: '#6B442A',
  tan: '#C99B72',
  cream: '#F2E5CF',
  white: '#EDEDED',
  grey: '#6D737D',
  gray: '#6D737D',
  charcoal: '#2F3338',
  black: '#1F2124',
  terracotta: '#BC5A45',
  olive: '#68734A',
};

function findColorAfter(words: string[], index: number): string | null {
  for (let i = Math.max(0, index - 3); i <= Math.min(words.length - 1, index + 2); i++) {
    if (COLOR_MAP[words[i]]) return COLOR_MAP[words[i]];
  }
  return null;
}

/**
 * Deterministic offline keyword parser used ONLY when the user explicitly chooses
 * local parsing or when the server-side Gemini API key is not configured.
 */
export function parseCharacterPromptLocal(prompt: string): Partial<CharacterSpec> {
  const lower = prompt.toLowerCase();
  const words = lower.replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean);
  const patch: Partial<CharacterSpec> = {
    description: prompt.trim(),
  };

  // Age / category
  if (/(child|kid|young girl|young boy|toddler|8 year|7 year|6 year)/.test(lower)) {
    patch.category = 'child';
    patch.proportions = {
      height: 0.78,
      headScale: 1.28,
      shoulderWidth: 0.82,
      torsoLength: 0.84,
      waistWidth: 0.86,
      hipWidth: 0.84,
      armLength: 0.82,
      legLength: 0.82,
    };
  } else if (/(elder|elderly|old man|old woman|grandfather|grandmother|senior)/.test(lower)) {
    patch.category = 'elder';
    patch.proportions = {
      height: 0.96,
      headScale: 1.0,
      shoulderWidth: 0.94,
      torsoLength: 0.96,
      waistWidth: 1.06,
      hipWidth: 1.02,
      armLength: 0.98,
      legLength: 0.95,
    };
  } else if (/(teen|youth|student|young man|young woman)/.test(lower)) {
    patch.category = 'youth';
    patch.proportions = {
      height: 0.98,
      headScale: 1.02,
      shoulderWidth: 0.96,
      torsoLength: 1.0,
      waistWidth: 0.94,
      hipWidth: 0.98,
      armLength: 1.02,
      legLength: 1.04,
    };
  } else {
    patch.category = 'adult';
    patch.proportions = {
      height: 1.05,
      headScale: 0.96,
      shoulderWidth: 1.04,
      torsoLength: 1.04,
      waistWidth: 0.98,
      hipWidth: 1.02,
      armLength: 1.04,
      legLength: 1.06,
    };
  }

  if (patch.proportions) {
    if (/(tall|lanky)/.test(lower)) patch.proportions.height = Math.min(1.25, patch.proportions.height + 0.14);
    if (/(short|petite)/.test(lower)) patch.proportions.height = Math.max(0.75, patch.proportions.height - 0.14);
    if (/(broad|athletic|muscular|strong)/.test(lower)) patch.proportions.shoulderWidth = Math.min(1.28, patch.proportions.shoulderWidth + 0.16);
    if (/(curvy)/.test(lower)) patch.proportions.hipWidth = Math.min(1.28, patch.proportions.hipWidth + 0.16);
  }

  // Skin tone
  if (/(deep brown|dark brown|dark skin|ebony|rich dark)/.test(lower)) patch.skinTone = '#5D3A24';
  else if (/(warm brown|medium brown|brown skin|african|caramel)/.test(lower)) patch.skinTone = '#8D5B3E';
  else if (/(tan|olive skin|south asian|indian|golden skin)/.test(lower)) patch.skinTone = '#B9835D';
  else if (/(light|fair|pale|peach|european)/.test(lower)) patch.skinTone = '#EBC2A4';

  // Hair style
  const hairMap: Array<[RegExp, HairStyleId]> = [
    [/(puff|two puff)/, 'afro_puffs'],
    [/(dread|loc)/, 'locs'],
    [/(braid|cornrow)/, 'braids'],
    [/(fade|buzz|short cut)/, 'fade'],
    [/(afro|curly puff)/, 'afro'],
    [/(wavy|long hair|flowing)/, 'wavy_long'],
    [/(bun|updo)/, 'bun'],
    [/(bob|straight)/, 'straight_bob'],
    [/(curly)/, 'curly_short'],
    [/(bald)/, 'bald'],
  ];
  for (const [re, style] of hairMap) {
    if (re.test(lower)) {
      patch.hairStyle = style;
      break;
    }
  }
  const hairIdx = words.findIndex((w) => /(hair|afro|locs|dreadlocks|braids|fade|bun)/.test(w));
  if (hairIdx >= 0) {
    const c = findColorAfter(words, hairIdx);
    if (c) patch.hairColor = c;
  }
  if (/(grey hair|gray hair|white hair|silver hair)/.test(lower)) patch.hairColor = '#B5BAC2';

  // Facial hair
  if (/(goatee)/.test(lower)) patch.facialHair = 'goatee';
  else if (/(beard)/.test(lower)) patch.facialHair = 'beard';
  else if (/(mustache|moustache)/.test(lower)) patch.facialHair = 'mustache';
  else if (/(stubble)/.test(lower)) patch.facialHair = 'stubble';

  // Expression
  const exprMap: Array<[RegExp, ExpressionId]> = [
    [/(laugh|joyful)/, 'laugh'],
    [/(happy|smile|smiling|friendly|cheerful)/, 'happy'],
    [/(sad|crying|upset)/, 'sad'],
    [/(angry|fierce|mad|serious)/, 'angry'],
    [/(surprised|shocked)/, 'surprised'],
    [/(thinking|curious)/, 'thinking'],
    [/(proud|confident)/, 'proud'],
  ];
  for (const [re, e] of exprMap) {
    if (re.test(lower)) {
      patch.expression = e;
      break;
    }
  }

  // Tops
  const topMap: Array<[RegExp, TopStyleId]> = [
    [/(hoodie)/, 'hoodie'],
    [/(chitenge|ankara|traditional|dress|gown)/, 'chitenge_dress'],
    [/(blazer|suit)/, 'blazer'],
    [/(jacket|coat)/, 'jacket'],
    [/(blouse)/, 'blouse'],
    [/(robe|tunic)/, 'robe'],
    [/(tank|vest)/, 'tank'],
    [/(t-shirt|tee|shirt)/, 'tshirt'],
  ];
  for (const [re, style] of topMap) {
    if (re.test(lower)) {
      patch.topStyle = style;
      const idx = words.findIndex((w) => re.test(w));
      const c = findColorAfter(words, idx);
      if (c) patch.topColor = c;
      break;
    }
  }

  // Bottoms
  const bottomMap: Array<[RegExp, BottomStyleId]> = [
    [/(shorts)/, 'shorts'],
    [/(skirt)/, 'skirt'],
    [/(jean|denim)/, 'jeans'],
    [/(trouser|pant|slack)/, 'trousers'],
  ];
  for (const [re, style] of bottomMap) {
    if (re.test(lower)) {
      patch.bottomStyle = style;
      const idx = words.findIndex((w) => re.test(w));
      const c = findColorAfter(words, idx);
      if (c) patch.bottomColor = c;
      break;
    }
  }
  if (patch.topStyle === 'chitenge_dress' || patch.topStyle === 'robe') {
    patch.bottomStyle = 'none';
  }

  // Shoes
  const shoeMap: Array<[RegExp, ShoeStyleId]> = [
    [/(sneaker|trainer)/, 'sneakers'],
    [/(boot)/, 'boots'],
    [/(sandal|flip)/, 'sandals'],
    [/(flat|heel)/, 'flats'],
    [/(barefoot)/, 'barefoot'],
  ];
  for (const [re, style] of shoeMap) {
    if (re.test(lower)) {
      patch.shoeStyle = style;
      const idx = words.findIndex((w) => re.test(w));
      const c = findColorAfter(words, idx);
      if (c) patch.shoeColor = c;
      break;
    }
  }

  // Accessories hint (returned separately via matched IDs)
  const accessoryIds: AccessoryId[] = [];
  if (/(backpack|bag)/.test(lower)) accessoryIds.push('backpack');
  if (/(glass|spectacle|sunglass)/.test(lower)) accessoryIds.push('glasses');
  if (/(earring|hoop)/.test(lower)) accessoryIds.push('earrings_hoop');
  if (/(bow)/.test(lower)) accessoryIds.push('hair_bow');
  if (/(cap|hat)/.test(lower)) accessoryIds.push('cap');
  if (/(necklace|chain)/.test(lower)) accessoryIds.push('necklace');
  if (/(scarf)/.test(lower)) accessoryIds.push('scarf');
  if (/(satchel|purse)/.test(lower)) accessoryIds.push('satchel');

  if (accessoryIds.length > 0) {
    patch.attachments = accessoryIds.map((id, i) => ({
      id: `local_att_${i}_${id}`,
      accessoryId: id,
      label: id.replace('_', ' '),
      anchor:
        id === 'earrings_hoop' ? 'ear_l' :
        id === 'glasses' || id === 'hair_bow' || id === 'cap' ? 'head_center' :
        id === 'necklace' || id === 'scarf' ? 'neck' :
        id === 'satchel' ? 'shoulder_r' : 'chest',
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      scale: 1,
      fitMode: 'auto',
      locked: false,
      visible: true,
      inheritRotation: true,
      inheritScale: true,
      inheritDeformation: false,
      color: id === 'earrings_hoop' || id === 'necklace' ? '#D6B64C' : '#7E4BA6',
    }));
  }

  return patch;
}
