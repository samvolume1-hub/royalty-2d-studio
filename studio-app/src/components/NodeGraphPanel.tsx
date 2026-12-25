import React, { useMemo, useState } from 'react';
import { CharacterSpec } from '../types/studio';
import { RotateCcw } from 'lucide-react';

interface NodeGraphPanelProps {
  character: CharacterSpec;
  selectedBoneKey: string | null;
  onSelectBone: (boneKey: string) => void;
  compact?: boolean;
}

interface GraphNode {
  id: string;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  groupColor: string;
  boneKey: string;
  inputs?: string[];
}

const DEFAULT_POSITIONS: Record<string, { x: number; y: number }> = {
  master: { x: 250, y: 24 },
  torso: { x: 250, y: 108 },
  neck: { x: 250, y: 192 },
  head: { x: 250, y: 274 },
  hair: { x: 430, y: 274 },
  arm_l: { x: 56, y: 146 },
  arm_r: { x: 444, y: 146 },
  hand_l: { x: 56, y: 230 },
  hand_r: { x: 444, y: 230 },
  leg_l: { x: 112, y: 364 },
  leg_r: { x: 388, y: 364 },
  comp: { x: 250, y: 454 },
};

export const NodeGraphPanel: React.FC<NodeGraphPanelProps> = ({
  character,
  selectedBoneKey,
  onSelectBone,
  compact = false,
}) => {
  const [offsets, setOffsets] = useState<Record<string, { x: number; y: number }>>(DEFAULT_POSITIONS);
  const [dragging, setDragging] = useState<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [zoom, setZoom] = useState(compact ? 0.62 : 0.92);

  const nodes: GraphNode[] = useMemo(
    () => [
      { id: 'master', label: 'MASTER_PEG', sublabel: `${character.name} (${character.pose.pelvisRot.toFixed(0)}°)`, ...offsets.master, groupColor: '#D6B64C', boneKey: 'pelvisRot' },
      { id: 'torso', label: 'TORSO_DEFORM', sublabel: `${character.topStyle} · ${character.pose.torsoRot.toFixed(0)}°`, ...offsets.torso, groupColor: '#6E8F64', boneKey: 'torsoRot', inputs: ['master'] },
      { id: 'neck', label: 'NECK_JOINT', sublabel: `${character.pose.neckRot.toFixed(0)}°`, ...offsets.neck, groupColor: '#B89B3E', boneKey: 'neckRot', inputs: ['torso'] },
      { id: 'head', label: 'HEAD_CTRL', sublabel: `${character.expression} · ${character.viseme}`, ...offsets.head, groupColor: '#C9A93E', boneKey: 'headRot', inputs: ['neck'] },
      { id: 'hair', label: 'HAIR_SMART_FIT', sublabel: character.hairStyle, ...offsets.hair, groupColor: '#8B6D9E', boneKey: 'headRot', inputs: ['head'] },
      { id: 'arm_l', label: 'ARM_L_IK', sublabel: `${character.pose.shoulderLRot.toFixed(0)}°`, ...offsets.arm_l, groupColor: '#4E8FB5', boneKey: 'shoulderLRot', inputs: ['torso'] },
      { id: 'hand_l', label: 'HAND_L_END', sublabel: `Elb ${character.pose.elbowLRot.toFixed(0)}°`, ...offsets.hand_l, groupColor: '#5FA8D3', boneKey: 'elbowLRot', inputs: ['arm_l'] },
      { id: 'arm_r', label: 'ARM_R_IK', sublabel: `${character.pose.shoulderRRot.toFixed(0)}°`, ...offsets.arm_r, groupColor: '#C96850', boneKey: 'shoulderRRot', inputs: ['torso'] },
      { id: 'hand_r', label: 'HAND_R_END', sublabel: `Elb ${character.pose.elbowRRot.toFixed(0)}°`, ...offsets.hand_r, groupColor: '#E07A5F', boneKey: 'elbowRRot', inputs: ['arm_r'] },
      { id: 'leg_l', label: 'LEG_L_IK', sublabel: `${character.pose.hipLRot.toFixed(0)}°`, ...offsets.leg_l, groupColor: '#699982', boneKey: 'hipLRot', inputs: ['master'] },
      { id: 'leg_r', label: 'LEG_R_IK', sublabel: `${character.pose.hipRRot.toFixed(0)}°`, ...offsets.leg_r, groupColor: '#9E7DA3', boneKey: 'hipRRot', inputs: ['master'] },
      { id: 'comp', label: 'COMPOSITE_OUT', sublabel: `${character.attachments.length} attach`, ...offsets.comp, groupColor: '#565D68', boneKey: 'pelvisRot', inputs: ['head', 'hair', 'hand_l', 'hand_r', 'leg_l', 'leg_r'] },
    ],
    [character, offsets]
  );

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const nodeW = 148;
  const nodeH = 50;

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    const dx = (e.clientX - dragging.startX) / zoom;
    const dy = (e.clientY - dragging.startY) / zoom;
    setOffsets((prev) => ({
      ...prev,
      [dragging.id]: { x: dragging.origX + dx, y: dragging.origY + dy },
    }));
  };

  return (
    <div
      className="relative flex h-full w-full flex-col bg-[#22252A] overflow-hidden select-none"
      onMouseMove={handleMouseMove}
      onMouseUp={() => setDragging(null)}
      onMouseLeave={() => setDragging(null)}
    >
      <div className="flex items-center justify-between border-b border-[#3E434B] bg-[#2B2F35] px-2.5 py-1.5 text-[11px] text-[#B8BDC4]">
        <span className="font-medium text-[#F4F5F6]">Rig Node Graph</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, z - 0.12))}
            className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:bg-[#383D44]"
            title="Zoom out"
          >
            -
          </button>
          <span className="font-mono text-[10px] tabular-nums w-9 text-center">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, z + 0.12))}
            className="border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:bg-[#383D44]"
            title="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              setOffsets(DEFAULT_POSITIONS);
              setZoom(compact ? 0.62 : 0.92);
            }}
            className="flex items-center gap-1 border border-[#3E434B] bg-[#30343A] px-1.5 py-0.5 text-[10px] hover:bg-[#383D44]"
            title="Reset node layout"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 overflow-auto">
        <svg
          width="660"
          height="540"
          viewBox="0 0 660 540"
          style={{
            width: `${660 * zoom}px`,
            height: `${540 * zoom}px`,
            minWidth: '100%',
            minHeight: '100%',
          }}
          className="block"
        >
          <defs>
            <pattern id="nodeGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#2D3138" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="660" height="540" fill="url(#nodeGrid)" />

          {/* Connection wires */}
          {nodes.map((node) =>
            (node.inputs || []).map((srcId) => {
              const src = nodeMap.get(srcId);
              if (!src) return null;
              const x1 = src.x + nodeW / 2;
              const y1 = src.y + nodeH;
              const x2 = node.x + nodeW / 2;
              const y2 = node.y;
              const midY = (y1 + y2) / 2;
              const active = selectedBoneKey === node.boneKey || selectedBoneKey === src.boneKey;
              return (
                <path
                  key={`${srcId}_${node.id}`}
                  d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                  fill="none"
                  stroke={active ? '#D6B64C' : '#656E7A'}
                  strokeWidth={active ? 2.4 : 1.5}
                />
              );
            })
          )}

          {/* Nodes */}
          {nodes.map((node) => {
            const isSelected = selectedBoneKey === node.boneKey && node.id !== 'comp';
            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                className="cursor-grab active:cursor-grabbing"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onSelectBone(node.boneKey);
                  setDragging({
                    id: node.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: node.x,
                    origY: node.y,
                  });
                }}
              >
                <rect
                  width={nodeW}
                  height={nodeH}
                  rx="2"
                  fill="#2C3037"
                  stroke={isSelected ? '#D6B64C' : '#454C56'}
                  strokeWidth={isSelected ? 2 : 1}
                />
                <rect width={nodeW} height="18" rx="1" fill={node.groupColor} />
                <text x="8" y="13" fill="#181A1D" fontSize="10" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                  {node.label}
                </text>
                <text x="8" y="36" fill="#D5D9DF" fontSize="10.5" fontFamily="DM Sans, sans-serif">
                  {node.sublabel}
                </text>
                <circle cx={nodeW / 2} cy="0" r="3.5" fill="#181A1D" stroke="#9AA2AE" strokeWidth="1.2" />
                <circle cx={nodeW / 2} cy={nodeH} r="3.5" fill="#D6B64C" stroke="#181A1D" strokeWidth="1" />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
