import React, { useState } from 'react';
import {
  AccessoryId,
  AnchorId,
  AssetBehaviorParams,
  AutoBehaviorType,
  BoneDef,
  BottomStyleId,
  CharacterAutoBehavior,
  CharacterRigPose,
  CharacterSpec,
  ExpressionId,
  FitMode,
  HairStyleId,
  ParticleEffectType,
  ScenePropInstance,
  ShoeStyleId,
  SmartAttachment,
  SmartBoneDriver,
  StudioProject,
  TopStyleId,
  VisemeId,
  WorkspaceMode,
} from '../types/studio';
import {
  BASE_BONES,
  DEFAULT_MORPHS,
  DEFAULT_POSE,
  DEFAULT_PROPORTIONS,
  DEFAULT_WEIGHTS,
  mirrorPoseLR,
  mirrorSkinWeightsLR,
  normalizeSkinWeights,
  smoothSkinWeights,
} from '../services/rigMath';
import { DEFAULT_BEHAVIOR_NONE, DEFAULT_CHARACTER_AUTO_BEHAVIOR } from '../services/libraryBehaviors';
import { canLinkSceneObject } from '../services/projectMutations';
import { parseCharacterPromptLocal } from '../services/localPromptParser';
import { STARTER_CHARACTERS } from '../data/presets';
import { NodeGraphPanel } from './NodeGraphPanel';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Trash2,
  RotateCcw,
  Sparkles,
  Layers,
  Link2,
  Film,
  Music,
  FileText,
  Volume2,
  VolumeX,
  MousePointerClick,
} from 'lucide-react';

interface RightInspectorProps {
  project: StudioProject;
  activeCharacter?: CharacterSpec;
  selectedCharacterId?: string;
  onSelectSceneCharacter: (id: string) => void;
  onAddSceneCharacter: () => void;
  onDeleteSceneCharacter: (id: string) => void;
  workspace: WorkspaceMode;
  selectedBoneKey: string | null;
  selectedShapeId: string | null;
  selectedPropId?: string | null;
  onSelectBone: (key: string) => void;
  onSelectProp?: (id: string | null) => void;
  onUpdateCharacter: (patch: Partial<CharacterSpec>) => void;
  onUpdateProportions: (patch: Partial<CharacterSpec['proportions']>) => void;
  onUpdatePose: (patch: Partial<CharacterSpec['pose']>) => void;
  onUpdateMorphs: (patch: Partial<CharacterSpec['morphs']>) => void;
  onUpdateScene: (patch: Partial<StudioProject['scene']>) => void;
  onUpdateSettings?: (patch: Partial<StudioProject['settings']>) => void;
  onUpdateLayer: (id: string, patch: Partial<StudioProject['layers'][number]>) => void;
  onAddLayer: (kind: 'vector' | 'reference') => void;
  onDeleteLayer: (id: string) => void;
  onUpdateShape: (id: string, patch: Partial<StudioProject['shapes'][number]>) => void;
  onDeleteShape: (id: string) => void;
  onUpdateProp?: (id: string, patch: Partial<ScenePropInstance>) => void;
  onDeleteProp?: (id: string) => void;
  onKeyObjectTransform?: (ownerKind: 'shape' | 'prop', ownerId: string, prop: 'x' | 'y' | 'rotation', value: number, label: string) => void;
  onUpdateMediaItem?: (id: string, patch: Partial<NonNullable<StudioProject['mediaItems']>[number]>) => void;
  onDeleteMediaItem?: (id: string) => void;
  onSwitchToSelectPoints?: () => void;
  onAddAttachment: (accessoryId: AccessoryId) => void;
  onUpdateAttachment: (id: string, patch: Partial<SmartAttachment>) => void;
  onDeleteAttachment: (id: string) => void;
  onLoadCharacterPreset: (preset: CharacterSpec) => void;
  onToggleSetting: (key: 'showAnchors' | 'showBones' | 'showWeightHeatmap' | 'snapToGrid') => void;
  onNotify: (msg: string, tone?: 'info' | 'warning' | 'error') => void;
}

type InspectorTab = 'character' | 'smart_fit' | 'rig' | 'layers' | 'scene' | 'ai' | 'node';

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'character', label: 'Char' },
  { id: 'smart_fit', label: 'Fit' },
  { id: 'rig', label: 'Rig' },
  { id: 'layers', label: 'Layers' },
  { id: 'scene', label: 'Scene' },
  { id: 'ai', label: 'AI' },
  { id: 'node', label: 'Node' },
];

const SKIN_SWATCHES = ['#F2CCB0', '#ECC3A8', '#D8A37C', '#C48A5F', '#A16E4A', '#8B6242', '#6F462D', '#5A3621', '#422517'];
const HAIR_SWATCHES = ['#191412', '#3B2318', '#5E3824', '#8A5A36', '#C9A15A', '#9E3E2E', '#B5BAC2', '#2E5A8A'];
const OUTFIT_SWATCHES = ['#F2C94C', '#2E7D4F', '#C05A43', '#3E658C', '#2B2F35', '#7E4BA6', '#D97B29', '#F3E5CF', '#26A69A'];

const ANCHORS: AnchorId[] = [
  'head_center', 'ear_l', 'ear_r', 'neck', 'shoulder_l', 'shoulder_r', 'chest', 'waist', 'hip', 'wrist_l', 'wrist_r', 'ankle_l', 'ankle_r',
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  project,
  activeCharacter,
  selectedCharacterId,
  onSelectSceneCharacter,
  onAddSceneCharacter,
  onDeleteSceneCharacter,
  selectedBoneKey,
  selectedShapeId,
  selectedPropId,
  onSelectBone,
  onSelectProp,
  onUpdateCharacter,
  onUpdateProportions,
  onUpdatePose,
  onUpdateMorphs,
  onUpdateScene,
  onUpdateSettings,
  onUpdateLayer,
  onAddLayer,
  onDeleteLayer,
  onUpdateShape,
  onDeleteShape,
  onUpdateProp,
  onDeleteProp,
  onKeyObjectTransform,
  onUpdateMediaItem,
  onDeleteMediaItem,
  onSwitchToSelectPoints,
  onAddAttachment,
  onUpdateAttachment,
  onDeleteAttachment,
  onLoadCharacterPreset,
  onToggleSetting,
  onNotify,
}) => {
  const [tab, setTab] = useState<InspectorTab>('character');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [newAccId, setNewAccId] = useState<AccessoryId>('glasses');
  const [newBoneName, setNewBoneName] = useState('Custom Bone');

  const char = activeCharacter || project.character;
  const allBones: BoneDef[] = [...BASE_BONES, ...(char.customBones || [])];
  const selectedBone = allBones.find((b) => b.poseKey === selectedBoneKey || b.id === selectedBoneKey) || BASE_BONES[1];
  const selectedBoneIsCustom = (char.customBones || []).some((bone) => bone.id === selectedBone.id);
  const customBonePose = char.customBonePose ?? {};
  const selectedBoneRotation = selectedBoneIsCustom
    ? customBonePose[selectedBone.id] ?? 0
    : char.pose[selectedBone.poseKey];
  const selectedShape = project.shapes.find((s) => s.id === selectedShapeId);
  const selectedProp = project.scene.props.find((p) => p.id === selectedPropId);
  const autoBeh: CharacterAutoBehavior = {
    ...DEFAULT_CHARACTER_AUTO_BEHAVIOR,
    ...(char.autoBehavior || {}),
  };
  const updateAutoBehavior = (patch: Partial<CharacterAutoBehavior>) => {
    onUpdateCharacter({ autoBehavior: { ...autoBeh, ...patch } });
  };

  const renderBehaviorControls = (
    beh: AssetBehaviorParams | undefined,
    onChange: (next: AssetBehaviorParams) => void,
    ownerId: string
  ) => {
    const b: AssetBehaviorParams = { ...DEFAULT_BEHAVIOR_NONE, ...(beh || {}) };
    const set = (patch: Partial<AssetBehaviorParams>) => onChange({ ...b, ...patch });
    const goalCandidates = [
      ...project.shapes.map((s) => ({ id: s.id, label: `Shape: ${s.name}` })),
      ...project.scene.props.map((p) => ({ id: p.id, label: `Prop: ${p.name}` })),
    ].filter((candidate) => canLinkSceneObject(project, ownerId, candidate.id));

    return (
      <div className="border-t border-[#3E434B] pt-2 space-y-1.5 text-[10px]">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#D6B64C]">Auto Behavior & Grounding</span>
          <label className="flex items-center gap-1 text-[#B8BDC4]">
            <input type="checkbox" checked={b.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
            Active
          </label>
        </div>

        <label className="grid grid-cols-[62px_1fr] items-center gap-1.5">
          <span className="text-[#9AA2AE]">Rule</span>
          <select
            value={b.type}
            onChange={(e) => set({ type: e.target.value as AutoBehaviorType, enabled: e.target.value !== 'none' })}
            className="border border-[#3E434B] bg-[#1E2126] px-1 py-0.5 text-[10px]"
          >
            <option value="none">None (Static)</option>
            <option value="grass_wave">Grass / Foliage Wave</option>
            <option value="water_flow">Water Flow</option>
            <option value="light_fx">Light (On/Off/Flicker/Glow)</option>
            <option value="hair_adapt">Hair Adapt & Sway</option>
            <option value="cloth_sway">Cloth Sway</option>
            <option value="car_motion">Car / Vehicle Motion</option>
            <option value="animal_idle">Animal Idle / Tail</option>
            <option value="fire_fx">Fire Glow</option>
            <option value="explosion_fx">Explosion Pulse</option>
            <option value="rain_fx">Rain / Weather Drift</option>
            <option value="wind_sway">Wind / Cloud Drift</option>
            <option value="breathe">Gentle Breathe</option>
            <option value="follow_goal">Follow Goal</option>
          </select>
        </label>

        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex items-center gap-1 border border-[#3E434B] bg-[#1C1F23] px-1.5 py-1">
            <input
              type="checkbox"
              checked={b.grounded !== false && !b.unglued}
              onChange={(e) => set({ grounded: e.target.checked, unglued: !e.target.checked })}
            />
            <span>Grounded</span>
          </label>
          <label className="flex items-center gap-1 border border-[#3E434B] bg-[#1C1F23] px-1.5 py-1">
            <input
              type="checkbox"
              checked={Boolean(b.unglued)}
              onChange={(e) => set({ unglued: e.target.checked, grounded: !e.target.checked })}
            />
            <span>Unglue (Float)</span>
          </label>
        </div>

        {b.enabled && b.type !== 'none' && (
          <>
            <label className="grid grid-cols-[62px_1fr_30px] items-center gap-1.5">
              <span className="text-[#9AA2AE]">Speed</span>
              <input type="range" min={0.1} max={4} step={0.1} value={b.speed} onChange={(e) => set({ speed: Number(e.target.value) })} />
              <span className="font-mono text-right">{b.speed.toFixed(1)}</span>
            </label>
            <label className="grid grid-cols-[62px_1fr_30px] items-center gap-1.5">
              <span className="text-[#9AA2AE]">Amount</span>
              <input type="range" min={0} max={24} step={0.5} value={b.amplitude} onChange={(e) => set({ amplitude: Number(e.target.value) })} />
              <span className="font-mono text-right">{b.amplitude.toFixed(1)}</span>
            </label>
          </>
        )}

        {b.type === 'water_flow' && (
          <label className="grid grid-cols-[62px_1fr] items-center gap-1.5">
            <span className="text-[#9AA2AE]">Flow Dir</span>
            <select
              value={b.flowDirection || 'right'}
              onChange={(e) => set({ flowDirection: e.target.value as 'left' | 'right' })}
              className="border border-[#3E434B] bg-[#1E2126] px-1 py-0.5 text-[10px]"
            >
              <option value="right">Left → Right</option>
              <option value="left">Right → Left</option>
            </select>
          </label>
        )}

        {b.type === 'light_fx' && (
          <div className="space-y-1 border border-[#3E434B] bg-[#1E2126] p-1.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1 font-medium text-[#F4F5F6]">
                <input type="checkbox" checked={b.lightOn !== false} onChange={(e) => set({ lightOn: e.target.checked })} />
                Light {b.lightOn !== false ? 'ON' : 'OFF'}
              </label>
              <input type="color" value={b.glowColor || '#F5D66B'} onChange={(e) => set({ glowColor: e.target.value })} className="h-4 w-6 bg-transparent" />
            </div>
            <label className="grid grid-cols-[56px_1fr] items-center gap-1">
              <span className="text-[#9AA2AE]">Flicker</span>
              <select
                value={b.flickerMode || 'gentle'}
                onChange={(e) => set({ flickerMode: e.target.value as AssetBehaviorParams['flickerMode'] })}
                className="border border-[#3E434B] bg-[#282B30] px-1 py-0.5 text-[10px]"
              >
                <option value="none">Steady</option>
                <option value="gentle">Gentle</option>
                <option value="pulse">Pulse</option>
                <option value="broken">Broken Flicker</option>
              </select>
            </label>
            <label className="grid grid-cols-[56px_1fr_28px] items-center gap-1">
              <span className="text-[#9AA2AE]">Glow</span>
              <input type="range" min={0} max={100} value={b.glowLevel ?? 55} onChange={(e) => set({ glowLevel: Number(e.target.value) })} />
              <span className="font-mono text-right">{b.glowLevel ?? 55}</span>
            </label>
            <label className="grid grid-cols-[56px_1fr_28px] items-center gap-1">
              <span className="text-[#9AA2AE]">Intensity</span>
              <input type="range" min={0} max={100} value={b.intensity ?? 70} onChange={(e) => set({ intensity: Number(e.target.value) })} />
              <span className="font-mono text-right">{b.intensity ?? 70}</span>
            </label>
          </div>
        )}

        {b.type === 'car_motion' && (
          <div className="space-y-1 border border-[#3E434B] bg-[#1E2126] p-1.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={b.wheelSpin !== false} onChange={(e) => set({ wheelSpin: e.target.checked })} />
                Wheel Spin
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={b.headlightsOn !== false} onChange={(e) => set({ headlightsOn: e.target.checked })} />
                Headlights
              </label>
            </div>
            <label className="grid grid-cols-[62px_1fr_30px] items-center gap-1">
              <span className="text-[#9AA2AE]">Drive px/s</span>
              <input type="range" min={-120} max={120} step={5} value={b.driveSpeed ?? 0} onChange={(e) => set({ driveSpeed: Number(e.target.value) })} />
              <span className="font-mono text-right">{b.driveSpeed ?? 0}</span>
            </label>
          </div>
        )}

        <label className="grid grid-cols-[62px_1fr] items-center gap-1.5">
          <span className="text-[#9AA2AE]">Parent</span>
          <select
            value={b.parentId || ''}
            onChange={(e) => set({ parentId: e.target.value || null })}
            className="border border-[#3E434B] bg-[#1E2126] px-1 py-0.5 text-[10px]"
          >
            <option value="">None (Root)</option>
            {goalCandidates.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>

        <label className="grid grid-cols-[62px_1fr] items-center gap-1.5">
          <span className="text-[#9AA2AE]">Follow Goal</span>
          <select
            value={b.followGoalId || ''}
            onChange={(e) => set({ followGoalId: e.target.value || null })}
            className="border border-[#3E434B] bg-[#1E2126] px-1 py-0.5 text-[10px]"
          >
            <option value="">None</option>
            {goalCandidates.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>

        {b.followGoalId && (
          <label className="grid grid-cols-[62px_1fr_30px] items-center gap-1.5">
            <span className="text-[#9AA2AE]">Strength</span>
            <input type="range" min={0} max={1} step={0.05} value={b.followStrength ?? 0.25} onChange={(e) => set({ followStrength: Number(e.target.value) })} />
            <span className="font-mono text-right">{Math.round((b.followStrength ?? 0.25) * 100)}%</span>
          </label>
        )}
      </div>
    );
  };

  const resetActiveTab = () => {
    if (tab === 'character') {
      onUpdateProportions({ ...DEFAULT_PROPORTIONS });
      onUpdateCharacter({
        expression: 'neutral',
        viseme: 'Rest',
        freckles: false,
        autoBehavior: { ...DEFAULT_CHARACTER_AUTO_BEHAVIOR },
      });
      onNotify('Reset character proportions, expression, and auto-behavior to default.', 'info');
    } else if (tab === 'smart_fit') {
      char.attachments.forEach((att) =>
        onUpdateAttachment(att.id, { offsetX: 0, offsetY: 0, rotation: 0, scale: 1, fitMode: 'auto', locked: false })
      );
      onNotify('Reset all smart-fit attachment transforms to default.', 'info');
    } else if (tab === 'rig') {
      onUpdatePose({ ...DEFAULT_POSE });
      onUpdateMorphs({ ...DEFAULT_MORPHS });
      onUpdateCharacter({
        boneWeights: { ...DEFAULT_WEIGHTS },
        protectFace: true,
        ikEnabled: { arm_l: true, arm_r: true, leg_l: true, leg_r: true },
      });
      onNotify('Reset pose, morphs, weights, and IK settings to default.', 'info');
    } else if (tab === 'layers') {
      project.layers.forEach((l) => onUpdateLayer(l.id, { opacity: 1, locked: false }));
      onNotify('Reset layer opacity and lock states.', 'info');
    } else if (tab === 'scene') {
      onUpdateScene({
        brightness: 100,
        contrast: 100,
        saturation: 100,
        activeVfx: 'none',
        vfxIntensity: 55,
        vfxWind: 15,
      });
      onUpdateSettings?.({ groundY: 190, autoGroundAssets: true });
      onNotify('Reset scene grade, VFX, and ground baseline to default.', 'info');
    } else if (tab === 'ai') {
      setAiPrompt('');
      setAiStatus(null);
      onNotify('Cleared AI Director prompt.', 'info');
    } else if (tab === 'node') {
      onSelectBone('torsoRot');
      onNotify('Reset Node selection to torso.', 'info');
    }
  };

  const handleRunAiDirector = async () => {
    const trimmed = aiPrompt.trim();
    if (!trimmed) return;
    setAiBusy(true);
    setAiStatus(null);
    try {
      const res = await fetch('/api/ai/parse-character', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data?.spec) {
        setAiStatus(data?.error || 'Server AI unavailable.');
        onNotify(data?.error || 'Server AI unavailable — use Local Keyword Parser if offline.', 'warning');
        return;
      }
      const s = data.spec;
      onUpdateCharacter({
        name: s.name || char.name,
        category: s.category || char.category,
        description: s.description || trimmed,
        skinTone: s.skinTone || char.skinTone,
        hairColor: s.hairColor || char.hairColor,
        hairStyle: s.hairStyle || char.hairStyle,
        eyeColor: s.eyeColor || char.eyeColor,
        eyeStyle: s.eyeStyle || char.eyeStyle,
        facialHair: s.facialHair || char.facialHair,
        expression: s.expression || char.expression,
        topStyle: s.topStyle || char.topStyle,
        topColor: s.topColor || char.topColor,
        topAccentColor: s.topAccentColor || char.topAccentColor,
        bottomStyle: s.bottomStyle || char.bottomStyle,
        bottomColor: s.bottomColor || char.bottomColor,
        shoeStyle: s.shoeStyle || char.shoeStyle,
        shoeColor: s.shoeColor || char.shoeColor,
        proportions: s.proportions ? { ...char.proportions, ...s.proportions } : char.proportions,
      });
      setAiStatus(`Applied via Gemini (${data.source}).`);
      onNotify(`Character updated from prompt via ${data.source}.`, 'info');
    } catch {
      setAiStatus('Network error contacting AI endpoint.');
      onNotify('Network error contacting AI endpoint.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const handleLocalParse = () => {
    if (!aiPrompt.trim()) return;
    const patch = parseCharacterPromptLocal(aiPrompt);
    onUpdateCharacter({
      ...patch,
      proportions: patch.proportions ? { ...char.proportions, ...patch.proportions } : char.proportions,
    });
    setAiStatus('Applied via Local Keyword Parser (offline fallback).');
    onNotify('Character updated via offline local keyword parser.', 'info');
  };

  return (
    <div data-testid="right-inspector" data-project-id={project.id} data-active-character-id={char.id} data-scene-props-count={project.scene.props.length} data-media-items-count={project.mediaItems?.length ?? 0} data-active-vfx={project.scene.activeVfx} className="flex h-full w-full flex-col bg-[#282B30] border-l border-[#3E434B] overflow-hidden">
      {/* Compact Tab Bar + Reset Active Panel (R) */}
      <div className="flex shrink-0 border-b border-[#3E434B] bg-[#24272C] items-center">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`inspector-tab-${t.id}`}
            data-active={tab === t.id ? 'true' : 'false'}
            onClick={() => setTab(t.id)}
            className={`flex-1 py-1.5 text-[10px] font-medium whitespace-nowrap border-b-2 transition-colors ${
              tab === t.id
                ? 'border-[#D6B64C] bg-[#30343A] text-[#F4F5F6]'
                : 'border-transparent text-[#9AA2AE] hover:bg-[#2C3036] hover:text-[#F4F5F6]'
            }`}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={resetActiveTab}
          title={`Reset ${tab.toUpperCase()} panel parameters to default (R)`}
          className="px-1.5 py-1.5 text-[#9AA2AE] hover:text-[#D6B64C] hover:bg-[#30343A] border-l border-[#3E434B] shrink-0"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3 text-[11.5px]">
        {tab === 'character' && (
          <>
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#B8BDC4]">Master Character Preset</div>
              {STARTER_CHARACTERS.length === 0 ? (
                <div className="border border-dashed border-[#3E434B] bg-[#22252A] px-2.5 py-2 text-[10.5px] leading-relaxed text-[#8C939E]">
                  No base characters available. Toggle the Character Rig layer on and use the controls below, AI Director, or Vectorize to build one.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1">
                  {STARTER_CHARACTERS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onLoadCharacterPreset(preset)}
                      className={`border px-2 py-1 text-left text-[11px] truncate transition-colors ${
                        char.masterId === preset.masterId
                          ? 'border-[#D6B64C] bg-[#363B43] text-[#F4F5F6]'
                          : 'border-[#3E434B] bg-[#22252A] text-[#B8BDC4] hover:bg-[#30343A]'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#3E434B] pt-2.5 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Name</span>
                  <input
                    type="text"
                    value={char.name}
                    onChange={(e) => onUpdateCharacter({ name: e.target.value })}
                    className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px] text-[#F4F5F6]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Archetype</span>
                  <select
                    value={char.category}
                    onChange={(e) => onUpdateCharacter({ category: e.target.value as CharacterSpec['category'] })}
                    className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px] text-[#F4F5F6]"
                  >
                    <option value="child">Child</option>
                    <option value="youth">Youth</option>
                    <option value="adult">Adult</option>
                    <option value="elder">Elder</option>
                    <option value="stylized">Stylized</option>
                  </select>
                </label>
              </div>

              <div>
                <span className="text-[10px] text-[#9AA2AE] block mb-1">Skin Tone</span>
                <div className="flex flex-wrap gap-1 items-center">
                  {SKIN_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateCharacter({ skinTone: hex })}
                      style={{ backgroundColor: hex }}
                      className={`h-4 w-4 border ${char.skinTone.toLowerCase() === hex.toLowerCase() ? 'border-[#D6B64C] scale-110' : 'border-[#181A1D]'}`}
                    />
                  ))}
                  <input type="color" value={char.skinTone} onChange={(e) => onUpdateCharacter({ skinTone: e.target.value })} className="h-4 w-5 cursor-pointer bg-transparent" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Hairstyle</span>
                  <select
                    value={char.hairStyle}
                    onChange={(e) => onUpdateCharacter({ hairStyle: e.target.value as HairStyleId })}
                    className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px]"
                  >
                    <option value="afro_puffs">Afro Puffs</option>
                    <option value="afro">Full Afro</option>
                    <option value="locs">Locs / Dreads</option>
                    <option value="braids">Braids</option>
                    <option value="fade">Tapered Fade</option>
                    <option value="wavy_long">Wavy Long</option>
                    <option value="straight_bob">Straight Bob</option>
                    <option value="bun">High Bun</option>
                    <option value="curly_short">Curly Short</option>
                    <option value="bald">Bald</option>
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Facial Hair</span>
                  <select
                    value={char.facialHair}
                    onChange={(e) => onUpdateCharacter({ facialHair: e.target.value as CharacterSpec['facialHair'] })}
                    className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px]"
                  >
                    <option value="none">None</option>
                    <option value="stubble">Stubble</option>
                    <option value="goatee">Goatee</option>
                    <option value="mustache">Mustache</option>
                    <option value="beard">Full Beard</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-1 items-center">
                {HAIR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateCharacter({ hairColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`h-4 w-4 border ${char.hairColor.toLowerCase() === hex.toLowerCase() ? 'border-[#D6B64C]' : 'border-[#181A1D]'}`}
                  />
                ))}
              </div>
            </div>

            {/* Wardrobe */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-2">
              <div className="text-[10.5px] font-semibold text-[#B8BDC4]">Wardrobe & Style</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Top / Dress</span>
                  <select value={char.topStyle} onChange={(e) => onUpdateCharacter({ topStyle: e.target.value as TopStyleId })} className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px]">
                    <option value="hoodie">Hoodie</option>
                    <option value="tshirt">T-Shirt</option>
                    <option value="blouse">Blouse</option>
                    <option value="blazer">Blazer</option>
                    <option value="jacket">Jacket</option>
                    <option value="chitenge_dress">Chitenge Dress</option>
                    <option value="robe">Robe</option>
                    <option value="tank">Tank Top</option>
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Bottom</span>
                  <select value={char.bottomStyle} onChange={(e) => onUpdateCharacter({ bottomStyle: e.target.value as BottomStyleId })} className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px]">
                    <option value="jeans">Jeans</option>
                    <option value="trousers">Trousers</option>
                    <option value="shorts">Shorts</option>
                    <option value="skirt">Skirt</option>
                    <option value="none">None / Dress</option>
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Footwear</span>
                  <select value={char.shoeStyle} onChange={(e) => onUpdateCharacter({ shoeStyle: e.target.value as ShoeStyleId })} className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px]">
                    <option value="sneakers">Sneakers</option>
                    <option value="boots">Boots</option>
                    <option value="flats">Flats</option>
                    <option value="sandals">Sandals</option>
                    <option value="barefoot">Barefoot</option>
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[#9AA2AE]">Expression</span>
                  <select value={char.expression} onChange={(e) => onUpdateCharacter({ expression: e.target.value as ExpressionId })} className="w-full border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px]">
                    <option value="neutral">Neutral</option>
                    <option value="happy">Happy</option>
                    <option value="laugh">Laugh</option>
                    <option value="proud">Proud</option>
                    <option value="thinking">Thinking</option>
                    <option value="surprised">Surprised</option>
                    <option value="sad">Sad</option>
                    <option value="angry">Angry</option>
                  </select>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[#9AA2AE]">Colors</span>
                <input type="color" value={char.topColor} onChange={(e) => onUpdateCharacter({ topColor: e.target.value })} title="Top color" className="h-5 w-7 cursor-pointer bg-transparent" />
                <input type="color" value={char.topAccentColor} onChange={(e) => onUpdateCharacter({ topAccentColor: e.target.value })} title="Trim/Accent color" className="h-5 w-7 cursor-pointer bg-transparent" />
                <input type="color" value={char.bottomColor} onChange={(e) => onUpdateCharacter({ bottomColor: e.target.value })} title="Bottom color" className="h-5 w-7 cursor-pointer bg-transparent" />
                <input type="color" value={char.shoeColor} onChange={(e) => onUpdateCharacter({ shoeColor: e.target.value })} title="Shoe color" className="h-5 w-7 cursor-pointer bg-transparent" />
              </div>
              <div className="flex flex-wrap gap-1">
                {OUTFIT_SWATCHES.map((hex) => (
                  <button key={hex} type="button" onClick={() => onUpdateCharacter({ topColor: hex })} style={{ backgroundColor: hex }} className="h-3.5 w-3.5 border border-[#181A1D]" />
                ))}
              </div>
            </div>

            {/* Body Proportions */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-[#B8BDC4]">Proportions (Smart-Fit Source)</span>
                <label className="flex items-center gap-1 text-[10px] text-[#9AA2AE]">
                  <input type="checkbox" checked={char.freckles} onChange={(e) => onUpdateCharacter({ freckles: e.target.checked })} />
                  Freckles
                </label>
              </div>
              {(
                [
                  ['height', 'Height', 0.72, 1.25],
                  ['headScale', 'Head Scale', 0.8, 1.38],
                  ['shoulderWidth', 'Shoulders', 0.78, 1.3],
                  ['torsoLength', 'Torso Len', 0.8, 1.25],
                  ['waistWidth', 'Waist', 0.75, 1.3],
                  ['hipWidth', 'Hips', 0.78, 1.3],
                  ['armLength', 'Arm Len', 0.8, 1.25],
                  ['legLength', 'Leg Len', 0.8, 1.3],
                ] as const
              ).map(([key, label, min, max]) => (
                <label key={key} className="grid grid-cols-[72px_1fr_36px] items-center gap-2 text-[10.5px]">
                  <span className="text-[#B8BDC4]">{label}</span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={0.01}
                    value={char.proportions[key]}
                    onChange={(e) => onUpdateProportions({ [key]: Number(e.target.value) })}
                  />
                  <span className="font-mono text-[10px] tabular-nums text-right text-[#D6B64C]">
                    {char.proportions[key].toFixed(2)}
                  </span>
                </label>
              ))}
            </div>

            {/* Mouth Viseme Quick Selector */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#B8BDC4]">Lip-Sync Viseme Override</div>
              <div className="grid grid-cols-5 gap-1">
                {(['Rest', 'AI', 'E', 'O', 'U', 'FV', 'L', 'MBP', 'WQ'] as VisemeId[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateCharacter({ viseme: v })}
                    className={`border py-1 text-[10px] font-mono ${
                      char.viseme === v
                        ? 'border-[#D6B64C] bg-[#383D44] text-[#D6B64C]'
                        : 'border-[#3E434B] bg-[#22252A] text-[#B8BDC4] hover:bg-[#30343A]'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            {/* Character Auto-Behavior (Breathe, Auto-Blink, 5-View Hair Adapt, Grounding) */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5 text-[10px]">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-[#D6B64C]">Auto Life & 5-View Rules</span>
                <button
                  type="button"
                  onClick={() => onUpdateCharacter({ autoBehavior: { ...DEFAULT_CHARACTER_AUTO_BEHAVIOR } })}
                  className="text-[9.5px] text-[#9AA2AE] hover:text-[#D6B64C]"
                >
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center gap-1 border border-[#3E434B] bg-[#202226] px-1.5 py-1">
                  <input type="checkbox" checked={autoBeh.breathingEnabled} onChange={(e) => updateAutoBehavior({ breathingEnabled: e.target.checked })} />
                  <span>Auto Breathe</span>
                </label>
                <label className="flex items-center gap-1 border border-[#3E434B] bg-[#202226] px-1.5 py-1">
                  <input type="checkbox" checked={autoBeh.autoBlinkEnabled} onChange={(e) => updateAutoBehavior({ autoBlinkEnabled: e.target.checked })} />
                  <span>Auto Blink</span>
                </label>
                <label className="flex items-center gap-1 border border-[#3E434B] bg-[#202226] px-1.5 py-1">
                  <input type="checkbox" checked={autoBeh.hairAdaptAllViews} onChange={(e) => updateAutoBehavior({ hairAdaptAllViews: e.target.checked })} />
                  <span>5-View Hair Fit</span>
                </label>
                <label className="flex items-center gap-1 border border-[#3E434B] bg-[#202226] px-1.5 py-1">
                  <input type="checkbox" checked={autoBeh.unglued} onChange={(e) => updateAutoBehavior({ unglued: e.target.checked, grounded: !e.target.checked })} />
                  <span>Unglue (Float)</span>
                </label>
              </div>
              <label className="grid grid-cols-[72px_1fr_34px] items-center gap-1.5">
                <span className="text-[#9AA2AE]">Breath Rate</span>
                <input type="range" min={0.1} max={1.5} step={0.05} value={autoBeh.breathSpeed} onChange={(e) => updateAutoBehavior({ breathSpeed: Number(e.target.value) })} />
                <span className="font-mono text-right">{autoBeh.breathSpeed.toFixed(2)}</span>
              </label>
              <label className="grid grid-cols-[72px_1fr_34px] items-center gap-1.5">
                <span className="text-[#9AA2AE]">Blink Int (s)</span>
                <input type="range" min={1.0} max={8.0} step={0.2} value={autoBeh.blinkIntervalSec} onChange={(e) => updateAutoBehavior({ blinkIntervalSec: Number(e.target.value) })} />
                <span className="font-mono text-right">{autoBeh.blinkIntervalSec.toFixed(1)}s</span>
              </label>
              <label className="grid grid-cols-[72px_1fr_34px] items-center gap-1.5">
                <span className="text-[#9AA2AE]">Expr. Power</span>
                <input type="range" min={0} max={1.5} step={0.05} value={autoBeh.expressionIntensity} onChange={(e) => updateAutoBehavior({ expressionIntensity: Number(e.target.value) })} />
                <span className="font-mono text-right">{Math.round(autoBeh.expressionIntensity * 100)}%</span>
              </label>
              <label className="grid grid-cols-[72px_1fr_34px] items-center gap-1.5">
                <span className="text-[#9AA2AE]">Hair Sway</span>
                <input type="range" min={0} max={10} step={0.5} value={autoBeh.hairSwayAmplitude} onChange={(e) => updateAutoBehavior({ hairSwayAmplitude: Number(e.target.value) })} />
                <span className="font-mono text-right">{autoBeh.hairSwayAmplitude.toFixed(1)}</span>
              </label>
              <label className="grid grid-cols-[72px_1fr_34px] items-center gap-1.5">
                <span className="text-[#9AA2AE]">Cloth Sway</span>
                <input type="range" min={0} max={10} step={0.5} value={autoBeh.clothSwayAmplitude} onChange={(e) => updateAutoBehavior({ clothSwayAmplitude: Number(e.target.value) })} />
                <span className="font-mono text-right">{autoBeh.clothSwayAmplitude.toFixed(1)}</span>
              </label>
            </div>
          </>
        )}

        {tab === 'smart_fit' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-[#F4F5F6] flex items-center gap-1">
                <Link2 className="h-3.5 w-3.5 text-[#D6B64C]" /> Universal Anchor System
              </span>
              <button
                type="button"
                onClick={() => onToggleSetting('showAnchors')}
                className={`border px-1.5 py-0.5 text-[10px] ${
                  project.settings.showAnchors ? 'border-[#D6B64C] text-[#D6B64C] bg-[#30343A]' : 'border-[#3E434B] text-[#B8BDC4]'
                }`}
              >
                {project.settings.showAnchors ? 'Hide Anchors' : 'Show Anchors'}
              </button>
            </div>

            <div className="flex gap-1">
              <select
                value={newAccId}
                onChange={(e) => setNewAccId(e.target.value as AccessoryId)}
                className="flex-1 border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[11px]"
              >
                <option value="glasses">Round Glasses</option>
                <option value="earrings_hoop">Gold Hoop Earrings</option>
                <option value="backpack">Backpack</option>
                <option value="cap">Baseball Cap</option>
                <option value="hair_bow">Hair Ribbon Bow</option>
                <option value="necklace">Necklace</option>
                <option value="scarf">Scarf</option>
                <option value="satchel">Woven Satchel</option>
              </select>
              <button
                type="button"
                onClick={() => onAddAttachment(newAccId)}
                className="flex items-center gap-1 bg-[#D6B64C] px-2.5 py-1 text-[10.5px] font-semibold text-[#181A1D] hover:bg-[#E5C965]"
              >
                <Plus className="h-3 w-3" /> Fit
              </button>
            </div>

            {char.attachments.length === 0 ? (
              <div className="border border-dashed border-[#3E434B] p-3 text-center text-[11px] text-[#7D8590]">
                No smart accessories attached yet. Select an item above to auto-fit to character anchors.
              </div>
            ) : (
              char.attachments.map((att) => (
                <div key={att.id} className="border border-[#3E434B] bg-[#22252A] p-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#F4F5F6]">{att.label}</span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => onUpdateAttachment(att.id, { visible: !att.visible })} className="text-[#9AA2AE] hover:text-[#F4F5F6]">
                        {att.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-[#E07A5F]" />}
                      </button>
                      <button type="button" onClick={() => onUpdateAttachment(att.id, { locked: !att.locked })} className="text-[#9AA2AE] hover:text-[#D6B64C]">
                        {att.locked ? <Lock className="h-3.5 w-3.5 text-[#D6B64C]" /> : <Unlock className="h-3.5 w-3.5" />}
                      </button>
                      <button type="button" onClick={() => onDeleteAttachment(att.id)} className="text-[#9AA2AE] hover:text-[#E07A5F]">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[9.5px] text-[#9AA2AE]">Anchor</span>
                      <select
                        disabled={att.locked}
                        value={att.anchor}
                        onChange={(e) => onUpdateAttachment(att.id, { anchor: e.target.value as AnchorId })}
                        className="w-full border border-[#3E434B] bg-[#1C1F23] px-1 py-0.5 text-[10px]"
                      >
                        {ANCHORS.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9.5px] text-[#9AA2AE]">Fit Mode</span>
                      <select
                        disabled={att.locked}
                        value={att.fitMode}
                        onChange={(e) => onUpdateAttachment(att.id, { fitMode: e.target.value as FitMode })}
                        className="w-full border border-[#3E434B] bg-[#1C1F23] px-1 py-0.5 text-[10px]"
                      >
                        <option value="auto">Auto Fit</option>
                        <option value="proportions">Fit Proportions</option>
                        <option value="preserve">Preserve Shape</option>
                        <option value="manual">Manual Adjust</option>
                      </select>
                    </label>
                  </div>
                  <label className="grid grid-cols-[54px_1fr_32px] items-center gap-1.5 text-[10px]">
                    <span className="text-[#9AA2AE]">Offset X</span>
                    <input disabled={att.locked} type="range" min={-40} max={40} value={att.offsetX} onChange={(e) => onUpdateAttachment(att.id, { offsetX: Number(e.target.value) })} />
                    <span className="font-mono tabular-nums text-right">{att.offsetX}</span>
                  </label>
                  <label className="grid grid-cols-[54px_1fr_32px] items-center gap-1.5 text-[10px]">
                    <span className="text-[#9AA2AE]">Offset Y</span>
                    <input disabled={att.locked} type="range" min={-40} max={40} value={att.offsetY} onChange={(e) => onUpdateAttachment(att.id, { offsetY: Number(e.target.value) })} />
                    <span className="font-mono tabular-nums text-right">{att.offsetY}</span>
                  </label>
                  <label className="grid grid-cols-[54px_1fr_32px] items-center gap-1.5 text-[10px]">
                    <span className="text-[#9AA2AE]">Scale</span>
                    <input disabled={att.locked} type="range" min={0.5} max={1.8} step={0.05} value={att.scale} onChange={(e) => onUpdateAttachment(att.id, { scale: Number(e.target.value) })} />
                    <span className="font-mono tabular-nums text-right">{att.scale.toFixed(2)}</span>
                  </label>
                  <div className="flex items-center justify-between pt-0.5 text-[10px]">
                    <label className="flex items-center gap-1 text-[#B8BDC4]">
                      <input type="checkbox" checked={att.inheritScale} onChange={(e) => onUpdateAttachment(att.id, { inheritScale: e.target.checked })} />
                      Inherit Scale
                    </label>
                    <input type="color" value={att.color} onChange={(e) => onUpdateAttachment(att.id, { color: e.target.value })} className="h-4 w-6 cursor-pointer bg-transparent" />
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'rig' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-[#F4F5F6]">Skeleton & IK Controls</span>
              <button
                type="button"
                onClick={() => onUpdatePose({ ...DEFAULT_POSE })}
                className="flex items-center gap-1 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:bg-[#383D44]"
              >
                <RotateCcw className="h-3 w-3" /> Bind Pose
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => onToggleSetting('showBones')}
                className={`border py-1 ${project.settings.showBones ? 'border-[#D6B64C] bg-[#363B43] text-[#D6B64C]' : 'border-[#3E434B] bg-[#22252A] text-[#B8BDC4]'}`}
              >
                Bones Overlay
              </button>
              <button
                type="button"
                onClick={() => onToggleSetting('showWeightHeatmap')}
                className={`border py-1 ${project.settings.showWeightHeatmap ? 'border-[#D6B64C] bg-[#363B43] text-[#D6B64C]' : 'border-[#3E434B] bg-[#22252A] text-[#B8BDC4]'}`}
              >
                Weight Heatmap
              </button>
            </div>

            {/* Selected Bone Inspector */}
            <div className="border border-[#3E434B] bg-[#22252A] p-2 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#D6B64C]">{selectedBone.name}</span>
                <span className="font-mono text-[10px] tabular-nums">{selectedBoneRotation.toFixed(1)}°</span>
              </div>
              <input
                type="range"
                aria-label="Selected bone rotation"
                min={selectedBone.minDeg}
                max={selectedBone.maxDeg}
                value={selectedBoneRotation}
                disabled={selectedBone.locked}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  if (selectedBoneIsCustom) {
                    onUpdateCharacter({ customBonePose: { ...customBonePose, [selectedBone.id]: value } });
                  } else {
                    onUpdatePose({ [selectedBone.poseKey]: value });
                  }
                }}
                className="w-full"
              />
            </div>

            {/* Bone Hierarchy Tree */}
            <div className="space-y-0.5 max-h-48 overflow-y-auto border border-[#3E434B] bg-[#202226]">
              {BASE_BONES.map((bone) => (
                <button
                  key={bone.id}
                  type="button"
                  onClick={() => onSelectBone(bone.poseKey)}
                  className={`flex w-full items-center justify-between px-2 py-1 text-[10.5px] border-b border-[#292D33] ${
                    selectedBoneKey === bone.poseKey ? 'bg-[#363B43] text-[#D6B64C]' : 'text-[#B8BDC4] hover:bg-[#2A2E34]'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2" style={{ backgroundColor: bone.color }} />
                    {bone.name}
                  </span>
                  <span className="font-mono text-[9.5px] tabular-nums">{char.pose[bone.poseKey].toFixed(0)}°</span>
                </button>
              ))}
            </div>

            {/* Face Morph Sliders */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-[#B8BDC4]">Facial Morph Targets</span>
                <label className="flex items-center gap-1 text-[10px] text-[#9AA2AE]">
                  <input type="checkbox" aria-label="Protect Face" checked={char.protectFace} onChange={(e) => onUpdateCharacter({ protectFace: e.target.checked })} />
                  Protect Face
                </label>
              </div>
              {(
                [
                  ['smile', 'Smile', -1, 1],
                  ['browRaise', 'Brow Raise', -1, 1],
                  ['blink', 'Eye Blink', 0, 1],
                  ['eyeLookX', 'Eye Look X', -1, 1],
                  ['eyeLookY', 'Eye Look Y', -1, 1],
                  ['jawOpen', 'Jaw Open', 0, 1],
                ] as const
              ).map(([k, lbl, mn, mx]) => (
                <label key={k} className="grid grid-cols-[68px_1fr_32px] items-center gap-1.5 text-[10px]">
                  <span className="text-[#B8BDC4]">{lbl}</span>
                  <input type="range" min={mn} max={mx} step={0.05} value={char.morphs[k]} onChange={(e) => onUpdateMorphs({ [k]: Number(e.target.value) })} />
                  <span className="font-mono tabular-nums text-right text-[#D6B64C]">{char.morphs[k].toFixed(2)}</span>
                </label>
              ))}
            </div>

            {/* Mirror Pose & IK/FK Switches */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5 text-[10px]">
              <div className="font-semibold text-[#B8BDC4]">Mirror Pose & IK / FK Limbs</div>
              <div className="grid grid-cols-3 gap-1">
                <button type="button" onClick={() => onUpdatePose(mirrorPoseLR(char.pose, 'LtoR'))} className="border border-[#3E434B] bg-[#22252A] py-1 hover:text-[#D6B64C]">L → R</button>
                <button type="button" onClick={() => onUpdatePose(mirrorPoseLR(char.pose, 'RtoL'))} className="border border-[#3E434B] bg-[#22252A] py-1 hover:text-[#D6B64C]">R → L</button>
                <button type="button" onClick={() => onUpdatePose(mirrorPoseLR(char.pose, 'swap'))} className="border border-[#3E434B] bg-[#22252A] py-1 hover:text-[#D6B64C]">Swap</button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(['arm_l', 'arm_r', 'leg_l', 'leg_r'] as const).map((limb) => (
                  <label key={limb} className="flex items-center justify-between border border-[#3E434B] bg-[#202226] px-1.5 py-1">
                    <span className="uppercase">{limb.replace('_', ' ')}</span>
                    <button
                      type="button"
                      aria-label={`${limb.replace('_', ' ')} ${char.ikEnabled[limb] ? 'IK' : 'FK'} mode`}
                      onClick={() =>
                        onUpdateCharacter({
                          ikEnabled: { ...char.ikEnabled, [limb]: !char.ikEnabled[limb] },
                        })
                      }
                      className={`px-1.5 py-0.5 text-[9px] font-mono border ${
                        char.ikEnabled[limb] ? 'border-[#D6B64C] text-[#D6B64C] bg-[#30343A]' : 'border-[#3E434B] text-[#8E949E]'
                      }`}
                    >
                      {char.ikEnabled[limb] ? 'IK' : 'FK'}
                    </button>
                  </label>
                ))}
              </div>
            </div>

            {/* Custom Bone Manager */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5 text-[10px]">
              <div className="font-semibold text-[#B8BDC4]">Custom Bones ({(char.customBones || []).length})</div>
              <div className="flex gap-1">
                <input
                  type="text"
                  aria-label="Custom bone name"
                  value={newBoneName}
                  onChange={(e) => setNewBoneName(e.target.value)}
                  className="flex-1 border border-[#3E434B] bg-[#1E2126] px-1.5 py-1 text-[10px]"
                  placeholder="Bone name…"
                />
                <button
                  type="button"
                  aria-label="Add custom bone"
                  onClick={() => {
                    const b: BoneDef = {
                      id: `bone_${Date.now()}`,
                      name: newBoneName.trim() || 'Custom Bone',
                      parentId: selectedBone.id,
                      poseKey: 'torsoRot' as keyof CharacterRigPose,
                      length: 26,
                      minDeg: -90,
                      maxDeg: 90,
                      color: '#D6B64C',
                      locked: false,
                      visible: true,
                    };
                    onUpdateCharacter({
                      customBones: [...(char.customBones || []), b],
                      customBonePose: { ...customBonePose, [b.id]: 0 },
                    });
                    onSelectBone(b.id);
                    onNotify(`Added custom bone "${b.name}" parented to ${selectedBone.name}.`, 'info');
                  }}
                  className="bg-[#D6B64C] px-2 py-1 text-[#181A1D] font-semibold"
                >
                  + Bone
                </button>
              </div>
              {(char.customBones || []).map((cb) => {
                const parentName = allBones.find((bone) => bone.id === cb.parentId)?.name ?? 'Root';
                return (
                  <div key={cb.id} className="flex items-center justify-between gap-1 border border-[#3E434B] bg-[#202226] px-1.5 py-1">
                    <button
                      type="button"
                      aria-label={`Select custom bone ${cb.name}`}
                      onClick={() => onSelectBone(cb.id)}
                      className={`min-w-0 flex-1 text-left ${selectedBoneKey === cb.id ? 'text-[#D6B64C]' : 'text-[#B8BDC4]'}`}
                    >
                      <span className="block truncate">{cb.name}</span>
                      <span className="block truncate text-[9px] text-[#8E949E]">↳ {parentName} · {(customBonePose[cb.id] ?? 0).toFixed(0)}°</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete custom bone ${cb.name}`}
                      onClick={() => {
                        const remaining = (char.customBones || [])
                          .filter((bone) => bone.id !== cb.id)
                          .map((bone) => bone.parentId === cb.id ? { ...bone, parentId: cb.parentId } : bone);
                        const nextPose = { ...customBonePose };
                        delete nextPose[cb.id];
                        onUpdateCharacter({ customBones: remaining, customBonePose: nextPose });
                        if (selectedBoneKey === cb.id) onSelectBone(cb.parentId ?? 'torsoRot');
                      }}
                      className="text-[#E07A5F] hover:text-red-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Skin Weight Controls */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5 text-[10px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#B8BDC4]">Skin Weights</span>
                <div className="flex gap-1">
                  <button type="button" data-testid="smooth-skin-weights" onClick={() => onUpdateCharacter({ boneWeights: smoothSkinWeights(char.boneWeights, char.protectFace) })} className="border border-[#3E434B] px-1 py-0.5 hover:text-[#D6B64C]">Smooth</button>
                  <button type="button" onClick={() => onUpdateCharacter({ boneWeights: mirrorSkinWeightsLR(char.boneWeights) })} className="border border-[#3E434B] px-1 py-0.5 hover:text-[#D6B64C]">Mirror</button>
                  <button type="button" onClick={() => onUpdateCharacter({ boneWeights: normalizeSkinWeights(char.boneWeights) })} className="border border-[#3E434B] px-1 py-0.5 hover:text-[#D6B64C]">Norm</button>
                </div>
              </div>
              {Object.entries(char.boneWeights).map(([part, w]) => (
                <label key={part} className="grid grid-cols-[54px_1fr_32px] items-center gap-1.5">
                  <span className="text-[#9AA2AE] uppercase text-[9px]">{part.replace('_', ' ')}</span>
                  <input
                    type="range"
                    aria-label={`Skin weight ${part}`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={w}
                    disabled={part === 'head' && char.protectFace}
                    onChange={(e) =>
                      onUpdateCharacter({ boneWeights: { ...char.boneWeights, [part]: Number(e.target.value) } })
                    }
                  />
                  <span className="font-mono text-right">{Math.round(w * 100)}%</span>
                </label>
              ))}
            </div>

            {/* Smart Bone Drivers */}
            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5 text-[10px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#B8BDC4]">Smart Bone Drivers</span>
                <button
                  type="button"
                  onClick={() => {
                    const drv: SmartBoneDriver = {
                      id: `sbd_${Date.now()}`,
                      name: `${selectedBone.name} → Smile`,
                      sourceBoneKey: selectedBoneIsCustom ? selectedBone.id : selectedBone.poseKey,
                      triggerMinDeg: 0,
                      triggerMaxDeg: 45,
                      targetMorphKey: 'smile',
                      targetValue: 0.7,
                      enabled: true,
                    };
                    onUpdateCharacter({ smartBoneDrivers: [...(char.smartBoneDrivers || []), drv] });
                  }}
                  className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 hover:text-[#D6B64C]"
                >
                  + Driver
                </button>
              </div>
              {(char.smartBoneDrivers || []).map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-1 border border-[#3E434B] bg-[#202226] px-1.5 py-1">
                  <label className="flex items-center gap-1 truncate">
                    <input
                      type="checkbox"
                      checked={d.enabled}
                      onChange={(e) =>
                        onUpdateCharacter({
                          smartBoneDrivers: (char.smartBoneDrivers || []).map((x) =>
                            x.id === d.id ? { ...x, enabled: e.target.checked } : x
                          ),
                        })
                      }
                    />
                    <span className="truncate">{d.name}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCharacter({
                        smartBoneDrivers: (char.smartBoneDrivers || []).filter((x) => x.id !== d.id),
                      })
                    }
                    className="text-[#E07A5F]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'layers' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-[#F4F5F6] flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-[#D6B64C]" /> Layer Stack
              </span>
              <button
                type="button"
                onClick={() => onAddLayer('vector')}
                className="flex items-center gap-0.5 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:bg-[#383D44]"
              >
                <Plus className="h-3 w-3" /> Vector
              </button>
            </div>
            <div className="space-y-1">
              {project.layers.map((layer) => (
                <div key={layer.id} className="border border-[#3E434B] bg-[#22252A] p-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate font-medium text-[#F4F5F6]">{layer.name}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                        onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible })}
                      >
                        {layer.visible ? <Eye className="h-3.5 w-3.5 text-[#B8BDC4]" /> : <EyeOff className="h-3.5 w-3.5 text-[#E07A5F]" />}
                      </button>
                      <button type="button" onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}>
                        {layer.locked ? <Lock className="h-3.5 w-3.5 text-[#D6B64C]" /> : <Unlock className="h-3.5 w-3.5 text-[#B8BDC4]" />}
                      </button>
                      {layer.kind !== 'character' && (
                        <button type="button" onClick={() => onDeleteLayer(layer.id)} className="text-[#9AA2AE] hover:text-[#E07A5F]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="text-[#9AA2AE]">Opacity</span>
                    <input type="range" min={0} max={1} step={0.05} value={layer.opacity} onChange={(e) => onUpdateLayer(layer.id, { opacity: Number(e.target.value) })} className="flex-1" />
                    <span className="font-mono tabular-nums w-8 text-right">{Math.round(layer.opacity * 100)}%</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Imported Media Items (Video, Audio, Docs) */}
            {project.mediaItems && project.mediaItems.length > 0 && (
              <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
                <div className="text-[10.5px] font-semibold text-[#F4F5F6]">Imported Media</div>
                {project.mediaItems.map((item) => (
                  <div key={item.id} data-testid={`media-item-${item.id}`} data-media-name={item.name} className="border border-[#3E434B] bg-[#22252A] p-2 space-y-1">
                    <div className="flex items-center justify-between gap-1 text-[10.5px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {item.kind === 'video' ? (
                          <Film className="h-3 w-3 shrink-0 text-[#5FA8D3]" />
                        ) : item.kind === 'audio' ? (
                          <Music className="h-3 w-3 shrink-0 text-[#D6B64C]" />
                        ) : (
                          <FileText className="h-3 w-3 shrink-0 text-[#9AA2AE]" />
                        )}
                        <span className="truncate text-[#F4F5F6]" title={item.name}>
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(item.kind === 'video' || item.kind === 'audio') && onUpdateMediaItem && (
                          <button
                            type="button"
                            onClick={() => onUpdateMediaItem(item.id, { muted: !item.muted })}
                            title={item.muted ? 'Unmute' : 'Mute'}
                          >
                            {item.muted ? <VolumeX className="h-3 w-3 text-[#E07A5F]" /> : <Volume2 className="h-3 w-3 text-[#B8BDC4]" />}
                          </button>
                        )}
                        {item.kind === 'video' && onUpdateMediaItem && (
                          <button
                            type="button"
                            onClick={() => onUpdateMediaItem(item.id, { visible: !item.visible })}
                            title={item.visible ? 'Hide video' : 'Show video'}
                          >
                            {item.visible ? <Eye className="h-3 w-3 text-[#B8BDC4]" /> : <EyeOff className="h-3 w-3 text-[#E07A5F]" />}
                          </button>
                        )}
                        {onDeleteMediaItem && (
                          <button
                            type="button"
                            onClick={() => onDeleteMediaItem(item.id)}
                            className="text-[#9AA2AE] hover:text-[#E07A5F]"
                            title="Remove media item"
                            data-testid={`delete-media-${item.id}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[9.5px] font-mono text-[#8C939E]">
                      <span className="uppercase">{item.kind}</span>
                      {item.durationSec !== undefined && <span>{item.durationSec.toFixed(1)}s</span>}
                    </div>
                    {item.kind === 'video' && onUpdateMediaItem && (
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-[#9AA2AE]">Opacity</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={item.opacity}
                          onChange={(e) => onUpdateMediaItem(item.id, { opacity: Number(e.target.value) })}
                          className="flex-1"
                        />
                        <span className="font-mono tabular-nums w-8 text-right">{Math.round(item.opacity * 100)}%</span>
                      </div>
                    )}
                    {item.notes && <div className="text-[9.5px] text-[#8C939E] leading-snug">{item.notes}</div>}
                  </div>
                ))}
              </div>
            )}

            {/* Selected Shape Properties */}
            {selectedShape && (
              <div className="border-t border-[#3E434B] pt-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-[#D6B64C]">Selected Vector Shape</span>
                  <button type="button" onClick={() => onDeleteShape(selectedShape.id)} className="text-[#E07A5F] text-[10px] hover:underline">
                    Delete
                  </button>
                </div>
                {selectedShape.type !== 'text' && (
                  <div className="flex items-center justify-between border border-[#3E434B] bg-[#22252A] px-2 py-1 text-[10px]">
                    <span className="font-mono text-[#9AA2AE]">
                      {selectedShape.points?.length || 0} nodes · {selectedShape.closed ? 'Closed' : 'Open'}
                    </span>
                    {onSwitchToSelectPoints && (
                      <button
                        type="button"
                        onClick={onSwitchToSelectPoints}
                        className="flex items-center gap-1 border border-[#D6B64C]/50 bg-[#30343A] px-1.5 py-0.5 text-[9.5px] text-[#D6B64C] hover:bg-[#383D44]"
                      >
                        <MousePointerClick className="h-2.5 w-2.5" /> Edit Points
                      </button>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <label className="space-y-0.5">
                    <span className="text-[#9AA2AE]">Fill</span>
                    <input type="color" value={selectedShape.fill === 'none' ? '#ffffff' : selectedShape.fill} onChange={(e) => onUpdateShape(selectedShape.id, { fill: e.target.value })} className="h-5 w-full bg-transparent" />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[#9AA2AE]">Stroke</span>
                    <input type="color" value={selectedShape.stroke === 'none' ? '#000000' : selectedShape.stroke} onChange={(e) => onUpdateShape(selectedShape.id, { stroke: e.target.value })} className="h-5 w-full bg-transparent" />
                  </label>
                </div>
                <label className="grid grid-cols-[60px_1fr_30px] items-center gap-1.5 text-[10px]">
                  <span className="text-[#9AA2AE]">Width</span>
                  <input type="range" min={0} max={24} value={selectedShape.strokeWidth} onChange={(e) => onUpdateShape(selectedShape.id, { strokeWidth: Number(e.target.value) })} />
                  <span className="font-mono tabular-nums text-right">{selectedShape.strokeWidth}</span>
                </label>
                <label className="grid grid-cols-[60px_1fr_30px] items-center gap-1.5 text-[10px]">
                  <span className="text-[#9AA2AE]">Opacity</span>
                  <input type="range" min={0.1} max={1} step={0.05} value={selectedShape.opacity} onChange={(e) => onUpdateShape(selectedShape.id, { opacity: Number(e.target.value) })} />
                  <span className="font-mono tabular-nums text-right">{selectedShape.opacity.toFixed(1)}</span>
                </label>
                {onKeyObjectTransform && (
                  <div className="grid grid-cols-3 gap-1 text-[9.5px]">
                    <button
                      type="button"
                      onClick={() => onKeyObjectTransform('shape', selectedShape.id, 'x', selectedShape.x, `${selectedShape.name} X`)}
                      className="border border-[#D6B64C]/50 bg-[#22252A] py-1 text-[#D6B64C] hover:bg-[#30343A]"
                    >
                      Key X
                    </button>
                    <button
                      type="button"
                      onClick={() => onKeyObjectTransform('shape', selectedShape.id, 'y', selectedShape.y, `${selectedShape.name} Y`)}
                      className="border border-[#D6B64C]/50 bg-[#22252A] py-1 text-[#D6B64C] hover:bg-[#30343A]"
                    >
                      Key Y
                    </button>
                    <button
                      type="button"
                      onClick={() => onKeyObjectTransform('shape', selectedShape.id, 'rotation', selectedShape.rotation, `${selectedShape.name} Rot`)}
                      className="border border-[#D6B64C]/50 bg-[#22252A] py-1 text-[#D6B64C] hover:bg-[#30343A]"
                    >
                      Key Rot
                    </button>
                  </div>
                )}
                {renderBehaviorControls(
                  selectedShape.behavior,
                  (next) =>
                    onUpdateShape(selectedShape.id, {
                      behavior: next,
                      grounded: next.grounded,
                      unglued: next.unglued,
                      parentId: next.parentId,
                      followGoalId: next.followGoalId,
                      followStrength: next.followStrength,
                    }),
                  selectedShape.id
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'scene' && (
          <div className="space-y-3">
            <div data-testid="scene-character-roster" className="border border-[#3E434B] bg-[#22252A] p-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-[#F4F5F6]">Characters in Scene ({1 + (project.scene.extraCharacters || []).length})</span>
                <span className="text-[9px] text-[#8C939E]">Independent rigs</span>
              </div>
              <div className="space-y-1">
                <button
                  type="button"
                  data-testid={`scene-character-row-${project.character.id}`}
                  data-selected={selectedCharacterId === project.character.id ? 'true' : 'false'}
                  aria-pressed={selectedCharacterId === project.character.id}
                  onClick={() => onSelectSceneCharacter(project.character.id)}
                  className={`w-full flex items-center justify-between border px-2 py-1.5 text-left text-[10.5px] ${selectedCharacterId === project.character.id ? 'border-[#D6B64C] bg-[#363B43] text-[#D6B64C]' : 'border-[#3E434B] bg-[#1E2126] text-[#B8BDC4]'}`}
                >
                  <span className="truncate">{project.character.name}</span>
                  <span className="shrink-0 text-[9px] text-[#8C939E]">Primary</span>
                </button>
                {(project.scene.extraCharacters || []).map((sceneCharacter, index) => (
                  <div key={sceneCharacter.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid={`scene-character-row-${sceneCharacter.id}`}
                      data-selected={selectedCharacterId === sceneCharacter.id ? 'true' : 'false'}
                      aria-pressed={selectedCharacterId === sceneCharacter.id}
                      onClick={() => onSelectSceneCharacter(sceneCharacter.id)}
                      className={`min-w-0 flex-1 flex items-center justify-between border px-2 py-1.5 text-left text-[10.5px] ${selectedCharacterId === sceneCharacter.id ? 'border-[#D6B64C] bg-[#363B43] text-[#D6B64C]' : 'border-[#3E434B] bg-[#1E2126] text-[#B8BDC4]'}`}
                    >
                      <span className="truncate">{sceneCharacter.name || `Character ${index + 2}`}</span>
                      <span className="shrink-0 text-[9px] text-[#8C939E]">Rigged</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`scene-character-delete-${sceneCharacter.id}`}
                      title={`Delete ${sceneCharacter.name}`}
                      aria-label={`Delete ${sceneCharacter.name}`}
                      onClick={() => onDeleteSceneCharacter(sceneCharacter.id)}
                      className="shrink-0 border border-[#3E434B] px-1.5 py-1.5 text-[#E07A5F] hover:bg-[#3A2B2B]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                data-testid="scene-character-add"
                onClick={onAddSceneCharacter}
                className="w-full border border-dashed border-[#8A7440] bg-[#2D2A21] px-2 py-1.5 text-[10px] font-semibold text-[#D6B64C] hover:bg-[#393323]"
              >
                <Plus className="inline h-3 w-3 mr-1" /> Add Character Copy
              </button>
              <p className="text-[9px] leading-relaxed text-[#8C939E]">Select a character to edit its own appearance, bones, weights and animation. The primary character cannot be deleted.</p>
            </div>

            <div className="border border-[#3E434B] bg-[#22252A] p-2 space-y-2">
              <div className="text-[10.5px] font-semibold text-[#F4F5F6]">Selected Character Placement</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[9px] text-[#9AA2AE]">
                  Scene X
                  <input
                    data-testid="scene-character-position-x"
                    type="number"
                    step="1"
                    value={char.pose.rootX ?? 0}
                    onChange={(event) => onUpdatePose({ rootX: Number(event.target.value) })}
                    className="w-full border border-[#3E434B] bg-[#1E2126] px-2 py-1 text-[10px] text-[#F4F5F6]"
                  />
                </label>
                <label className="space-y-1 text-[9px] text-[#9AA2AE]">
                  Scene Y
                  <input
                    data-testid="scene-character-position-y"
                    type="number"
                    step="1"
                    value={char.pose.rootY ?? 0}
                    onChange={(event) => onUpdatePose({ rootY: Number(event.target.value) })}
                    className="w-full border border-[#3E434B] bg-[#1E2126] px-2 py-1 text-[10px] text-[#F4F5F6]"
                  />
                </label>
              </div>
              <p className="text-[9px] text-[#8C939E]">Each character keeps its own scene position and root animation.</p>
            </div>

            <div className="border border-[#3E434B] bg-[#22252A] p-2 space-y-1.5">
              <label className="block space-y-1 text-[9px] text-[#9AA2AE]">
                Lip-sync Audio Source
                <select
                  data-testid="scene-character-audio-source"
                  value={char.audioMediaItemId === undefined
                    ? (char.id === project.character.id ? (project.audio.mediaItemId || (project.audio.markers.length ? '__project_audio__' : '')) : '')
                    : (char.audioMediaItemId || '')}
                  onChange={(event) => onUpdateCharacter({ audioMediaItemId: event.target.value || null })}
                  className="w-full border border-[#3E434B] bg-[#1E2126] px-2 py-1.5 text-[10px] text-[#F4F5F6]"
                >
                  <option value="">No audio source</option>
                  {(project.audio.mediaItemId || project.audio.markers.length > 0 || char.audioMediaItemId === '__project_audio__') && (
                    <option value={char.audioMediaItemId === '__project_audio__' ? '__project_audio__' : (project.audio.mediaItemId || '__project_audio__')}>
                      {project.audio.fileName || 'Current project audio'}
                    </option>
                  )}
                  {char.audioMediaItemId && char.audioMediaItemId !== project.audio.mediaItemId && char.audioMediaItemId !== '__project_audio__' && (
                    <option value={char.audioMediaItemId}>Other audio source ({char.audioMediaItemId})</option>
                  )}
                </select>
              </label>
              <p className="text-[9px] text-[#8C939E]">Audio markers are evaluated only for characters bound to this source.</p>
            </div>

            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold text-[#B8BDC4]">Environment Backdrop</span>
              <select
                value={project.scene.backgroundType}
                onChange={(e) => onUpdateScene({ backgroundType: e.target.value as StudioProject['scene']['backgroundType'] })}
                className="w-full border border-[#3E434B] bg-[#1E2126] px-2 py-1 text-[11px]"
              >
                <option value="savanna">African Savanna Sunset</option>
                <option value="city">Modern City Skyline</option>
                <option value="classroom">School Classroom</option>
                <option value="space">Deep Space & Stars</option>
                <option value="studio">Neutral Studio Grey</option>
                <option value="gradient">Custom Gradient</option>
                <option value="solid">Solid Color</option>
              </select>
            </label>

            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#B8BDC4]">3-Camera Rig</div>
              <div className="grid grid-cols-3 gap-1">
                {project.scene.cameras.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onUpdateScene({ activeCameraId: cam.id })}
                    className={`border py-1 text-[10px] ${
                      project.scene.activeCameraId === cam.id ? 'border-[#D6B64C] bg-[#363B43] text-[#D6B64C]' : 'border-[#3E434B] bg-[#22252A] text-[#B8BDC4]'
                    }`}
                  >
                    {cam.name.replace(' Cam', '').replace(' Camera', '')}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#B8BDC4]">Particle & VFX Engine</div>
              <select
                value={project.scene.activeVfx}
                onChange={(e) => onUpdateScene({ activeVfx: e.target.value as ParticleEffectType })}
                className="w-full border border-[#3E434B] bg-[#1E2126] px-2 py-1 text-[11px]"
              >
                <option value="none">None</option>
                <option value="rain">Rain Storm</option>
                <option value="snow">Snowfall</option>
                <option value="sparks">Golden Sparks</option>
                <option value="fire">Fire Embers</option>
                <option value="explosion">Explosion Burst</option>
                <option value="wind">Wind Gusts</option>
                <option value="smoke">Soft Smoke</option>
                <option value="leaves">Windblown Leaves</option>
                <option value="magic">Magic Particles</option>
                <option value="bubbles">Floating Bubbles</option>
                <option value="dust">Atmospheric Dust</option>
                <option value="stars">Twinkling Stars</option>
              </select>
              <label className="grid grid-cols-[62px_1fr_30px] items-center gap-1.5 text-[10px]">
                <span className="text-[#9AA2AE]">Intensity</span>
                <input type="range" min={10} max={100} value={project.scene.vfxIntensity} onChange={(e) => onUpdateScene({ vfxIntensity: Number(e.target.value) })} />
                <span className="font-mono tabular-nums text-right">{project.scene.vfxIntensity}</span>
              </label>
              <label className="grid grid-cols-[62px_1fr_30px] items-center gap-1.5 text-[10px]">
                <span className="text-[#9AA2AE]">Wind</span>
                <input type="range" min={-50} max={50} value={project.scene.vfxWind} onChange={(e) => onUpdateScene({ vfxWind: Number(e.target.value) })} />
                <span className="font-mono tabular-nums text-right">{project.scene.vfxWind}</span>
              </label>
            </div>

            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#B8BDC4]">Viewport Grounding (No Floating)</div>
              <label className="flex items-center gap-1.5 text-[10px] text-[#B8BDC4]">
                <input
                  type="checkbox"
                  checked={project.settings.autoGroundAssets !== false}
                  onChange={(e) => onUpdateSettings?.({ autoGroundAssets: e.target.checked })}
                />
                Auto-ground every placed asset to floor
              </label>
              <label className="grid grid-cols-[62px_1fr_34px] items-center gap-1.5 text-[10px]">
                <span className="text-[#9AA2AE]">Ground Y</span>
                <input
                  type="range"
                  min={80}
                  max={260}
                  value={project.settings.groundY ?? 190}
                  onChange={(e) => onUpdateSettings?.({ groundY: Number(e.target.value) })}
                />
                <span className="font-mono tabular-nums text-right">{project.settings.groundY ?? 190}</span>
              </label>
            </div>

            {/* Scene Props List + Selected Prop Behavior Inspector */}
            {project.scene.props.length > 0 && (
              <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
                <div data-testid="scene-props-header" data-count={project.scene.props.length} className="text-[10.5px] font-semibold text-[#B8BDC4]">Scene Props ({project.scene.props.length})</div>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {project.scene.props.map((pr) => (
                    <div
                      key={pr.id}
                      data-testid={`scene-prop-row-${pr.id}`}
                      onClick={() => onSelectProp?.(pr.id)}
                      className={`flex items-center justify-between border px-1.5 py-1 text-[10px] cursor-pointer ${
                        selectedPropId === pr.id
                          ? 'border-[#D6B64C] bg-[#363B43] text-[#D6B64C]'
                          : 'border-[#3E434B] bg-[#22252A] text-[#B8BDC4]'
                      }`}
                    >
                      <span className="truncate">{pr.name}</span>
                      {onDeleteProp && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProp(pr.id);
                          }}
                          className="text-[#E07A5F] hover:text-red-300"
                          title="Delete prop & its animations"
                          data-testid={`delete-prop-${pr.id}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {selectedProp && onUpdateProp && (
                  <div className="border border-[#3E434B] bg-[#22252A] p-2 space-y-1.5">
                    <div className="text-[10px] font-semibold text-[#D6B64C] truncate">{selectedProp.name}</div>
                    <label className="grid grid-cols-[54px_1fr_32px] items-center gap-1 text-[10px]">
                      <span className="text-[#9AA2AE]">Scale</span>
                      <input type="range" min={0.2} max={3} step={0.05} value={selectedProp.scale} onChange={(e) => onUpdateProp(selectedProp.id, { scale: Number(e.target.value) })} />
                      <span className="font-mono text-right">{selectedProp.scale.toFixed(2)}</span>
                    </label>
                    <label className="grid grid-cols-[54px_1fr_32px] items-center gap-1 text-[10px]">
                      <span className="text-[#9AA2AE]">Rot</span>
                      <input type="range" min={-180} max={180} value={selectedProp.rotation} onChange={(e) => onUpdateProp(selectedProp.id, { rotation: Number(e.target.value) })} />
                      <span className="font-mono text-right">{selectedProp.rotation}°</span>
                    </label>
                    {onKeyObjectTransform && (
                      <div className="grid grid-cols-3 gap-1 text-[9.5px]">
                        <button type="button" onClick={() => onKeyObjectTransform('prop', selectedProp.id, 'x', selectedProp.x, `${selectedProp.name} X`)} className="border border-[#D6B64C]/50 py-0.5 text-[#D6B64C]">Key X</button>
                        <button type="button" onClick={() => onKeyObjectTransform('prop', selectedProp.id, 'y', selectedProp.y, `${selectedProp.name} Y`)} className="border border-[#D6B64C]/50 py-0.5 text-[#D6B64C]">Key Y</button>
                        <button type="button" onClick={() => onKeyObjectTransform('prop', selectedProp.id, 'rotation', selectedProp.rotation, `${selectedProp.name} Rot`)} className="border border-[#D6B64C]/50 py-0.5 text-[#D6B64C]">Key Rot</button>
                      </div>
                    )}
                    {renderBehaviorControls(
                      selectedProp.behavior,
                      (next) =>
                        onUpdateProp(selectedProp.id, {
                          behavior: next,
                          grounded: next.grounded,
                          unglued: next.unglued,
                          parentId: next.parentId,
                          followGoalId: next.followGoalId,
                          followStrength: next.followStrength,
                        }),
                      selectedProp.id
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-[#3E434B] pt-2.5 space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#B8BDC4]">Compositing Color Grade</div>
              <label className="grid grid-cols-[62px_1fr_34px] items-center gap-1.5 text-[10px]">
                <span className="text-[#9AA2AE]">Brightness</span>
                <input type="range" min={60} max={140} value={project.scene.brightness} onChange={(e) => onUpdateScene({ brightness: Number(e.target.value) })} />
                <span className="font-mono tabular-nums text-right">{project.scene.brightness}%</span>
              </label>
              <label className="grid grid-cols-[62px_1fr_34px] items-center gap-1.5 text-[10px]">
                <span className="text-[#9AA2AE]">Contrast</span>
                <input type="range" min={60} max={140} value={project.scene.contrast} onChange={(e) => onUpdateScene({ contrast: Number(e.target.value) })} />
                <span className="font-mono tabular-nums text-right">{project.scene.contrast}%</span>
              </label>
              <label className="grid grid-cols-[62px_1fr_34px] items-center gap-1.5 text-[10px]">
                <span className="text-[#9AA2AE]">Saturation</span>
                <input type="range" min={0} max={160} value={project.scene.saturation} onChange={(e) => onUpdateScene({ saturation: Number(e.target.value) })} />
                <span className="font-mono tabular-nums text-right">{project.scene.saturation}%</span>
              </label>
            </div>
          </div>
        )}

        {tab === 'ai' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-[#F4F5F6] text-[11px]">
              <Sparkles className="h-3.5 w-3.5 text-[#D6B64C]" /> Character Prompt Director
            </div>
            <p className="text-[10.5px] text-[#9AA2AE] leading-relaxed">
              Describe a character in natural language. Uses server-side Gemini when configured, or the explicit offline keyword parser.
            </p>
            <textarea
              rows={4}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. A tall young African man with dark brown skin, short locs, a blue blazer, black trousers, white sneakers, and a friendly smile."
              className="w-full border border-[#3E434B] bg-[#1C1F23] p-2 text-[11px] text-[#F4F5F6] resize-none"
            />
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                disabled={aiBusy || !aiPrompt.trim()}
                onClick={handleRunAiDirector}
                className="w-full bg-[#D6B64C] py-1.5 text-[11px] font-semibold text-[#181A1D] hover:bg-[#E5C965] disabled:opacity-50"
              >
                {aiBusy ? 'Analyzing with Gemini…' : 'Generate via Gemini AI'}
              </button>
              <button
                type="button"
                disabled={!aiPrompt.trim()}
                onClick={handleLocalParse}
                className="w-full border border-[#3E434B] bg-[#30343A] py-1.5 text-[11px] text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-50"
              >
                Run Local Keyword Parser (Offline)
              </button>
            </div>
            {aiStatus && (
              <div className="border border-[#3E434B] bg-[#202226] p-2 text-[10.5px] text-[#B8BDC4]">
                {aiStatus}
              </div>
            )}
          </div>
        )}

        {tab === 'node' && (
          <div className="-m-2.5 h-[calc(100%+20px)]">
            <NodeGraphPanel
              character={char}
              selectedBoneKey={selectedBoneKey}
              onSelectBone={onSelectBone}
              compact
            />
          </div>
        )}
      </div>
    </div>
  );
};
