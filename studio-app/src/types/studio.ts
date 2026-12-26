export type WorkspaceMode =
  | 'draw'
  | 'character'
  | 'rig'
  | 'animate'
  | 'scene'
  | 'audio'
  | 'assets'
  | 'export';

export type TurnaroundView = 'front' | 'three_quarter' | 'side' | 'back' | 'top';

export type ToolId =
  | 'select'
  | 'select_points'
  | 'move'
  | 'rotate'
  | 'pen'
  | 'pencil'
  | 'brush'
  | 'eraser'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'text'
  | 'fill'
  | 'eyedropper'
  | 'bone'
  | 'test_rig'
  | 'weight_paint'
  | 'anchor'
  | 'pan'
  | 'zoom';

export type HairStyleId =
  | 'afro_puffs'
  | 'afro'
  | 'locs'
  | 'braids'
  | 'fade'
  | 'wavy_long'
  | 'bun'
  | 'straight_bob'
  | 'curly_short'
  | 'bald';

export type TopStyleId =
  | 'tshirt'
  | 'hoodie'
  | 'blouse'
  | 'blazer'
  | 'chitenge_dress'
  | 'jacket'
  | 'tank'
  | 'robe';

export type BottomStyleId = 'jeans' | 'shorts' | 'skirt' | 'trousers' | 'none';

export type ShoeStyleId = 'sneakers' | 'boots' | 'flats' | 'sandals' | 'barefoot';

export type ExpressionId =
  | 'neutral'
  | 'happy'
  | 'laugh'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'thinking'
  | 'proud';

export type VisemeId = 'Rest' | 'AI' | 'E' | 'O' | 'U' | 'FV' | 'L' | 'MBP' | 'WQ';

export type AccessoryId =
  | 'backpack'
  | 'glasses'
  | 'earrings_hoop'
  | 'hair_bow'
  | 'cap'
  | 'necklace'
  | 'scarf'
  | 'satchel';

export type AnchorId =
  | 'head_center'
  | 'ear_l'
  | 'ear_r'
  | 'neck'
  | 'shoulder_l'
  | 'shoulder_r'
  | 'chest'
  | 'waist'
  | 'hip'
  | 'wrist_l'
  | 'wrist_r'
  | 'ankle_l'
  | 'ankle_r';

export type FitMode = 'auto' | 'proportions' | 'preserve' | 'bbox' | 'manual';

export interface SmartAttachment {
  id: string;
  accessoryId: AccessoryId;
  label: string;
  anchor: AnchorId;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scale: number;
  fitMode: FitMode;
  locked: boolean;
  visible: boolean;
  inheritRotation: boolean;
  inheritScale: boolean;
  inheritDeformation: boolean;
  color: string;
}

export interface CharacterProportions {
  height: number;        // 0.7 - 1.3
  headScale: number;     // 0.75 - 1.45
  shoulderWidth: number; // 0.75 - 1.35
  torsoLength: number;   // 0.75 - 1.3
  waistWidth: number;    // 0.7 - 1.35
  hipWidth: number;      // 0.75 - 1.35
  armLength: number;     // 0.75 - 1.3
  legLength: number;     // 0.75 - 1.35
}

export interface CharacterMorphs {
  smile: number;       // -1 to 1
  browRaise: number;   // -1 to 1
  browFurrow: number;  // 0 to 1
  blink: number;       // 0 to 1
  eyeLookX: number;    // -1 to 1
  eyeLookY: number;    // -1 to 1
  jawOpen: number;     // 0 to 1
  cheekPuff: number;   // 0 to 1
}

export interface CharacterRigPose {
  rootX: number;
  rootY: number;
  pelvisRot: number;
  torsoRot: number;
  neckRot: number;
  headRot: number;
  shoulderLRot: number;
  elbowLRot: number;
  wristLRot: number;
  shoulderRRot: number;
  elbowRRot: number;
  wristRRot: number;
  hipLRot: number;
  kneeLRot: number;
  ankleLRot: number;
  hipRRot: number;
  kneeRRot: number;
  ankleRRot: number;
}

export interface BoneDef {
  id: string;
  name: string;
  parentId: string | null;
  poseKey: keyof CharacterRigPose;
  length: number;
  minDeg: number;
  maxDeg: number;
  color: string;
  ikChain?: 'arm_l' | 'arm_r' | 'leg_l' | 'leg_r';
  locked?: boolean;
  visible?: boolean;
}

export interface CharacterSpec {
  id: string;
  masterId: string;
  name: string;
  category: 'adult' | 'youth' | 'child' | 'elder' | 'stylized';
  description: string;
  skinTone: string;
  freckles: boolean;
  hairColor: string;
  hairStyle: HairStyleId;
  eyeColor: string;
  eyeStyle: 'almond' | 'round' | 'expressive' | 'sharp';
  facialHair: 'none' | 'stubble' | 'beard' | 'mustache' | 'goatee';
  expression: ExpressionId;
  viseme: VisemeId;
  topStyle: TopStyleId;
  topColor: string;
  topAccentColor: string;
  bottomStyle: BottomStyleId;
  bottomColor: string;
  shoeStyle: ShoeStyleId;
  shoeColor: string;
  lineColor: string;
  lineWidth: number;
  proportions: CharacterProportions;
  attachments: SmartAttachment[];
  morphs: CharacterMorphs;
  pose: CharacterRigPose;
  ikEnabled: {
    arm_l: boolean;
    arm_r: boolean;
    leg_l: boolean;
    leg_r: boolean;
  };
  boneWeights: Record<string, number>; // componentId -> 0..1 skin weight influence
  protectFace: boolean;
  customBones: BoneDef[];
  customBonePose?: Record<string, number>;
  autoBehavior?: CharacterAutoBehavior;
  smartBoneDrivers?: SmartBoneDriver[];
}

export type AutoBehaviorType =
  | 'none'
  | 'grass_wave'
  | 'water_flow'
  | 'light_fx'
  | 'hair_adapt'
  | 'cloth_sway'
  | 'car_motion'
  | 'animal_idle'
  | 'fire_fx'
  | 'explosion_fx'
  | 'rain_fx'
  | 'wind_sway'
  | 'eye_blink'
  | 'breathe'
  | 'follow_goal';

export interface AssetBehaviorParams {
  type: AutoBehaviorType;
  enabled: boolean;
  speed: number;           // 0.1 - 4.0
  amplitude: number;       // 0 - 30 (deg or px)
  intensity: number;       // 0 - 100
  windResponse: number;    // 0 - 1
  lightOn?: boolean;
  flickerMode?: 'none' | 'gentle' | 'broken' | 'pulse';
  flickerSpeed?: number;   // 0.5 - 10
  glowLevel?: number;      // 0 - 100
  glowColor?: string;
  flowDirection?: 'left' | 'right';
  wheelSpin?: boolean;
  driveSpeed?: number;     // px/sec
  headlightsOn?: boolean;
  tailWagSpeed?: number;
  bobAmplitude?: number;
  breathSpeed?: number;
  blinkIntervalSec?: number;
  blinkDurationFrames?: number;
  doubleBlinkChance?: number;
  parentId?: string | null;
  followGoalId?: string | null;
  followStrength?: number; // 0 - 1
  grounded?: boolean;      // No-floating viewport rule
  unglued?: boolean;       // Explicit user override to allow free floating
  groundOffsetY?: number;  // px offset from groundY
  autoScale?: number;      // multiplier applied by smart component
}

export interface CharacterAutoBehavior {
  breathingEnabled: boolean;
  breathSpeed: number;     // cycles per second
  breathDepth: number;     // px chest lift
  autoBlinkEnabled: boolean;
  blinkIntervalSec: number; // avg seconds between blinks
  blinkDurationFrames: number;
  doubleBlinkChance: number; // 0 - 1
  expressionIntensity: number; // 0 - 1.5
  hairAdaptAllViews: boolean;
  hairSwayAmplitude: number;
  clothSwayAmplitude: number;
  grounded: boolean;
  unglued: boolean;
}

export interface SmartBoneDriver {
  id: string;
  name: string;
  sourceBoneKey: string;
  triggerMinDeg: number;
  triggerMaxDeg: number;
  targetMorphKey: keyof CharacterMorphs;
  targetValue: number;
  enabled: boolean;
}

export interface SmartConversionMeta {
  converted: boolean;
  convertedAt: string;
  detectedCategory: AssetCategory;
  detectedBehavior: AutoBehaviorType;
  autoFitAnchor?: AnchorId | 'ground';
  autoScaleFactor: number;
  nodeCount: number;
  summary: string;
}

export type VectorShapeType = 'path' | 'line' | 'rect' | 'ellipse' | 'polygon' | 'text';

export interface VectorPoint {
  x: number;
  y: number;
  cx1?: number;
  cy1?: number;
  cx2?: number;
  cy2?: number;
}

export interface VectorShape {
  id: string;
  type: VectorShapeType;
  name: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  points?: VectorPoint[];
  d?: string; // SVG path data (for freehand, bezier, reconstructed shapes)
  text?: string;
  fontSize?: number;
  closed?: boolean;
  visible: boolean;
  locked: boolean;
  groupId?: string;
  parentId?: string | null;
  followGoalId?: string | null;
  followStrength?: number;
  grounded?: boolean;
  unglued?: boolean;
  isSmartComponent?: boolean;
  behavior?: AssetBehaviorParams;
  smartMeta?: SmartConversionMeta;
}

export interface VectorLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten';
  order: number;
  kind: 'vector' | 'character' | 'reference' | 'background' | 'vfx';
  imageDataUrl?: string; // For reference image layers only
}

export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'step' | 'bezier';

export interface KeyframeHandle {
  /** Relative frame fraction: [0..1] for out-handle, [-1..0] for in-handle */
  dt: number;
  /** Value offset relative to the keyframe's own value */
  dv: number;
}

export interface Keyframe {
  id: string;
  frame: number;
  easing: EasingType;
  value: number | string;
  handleIn?: KeyframeHandle;
  handleOut?: KeyframeHandle;
  handlesBroken?: boolean;
}

export interface AnimationTrack {
  id: string;
  name: string;
  targetType: 'bone' | 'morph' | 'viseme' | 'camera' | 'layer' | 'shape' | 'prop';
  targetKey: string;
  ownerId?: string; // Object ID (shape/prop/layer/character) for cascade deletion
  characterId?: string;
  visible: boolean;
  locked: boolean;
  color: string;
  keyframes: Keyframe[];
}

export type AssetCategory =
  | 'characters'
  | 'hair'
  | 'clothing'
  | 'faces'
  | 'hands'
  | 'props'
  | 'environments'
  | 'buildings'
  | 'vehicles'
  | 'animals'
  | 'vfx'
  | 'references';

export interface AssetRecord {
  id: string;
  name: string;
  category: AssetCategory;
  subcategory: string;
  kind: 'vector_master' | 'character_preset' | 'smart_component' | 'vfx_preset' | 'reference_sheet' | 'imported_raster' | 'imported_svg';
  source: string;
  license: string;
  tags: string[];
  favorite: boolean;
  collections: string[];
  dimensions: { width: number; height: number };
  rigReady: boolean;
  views: TurnaroundView[];
  fileFormat: string;
  thumbnailUrl?: string;
  svgContent?: string;
  characterPreset?: Partial<CharacterSpec>;
  accessoryId?: AccessoryId;
  hairStyleId?: HairStyleId;
  topStyleId?: TopStyleId;
  vfxType?: ParticleEffectType;
  notes?: string;
  createdAt: string;
  autoConvertEnabled?: boolean; // Per-asset switch (ON by default)
  behavior?: AssetBehaviorParams;
  smartMeta?: SmartConversionMeta;
}

export type ParticleEffectType =
  | 'none'
  | 'rain'
  | 'snow'
  | 'sparks'
  | 'smoke'
  | 'dust'
  | 'leaves'
  | 'magic'
  | 'fire'
  | 'explosion'
  | 'wind'
  | 'bubbles'
  | 'stars';

export interface ScenePropInstance {
  id: string;
  assetId: string;
  name: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  scale: number;
  rotation: number;
  opacity: number;
  layer: 'bg' | 'mid' | 'fg';
  color?: string;
  svgContent?: string;
  imageDataUrl?: string;
  category?: AssetCategory;
  parentId?: string | null;
  followGoalId?: string | null;
  followStrength?: number;
  grounded?: boolean;
  unglued?: boolean;
  isSmartComponent?: boolean;
  behavior?: AssetBehaviorParams;
  smartMeta?: SmartConversionMeta;
}

export interface CameraConfig {
  id: 'main' | 'secondary' | 'custom';
  name: string;
  x: number;
  y: number;
  zoom: number;
  rotation: number;
  locked: boolean;
}

export interface SceneState {
  backgroundType: 'solid' | 'gradient' | 'savanna' | 'city' | 'classroom' | 'studio' | 'space';
  backgroundColor: string;
  backgroundColor2: string;
  brightness: number;
  contrast: number;
  saturation: number;
  activeCameraId: 'main' | 'secondary' | 'custom';
  cameras: CameraConfig[];
  props: ScenePropInstance[];
  activeVfx: ParticleEffectType;
  vfxIntensity: number;
  vfxWind: number;
  vfxColor: string;
  extraCharacters: CharacterSpec[];
}

export interface AudioMarker {
  id: string;
  timeSec: number;
  frame: number;
  viseme: VisemeId;
  label: string;
}

export interface LazyDrawSettings {
  enabled: boolean;
  radius: number;    // 4 to 80 px pull-string radius
  smoothing: number; // 0 to 0.95 path smoothing
  catchUp: boolean;  // snap end of stroke to cursor on release
}

export interface NodeEditorSettings {
  autoMerge: boolean;
  mergeThreshold: number; // px distance to auto-merge two points
}

export interface ImportedMediaItem {
  id: string;
  name: string;
  kind: 'video' | 'audio' | 'image' | 'vector' | 'document';
  mimeType: string;
  objectUrl?: string;
  dataUrl?: string;
  cloudAssetId?: string;
  durationSec?: number;
  samplePeaks?: number[];
  width?: number;
  height?: number;
  visible: boolean;
  opacity: number;
  x: number;
  y: number;
  scale: number;
  muted?: boolean;
  notes?: string;
}

export interface AudioState {
  fileName: string | null;
  durationSec: number;
  samplePeaks: number[];
  volume: number;
  muted: boolean;
  dialogueText: string;
  markers: AudioMarker[];
  audioUrl?: string;
  cloudAssetId?: string;
  mediaItemId?: string;
}

export interface ProjectSettings {
  width: number;
  height: number;
  fps: number;
  startFrame: number;
  endFrame: number;
  colorProfile: 'sRGB' | 'Rec.709';
  gridSize: number;
  snapToGrid: boolean;
  showGrid: boolean;
  showAxes: boolean;
  showSafeArea: boolean;
  showOnionSkin: boolean;
  onionBefore: number;
  onionAfter: number;
  showBones: boolean;
  showAnchors: boolean;
  showWeightHeatmap: boolean;
  groundY?: number;
  autoGroundAssets?: boolean;
  showInputPreview?: boolean;
  autoConvertLibraryAssets?: boolean;
}

export interface PendingMediaAssetDeletion {
  mediaId: string;
  cloudAssetId?: string;
}

export interface StudioProject {
  id: string;
  schemaVersion: number;
  name: string;
  updatedAt: string;
  createdAt: string;
  settings: ProjectSettings;
  character: CharacterSpec;
  layers: VectorLayer[];
  shapes: VectorShape[];
  tracks: AnimationTrack[];
  scene: SceneState;
  audio: AudioState;
  /** Independent audio bindings for additional scene characters; primary audio remains in audio for legacy compatibility. */
  characterAudio?: Record<string, AudioState>;
  mediaItems?: ImportedMediaItem[];
  pendingMediaAssetDeletes?: PendingMediaAssetDeletion[];
}

export interface FloatingPanelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PanelLayout {
  inspectorWidth: number;
  inspectorCollapsed: boolean;
  inspectorDock?: 'left' | 'right' | 'float';
  inspectorFloat?: FloatingPanelRect;
  timelineHeight: number;
  timelineCollapsed: boolean;
  timelineDock?: 'bottom' | 'top' | 'float';
  timelineFloat?: FloatingPanelRect;
  toolsDock?: 'left' | 'right' | 'float';
  toolsFloat?: FloatingPanelRect;
  showNodeGraphInViewport: boolean;
  nodeGraphFloating?: boolean;
  nodeGraphFloat?: FloatingPanelRect;
  showInputPreview?: boolean;
}
