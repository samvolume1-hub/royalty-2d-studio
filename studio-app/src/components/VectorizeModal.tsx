import React, { useState } from 'react';
import { vectorizeImageDataUrl, VectorizeResult } from '../services/vectorizer';
import { VectorShape } from '../types/studio';
import { X, Upload, Wand2, Check } from 'lucide-react';

interface VectorizeModalProps {
  initialImageUrl?: string;
  initialName?: string;
  layerId: string;
  onClose: () => void;
  onInsertVectorShapes: (shapes: VectorShape[]) => void;
  onNotify: (msg: string, tone?: 'info' | 'warning' | 'error') => void;
}

export const VectorizeModal: React.FC<VectorizeModalProps> = ({
  initialImageUrl,
  initialName = 'Reconstructed Artwork',
  layerId,
  onClose,
  onInsertVectorShapes,
  onNotify,
}) => {
  const [imageUrl, setImageUrl] = useState<string>(initialImageUrl || '');
  const [name, setName] = useState(initialName);
  const [colorCount, setColorCount] = useState(6);
  const [detailScale, setDetailScale] = useState(72);
  const [removeBg, setRemoveBg] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<VectorizeResult | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setName(file.name.replace(/\.(png|jpg|jpeg|webp)$/i, ''));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setResult(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReconstruct = async () => {
    if (!imageUrl) return;
    setBusy(true);
    try {
      const res = await vectorizeImageDataUrl(imageUrl, {
        colorCount,
        detailScale,
        thresholdAlpha: 40,
        removeBackground: removeBg,
        strokeWidth: 0.4,
      });
      setResult(res);
      onNotify(`Reconstructed ${res.pathCount} editable SVG color-region path(s).`, 'info');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Vector reconstruction failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = () => {
    if (!result || result.paths.length === 0) return;
    const shapes: VectorShape[] = result.paths.map((p, idx) => ({
      id: `vec_recon_${Date.now()}_${idx}`,
      type: 'path',
      name: `${name} — ${p.name}`,
      layerId,
      x: -result.width / 2,
      y: -result.height / 2,
      width: result.width,
      height: result.height,
      rotation: 0,
      fill: p.fill,
      stroke: p.stroke,
      strokeWidth: 0.4,
      opacity: 1,
      d: p.d,
      visible: true,
      locked: false,
    }));
    onInsertVectorShapes(shapes);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col border border-[#3E434B] bg-[#282B30]"
      >
        <div className="flex items-center justify-between border-b border-[#3E434B] bg-[#202226] px-4 py-2.5">
          <div>
            <h3 className="text-[13px] font-semibold text-[#F4F5F6]">Raster-to-Vector Reconstruction Studio</h3>
            <p className="text-[10.5px] text-[#9AA2AE]">
              Extracts editable SVG color-region & contour paths directly in your browser (never embeds raster images inside SVG).
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#9AA2AE] hover:text-[#F4F5F6]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
          {/* Controls */}
          <div className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#3E434B] bg-[#24272C] p-3 space-y-3 text-[11px]">
            <label className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#3E434B] bg-[#30343A] py-2 hover:bg-[#383D44]">
              <Upload className="h-3.5 w-3.5 text-[#D6B64C]" /> Upload PNG / JPG / WebP
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} className="hidden" />
            </label>

            <label className="block space-y-1">
              <span className="text-[#9AA2AE]">Color Regions ({colorCount})</span>
              <input type="range" min={2} max={12} value={colorCount} onChange={(e) => setColorCount(Number(e.target.value))} className="w-full" />
            </label>
            <label className="block space-y-1">
              <span className="text-[#9AA2AE]">Contour Detail ({detailScale}px grid)</span>
              <input type="range" min={40} max={110} value={detailScale} onChange={(e) => setDetailScale(Number(e.target.value))} className="w-full" />
            </label>
            <label className="flex items-center gap-2 text-[#B8BDC4]">
              <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} />
              Remove corner background color
            </label>

            <button
              type="button"
              disabled={!imageUrl || busy}
              onClick={handleReconstruct}
              className="flex w-full items-center justify-center gap-1.5 bg-[#D6B64C] py-2 font-semibold text-[#181A1D] hover:bg-[#E5C965] disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" /> {busy ? 'Tracing…' : 'Trace Vector Paths'}
            </button>

            {result && (
              <div className="border border-[#3E434B] bg-[#1C1F23] p-2 space-y-1.5 text-[10.5px]">
                <div className="text-[#F4F5F6] font-medium">{result.pathCount} editable SVG paths</div>
                <div className="flex flex-wrap gap-1">
                  {result.palette.map((c) => (
                    <span key={c} style={{ backgroundColor: c }} className="h-4 w-4 border border-[#3E434B]" title={c} />
                  ))}
                </div>
                <div className="text-[#9AA2AE]">{result.warnings[0]}</div>
              </div>
            )}
          </div>

          {/* Before / After Comparison */}
          <div className="grid flex-1 grid-cols-1 md:grid-cols-2 gap-3 bg-[#181A1D] p-3 overflow-auto">
            <div className="flex flex-col border border-[#3E434B] bg-[#202226]">
              <div className="border-b border-[#3E434B] px-2.5 py-1 text-[10.5px] text-[#9AA2AE]">Original Reference</div>
              <div className="flex flex-1 items-center justify-center p-2 min-h-[240px]">
                {imageUrl ? (
                  <img src={imageUrl} alt="Reference" className="max-h-72 max-w-full object-contain" />
                ) : (
                  <span className="text-[11px] text-[#7D8590]">Upload an image to begin</span>
                )}
              </div>
            </div>
            <div className="flex flex-col border border-[#3E434B] bg-[#202226]">
              <div className="border-b border-[#3E434B] px-2.5 py-1 text-[10.5px] text-[#D6B64C]">Reconstructed Editable Vector</div>
              <div className="flex flex-1 items-center justify-center p-2 min-h-[240px] checker-bg">
                {result ? (
                  <svg viewBox={`0 0 ${result.width} ${result.height}`} className="max-h-72 max-w-full">
                    {result.paths.map((p, idx) => (
                      <path key={idx} d={p.d} fill={p.fill} stroke={p.stroke} strokeWidth={0.4} />
                    ))}
                  </svg>
                ) : (
                  <span className="text-[11px] text-[#7D8590]">Click "Trace Vector Paths" to preview</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#3E434B] bg-[#202226] px-4 py-2.5">
          <button type="button" onClick={onClose} className="border border-[#3E434B] bg-[#30343A] px-3 py-1.5 text-[11px] hover:bg-[#383D44]">
            Cancel
          </button>
          <button
            type="button"
            disabled={!result || result.pathCount === 0}
            onClick={handleCommit}
            className="flex items-center gap-1.5 bg-[#D6B64C] px-3 py-1.5 text-[11px] font-semibold text-[#181A1D] hover:bg-[#E5C965] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" /> Insert Editable Paths into Stage
          </button>
        </div>
      </div>
    </div>
  );
};
