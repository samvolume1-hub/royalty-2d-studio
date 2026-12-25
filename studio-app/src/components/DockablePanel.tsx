import React, { useEffect, useState } from 'react';
import {
  PanelLeft,
  PanelRight,
  PanelBottom,
  PanelTop,
  ExternalLink,
  RotateCcw,
  X,
  GripHorizontal,
} from 'lucide-react';
import type { FloatingPanelRect } from '../types/studio';

export type DockPosition = 'left' | 'right' | 'top' | 'bottom' | 'float';

interface DockablePanelProps {
  title: string;
  dock: DockPosition;
  floatRect: FloatingPanelRect;
  allowedDocks?: DockPosition[];
  onDockChange: (dock: DockPosition) => void;
  onFloatRectChange: (rect: FloatingPanelRect) => void;
  onReset?: () => void;
  onClose?: () => void;
  className?: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  compactHeader?: boolean;
}

export const DockablePanel: React.FC<DockablePanelProps> = ({
  title,
  dock,
  floatRect,
  allowedDocks = ['left', 'right', 'bottom', 'float'],
  onDockChange,
  onFloatRectChange,
  onReset,
  onClose,
  className = '',
  headerExtra,
  children,
  compactHeader = false,
}) => {
  const [dragMode, setDragMode] = useState<{
    type: 'move' | 'resize';
    startX: number;
    startY: number;
    orig: FloatingPanelRect;
  } | null>(null);

  useEffect(() => {
    if (!dragMode) return;

    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - dragMode.startX;
      const dy = e.clientY - dragMode.startY;
      if (dragMode.type === 'move') {
        onFloatRectChange({
          ...dragMode.orig,
          x: Math.max(0, Math.min(window.innerWidth - 160, dragMode.orig.x + dx)),
          y: Math.max(36, Math.min(window.innerHeight - 64, dragMode.orig.y + dy)),
        });
      } else {
        onFloatRectChange({
          ...dragMode.orig,
          width: Math.max(180, Math.min(window.innerWidth - dragMode.orig.x, dragMode.orig.width + dx)),
          height: Math.max(140, Math.min(window.innerHeight - dragMode.orig.y, dragMode.orig.height + dy)),
        });
      }
    };

    const onUp = () => setDragMode(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragMode, onFloatRectChange]);

  const isFloat = dock === 'float';

  const header = (
    <div
      onMouseDown={(e) => {
        if (!isFloat) return;
        if ((e.target as HTMLElement).closest('button')) return;
        setDragMode({
          type: 'move',
          startX: e.clientX,
          startY: e.clientY,
          orig: floatRect,
        });
      }}
      className={`flex items-center justify-between gap-1 px-1.5 ${
        compactHeader ? 'py-0.5' : 'py-1'
      } bg-[#25282E] border-b border-[#3E434B] shrink-0 select-none ${
        isFloat ? 'cursor-move' : ''
      }`}
    >
      <div className="flex items-center gap-1 min-w-0">
        {isFloat && <GripHorizontal className="w-3 h-3 text-[#9AA0A6] shrink-0" />}
        <span className="text-[9px] font-semibold uppercase tracking-wider text-[#B8BDC4] truncate">
          {title}
        </span>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {headerExtra}
        {allowedDocks.includes('left') && dock !== 'left' && (
          <button
            type="button"
            title={`Dock ${title} Left`}
            onClick={() => onDockChange('left')}
            className="p-0.5 text-[#8E949E] hover:text-[#D6B64C] hover:bg-[#32363D]"
          >
            <PanelLeft className="w-3 h-3" />
          </button>
        )}
        {allowedDocks.includes('right') && dock !== 'right' && (
          <button
            type="button"
            title={`Dock ${title} Right`}
            onClick={() => onDockChange('right')}
            className="p-0.5 text-[#8E949E] hover:text-[#D6B64C] hover:bg-[#32363D]"
          >
            <PanelRight className="w-3 h-3" />
          </button>
        )}
        {allowedDocks.includes('top') && dock !== 'top' && (
          <button
            type="button"
            title={`Dock ${title} Top`}
            onClick={() => onDockChange('top')}
            className="p-0.5 text-[#8E949E] hover:text-[#D6B64C] hover:bg-[#32363D]"
          >
            <PanelTop className="w-3 h-3" />
          </button>
        )}
        {allowedDocks.includes('bottom') && dock !== 'bottom' && (
          <button
            type="button"
            title={`Dock ${title} Bottom`}
            onClick={() => onDockChange('bottom')}
            className="p-0.5 text-[#8E949E] hover:text-[#D6B64C] hover:bg-[#32363D]"
          >
            <PanelBottom className="w-3 h-3" />
          </button>
        )}
        {allowedDocks.includes('float') && !isFloat && (
          <button
            type="button"
            title={`Float ${title} Window`}
            onClick={() => onDockChange('float')}
            className="p-0.5 text-[#8E949E] hover:text-[#D6B64C] hover:bg-[#32363D]"
          >
            <ExternalLink className="w-3 h-3" />
          </button>
        )}
        {onReset && (
          <button
            type="button"
            title={`Reset ${title} Parameters (R)`}
            onClick={onReset}
            className="p-0.5 text-[#8E949E] hover:text-[#D6B64C] hover:bg-[#32363D]"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
        {onClose && (
          <button
            type="button"
            title={`Close ${title}`}
            onClick={onClose}
            className="p-0.5 text-[#8E949E] hover:text-[#E56B6F] hover:bg-[#32363D]"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );

  if (isFloat) {
    return (
      <div
        style={{
          left: floatRect.x,
          top: floatRect.y,
          width: floatRect.width,
          height: floatRect.height,
        }}
        className={`fixed z-30 flex flex-col bg-[#22252A] border border-[#4E545E] shadow-2xl overflow-hidden ${className}`}
      >
        {header}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            setDragMode({
              type: 'resize',
              startX: e.clientX,
              startY: e.clientY,
              orig: floatRect,
            });
          }}
          title="Drag to resize"
          className="absolute right-0 bottom-0 w-3 h-3 cursor-nwse-resize bg-gradient-to-tl from-[#D6B64C]/70 via-transparent to-transparent"
        />
      </div>
    );
  }

  return (
    <div className={`flex flex-col min-h-0 min-w-0 overflow-hidden ${className}`}>
      {header}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
    </div>
  );
};
