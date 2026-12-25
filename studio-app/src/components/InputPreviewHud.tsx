import React, { useEffect, useState } from 'react';
import { Keyboard, MousePointerClick, X, RotateCcw } from 'lucide-react';

interface InputPreviewHudProps {
  visible: boolean;
  onClose: () => void;
  activeTool?: string;
}

interface InputState {
  keys: string[];
  leftBtn: boolean;
  middleBtn: boolean;
  rightBtn: boolean;
  wheelDir: 'UP' | 'DOWN' | null;
  x: number;
  y: number;
  lastCombo: string;
}

function normalizeKey(e: KeyboardEvent): string {
  if (e.key === 'Control') return 'Ctrl';
  if (e.key === 'Shift') return 'Shift';
  if (e.key === 'Alt') return 'Alt';
  if (e.key === 'Meta') return 'Cmd';
  if (e.key === ' ') return 'Space';
  if (e.key === 'Escape') return 'Esc';
  if (e.key === 'Delete') return 'Del';
  if (e.key === 'Backspace') return 'Bksp';
  if (e.key === 'ArrowUp') return '↑';
  if (e.key === 'ArrowDown') return '↓';
  if (e.key === 'ArrowLeft') return '←';
  if (e.key === 'ArrowRight') return '→';
  if (e.key.length === 1) return e.key.toUpperCase();
  return e.key;
}

export const InputPreviewHud: React.FC<InputPreviewHudProps> = ({
  visible,
  onClose,
  activeTool,
}) => {
  const [state, setState] = useState<InputState>({
    keys: [],
    leftBtn: false,
    middleBtn: false,
    rightBtn: false,
    wheelDir: null,
    x: 0,
    y: 0,
    lastCombo: 'Ready',
  });
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (!visible) return;

    let wheelTimer: number | undefined;
    const held = new Set<string>();

    const updateCombo = (
      keysArr: string[],
      l: boolean,
      m: boolean,
      r: boolean,
      wheel: 'UP' | 'DOWN' | null
    ) => {
      const parts: string[] = [...keysArr];
      if (l) parts.push('LMB');
      if (m) parts.push('MMB');
      if (r) parts.push('RMB');
      if (wheel) parts.push(wheel === 'UP' ? 'Wheel↑' : 'Wheel↓');

      if (parts.length === 0) return null;
      const joined = parts.join(' + ');
      if (held.has('Ctrl') && l) return `${joined} (Add / Multi-Select)`;
      if (held.has('Ctrl') && m) return `${joined} (Pan / Fit View)`;
      if (held.has('Ctrl') && r) return `${joined} (Node / Context Action)`;
      if (held.has('Ctrl') && wheel) return `${joined} (Zoom Stage)`;
      if (held.has('Ctrl') && held.has('A')) return `${joined} (Select All)`;
      if (held.has('Ctrl') && held.has('D')) return `${joined} (Duplicate)`;
      if (held.has('Ctrl') && held.has('Z')) return `${joined} (Undo)`;
      if (held.has('Del')) return `${joined} (Delete + Cascade Keyframes)`;
      if (held.has('R')) return `${joined} (Reset Panel)`;
      return joined;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = normalizeKey(e);
      held.add(k);
      const arr = Array.from(held);
      setState((prev) => ({
        ...prev,
        keys: arr,
        lastCombo: updateCombo(arr, prev.leftBtn, prev.middleBtn, prev.rightBtn, prev.wheelDir) || prev.lastCombo,
      }));
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = normalizeKey(e);
      held.delete(k);
      setState((prev) => ({ ...prev, keys: Array.from(held) }));
    };

    const onMouseDown = (e: MouseEvent) => {
      const l = e.button === 0 || (e.buttons & 1) !== 0;
      const m = e.button === 1 || (e.buttons & 4) !== 0;
      const r = e.button === 2 || (e.buttons & 2) !== 0;
      const arr = Array.from(held);
      setState((prev) => ({
        ...prev,
        leftBtn: l,
        middleBtn: m,
        rightBtn: r,
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        lastCombo: updateCombo(arr, l, m, r, null) || prev.lastCombo,
      }));
    };

    const onMouseUp = (e: MouseEvent) => {
      setState((prev) => ({
        ...prev,
        leftBtn: (e.buttons & 1) !== 0,
        middleBtn: (e.buttons & 4) !== 0,
        rightBtn: (e.buttons & 2) !== 0,
      }));
    };

    const onMouseMove = (e: MouseEvent) => {
      setState((prev) => ({
        ...prev,
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        leftBtn: (e.buttons & 1) !== 0,
        middleBtn: (e.buttons & 4) !== 0,
        rightBtn: (e.buttons & 2) !== 0,
      }));
    };

    const onWheel = (e: WheelEvent) => {
      const dir = e.deltaY < 0 ? 'UP' : 'DOWN';
      const arr = Array.from(held);
      setState((prev) => ({
        ...prev,
        wheelDir: dir,
        lastCombo: updateCombo(arr, prev.leftBtn, prev.middleBtn, prev.rightBtn, dir) || prev.lastCombo,
      }));
      if (wheelTimer) window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        setState((prev) => ({ ...prev, wheelDir: null }));
      }, 260);
    };

    const onBlur = () => {
      held.clear();
      setState((prev) => ({
        ...prev,
        keys: [],
        leftBtn: false,
        middleBtn: false,
        rightBtn: false,
        wheelDir: null,
      }));
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('wheel', onWheel, { passive: true, capture: true });
    window.addEventListener('blur', onBlur);

    return () => {
      if (wheelTimer) window.clearTimeout(wheelTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('mouseup', onMouseUp, true);
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [visible]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      setPos({
        x: Math.max(8, Math.min(window.innerWidth - 260, e.clientX - dragging.dx)),
        y: Math.max(40, Math.min(window.innerHeight - 110, e.clientY - dragging.dy)),
      });
    };
    const onUp = () => setDragging(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging]);

  if (!visible) return null;

  const style: React.CSSProperties = pos
    ? { left: pos.x, top: pos.y }
    : { left: 60, bottom: 215 };

  return (
    <div
      style={style}
      className="fixed z-40 w-[252px] select-none bg-[#202226]/95 border border-[#3E434B] text-[10px] text-[#E6E9EE] shadow-xl"
    >
      <div
        onMouseDown={(e) => {
          const rect = e.currentTarget.parentElement?.getBoundingClientRect();
          if (!rect) return;
          setDragging({ dx: e.clientX - rect.left, dy: e.clientY - rect.top });
        }}
        className="flex items-center justify-between px-2 py-1 bg-[#2B2F36] border-b border-[#3E434B] cursor-move"
      >
        <div className="flex items-center gap-1.5 font-semibold tracking-wider uppercase text-[9px] text-[#D6B64C]">
          <Keyboard className="w-3 h-3" />
          <span>Input Preview</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Reset HUD Position & Last Combo"
            onClick={(e) => {
              e.stopPropagation();
              setPos(null);
              setState((prev) => ({ ...prev, lastCombo: 'Ready' }));
            }}
            className="p-0.5 text-[#9AA0A6] hover:text-[#F4F5F6]"
          >
            <RotateCcw className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            title="Hide Input Preview"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="p-0.5 text-[#9AA0A6] hover:text-[#F4F5F6]"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <MousePointerClick className="w-3 h-3 text-[#9AA0A6]" />
            <span
              className={`px-1.5 py-0.5 border font-mono text-[9px] ${
                state.leftBtn
                  ? 'bg-[#D6B64C] text-[#181A1D] border-[#D6B64C] font-bold'
                  : 'bg-[#282B30] text-[#9AA0A6] border-[#3E434B]'
              }`}
            >
              LMB
            </span>
            <span
              className={`px-1.5 py-0.5 border font-mono text-[9px] ${
                state.middleBtn
                  ? 'bg-[#D6B64C] text-[#181A1D] border-[#D6B64C] font-bold'
                  : 'bg-[#282B30] text-[#9AA0A6] border-[#3E434B]'
              }`}
            >
              MMB
            </span>
            <span
              className={`px-1.5 py-0.5 border font-mono text-[9px] ${
                state.rightBtn
                  ? 'bg-[#D6B64C] text-[#181A1D] border-[#D6B64C] font-bold'
                  : 'bg-[#282B30] text-[#9AA0A6] border-[#3E434B]'
              }`}
            >
              RMB
            </span>
            {state.wheelDir && (
              <span className="px-1 py-0.5 border bg-[#D6B64C] text-[#181A1D] border-[#D6B64C] font-mono text-[9px] font-bold">
                {state.wheelDir === 'UP' ? 'W↑' : 'W↓'}
              </span>
            )}
          </div>
          <span className="font-mono text-[9px] text-[#9AA0A6]">
            {state.x},{state.y}
          </span>
        </div>

        <div className="flex flex-wrap gap-1 min-h-[18px] items-center">
          {state.keys.length > 0 ? (
            state.keys.map((k) => (
              <span
                key={k}
                className="px-1.5 py-0.5 bg-[#D6B64C] text-[#181A1D] border border-[#D6B64C] font-mono font-bold text-[9px]"
              >
                {k}
              </span>
            ))
          ) : (
            <span className="text-[9px] text-[#7E848C] italic">No keys held</span>
          )}
        </div>

        <div className="pt-1 border-t border-[#32363D] flex items-center justify-between gap-2 text-[9px]">
          <span className="text-[#C8CCD2] truncate" title={state.lastCombo}>
            {state.lastCombo}
          </span>
          {activeTool && (
            <span className="text-[#9AA0A6] font-mono uppercase shrink-0">
              {activeTool}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
