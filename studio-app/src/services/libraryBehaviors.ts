import {
  AssetBehaviorParams,
  AssetCategory,
  AssetRecord,
  AutoBehaviorType,
  CharacterAutoBehavior,
} from '../types/studio';

export interface LibraryRulePreset {
  category: AssetCategory;
  label: string;
  description: string;
  defaultBehavior: AssetBehaviorParams;
  recommendedScale: number;
  groundByDefault: boolean;
  defaultLayer: 'bg' | 'mid' | 'fg';
}

export const DEFAULT_CHARACTER_AUTO_BEHAVIOR: CharacterAutoBehavior = {
  breathingEnabled: true,
  breathSpeed: 0.35,
  breathDepth: 2.8,
  autoBlinkEnabled: true,
  blinkIntervalSec: 3.4,
  blinkDurationFrames: 4,
  doubleBlinkChance: 0.2,
  expressionIntensity: 1.0,
  hairAdaptAllViews: true,
  hairSwayAmplitude: 2.5,
  clothSwayAmplitude: 2.2,
  grounded: true,
  unglued: false,
};

export const DEFAULT_BEHAVIOR_NONE: AssetBehaviorParams = {
  type: 'none',
  enabled: false,
  speed: 1,
  amplitude: 4,
  intensity: 50,
  windResponse: 0.4,
  grounded: true,
  unglued: false,
  groundOffsetY: 0,
  autoScale: 1,
  followStrength: 0.15,
};

/**
 * Default auto-applied rules and parameters for every single asset library category.
 * Every asset loaded from a library automatically inherits and applies these rules.
 */
export const LIBRARY_RULES: Record<AssetCategory, LibraryRulePreset> = {
  characters: {
    category: 'characters',
    label: 'Characters (5-View + Breathe + Blink)',
    description: 'Auto breathing, natural eye blink, hair adaptation across Front/3-4/Side/Back/Top views, grounded to floor.',
    recommendedScale: 1.0,
    groundByDefault: true,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'breathe',
      enabled: true,
      speed: 0.35,
      amplitude: 2.8,
      intensity: 60,
      windResponse: 0.2,
      breathSpeed: 0.35,
      blinkIntervalSec: 3.4,
      blinkDurationFrames: 4,
      doubleBlinkChance: 0.2,
      grounded: true,
      unglued: false,
      groundOffsetY: 0,
      autoScale: 1,
    },
  },
  hair: {
    category: 'hair',
    label: 'Hair (5-View Head Adapt + Sway)',
    description: 'Automatically fits & adapts to head shape across Front, 3/4, Side, Back, and Top views with subtle wind sway.',
    recommendedScale: 1.0,
    groundByDefault: false,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'hair_adapt',
      enabled: true,
      speed: 0.85,
      amplitude: 2.5,
      intensity: 50,
      windResponse: 0.65,
      grounded: false,
      unglued: true,
      autoScale: 1,
    },
  },
  clothing: {
    category: 'clothing',
    label: 'Clothing (Smart Fit + Cloth Sway)',
    description: 'Conforms to torso/hip/shoulder landmarks with soft cloth secondary sway and wind response.',
    recommendedScale: 1.0,
    groundByDefault: false,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'cloth_sway',
      enabled: true,
      speed: 0.7,
      amplitude: 2.2,
      intensity: 45,
      windResponse: 0.55,
      grounded: false,
      unglued: true,
      autoScale: 1,
    },
  },
  faces: {
    category: 'faces',
    label: 'Faces (Auto Blink + Expressions)',
    description: 'Built-in natural auto eye blink interval, double-blink chance, and expression intensity scaling.',
    recommendedScale: 1.0,
    groundByDefault: false,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'eye_blink',
      enabled: true,
      speed: 1.0,
      amplitude: 1.0,
      intensity: 80,
      windResponse: 0,
      blinkIntervalSec: 3.2,
      blinkDurationFrames: 4,
      doubleBlinkChance: 0.22,
      grounded: false,
      unglued: true,
      autoScale: 1,
    },
  },
  hands: {
    category: 'hands',
    label: 'Hands (Wrist Anchor Lock)',
    description: 'Locks cleanly to wrist anchors and inherits arm rotation smoothly.',
    recommendedScale: 1.0,
    groundByDefault: false,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'follow_goal',
      enabled: true,
      speed: 1,
      amplitude: 1,
      intensity: 60,
      windResponse: 0,
      followStrength: 0.9,
      grounded: false,
      unglued: true,
      autoScale: 1,
    },
  },
  props: {
    category: 'props',
    label: 'Props & Lights (Ground + Light FX)',
    description: 'Grounds to floor line; lights automatically expose ON/OFF state, flicker mode, glow level, and intensity.',
    recommendedScale: 0.9,
    groundByDefault: true,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'light_fx',
      enabled: true,
      speed: 1,
      amplitude: 0,
      intensity: 70,
      windResponse: 0,
      lightOn: true,
      flickerMode: 'gentle',
      flickerSpeed: 2.2,
      glowLevel: 55,
      glowColor: '#F5D66B',
      grounded: true,
      unglued: false,
      groundOffsetY: 0,
      autoScale: 0.9,
    },
  },
  environments: {
    category: 'environments',
    label: 'Nature / Grass / Water (Wave & Flow)',
    description: 'Grass and trees wave smoothly in wind; water assets flow continuously with adjustable flow speed.',
    recommendedScale: 1.1,
    groundByDefault: true,
    defaultLayer: 'bg',
    defaultBehavior: {
      type: 'grass_wave',
      enabled: true,
      speed: 0.9,
      amplitude: 3.6,
      intensity: 60,
      windResponse: 0.85,
      flowDirection: 'right',
      grounded: true,
      unglued: false,
      groundOffsetY: 0,
      autoScale: 1.1,
    },
  },
  buildings: {
    category: 'buildings',
    label: 'Buildings (Firm Ground Anchor)',
    description: 'Locked solidly to viewport ground baseline so architecture never floats unless explicitly unglued.',
    recommendedScale: 1.0,
    groundByDefault: true,
    defaultLayer: 'bg',
    defaultBehavior: {
      type: 'none',
      enabled: false,
      speed: 0,
      amplitude: 0,
      intensity: 0,
      windResponse: 0,
      grounded: true,
      unglued: false,
      groundOffsetY: 0,
      autoScale: 1.0,
    },
  },
  vehicles: {
    category: 'vehicles',
    label: 'Vehicles (Motion + Wheels + Lights)',
    description: 'Built-in smooth car motion, wheel rotation, engine bounce, and headlights toggle.',
    recommendedScale: 0.95,
    groundByDefault: true,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'car_motion',
      enabled: true,
      speed: 1.1,
      amplitude: 2.4,
      intensity: 65,
      windResponse: 0.1,
      wheelSpin: true,
      driveSpeed: 0,
      headlightsOn: true,
      grounded: true,
      unglued: false,
      groundOffsetY: 0,
      autoScale: 0.95,
    },
  },
  animals: {
    category: 'animals',
    label: 'Animals (Idle Bob + Tail Wag + Patrol)',
    description: 'Applies living idle breathing bob, subtle head sway, and optional goal-following.',
    recommendedScale: 0.9,
    groundByDefault: true,
    defaultLayer: 'mid',
    defaultBehavior: {
      type: 'animal_idle',
      enabled: true,
      speed: 0.8,
      amplitude: 3.0,
      intensity: 60,
      windResponse: 0.15,
      bobAmplitude: 2.5,
      tailWagSpeed: 1.8,
      followStrength: 0.12,
      grounded: true,
      unglued: false,
      groundOffsetY: 0,
      autoScale: 0.9,
    },
  },
  vfx: {
    category: 'vfx',
    label: 'VFX (Fire, Explosion, Rain, Wind)',
    description: 'Dynamic particle intensity, wind direction/speed, flicker glow, and blast turbulence.',
    recommendedScale: 1.0,
    groundByDefault: false,
    defaultLayer: 'fg',
    defaultBehavior: {
      type: 'fire_fx',
      enabled: true,
      speed: 1.2,
      amplitude: 5,
      intensity: 75,
      windResponse: 0.9,
      glowLevel: 70,
      glowColor: '#E07A3F',
      grounded: false,
      unglued: true,
      autoScale: 1,
    },
  },
  references: {
    category: 'references',
    label: 'Reference Boards',
    description: 'Reference image guides stay static and non-destructive until converted to vector smart components.',
    recommendedScale: 1.0,
    groundByDefault: false,
    defaultLayer: 'bg',
    defaultBehavior: {
      type: 'none',
      enabled: false,
      speed: 1,
      amplitude: 0,
      intensity: 0,
      windResponse: 0,
      grounded: false,
      unglued: true,
      autoScale: 1,
    },
  },
};

/**
 * Infers the most fitting library auto-behavior for a specific asset by checking its name,
 * tags, subcategory, and category (e.g. street lamp -> light_fx, river/water -> water_flow,
 * cloud -> wind_sway, grass/tree -> grass_wave, car -> car_motion, lion -> animal_idle).
 */
export function inferBehaviorForAsset(asset: Pick<AssetRecord, 'name' | 'category' | 'subcategory' | 'tags' | 'vfxType'>): AssetBehaviorParams {
  const hay = `${asset.name} ${asset.subcategory} ${(asset.tags || []).join(' ')}`.toLowerCase();
  const baseRule = LIBRARY_RULES[asset.category] || LIBRARY_RULES.props;
  const clone = { ...baseRule.defaultBehavior };

  if (/(water|river|lake|ocean|stream|waterfall|wave|sea|pond)/.test(hay)) {
    return {
      ...clone,
      type: 'water_flow',
      enabled: true,
      speed: 1.2,
      amplitude: 4.5,
      intensity: 75,
      flowDirection: 'right',
      grounded: true,
      unglued: false,
    };
  }
  if (/(grass|fern|bush|reed|flower|plant|tree|palm|acacia|foliage|leaf|leaves)/.test(hay)) {
    return {
      ...clone,
      type: 'grass_wave',
      enabled: true,
      speed: 0.85,
      amplitude: 3.6,
      windResponse: 0.85,
      grounded: true,
      unglued: false,
    };
  }
  if (/(cloud|smoke|steam|fog|mist|wind|banner|flag|curtain)/.test(hay)) {
    return {
      ...clone,
      type: 'wind_sway',
      enabled: true,
      speed: 0.55,
      amplitude: 8,
      windResponse: 1.0,
      grounded: false,
      unglued: true,
    };
  }
  if (/(lamp|light|bulb|lantern|candle|torch|glow|neon|spotlight|beacon|street)/.test(hay)) {
    return {
      ...clone,
      type: 'light_fx',
      enabled: true,
      lightOn: true,
      flickerMode: 'gentle',
      flickerSpeed: 2.4,
      glowLevel: 65,
      glowColor: '#F5D66B',
      intensity: 80,
      grounded: true,
      unglued: false,
    };
  }
  if (/(car|sedan|bus|truck|van|bike|bicycle|taxi|train|vehicle|plane|ship|boat)/.test(hay)) {
    return {
      ...clone,
      type: 'car_motion',
      enabled: true,
      speed: 1.15,
      amplitude: 2.6,
      wheelSpin: true,
      driveSpeed: 0,
      headlightsOn: true,
      grounded: true,
      unglued: false,
    };
  }
  if (/(lion|dog|cat|bird|eagle|horse|cow|elephant|zebra|giraffe|animal|pet|monkey|wildlife)/.test(hay)) {
    return {
      ...clone,
      type: 'animal_idle',
      enabled: true,
      speed: 0.9,
      amplitude: 3.2,
      bobAmplitude: 2.8,
      tailWagSpeed: 2.0,
      grounded: true,
      unglued: false,
    };
  }
  if (asset.vfxType === 'explosion' || /(explosion|blast|boom|burst)/.test(hay)) {
    return { ...clone, type: 'explosion_fx', enabled: true, speed: 1.8, intensity: 95, glowLevel: 85, glowColor: '#FF8C42' };
  }
  if (asset.vfxType === 'fire' || /(fire|flame|ember|campfire|lava)/.test(hay)) {
    return { ...clone, type: 'fire_fx', enabled: true, speed: 1.5, intensity: 85, glowLevel: 78, glowColor: '#E07A3F' };
  }
  if (asset.vfxType === 'rain' || /(rain|storm|drizzle)/.test(hay)) {
    return { ...clone, type: 'rain_fx', enabled: true, speed: 1.4, intensity: 80, windResponse: 0.75 };
  }
  if (/(planet|star|space|moon|galaxy|ufo)/.test(hay)) {
    return { ...clone, type: 'wind_sway', enabled: true, speed: 0.25, amplitude: 5, grounded: false, unglued: true };
  }
  if (asset.category === 'props' && !/(lamp|light)/.test(hay)) {
    return { ...clone, type: 'none', enabled: false, grounded: true, unglued: false };
  }
  return clone;
}

/**
 * Evaluates live visual transforms & light FX for a prop or shape at time `timeSec`.
 */
export function evaluateBehaviorTransform(
  behavior: AssetBehaviorParams | undefined,
  timeSec: number,
  windForce = 15,
  seed = 0
): {
  dx: number;
  dy: number;
  dRot: number;
  dScaleX: number;
  dScaleY: number;
  glowOpacity: number;
  glowRadius: number;
  isLit: boolean;
  filterCss: string;
} {
  if (!behavior || !behavior.enabled || behavior.type === 'none') {
    return {
      dx: 0,
      dy: 0,
      dRot: 0,
      dScaleX: 1,
      dScaleY: 1,
      glowOpacity: 0,
      glowRadius: 0,
      isLit: true,
      filterCss: '',
    };
  }

  const windMul = 0.6 + (Math.abs(windForce) / 50) * behavior.windResponse;
  const t = timeSec * Math.max(0.05, behavior.speed) + seed * 1.37;
  const amp = behavior.amplitude;
  let dx = 0;
  let dy = 0;
  let dRot = 0;
  let dScaleX = 1;
  let dScaleY = 1;
  let glowOpacity = 0;
  let glowRadius = 0;
  let isLit = true;
  let filterCss = '';

  switch (behavior.type) {
    case 'grass_wave': {
      const sway = Math.sin(t * 2.1) * amp * windMul + Math.sin(t * 4.3) * (amp * 0.2) * windMul;
      dRot = sway;
      dx = Math.sin(t * 2.1) * (amp * 0.45) * windMul;
      break;
    }
    case 'water_flow': {
      const dir = behavior.flowDirection === 'left' ? -1 : 1;
      dx = Math.sin(t * 2.6) * amp * 1.2 * dir;
      dy = Math.cos(t * 3.4) * (amp * 0.35);
      dScaleX = 1 + Math.sin(t * 2.0) * 0.035;
      dScaleY = 1 + Math.cos(t * 3.1) * 0.025;
      break;
    }
    case 'cloth_sway':
    case 'hair_adapt': {
      dRot = Math.sin(t * 2.4) * amp * windMul;
      dx = Math.sin(t * 2.4) * (amp * 0.4) * windMul;
      break;
    }
    case 'wind_sway': {
      const dir = windForce < 0 ? -1 : 1;
      dx = Math.sin(t * 0.85) * amp * 2.4 * dir * windMul;
      dy = Math.cos(t * 1.1) * (amp * 0.45);
      break;
    }
    case 'car_motion': {
      const drive = (behavior.driveSpeed || 0);
      if (Math.abs(drive) > 0.1) {
        dx = ((timeSec * drive) % 640) - 320;
      }
      dy = Math.sin(t * 14) * (amp * 0.45);
      dRot = Math.sin(t * 7) * 0.6;
      if (behavior.headlightsOn !== false) {
        glowOpacity = 0.65;
        glowRadius = 18;
      }
      break;
    }
    case 'animal_idle': {
      const bob = behavior.bobAmplitude ?? amp;
      dy = -Math.abs(Math.sin(t * 2.2)) * bob;
      dScaleY = 1 + Math.sin(t * 2.2) * 0.03;
      dScaleX = 1 - Math.sin(t * 2.2) * 0.015;
      dRot = Math.sin(t * 1.1) * 1.5;
      break;
    }
    case 'breathe': {
      dy = -Math.sin(t * 2.0) * (amp * 0.5);
      dScaleY = 1 + Math.sin(t * 2.0) * 0.015;
      dScaleX = 1 - Math.sin(t * 2.0) * 0.008;
      break;
    }
    case 'light_fx': {
      isLit = behavior.lightOn !== false;
      if (isLit) {
        const fs = behavior.flickerSpeed ?? 2.4;
        let flicker = 1;
        if (behavior.flickerMode === 'gentle') {
          flicker = 0.86 + Math.sin(timeSec * fs * 3.1 + seed) * 0.14;
        } else if (behavior.flickerMode === 'pulse') {
          flicker = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * fs * 2.0));
        } else if (behavior.flickerMode === 'broken') {
          const wave = Math.sin(timeSec * fs * 13.7 + seed) * Math.cos(timeSec * fs * 7.3);
          flicker = wave > 0.35 ? 0.18 : wave > -0.2 ? 0.72 : 1.0;
        }
        const level = (behavior.glowLevel ?? 55) / 100;
        const inten = (behavior.intensity ?? 70) / 100;
        glowOpacity = Math.min(1, level * inten * flicker);
        glowRadius = 10 + level * 40 * flicker;
        const col = behavior.glowColor || '#F5D66B';
        if (glowOpacity > 0.05) {
          filterCss = `drop-shadow(0 0 ${Math.round(glowRadius * 0.5)}px ${col}) brightness(${(0.95 + glowOpacity * 0.45).toFixed(2)})`;
        }
      } else {
        filterCss = 'brightness(0.45)';
      }
      break;
    }
    case 'fire_fx': {
      const f = 0.8 + Math.sin(t * 16 + seed) * 0.18;
      dScaleY = 0.94 + Math.sin(t * 13) * 0.09;
      dScaleX = 0.96 + Math.cos(t * 11) * 0.06;
      glowOpacity = ((behavior.glowLevel ?? 70) / 100) * f;
      glowRadius = 26 * f;
      filterCss = `drop-shadow(0 0 ${Math.round(glowRadius * 0.55)}px ${behavior.glowColor || '#E07A3F'})`;
      break;
    }
    case 'explosion_fx': {
      const pulse = (Math.sin(t * 6) + 1) * 0.5;
      dScaleX = 1 + pulse * 0.18;
      dScaleY = 1 + pulse * 0.18;
      glowOpacity = 0.4 + pulse * 0.6;
      glowRadius = 22 + pulse * 30;
      filterCss = `drop-shadow(0 0 ${Math.round(glowRadius * 0.6)}px ${behavior.glowColor || '#FF8C42'}) brightness(${(1 + pulse * 0.4).toFixed(2)})`;
      break;
    }
    default:
      break;
  }

  return { dx, dy, dRot, dScaleX, dScaleY, glowOpacity, glowRadius, isLit, filterCss };
}
