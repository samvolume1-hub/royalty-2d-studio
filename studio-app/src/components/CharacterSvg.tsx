import React from 'react';
import {
  AnchorId,
  CharacterSpec,
  SmartAttachment,
  TurnaroundView,
  VisemeId,
} from '../types/studio';
import { applySkinWeightToRotation, computeCharacterGeometry, computeCustomBoneSegments, computeSmartFitScale } from '../services/rigMath';

interface CharacterSvgProps {
  character: CharacterSpec;
  view?: TurnaroundView;
  showBones?: boolean;
  showAnchors?: boolean;
  showWeightHeatmap?: boolean;
  selectedBoneKey?: string | null;
  selectedPartId?: string | null;
  opacity?: number;
  tintColor?: string;
  onSelectBone?: (boneKey: string) => void;
  onSelectPart?: (partId: string) => void;
}

function darkenHex(hex: string, amount = 0.16): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function lightenHex(hex: string, amount = 0.18): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.round(((num >> 16) & 255) + (255 - ((num >> 16) & 255)) * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 255) + (255 - ((num >> 8) & 255)) * amount));
  const b = Math.min(255, Math.round((num & 255) + (255 - (num & 255)) * amount));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function renderMouth(
  viseme: VisemeId,
  expression: CharacterSpec['expression'],
  smile: number,
  jawOpen: number,
  lineColor: string,
  skinShadow: string,
  xShift: number
) {
  const y = 18;
  // Active lip-sync visemes override neutral mouth when not Rest
  if (viseme !== 'Rest') {
    switch (viseme) {
      case 'AI':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <path d="M-11 -2 Q0 -4 11 -2 Q9 10 0 11 Q-9 10 -11 -2 Z" fill="#632624" stroke={lineColor} strokeWidth="1.6" />
            <rect x="-7" y="-2" width="14" height="3.2" rx="1" fill="#F4F2EE" />
            <ellipse cx="0" cy="7.5" rx="5.5" ry="2.6" fill="#C96461" />
          </g>
        );
      case 'E':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <path d="M-12 -1 Q0 -3 12 -1 Q10 6 0 6.5 Q-10 6 -12 -1 Z" fill="#632624" stroke={lineColor} strokeWidth="1.5" />
            <rect x="-9" y="-1" width="18" height="3.2" rx="1" fill="#F4F2EE" />
          </g>
        );
      case 'O':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <ellipse cx="0" cy="3" rx="6.5" ry="8" fill="#592220" stroke={lineColor} strokeWidth="1.7" />
            <ellipse cx="0" cy="7" rx="3.8" ry="2" fill="#C96461" />
          </g>
        );
      case 'U':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <ellipse cx="0" cy="3" rx="4.5" ry="5.5" fill="#592220" stroke={lineColor} strokeWidth="1.7" />
          </g>
        );
      case 'FV':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <path d="M-10 0 Q0 -1 10 0 Q8 5 0 5 Q-8 5 -10 0 Z" fill="#7D3B38" stroke={lineColor} strokeWidth="1.5" />
            <rect x="-6.5" y="0" width="13" height="2.6" rx="1" fill="#F4F2EE" />
          </g>
        );
      case 'L':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <path d="M-10 -1 Q0 -3 10 -1 Q8 7 0 7.5 Q-8 7 -10 -1 Z" fill="#632624" stroke={lineColor} strokeWidth="1.5" />
            <path d="M-5 5 Q0 0 5 5" fill="#D16F6B" />
          </g>
        );
      case 'MBP':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <path d="M-10 2 Q0 1.5 10 2" fill="none" stroke={lineColor} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M-6 4.8 Q0 6.2 6 4.8" fill="none" stroke={skinShadow} strokeWidth="1.1" strokeLinecap="round" />
          </g>
        );
      case 'WQ':
        return (
          <g transform={`translate(${xShift}, ${y})`}>
            <ellipse cx="0" cy="2.5" rx="5.2" ry="4.5" fill="#592220" stroke={lineColor} strokeWidth="1.6" />
          </g>
        );
    }
  }

  if (expression === 'laugh' || jawOpen > 0.4) {
    const openH = 7 + jawOpen * 6;
    return (
      <g transform={`translate(${xShift}, ${y - 1})`}>
        <path d={`M-13 -1 Q0 -3 13 -1 Q10 ${openH} 0 ${openH + 2} Q-10 ${openH} -13 -1 Z`} fill="#632624" stroke={lineColor} strokeWidth="1.6" />
        <rect x="-9" y="-1" width="18" height="3.2" rx="1" fill="#F4F2EE" />
        <ellipse cx="0" cy={openH - 1.5} rx="6" ry="3" fill="#C96461" />
      </g>
    );
  }
  if (expression === 'surprised') {
    return <ellipse cx={xShift} cy={y + 3} rx="6.2" ry="7.4" fill="#592220" stroke={lineColor} strokeWidth="1.7" />;
  }
  if (expression === 'sad') {
    return <path d={`M${xShift - 9} ${y + 5} Q${xShift} ${y - 2} ${xShift + 9} ${y + 5}`} fill="none" stroke={lineColor} strokeWidth="2" strokeLinecap="round" />;
  }
  if (expression === 'angry') {
    return <path d={`M${xShift - 10} ${y + 4} Q${xShift} ${y} ${xShift + 10} ${y + 4}`} fill="none" stroke={lineColor} strokeWidth="2.1" strokeLinecap="round" />;
  }
  if (expression === 'thinking') {
    return <path d={`M${xShift - 8} ${y + 3} Q${xShift + 1} ${y + 1} ${xShift + 8} ${y - 1}`} fill="none" stroke={lineColor} strokeWidth="2" strokeLinecap="round" />;
  }

  const curve = expression === 'happy' || expression === 'proud' ? 6.5 + smile * 4.5 : smile * 7;
  return (
    <g transform={`translate(${xShift}, ${y})`}>
      <path d={`M-10 1 Q0 ${1 + curve} 10 1`} fill="none" stroke={lineColor} strokeWidth="2" strokeLinecap="round" />
      <path d={`M-5 ${4.2 + curve * 0.4} Q0 ${5.6 + curve * 0.45} 5 ${4.2 + curve * 0.4}`} fill="none" stroke={skinShadow} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  );
}

function renderAccessoryOnAnchor(
  att: SmartAttachment,
  character: CharacterSpec,
  headW: number,
  headH: number,
  shoulderW: number,
  torsoH: number,
  view: TurnaroundView,
  lineColor: string
) {
  if (!att.visible) return null;
  const smartScale = att.inheritScale ? computeSmartFitScale(character, att.anchor, att.fitMode) * att.scale : att.scale;
  const transform = `translate(${att.offsetX}, ${att.offsetY}) rotate(${att.rotation}) scale(${smartScale})`;
  const stroke = darkenHex(att.color, 0.35);

  switch (att.accessoryId) {
    case 'glasses':
      if (view === 'back') return null;
      if (view === 'side') {
        return (
          <g key={att.id} transform={transform}>
            <circle cx="14" cy="-2" r="9.5" fill="rgba(220,240,255,0.2)" stroke={lineColor} strokeWidth="2.2" />
            <line x1="5" y1="-2" x2="-16" y2="-4" stroke={lineColor} strokeWidth="2.2" />
          </g>
        );
      }
      return (
        <g key={att.id} transform={transform}>
          <circle cx={view === 'three_quarter' ? -8 : -13} cy="-2" r="10.5" fill="rgba(220,240,255,0.16)" stroke={lineColor} strokeWidth="2.1" />
          <circle cx={view === 'three_quarter' ? 14 : 13} cy="-2" r="10.5" fill="rgba(220,240,255,0.16)" stroke={lineColor} strokeWidth="2.1" />
          <line x1={view === 'three_quarter' ? 2.5 : -2.5} y1="-2" x2={view === 'three_quarter' ? 3.5 : 2.5} y2="-2" stroke={lineColor} strokeWidth="2.1" />
          <line x1={view === 'three_quarter' ? -18.5 : -23.5} y1="-3" x2={-headW * 0.48} y2="-5" stroke={lineColor} strokeWidth="1.8" />
          <line x1={view === 'three_quarter' ? 24.5 : 23.5} y1="-3" x2={headW * 0.48} y2="-5" stroke={lineColor} strokeWidth="1.8" />
        </g>
      );
    case 'earrings_hoop':
      if (view === 'side') {
        return (
          <g key={att.id} transform={transform}>
            <circle cx="-4" cy="11" r="6.5" fill="none" stroke={att.color} strokeWidth="2.6" />
          </g>
        );
      }
      return (
        <g key={att.id} transform={transform}>
          <circle cx={-headW * 0.51} cy="11" r="6.5" fill="none" stroke={att.color} strokeWidth="2.6" />
          <circle cx={headW * 0.51} cy="11" r="6.5" fill="none" stroke={att.color} strokeWidth="2.6" />
        </g>
      );
    case 'hair_bow':
      return (
        <g key={att.id} transform={`translate(${att.offsetX}, ${-headH * 0.48 + att.offsetY}) rotate(${att.rotation}) scale(${smartScale})`}>
          <path d="M0 0 L-16 -10 Q-20 0 -14 9 Z" fill={att.color} stroke={stroke} strokeWidth="1.5" />
          <path d="M0 0 L16 -10 Q20 0 14 9 Z" fill={att.color} stroke={stroke} strokeWidth="1.5" />
          <circle cx="0" cy="0" r="4.5" fill={lightenHex(att.color, 0.18)} stroke={stroke} strokeWidth="1.3" />
        </g>
      );
    case 'cap':
      return (
        <g key={att.id} transform={`translate(${att.offsetX}, ${-headH * 0.34 + att.offsetY}) rotate(${att.rotation}) scale(${smartScale})`}>
          <path d={`M${-headW * 0.52} 6 Q0 ${-headH * 0.42} ${headW * 0.52} 6 Z`} fill={att.color} stroke={stroke} strokeWidth="2" />
          <path
            d={
              view === 'side'
                ? `M${headW * 0.1} 4 L${headW * 0.68} 7 Q${headW * 0.6} 13 ${headW * 0.12} 10 Z`
                : `M${-headW * 0.48} 5 Q0 14 ${headW * 0.48} 5 Q0 2 ${-headW * 0.48} 5 Z`
            }
            fill={darkenHex(att.color, 0.2)}
            stroke={stroke}
            strokeWidth="1.8"
          />
        </g>
      );
    case 'necklace':
      if (view === 'back') return null;
      return (
        <g key={att.id} transform={transform}>
          <path d="M-16 -6 Q0 16 16 -6" fill="none" stroke={att.color} strokeWidth="2.4" />
          <circle cx="0" cy="10" r="4" fill={lightenHex(att.color, 0.25)} stroke={stroke} strokeWidth="1.2" />
        </g>
      );
    case 'scarf':
      return (
        <g key={att.id} transform={transform}>
          <path d="M-24 -6 Q0 12 24 -6 L22 8 Q0 24 -22 8 Z" fill={att.color} stroke={stroke} strokeWidth="1.8" />
          <path d="M6 12 L16 44 L2 46 L-2 14 Z" fill={darkenHex(att.color, 0.12)} stroke={stroke} strokeWidth="1.6" />
        </g>
      );
    case 'backpack': {
      const w = shoulderW * 0.7;
      const h = torsoH * 0.72;
      if (view === 'back') {
        return (
          <g key={att.id} transform={`translate(${att.offsetX}, ${-torsoH * 0.5 + att.offsetY}) rotate(${att.rotation}) scale(${smartScale})`}>
            <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="12" fill={att.color} stroke={stroke} strokeWidth="2.2" />
            <rect x={-w * 0.36} y={h * 0.05} width={w * 0.72} height={h * 0.34} rx="6" fill={lightenHex(att.color, 0.12)} stroke={stroke} strokeWidth="1.6" />
            <path d={`M${-w * 0.18} ${-h / 2} V${-h / 2 - 10} H${w * 0.18} V${-h / 2}`} fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      }
      if (view === 'side') {
        return (
          <g key={att.id} transform={`translate(${-24 + att.offsetX}, ${-torsoH * 0.5 + att.offsetY}) rotate(${att.rotation}) scale(${smartScale})`}>
            <rect x="-24" y={-h / 2} width="32" height={h} rx="11" fill={att.color} stroke={stroke} strokeWidth="2" />
            <rect x="-26" y={h * 0.08} width="14" height={h * 0.32} rx="5" fill={lightenHex(att.color, 0.14)} stroke={stroke} strokeWidth="1.5" />
          </g>
        );
      }
      // Front/3/4 shows shoulder straps nicely
      return (
        <g key={att.id} transform={`translate(${att.offsetX}, ${-torsoH + att.offsetY}) rotate(${att.rotation}) scale(${smartScale})`}>
          <path d={`M${-shoulderW * 0.32} 6 Q${-shoulderW * 0.28} ${torsoH * 0.4} ${-shoulderW * 0.36} ${torsoH * 0.68}`} fill="none" stroke={att.color} strokeWidth="7" strokeLinecap="round" />
          <path d={`M${shoulderW * 0.32} 6 Q${shoulderW * 0.28} ${torsoH * 0.4} ${shoulderW * 0.36} ${torsoH * 0.68}`} fill="none" stroke={att.color} strokeWidth="7" strokeLinecap="round" />
        </g>
      );
    }
    case 'satchel':
      return (
        <g key={att.id} transform={`translate(${att.offsetX}, ${att.offsetY}) rotate(${att.rotation}) scale(${smartScale})`}>
          <line x1={-shoulderW * 0.32} y1={-torsoH * 0.85} x2={shoulderW * 0.28} y2={torsoH * 0.05} stroke={stroke} strokeWidth="4" />
          <rect x={shoulderW * 0.14} y={-2} width="26" height="24" rx="5" fill={att.color} stroke={stroke} strokeWidth="1.8" />
          <path d={`M${shoulderW * 0.14} 2 Q${shoulderW * 0.27} 13 ${shoulderW * 0.4} 2`} fill="none" stroke={stroke} strokeWidth="1.6" />
        </g>
      );
  }
}

export const CharacterSvg: React.FC<CharacterSvgProps> = ({
  character,
  view = 'front',
  showBones = false,
  showAnchors = false,
  showWeightHeatmap = false,
  selectedBoneKey = null,
  selectedPartId = null,
  opacity = 1,
  tintColor,
  onSelectBone,
  onSelectPart,
}) => {
  const g = computeCharacterGeometry(character.proportions);
  const p = character.pose;
  const customBoneSegments = computeCustomBoneSegments(character, view);

  // True 5th turnaround view: Top / Overhead Orthographic projection
  if (view === 'top') {
    const line = tintColor ? tintColor : character.lineColor;
    const lw = character.lineWidth;
    const skin = tintColor ? tintColor : character.skinTone;
    const hair = tintColor ? tintColor : character.hairColor;
    const topCol = tintColor ? tintColor : character.topColor;
    const shoeCol = tintColor ? tintColor : character.shoeColor;
    const hw = g.headW;
    const sw = g.shoulderW;
    return (
      <g
        id={`character_${character.id}_top`}
        opacity={opacity}
        transform={`translate(${p.rootX}, ${p.rootY - 40}) rotate(${p.pelvisRot})`}
      >
        {/* Shoes peeking forward */}
        <ellipse cx={-g.hipJointOffsetX} cy={-26} rx={12} ry={18} fill={shoeCol} stroke={line} strokeWidth={lw} />
        <ellipse cx={g.hipJointOffsetX} cy={-26} rx={12} ry={18} fill={shoeCol} stroke={line} strokeWidth={lw} />
        {/* Shoulders & Torso top silhouette */}
        <g transform={`rotate(${p.torsoRot})`}>
          <ellipse cx="0" cy="0" rx={sw * 0.54} ry={22} fill={topCol} stroke={line} strokeWidth={lw} />
          {/* Left / Right Arms + Hands */}
          <ellipse cx={-sw * 0.54} cy={-6} rx={11} ry={13} fill={skin} stroke={line} strokeWidth={lw} transform={`rotate(${p.shoulderLRot * 0.25} ${-sw * 0.54} -6)`} />
          <ellipse cx={sw * 0.54} cy={-6} rx={11} ry={13} fill={skin} stroke={line} strokeWidth={lw} transform={`rotate(${p.shoulderRRot * 0.25} ${sw * 0.54} -6)`} />
          {/* Head Crown + Ears */}
          <g transform={`rotate(${p.headRot})`}>
            <ellipse cx={-hw * 0.5} cy="0" rx={6} ry={9} fill={skin} stroke={line} strokeWidth={lw} />
            <ellipse cx={hw * 0.5} cy="0" rx={6} ry={9} fill={skin} stroke={line} strokeWidth={lw} />
            {/* Nose indicator facing -Y (front) */}
            <ellipse cx="0" cy={-hw * 0.44} rx={5.5} ry={7} fill={skin} stroke={line} strokeWidth={lw * 0.8} />
            <ellipse cx="0" cy="0" rx={hw * 0.48} ry={hw * 0.44} fill={character.hairStyle === 'bald' ? skin : hair} stroke={line} strokeWidth={lw} />
            {/* Hair adaptation for top view */}
            {character.hairStyle === 'afro_puffs' && (
              <>
                <circle cx={-hw * 0.48} cy={hw * 0.14} r={hw * 0.3} fill={hair} stroke={line} strokeWidth={lw} />
                <circle cx={hw * 0.48} cy={hw * 0.14} r={hw * 0.3} fill={hair} stroke={line} strokeWidth={lw} />
              </>
            )}
            {character.hairStyle === 'bun' && (
              <circle cx="0" cy={hw * 0.12} r={hw * 0.26} fill={hair} stroke={line} strokeWidth={lw} />
            )}
            {character.hairStyle === 'braids' && (
              <g fill={hair} stroke={line} strokeWidth="1.2">
                {[-0.36, -0.2, -0.04, 0.12, 0.28].map((f, idx) => (
                  <rect key={idx} x={hw * f - 4} y={0} width={8} height={hw * 0.56} rx={4} />
                ))}
              </g>
            )}
            {character.hairStyle === 'locs' && (
              <g fill={hair} stroke={line} strokeWidth="1.2">
                {[-0.36, -0.18, 0, 0.18, 0.36].map((f, idx) => (
                  <rect key={idx} x={hw * f - 5} y={-hw * 0.08} width={10} height={hw * 0.58} rx={5} />
                ))}
              </g>
            )}
            {character.hairStyle === 'afro' && (
              <circle cx="0" cy={hw * 0.04} r={hw * 0.64} fill={hair} stroke={line} strokeWidth={lw} />
            )}
            {/* Subtle crown highlight / part line */}
            {character.hairStyle !== 'bald' && character.hairStyle !== 'afro' && (
              <line x1="0" y1={-hw * 0.32} x2="0" y2={hw * 0.2} stroke={lightenHex(hair, 0.18)} strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
            )}
          </g>
        </g>
        {showBones && (
          <g id="rig_bones_overlay">
            <circle cx="0" cy="0" r="6" fill="#202226" stroke="#D6B64C" strokeWidth="2.4" />
            <line x1={-sw * 0.5} y1="0" x2={sw * 0.5} y2="0" stroke="#5FA8D3" strokeWidth="2.4" />
          </g>
        )}
        <text x="0" y={54} textAnchor="middle" fill="#9AA2AE" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          TOP VIEW
        </text>
      </g>
    );
  }
  const line = tintColor ? tintColor : character.lineColor;
  const lw = character.lineWidth;
  const skin = tintColor ? tintColor : character.skinTone;
  const skinDark = darkenHex(skin, 0.16);
  const hair = tintColor ? tintColor : character.hairColor;
  const hairDark = darkenHex(hair, 0.25);
  const topCol = tintColor ? tintColor : character.topColor;
  const topAccent = tintColor ? tintColor : character.topAccentColor;
  const botCol = tintColor ? tintColor : character.bottomColor;
  const shoeCol = tintColor ? tintColor : character.shoeColor;

  const isSide = view === 'side';
  const isBack = view === 'back';
  const is34 = view === 'three_quarter';
  const xFaceShift = isSide ? g.headW * 0.18 : is34 ? g.headW * 0.1 : 0;

  const torsoWScale = isSide ? 0.56 : is34 ? 0.88 : 1;
  const sX = g.shoulderOffsetX * torsoWScale;
  const hX = g.hipJointOffsetX * torsoWScale;
  const wHalf = (g.waistW / 2) * torsoWScale;
  const hipHalf = (g.hipW / 2) * torsoWScale;

  const headAtts = character.attachments.filter((a) => a.anchor === 'head_center' || a.anchor === 'ear_l' || a.anchor === 'ear_r');
  const neckAtts = character.attachments.filter((a) => a.anchor === 'neck');
  const torsoAtts = character.attachments.filter((a) => a.anchor === 'chest' || a.anchor === 'shoulder_l' || a.anchor === 'shoulder_r' || a.anchor === 'waist' || a.anchor === 'hip');

  const partHighlight = (id: string) => (selectedPartId === id ? '#D6B64C' : line);
  const weightAlpha = (id: string) => (showWeightHeatmap ? 0.12 + Math.max(0, Math.min(1, character.boneWeights[id] ?? 0.85)) * 0.68 : 0);

  const renderHairBack = () => {
    const hw = g.headW;
    const hh = g.headH;
    switch (character.hairStyle) {
      case 'afro_puffs':
        return (
          <g id="hair_back">
            <circle cx={isSide ? -hw * 0.42 : -hw * 0.54} cy={-hh * 0.52} r={hw * 0.36} fill={hair} stroke={line} strokeWidth={lw} />
            {!isSide && (
              <>
                <circle cx={hw * 0.54} cy={-hh * 0.52} r={hw * 0.36} fill={hair} stroke={line} strokeWidth={lw} />
                <ellipse cx={-hw * 0.34} cy={-hh * 0.36} rx="7" ry="4" transform={`rotate(-35 ${-hw * 0.34} ${-hh * 0.36})`} fill="#E47DA2" stroke={line} strokeWidth="1.2" />
                <ellipse cx={hw * 0.34} cy={-hh * 0.36} rx="7" ry="4" transform={`rotate(35 ${hw * 0.34} ${-hh * 0.36})`} fill="#E47DA2" stroke={line} strokeWidth="1.2" />
              </>
            )}
          </g>
        );
      case 'afro':
        return <circle id="hair_back" cx={isSide ? -6 : 0} cy={-hh * 0.24} r={hw * 0.78} fill={hair} stroke={line} strokeWidth={lw} />;
      case 'wavy_long':
        return (
          <path
            id="hair_back"
            d={`M${-hw * 0.6} ${-hh * 0.25} Q${-hw * 0.78} ${hh * 0.45} ${-hw * 0.66} ${hh * 0.96} Q0 ${hh * 1.08} ${hw * 0.66} ${hh * 0.96} Q${hw * 0.78} ${hh * 0.45} ${hw * 0.6} ${-hh * 0.25} Z`}
            fill={hair}
            stroke={line}
            strokeWidth={lw}
          />
        );
      case 'locs':
        return (
          <g id="hair_back" fill={hair} stroke={line} strokeWidth="1.6">
            {[-0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48].map((f, i) => (
              <rect key={i} x={hw * f - 6} y={-hh * 0.32} width="12" height={hh * (0.98 + (i % 2) * 0.12)} rx="6" />
            ))}
          </g>
        );
      case 'braids':
        return (
          <g id="hair_back" fill={hair} stroke={line} strokeWidth="1.4">
            {[-0.46, -0.3, -0.14, 0.14, 0.3, 0.46].map((f, i) => (
              <g key={i}>
                <rect x={hw * f - 5} y={-hh * 0.25} width="10" height={hh * 1.15} rx="5" />
                <line x1={hw * f - 4} y1={hh * 0.1} x2={hw * f + 4} y2={hh * 0.18} stroke={hairDark} strokeWidth="1.2" />
                <line x1={hw * f - 4} y1={hh * 0.4} x2={hw * f + 4} y2={hh * 0.48} stroke={hairDark} strokeWidth="1.2" />
                <circle cx={hw * f} cy={hh * 0.88} r="3.5" fill="#D6B64C" />
              </g>
            ))}
          </g>
        );
      case 'straight_bob':
        return (
          <path
            id="hair_back"
            d={`M${-hw * 0.6} ${-hh * 0.18} L${-hw * 0.62} ${hh * 0.48} Q0 ${hh * 0.56} ${hw * 0.62} ${hh * 0.48} L${hw * 0.6} ${-hh * 0.18} Z`}
            fill={hair}
            stroke={line}
            strokeWidth={lw}
          />
        );
      case 'bun':
        return <circle id="hair_back" cx={isSide ? -hw * 0.34 : 0} cy={-hh * 0.62} r={hw * 0.34} fill={hair} stroke={line} strokeWidth={lw} />;
      default:
        return null;
    }
  };

  const renderHairFront = () => {
    const hw = g.headW;
    const hh = g.headH;
    if (character.hairStyle === 'bald') return null;
    if (isBack) {
      return (
        <path
          id="hair_front"
          d={`M${-hw * 0.52} ${-hh * 0.04} Q${-hw * 0.54} ${-hh * 0.58} 0 ${-hh * 0.56} Q${hw * 0.54} ${-hh * 0.58} ${hw * 0.52} ${-hh * 0.04} Q0 ${hh * 0.28} ${-hw * 0.52} ${-hh * 0.04} Z`}
          fill={hair}
          stroke={line}
          strokeWidth={lw}
        />
      );
    }
    if (character.hairStyle === 'fade') {
      return (
        <path
          id="hair_front"
          d={`M${-hw * 0.48} ${-hh * 0.22} Q${-hw * 0.52} ${-hh * 0.58} 0 ${-hh * 0.56} Q${hw * 0.52} ${-hh * 0.58} ${hw * 0.48} ${-hh * 0.22} L${hw * 0.42} ${-hh * 0.28} Q0 ${-hh * 0.38} ${-hw * 0.42} ${-hh * 0.28} Z`}
          fill={hair}
          stroke={line}
          strokeWidth={lw}
        />
      );
    }
    return (
      <path
        id="hair_front"
        d={`M${-hw * 0.52} ${-hh * 0.14} Q${-hw * 0.58} ${-hh * 0.58} 0 ${-hh * 0.56} Q${hw * 0.58} ${-hh * 0.58} ${hw * 0.52} ${-hh * 0.14} Q${hw * 0.28} ${-hh * 0.36} ${xFaceShift} ${-hh * 0.26} Q${-hw * 0.26} ${-hh * 0.36} ${-hw * 0.52} ${-hh * 0.14} Z`}
        fill={hair}
        stroke={line}
        strokeWidth={lw}
      />
    );
  };

  const renderArm = (side: 'l' | 'r') => {
    const isLeft = side === 'l';
    const armWeight = character.boneWeights[isLeft ? 'arm_l' : 'arm_r'] ?? 1;
    const shRot = applySkinWeightToRotation(isLeft ? p.shoulderLRot : p.shoulderRRot, armWeight);
    const elRot = applySkinWeightToRotation(isLeft ? p.elbowLRot : p.elbowRRot, armWeight);
    const wrRot = applySkinWeightToRotation(isLeft ? p.wristLRot : p.wristRRot, armWeight);
    const anchorX = isLeft ? -sX : sX;
    const sleeveShort = character.topStyle === 'tshirt' || character.topStyle === 'tank' || character.topStyle === 'chitenge_dress';
    const noSleeve = character.topStyle === 'tank';
    const sleeveColor = noSleeve ? skin : topCol;

    return (
      <g
        id={isLeft ? 'arm_left' : 'arm_right'}
        data-testid={isLeft ? 'skin-deform-arm_l' : 'skin-deform-arm_r'}
        data-skin-weight={armWeight}
        transform={`translate(${anchorX}, ${-(g.torsoH - 12)}) rotate(${shRot})`}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBone?.(isLeft ? 'shoulderLRot' : 'shoulderRRot');
          onSelectPart?.(isLeft ? 'arm_l' : 'arm_r');
        }}
        className="cursor-pointer"
      >
        {/* Upper Arm */}
        <rect
          x={-g.armThick / 2}
          y={-g.armThick * 0.3}
          width={g.armThick}
          height={g.upperArmLen + g.armThick * 0.45}
          rx={g.armThick / 2}
          fill={skin}
          stroke={partHighlight(isLeft ? 'arm_l' : 'arm_r')}
          strokeWidth={lw}
        />
        {!noSleeve && (
          <rect
            x={-g.armThick / 2 - 2.5}
            y={-g.armThick * 0.32}
            width={g.armThick + 5}
            height={sleeveShort ? g.upperArmLen * 0.52 : g.upperArmLen + 6}
            rx={g.armThick / 2}
            fill={sleeveColor}
            stroke={line}
            strokeWidth={lw}
          />
        )}
        {showWeightHeatmap && (
          <circle cx="0" cy={g.upperArmLen * 0.5} r={g.armThick * 0.9} fill="#E07A5F" opacity={weightAlpha(isLeft ? 'arm_l' : 'arm_r')} />
        )}
        {/* Forearm */}
        <g id={isLeft ? 'forearm_left' : 'forearm_right'} transform={`translate(0, ${g.upperArmLen}) rotate(${elRot})`}>
          <rect
            x={-g.armThick * 0.44}
            y={-g.armThick * 0.3}
            width={g.armThick * 0.88}
            height={g.forearmLen + g.armThick * 0.3}
            rx={g.armThick * 0.44}
            fill={sleeveShort ? skin : topCol}
            stroke={line}
            strokeWidth={lw}
          />
          {!sleeveShort && (
            <rect
              x={-g.armThick * 0.46}
              y={g.forearmLen - 10}
              width={g.armThick * 0.92}
              height={9}
              rx={3}
              fill={topAccent}
              stroke={line}
              strokeWidth="1.4"
            />
          )}
          {/* Hand */}
          <g id={isLeft ? 'hand_left' : 'hand_right'} transform={`translate(0, ${g.forearmLen}) rotate(${wrRot})`}>
            <ellipse cx="0" cy="10" rx={g.armThick * 0.44} ry={11} fill={skin} stroke={line} strokeWidth={lw} />
            <ellipse cx={isLeft ? 6 : -6} cy="8" rx="4" ry="6" fill={skin} stroke={line} strokeWidth="1.5" />
          </g>
        </g>
      </g>
    );
  };

  const renderLeg = (side: 'l' | 'r') => {
    const isLeft = side === 'l';
    const legWeight = character.boneWeights[isLeft ? 'leg_l' : 'leg_r'] ?? 1;
    const hipRot = applySkinWeightToRotation(isLeft ? p.hipLRot : p.hipRRot, legWeight);
    const kneeRot = applySkinWeightToRotation(isLeft ? p.kneeLRot : p.kneeRRot, legWeight);
    const ankleRot = applySkinWeightToRotation(isLeft ? p.ankleLRot : p.ankleRRot, legWeight);
    const anchorX = isLeft ? -hX : hX;
    const isShorts = character.bottomStyle === 'shorts';
    const isBareLegs = character.bottomStyle === 'skirt' || character.bottomStyle === 'none';

    return (
      <g
        id={isLeft ? 'leg_left' : 'leg_right'}
        data-testid={isLeft ? 'skin-deform-leg_l' : 'skin-deform-leg_r'}
        data-skin-weight={legWeight}
        transform={`translate(${anchorX}, 0) rotate(${hipRot})`}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBone?.(isLeft ? 'hipLRot' : 'hipRRot');
          onSelectPart?.(isLeft ? 'leg_l' : 'leg_r');
        }}
        className="cursor-pointer"
      >
        {/* Thigh */}
        <rect
          x={-g.legThick / 2}
          y={-6}
          width={g.legThick}
          height={g.thighLen + 14}
          rx={g.legThick / 2}
          fill={isBareLegs ? skin : botCol}
          stroke={partHighlight(isLeft ? 'leg_l' : 'leg_r')}
          strokeWidth={lw}
        />
        {/* Shin */}
        <g id={isLeft ? 'shin_left' : 'shin_right'} transform={`translate(0, ${g.thighLen}) rotate(${kneeRot})`}>
          <rect
            x={-g.legThick * 0.42}
            y={-4}
            width={g.legThick * 0.84}
            height={g.shinLen + 8}
            rx={g.legThick * 0.4}
            fill={isShorts || isBareLegs ? skin : botCol}
            stroke={line}
            strokeWidth={lw}
          />
          {character.shoeStyle === 'boots' && (
            <rect x={-g.legThick * 0.45} y={g.shinLen * 0.55} width={g.legThick * 0.9} height={g.shinLen * 0.48} rx="5" fill={shoeCol} stroke={line} strokeWidth={lw} />
          )}
          {/* Foot / Shoe */}
          <g id={isLeft ? 'foot_left' : 'foot_right'} transform={`translate(0, ${g.shinLen}) rotate(${ankleRot})`}>
            {character.shoeStyle === 'barefoot' ? (
              <ellipse cx={isSide ? 10 : isLeft ? -4 : 4} cy="7" rx={g.footW * 0.55} ry="8" fill={skin} stroke={line} strokeWidth={lw} />
            ) : character.shoeStyle === 'sandals' ? (
              <g>
                <ellipse cx={isSide ? 10 : isLeft ? -4 : 4} cy="7" rx={g.footW * 0.54} ry="7.5" fill={skin} stroke={line} strokeWidth={lw} />
                <rect x={(isSide ? -4 : isLeft ? -18 : -10)} y="10" width={g.footW} height="5" rx="2" fill={shoeCol} stroke={line} strokeWidth="1.4" />
                <path d={`M${isSide ? 2 : -10} 4 Q${isSide ? 10 : 0} -2 ${isSide ? 18 : 10} 4`} fill="none" stroke={shoeCol} strokeWidth="2.4" />
              </g>
            ) : (
              <g>
                <path
                  d={`M${isSide ? -10 : -g.footW * 0.52} -2 L${isSide ? 22 : g.footW * 0.52} -2 Q${isSide ? 28 : g.footW * 0.6} 14 ${isSide ? 20 : g.footW * 0.56} 14 H${isSide ? -12 : -g.footW * 0.54} Z`}
                  fill={shoeCol}
                  stroke={line}
                  strokeWidth={lw}
                />
                <rect x={isSide ? -12 : -g.footW * 0.55} y="10" width={isSide ? 36 : g.footW * 1.12} height="5" rx="2" fill={character.shoeStyle === 'sneakers' ? '#F2F3F4' : darkenHex(shoeCol, 0.3)} stroke={line} strokeWidth="1.4" />
              </g>
            )}
          </g>
        </g>
      </g>
    );
  };

  const renderTorso = () => {
    const isDress = character.topStyle === 'chitenge_dress' || character.topStyle === 'robe';
    const isSkirt = character.bottomStyle === 'skirt';
    return (
      <g
        id="torso_group"
        onClick={(e) => {
          e.stopPropagation();
          onSelectBone?.('torsoRot');
          onSelectPart?.('torso');
        }}
        className="cursor-pointer"
      >
        {/* Neck base inside collar */}
        <path
          d={`M${-sX - 2} ${-(g.torsoH - 8)} Q0 ${-(g.torsoH + 4)} ${sX + 2} ${-(g.torsoH - 8)} L${wHalf + 6} 6 Q0 16 ${-wHalf - 6} 6 Z`}
          fill={topCol}
          stroke={partHighlight('torso')}
          strokeWidth={lw}
        />

        {/* Hoodie pocket / seam details */}
        {character.topStyle === 'hoodie' && !isBack && (
          <g>
            <path d={`M${-wHalf * 0.62} ${-g.torsoH * 0.16} L${wHalf * 0.62} ${-g.torsoH * 0.16} L${wHalf * 0.72} 2 H${-wHalf * 0.72} Z`} fill={darkenHex(topCol, 0.08)} stroke={line} strokeWidth="1.5" />
            <line x1="-6" y1={-(g.torsoH - 6)} x2="-8" y2={-(g.torsoH * 0.56)} stroke="#F4F5F6" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="6" y1={-(g.torsoH - 6)} x2="8" y2={-(g.torsoH * 0.56)} stroke="#F4F5F6" strokeWidth="2.2" strokeLinecap="round" />
            <rect x={-wHalf - 4} y="2" width={(wHalf + 4) * 2} height="8" rx="3" fill={topAccent} stroke={line} strokeWidth="1.5" />
          </g>
        )}

        {/* Blazer lapels */}
        {(character.topStyle === 'blazer' || character.topStyle === 'jacket') && !isBack && (
          <g>
            <polygon points={`0,${-(g.torsoH - 4)} ${-sX * 0.35},${-(g.torsoH - 6)} -6,${-g.torsoH * 0.35}`} fill="#F1F2F3" stroke={line} strokeWidth="1.4" />
            <polygon points={`0,${-(g.torsoH - 4)} ${sX * 0.35},${-(g.torsoH - 6)} 6,${-g.torsoH * 0.35}`} fill="#F1F2F3" stroke={line} strokeWidth="1.4" />
            <line x1="0" y1={-g.torsoH * 0.35} x2="0" y2="6" stroke={line} strokeWidth="1.8" />
            <circle cx="0" cy={-g.torsoH * 0.22} r="2.2" fill="#D6B64C" />
          </g>
        )}

        {/* Chitenge traditional geometric trim */}
        {character.topStyle === 'chitenge_dress' && (
          <g>
            <path
              d={`M${-wHalf - 5} 0 L${-hipHalf - 24} ${g.thighLen * 1.15} Q0 ${g.thighLen * 1.28} ${hipHalf + 24} ${g.thighLen * 1.15} L${wHalf + 5} 0 Z`}
              fill={topCol}
              stroke={line}
              strokeWidth={lw}
            />
            <path
              d={`M${-hipHalf - 16} ${g.thighLen * 0.72} Q0 ${g.thighLen * 0.84} ${hipHalf + 16} ${g.thighLen * 0.72}`}
              fill="none"
              stroke={topAccent}
              strokeWidth="6"
              strokeDasharray="10 6"
            />
            <path
              d={`M${-hipHalf - 21} ${g.thighLen * 0.98} Q0 ${g.thighLen * 1.1} ${hipHalf + 21} ${g.thighLen * 0.98}`}
              fill="none"
              stroke={topAccent}
              strokeWidth="7"
            />
            <rect x={-wHalf - 6} y="-6" width={(wHalf + 6) * 2} height="10" rx="4" fill={topAccent} stroke={line} strokeWidth="1.6" />
          </g>
        )}

        {/* Robe */}
        {character.topStyle === 'robe' && (
          <path
            d={`M${-wHalf - 5} 0 L${-hipHalf - 20} ${g.thighLen * 1.4} Q0 ${g.thighLen * 1.5} ${hipHalf + 20} ${g.thighLen * 1.4} L${wHalf + 5} 0 Z`}
            fill={topCol}
            stroke={line}
            strokeWidth={lw}
          />
        )}

        {/* Waistband / Pelvis shorts / Skirt */}
        {!isDress && isSkirt && (
          <path
            d={`M${-wHalf - 4} -2 L${-hipHalf - 24} ${g.thighLen * 1.1} Q0 ${g.thighLen * 1.22} ${hipHalf + 24} ${g.thighLen * 1.1} L${wHalf + 4} -2 Z`}
            fill={botCol}
            stroke={line}
            strokeWidth={lw}
          />
        )}
        {!isDress && !isSkirt && character.bottomStyle !== 'none' && (
          <rect x={-hipHalf - 2} y="-2" width={(hipHalf + 2) * 2} height="22" rx="6" fill={botCol} stroke={line} strokeWidth={lw} />
        )}

        {/* Smart Attachments anchored to torso */}
        {torsoAtts.map((att) =>
          renderAccessoryOnAnchor(att, character, g.headW, g.headH, g.shoulderW, g.torsoH, view, line)
        )}

        {showWeightHeatmap && (
          <ellipse cx="0" cy={-g.torsoH * 0.5} rx={wHalf * 0.9} ry={g.torsoH * 0.4} fill="#D6B64C" opacity={weightAlpha('torso')} />
        )}
      </g>
    );
  };

  const renderHead = () => {
    const hw = g.headW;
    const hh = g.headH;
    const blinkScaleY = Math.max(0.08, 1 - character.morphs.blink);
    const lookX = character.morphs.eyeLookX * 2.5;
    const lookY = character.morphs.eyeLookY * 1.8;
    const browOffset = -character.morphs.browRaise * 5 + (character.expression === 'angry' ? 3 : 0);

    return (
      <g
        id="head_group"
        data-testid="skin-deform-head"
        data-protected-face={character.protectFace ? 'true' : 'false'}
        data-skin-weight={character.protectFace ? 1 : character.boneWeights.head ?? 1}
        transform={`translate(0, ${-g.neckH}) rotate(${applySkinWeightToRotation(p.headRot, character.protectFace ? 1 : character.boneWeights.head ?? 1)}) translate(0, ${-hh * 0.44})`}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBone?.('headRot');
          onSelectPart?.('head');
        }}
        className="cursor-pointer"
      >
        {/* Back Hair */}
        {renderHairBack()}

        {/* Ears */}
        {!isSide && (
          <>
            <ellipse cx={-hw * 0.5} cy="2" rx="7.5" ry="10.5" fill={skinDark} stroke={line} strokeWidth={lw} />
            <ellipse cx={hw * 0.5} cy="2" rx="7.5" ry="10.5" fill={skinDark} stroke={line} strokeWidth={lw} />
          </>
        )}

        {/* Head Base */}
        <path
          d={
            isSide
              ? `M${-hw * 0.36} ${-hh * 0.45} Q${hw * 0.38} ${-hh * 0.52} ${hw * 0.42} ${-hh * 0.04} L${hw * 0.5} 8 L${hw * 0.4} 14 Q${hw * 0.34} ${hh * 0.46} ${-hw * 0.06} ${hh * 0.48} Q${-hw * 0.44} ${hh * 0.44} ${-hw * 0.42} 0 Z`
              : `M${-hw * 0.48} ${-hh * 0.14} Q${-hw * 0.48} ${-hh * 0.52} 0 ${-hh * 0.52} Q${hw * 0.48} ${-hh * 0.52} ${hw * 0.48} ${-hh * 0.14} Q${hw * 0.48} ${hh * 0.4} 0 ${hh * 0.48} Q${-hw * 0.48} ${hh * 0.4} ${-hw * 0.48} ${-hh * 0.14} Z`
          }
          fill={skin}
          stroke={partHighlight('head')}
          strokeWidth={lw}
        />

        {isSide && (
          <ellipse cx={-hw * 0.08} cy="4" rx="7" ry="10.5" fill={skinDark} stroke={line} strokeWidth={lw * 0.85} />
        )}

        {/* Subtle Cheek shading & freckles */}
        {!isBack && !tintColor && (
          <g>
            <ellipse cx={xFaceShift - 16} cy="9" rx="6.5" ry="3.5" fill="#C96B61" opacity="0.18" />
            {!isSide && <ellipse cx={xFaceShift + 16} cy="9" rx="6.5" ry="3.5" fill="#C96B61" opacity="0.18" />}
            {character.freckles && (
              <g fill={darkenHex(skin, 0.35)} opacity="0.65">
                <circle cx={xFaceShift - 15} cy="7" r="1.2" />
                <circle cx={xFaceShift - 11} cy="10" r="1.1" />
                <circle cx={xFaceShift - 18} cy="10.5" r="1.1" />
              </g>
            )}
          </g>
        )}

        {/* Facial Features */}
        {!isBack && (
          <g id="face_features">
            {/* Eyes */}
            <g transform={`translate(${xFaceShift}, -3)`}>
              {/* Left / Primary eye */}
              <g transform={`translate(${isSide ? 10 : -13}, 0) scale(1, ${blinkScaleY})`}>
                <ellipse cx="0" cy="0" rx={isSide ? 5.2 : 6.4} ry="6.8" fill="#F8F9FA" stroke={line} strokeWidth="1.6" />
                <circle cx={lookX} cy={lookY} r="3.6" fill={character.eyeColor} />
                <circle cx={lookX + 1.4} cy={lookY - 1.5} r="1.3" fill="#FFFFFF" />
              </g>
              {!isSide && (
                <g transform={`translate(13, 0) scale(1, ${blinkScaleY})`}>
                  <ellipse cx="0" cy="0" rx="6.4" ry="6.8" fill="#F8F9FA" stroke={line} strokeWidth="1.6" />
                  <circle cx={lookX} cy={lookY} r="3.6" fill={character.eyeColor} />
                  <circle cx={lookX + 1.4} cy={lookY - 1.5} r="1.3" fill="#FFFFFF" />
                </g>
              )}
              {/* Eyebrows */}
              <path
                d={
                  isSide
                    ? `M4 ${-12 + browOffset} Q10 ${-16 + browOffset} 16 ${-12 + browOffset}`
                    : `M-20 ${-12 + browOffset + (character.expression === 'angry' ? 2 : 0)} Q-13 ${-17 + browOffset} -6 ${-12 + browOffset - (character.expression === 'angry' ? -4 : 0)}`
                }
                fill="none"
                stroke={hairDark}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {!isSide && (
                <path
                  d={`M6 ${-12 + browOffset - (character.expression === 'angry' ? -4 : 0)} Q13 ${-17 + browOffset} 20 ${-12 + browOffset + (character.expression === 'angry' ? 2 : 0)}`}
                  fill="none"
                  stroke={hairDark}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              )}
            </g>

            {/* Nose */}
            {!isSide && (
              <path d={`M${xFaceShift - 1} 1 Q${xFaceShift + 4} 8 ${xFaceShift} 10 Q${xFaceShift - 4} 11 ${xFaceShift - 5} 9`} fill="none" stroke={skinDark} strokeWidth="2" strokeLinecap="round" />
            )}

            {/* Facial Hair */}
            {character.facialHair !== 'none' && (
              <g fill={hair} opacity="0.88">
                {(character.facialHair === 'beard' || character.facialHair === 'goatee') && (
                  <path d={`M${xFaceShift - (character.facialHair === 'beard' ? 18 : 8)} ${character.facialHair === 'beard' ? 14 : 26} Q${xFaceShift} ${hh * 0.52} ${xFaceShift + (character.facialHair === 'beard' ? 18 : 8)} ${character.facialHair === 'beard' ? 14 : 26} Z`} />
                )}
                {(character.facialHair === 'mustache' || character.facialHair === 'beard' || character.facialHair === 'goatee') && (
                  <path d={`M${xFaceShift - 10} 15 Q${xFaceShift} 12 ${xFaceShift + 10} 15 L${xFaceShift + 8} 18 Q${xFaceShift} 16 ${xFaceShift - 8} 18 Z`} />
                )}
                {character.facialHair === 'stubble' && (
                  <ellipse cx={xFaceShift} cy="25" rx="14" ry="8" fill={hair} opacity="0.22" />
                )}
              </g>
            )}

            {/* Mouth / Lip-Sync Viseme */}
            {renderMouth(
              character.viseme,
              character.expression,
              character.morphs.smile,
              character.morphs.jawOpen,
              line,
              skinDark,
              xFaceShift
            )}
          </g>
        )}

        {/* Front Hair */}
        {renderHairFront()}

        {/* Smart Head/Ear Attachments */}
        {headAtts.map((att) =>
          renderAccessoryOnAnchor(att, character, hw, hh, g.shoulderW, g.torsoH, view, line)
        )}

        {/* Face protection indicator in weight heatmap */}
        {showWeightHeatmap && character.protectFace && !isBack && (
          <circle cx={xFaceShift} cy="2" r={hw * 0.34} fill="#5FA8D3" opacity="0.28" stroke="#5FA8D3" strokeDasharray="3 3" strokeWidth="1.2" />
        )}
      </g>
    );
  };

  return (
    <g
      id={`character_${character.id}`}
      opacity={opacity}
      transform={`translate(${p.rootX}, ${p.rootY}) rotate(${p.pelvisRot})`}
    >
      {/* Back-layer legs */}
      {!isSide && renderLeg('l')}
      {renderLeg('r')}
      {isSide && renderLeg('l')}

      {/* Torso + Spine Hierarchy */}
      <g id="spine_chain" data-skin-weight={character.boneWeights.torso ?? 1} transform={`rotate(${applySkinWeightToRotation(p.torsoRot, character.boneWeights.torso ?? 1)})`}>
        {isBack ? null : renderArm('l')}
        {renderTorso()}
        {/* Neck */}
        <g id="neck_group" transform={`translate(0, ${-(g.torsoH - 2)}) rotate(${p.neckRot})`}>
          <rect
            x={-g.neckW / 2}
            y={-g.neckH}
            width={g.neckW}
            height={g.neckH + 8}
            rx={6}
            fill={skinDark}
            stroke={line}
            strokeWidth={lw}
          />
          {neckAtts.map((att) =>
            renderAccessoryOnAnchor(att, character, g.headW, g.headH, g.shoulderW, g.torsoH, view, line)
          )}
          {renderHead()}
        </g>
        {isBack && renderArm('l')}
        {renderArm('r')}
      </g>

      {/* Optional Skeleton / Bone Rig Overlay */}
      {showBones && (
        <g id="rig_bones_overlay" className="pointer-events-auto">
          {/* Spine Bone */}
          <line x1="0" y1="0" x2="0" y2={-g.torsoH} stroke={selectedBoneKey === 'torsoRot' ? '#F5D66B' : '#D6B64C'} strokeWidth="3.5" strokeLinecap="round" opacity="0.9" />
          <circle cx="0" cy="0" r="6" fill="#202226" stroke="#D6B64C" strokeWidth="2.5" onClick={(e) => { e.stopPropagation(); onSelectBone?.('pelvisRot'); }} />
          <circle cx="0" cy={-g.torsoH} r="5.5" fill="#202226" stroke="#D6B64C" strokeWidth="2.2" onClick={(e) => { e.stopPropagation(); onSelectBone?.('torsoRot'); }} />
          {/* Head Bone */}
          <g transform={`rotate(${p.torsoRot}) translate(0, ${-g.torsoH}) rotate(${p.neckRot})`}>
            <line x1="0" y1="0" x2="0" y2={-(g.neckH + g.headH * 0.44)} stroke="#E5C965" strokeWidth="3" strokeLinecap="round" />
            <circle cx="0" cy={-(g.neckH + g.headH * 0.44)} r="5.5" fill="#202226" stroke="#E5C965" strokeWidth="2" onClick={(e) => { e.stopPropagation(); onSelectBone?.('headRot'); }} />
          </g>
          {/* Arm Bones */}
          <g transform={`rotate(${p.torsoRot}) translate(${-sX}, ${-(g.torsoH - 12)}) rotate(${p.shoulderLRot})`}>
            <line x1="0" y1="0" x2="0" y2={g.upperArmLen} stroke="#5FA8D3" strokeWidth="3" />
            <circle cx="0" cy="0" r="5" fill="#202226" stroke="#5FA8D3" strokeWidth="2" onClick={(e) => { e.stopPropagation(); onSelectBone?.('shoulderLRot'); }} />
            <g transform={`translate(0, ${g.upperArmLen}) rotate(${p.elbowLRot})`}>
              <line x1="0" y1="0" x2="0" y2={g.forearmLen} stroke="#7DC3E8" strokeWidth="3" />
              <circle cx="0" cy="0" r="4.5" fill="#202226" stroke="#7DC3E8" strokeWidth="2" onClick={(e) => { e.stopPropagation(); onSelectBone?.('elbowLRot'); }} />
              <circle cx="0" cy={g.forearmLen} r="5.5" fill="#5FA8D3" stroke="#FFFFFF" strokeWidth="1.5" />
            </g>
          </g>
          <g transform={`rotate(${p.torsoRot}) translate(${sX}, ${-(g.torsoH - 12)}) rotate(${p.shoulderRRot})`}>
            <line x1="0" y1="0" x2="0" y2={g.upperArmLen} stroke="#E07A5F" strokeWidth="3" />
            <circle cx="0" cy="0" r="5" fill="#202226" stroke="#E07A5F" strokeWidth="2" onClick={(e) => { e.stopPropagation(); onSelectBone?.('shoulderRRot'); }} />
            <g transform={`translate(0, ${g.upperArmLen}) rotate(${p.elbowRRot})`}>
              <line x1="0" y1="0" x2="0" y2={g.forearmLen} stroke="#F09D85" strokeWidth="3" />
              <circle cx="0" cy="0" r="4.5" fill="#202226" stroke="#F09D85" strokeWidth="2" onClick={(e) => { e.stopPropagation(); onSelectBone?.('elbowRRot'); }} />
              <circle cx="0" cy={g.forearmLen} r="5.5" fill="#E07A5F" stroke="#FFFFFF" strokeWidth="1.5" />
            </g>
          </g>
          {/* Leg Bones */}
          <g transform={`translate(${-hX}, 0) rotate(${p.hipLRot})`}>
            <line x1="0" y1="0" x2="0" y2={g.thighLen} stroke="#81B29A" strokeWidth="3" />
            <circle cx="0" cy="0" r="4.8" fill="#202226" stroke="#81B29A" strokeWidth="2" />
            <g transform={`translate(0, ${g.thighLen}) rotate(${p.kneeLRot})`}>
              <line x1="0" y1="0" x2="0" y2={g.shinLen} stroke="#A3CCB8" strokeWidth="3" />
              <circle cx="0" cy="0" r="4.5" fill="#202226" stroke="#A3CCB8" strokeWidth="2" />
              <circle cx="0" cy={g.shinLen} r="5" fill="#81B29A" stroke="#FFFFFF" strokeWidth="1.4" />
            </g>
          </g>
          <g transform={`translate(${hX}, 0) rotate(${p.hipRRot})`}>
            <line x1="0" y1="0" x2="0" y2={g.thighLen} stroke="#C59FC9" strokeWidth="3" />
            <circle cx="0" cy="0" r="4.8" fill="#202226" stroke="#C59FC9" strokeWidth="2" />
            <g transform={`translate(0, ${g.thighLen}) rotate(${p.kneeRRot})`}>
              <line x1="0" y1="0" x2="0" y2={g.shinLen} stroke="#DAC0DD" strokeWidth="3" />
              <circle cx="0" cy="0" r="4.5" fill="#202226" stroke="#DAC0DD" strokeWidth="2" />
              <circle cx="0" cy={g.shinLen} r="5" fill="#C59FC9" stroke="#FFFFFF" strokeWidth="1.4" />
            </g>
          </g>
          {customBoneSegments.map((bone) => (
            <g key={bone.id} data-testid={`custom-bone-${bone.id}`} className="cursor-pointer">
              <line
                x1={bone.start.x}
                y1={bone.start.y}
                x2={bone.end.x}
                y2={bone.end.y}
                stroke={selectedBoneKey === bone.id ? '#F5D66B' : bone.color}
                strokeWidth="3.2"
                strokeLinecap="round"
                onClick={(e) => { e.stopPropagation(); onSelectBone?.(bone.id); }}
              />
              <circle
                cx={bone.start.x}
                cy={bone.start.y}
                r="4.8"
                fill="#202226"
                stroke={selectedBoneKey === bone.id ? '#F5D66B' : bone.color}
                strokeWidth="2"
                onClick={(e) => { e.stopPropagation(); onSelectBone?.(bone.id); }}
              />
              <circle cx={bone.end.x} cy={bone.end.y} r="4" fill={bone.color} stroke="#FFFFFF" strokeWidth="1" />
            </g>
          ))}
        </g>
      )}

      {/* Universal Anchor Markers */}
      {showAnchors && (
        <g id="universal_anchors_overlay">
          {(Object.entries(g.anchors) as Array<[AnchorId, { x: number; y: number }]>).map(([id, pt]) => (
            <g key={id} transform={`translate(${pt.x}, ${pt.y})`}>
              <circle r="4.5" fill="rgba(214,182,76,0.22)" stroke="#D6B64C" strokeWidth="1.4" />
              <line x1="-6" y1="0" x2="6" y2="0" stroke="#D6B64C" strokeWidth="1" />
              <line x1="0" y1="-6" x2="0" y2="6" stroke="#D6B64C" strokeWidth="1" />
            </g>
          ))}
        </g>
      )}
    </g>
  );
};
