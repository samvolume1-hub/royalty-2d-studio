import React, { useState } from 'react';
import { StudioProject, TurnaroundView } from '../types/studio';
import {
  exportBakedSequence,
  exportCartoonAnimatorPackage,
  exportEditableRiggedCharacterPackage,
  exportMohoPackage,
  exportProjectJson,
  exportSingleRaster,
  exportSingleSvg,
} from '../services/exporter';
import { Download, AlertTriangle, CheckCircle2, FileArchive, Image, Film, RotateCcw } from 'lucide-react';

interface ExportCentreViewProps {
  project: StudioProject;
  svgRef: React.RefObject<SVGSVGElement | null>;
  onRenderFrameSvg: (frame: number) => Promise<string>;
  onRenderViewSvg?: (view: TurnaroundView) => Promise<string>;
  onNotify: (msg: string, tone?: 'info' | 'warning' | 'error') => void;
}

export const ExportCentreView: React.FC<ExportCentreViewProps> = ({
  project,
  svgRef,
  onRenderFrameSvg,
  onRenderViewSvg,
  onNotify,
}) => {
  const [ctaProfile, setCtaProfile] = useState<'G3_Template_Human' | 'G3_Free_Bone' | 'Prop'>('G3_Template_Human');
  const [resolution, setResolution] = useState<'1280x720' | '1920x1080' | '640x360'>('1280x720');
  const [transparent, setTransparent] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const [w, h] = resolution.split('x').map(Number);

  const runExport = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setProgress(0);
    try {
      await fn();
      onNotify(`Completed export: ${label}.`, 'info');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : `Export failed: ${label}.`, 'error');
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#202226] p-4 overflow-y-auto space-y-4">
      <div className="flex items-center justify-between border-b border-[#3E434B] pb-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#F4F5F6]">Professional Export Centre</h2>
          <p className="text-[11.5px] text-[#9AA2AE]">
            Export editable interchange packages for Moho & Cartoon Animator, baked animation sequences, or standalone vector artwork.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#B8BDC4]">
          <label className="flex items-center gap-1.5">
            Resolution
            <select
              value={resolution}
              onChange={(e) => setResolution(e.target.value as typeof resolution)}
              className="border border-[#3E434B] bg-[#1C1F23] px-2 py-1 text-[11px] font-mono"
            >
              <option value="1280x720">1280×720</option>
              <option value="1920x1080">1920×1080</option>
              <option value="640x360">640×360</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} />
            Transparent BG
          </label>
          <button
            type="button"
            title="Reset export options to default"
            onClick={() => {
              setCtaProfile('G3_Template_Human');
              setResolution('1280x720');
              setTransparent(true);
              onNotify('Reset export settings to default.', 'info');
            }}
            className="flex items-center gap-1 border border-[#3E434B] bg-[#2C3036] px-2 py-1 text-[10.5px] text-[#B8BDC4] hover:text-[#D6B64C]"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        </div>
      </div>

      {busy && (
        <div className="border border-[#D6B64C]/60 bg-[#2C3036] px-3 py-2 text-[11.5px] flex items-center justify-between">
          <span className="text-[#D6B64C]">Generating {busy}… {progress > 0 ? `${progress}%` : ''}</span>
          <div className="h-2 w-48 bg-[#181A1D] overflow-hidden">
            <div className="h-full bg-[#D6B64C] transition-all" style={{ width: `${Math.max(12, progress)}%` }} />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Section 1: Character Animation Interoperability */}
        <div className="border border-[#3E434B] bg-[#282B30] p-3.5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#F4F5F6]">
              <FileArchive className="h-4 w-4 text-[#D6B64C]" /> Character Interoperability
            </div>

            <div className="border border-[#D6B64C]/50 bg-[#202226] p-2.5 space-y-1.5 text-[11px]">
              <div className="font-medium text-[#D6B64C]">Editable Rigged Character (All 5 Views)</div>
              <div className="text-[#9AA2AE] text-[10.5px]">
                Downloads master SVG, all 5 turnaround SVGs (front, 3/4, side, back, top), separated part SVGs, plus full editable rig_and_properties.json & keyframes.
              </div>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() =>
                  runExport('Editable Rigged Character ZIP', () =>
                    exportEditableRiggedCharacterPackage(project, svgRef.current, onRenderViewSvg)
                  )
                }
                className="mt-1.5 flex w-full items-center justify-center gap-1.5 bg-[#D6B64C] py-1.5 font-semibold text-[#181A1D] hover:bg-[#E5C965] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" /> Download Rigged Character ZIP
              </button>
            </div>

            <div className="border border-[#3E434B] bg-[#202226] p-2.5 space-y-1.5 text-[11px]">
              <div className="font-medium text-[#F4F5F6]">Moho Preparation Package (ZIP)</div>
              <div className="text-[#9AA2AE] text-[10.5px]">
                Includes grouped SVG layers, all 5 turnaround views, PNG reference, suggested bone tree & anchor JSON, editable rig JSON, and import guide.
              </div>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => runExport('Moho Package ZIP', () => exportMohoPackage(project, svgRef.current, onRenderViewSvg))}
                className="mt-1.5 flex w-full items-center justify-center gap-1.5 border border-[#4A505A] bg-[#30343A] py-1.5 font-semibold text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[#D6B64C]" /> Export Moho Package
              </button>
            </div>

            <div className="border border-[#3E434B] bg-[#202226] p-2.5 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#F4F5F6]">Cartoon Animator G3 Package</span>
              </div>
              <select
                value={ctaProfile}
                onChange={(e) => setCtaProfile(e.target.value as typeof ctaProfile)}
                className="w-full border border-[#3E434B] bg-[#181A1D] px-2 py-1 text-[10.5px]"
              >
                <option value="G3_Template_Human">G3 Template Bone Human</option>
                <option value="G3_Free_Bone">G3 Free Bone Character</option>
                <option value="Prop">Standalone Prop / Accessory</option>
              </select>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() =>
                  runExport(`CTA ${ctaProfile} ZIP`, () =>
                    exportCartoonAnimatorPackage(project, svgRef.current, ctaProfile, onRenderViewSvg)
                  )
                }
                className="mt-1 flex w-full items-center justify-center gap-1.5 border border-[#4A505A] bg-[#30343A] py-1.5 text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[#D6B64C]" /> Export CTA G3 Package
              </button>
            </div>
          </div>

          <div className="border-t border-[#3E434B] pt-2 text-[10px] text-[#B8BDC4] flex items-start gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-[#D6B64C] shrink-0 mt-0.5" />
            <span>
              Honest compatibility notice: generic SVG/PNG exports do not automatically include native Moho Smart Bones or Cartoon Animator .ctActor skeletons. External app validation pending.
            </span>
          </div>
        </div>

        {/* Section 2: Baked Animation Export */}
        <div className="border border-[#3E434B] bg-[#282B30] p-3.5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#F4F5F6]">
              <Film className="h-4 w-4 text-[#D6B64C]" /> Baked Animation Footage
            </div>
            <p className="text-[11px] text-[#9AA2AE]">
              Range: frames <span className="font-mono text-[#F4F5F6] tabular-nums">{project.settings.startFrame}–{project.settings.endFrame}</span> at <span className="font-mono text-[#F4F5F6] tabular-nums">{project.settings.fps} FPS</span>. Baked footage is non-editable raster output.
            </p>

            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() =>
                runExport('PNG Sequence ZIP', () =>
                  exportBakedSequence(project, onRenderFrameSvg, {
                    mode: 'png_zip',
                    width: w,
                    height: h,
                    startFrame: project.settings.startFrame,
                    endFrame: Math.min(project.settings.endFrame, project.settings.startFrame + 60),
                    transparent,
                    onProgress: (p) => setProgress(p),
                  })
                )
              }
              className="flex w-full items-center justify-center gap-1.5 bg-[#30343A] border border-[#4A505A] py-2 text-[11px] text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#D6B64C]" /> Export Transparent PNG Sequence (ZIP)
            </button>

            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() =>
                runExport('Sprite Sheet ZIP', () =>
                  exportBakedSequence(project, onRenderFrameSvg, {
                    mode: 'spritesheet',
                    width: w,
                    height: h,
                    startFrame: project.settings.startFrame,
                    endFrame: Math.min(project.settings.endFrame, project.settings.startFrame + 35),
                    transparent,
                    onProgress: (p) => setProgress(p),
                  })
                )
              }
              className="flex w-full items-center justify-center gap-1.5 bg-[#30343A] border border-[#4A505A] py-2 text-[11px] text-[#F4F5F6] hover:bg-[#383D44] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#D6B64C]" /> Export Sprite Sheet (PNG + JSON)
            </button>
          </div>

          <div className="border-t border-[#3E434B] pt-2 text-[10px] text-[#9AA2AE] flex items-start gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#81B29A] shrink-0 mt-0.5" />
            <span>Baked frames preserve every visible scene character, independent lip-sync visemes, and morph targets.</span>
          </div>
        </div>

        {/* Section 3: Artwork & Project Source */}
        <div className="border border-[#3E434B] bg-[#282B30] p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#F4F5F6]">
            <Image className="h-4 w-4 text-[#D6B64C]" /> Artwork & Project Source
          </div>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => runExport('Master SVG', () => exportSingleSvg(svgRef.current, project.name, w, h))}
            className="flex w-full items-center justify-center gap-1.5 border border-[#4A505A] bg-[#30343A] py-2 text-[11px] hover:bg-[#383D44]"
          >
            <Download className="h-3.5 w-3.5 text-[#D6B64C]" /> Download Editable SVG
          </button>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => runExport('PNG Frame', () => exportSingleRaster(svgRef.current, project.name, 'png', w, h, transparent))}
            className="flex w-full items-center justify-center gap-1.5 border border-[#4A505A] bg-[#30343A] py-2 text-[11px] hover:bg-[#383D44]"
          >
            <Download className="h-3.5 w-3.5 text-[#D6B64C]" /> Download PNG ({resolution})
          </button>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => runExport('JPEG Frame', () => exportSingleRaster(svgRef.current, project.name, 'jpeg', w, h, false, project.scene.backgroundColor))}
            className="flex w-full items-center justify-center gap-1.5 border border-[#4A505A] bg-[#30343A] py-2 text-[11px] hover:bg-[#383D44]"
          >
            <Download className="h-3.5 w-3.5 text-[#D6B64C]" /> Download JPEG ({resolution})
          </button>
          <button
            type="button"
            onClick={() => exportProjectJson(project)}
            className="flex w-full items-center justify-center gap-1.5 border border-[#D6B64C]/60 bg-[#22252A] py-2 text-[11px] text-[#D6B64C] hover:bg-[#30343A]"
          >
            <Download className="h-3.5 w-3.5" /> Backup Full Project (.royalty2d.json)
          </button>
        </div>
      </div>

      {/* Preflight Feature Preservation Matrix */}
      <div className="border border-[#3E434B] bg-[#282B30] p-3">
        <div className="text-[12px] font-semibold text-[#F4F5F6] mb-2">Preflight Compatibility Matrix</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-[#22252A] text-[#9AA2AE] border-b border-[#3E434B]">
              <tr>
                <th className="px-2.5 py-1.5">Feature</th>
                <th className="px-2.5 py-1.5">SVG / Vector</th>
                <th className="px-2.5 py-1.5">Moho Package</th>
                <th className="px-2.5 py-1.5">Cartoon Animator G3</th>
                <th className="px-2.5 py-1.5">PNG Sequence</th>
              </tr>
            </thead>
            <tbody className="text-[#B8BDC4]">
              <tr className="border-b border-[#30343A]">
                <td className="px-2.5 py-1.5 text-[#F4F5F6]">Layered Body & Hair Groups</td>
                <td className="px-2.5 py-1.5 text-[#81B29A]">Preserved</td>
                <td className="px-2.5 py-1.5 text-[#81B29A]">Preserved</td>
                <td className="px-2.5 py-1.5 text-[#81B29A]">Preserved</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">Baked</td>
              </tr>
              <tr className="border-b border-[#30343A]">
                <td className="px-2.5 py-1.5 text-[#F4F5F6]">Joint Pivots & Anchors</td>
                <td className="px-2.5 py-1.5 text-[#9AA2AE]">N/A</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">JSON Guide</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">JSON Guide</td>
                <td className="px-2.5 py-1.5 text-[#9AA2AE]">Omitted</td>
              </tr>
              <tr className="border-b border-[#30343A]">
                <td className="px-2.5 py-1.5 text-[#F4F5F6]">Native Smart Bones / IK</td>
                <td className="px-2.5 py-1.5 text-[#9AA2AE]">Omitted</td>
                <td className="px-2.5 py-1.5 text-[#E07A5F]">Manual Finish in Moho</td>
                <td className="px-2.5 py-1.5 text-[#E07A5F]">Manual Finish in CTA</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">Baked Pose</td>
              </tr>
              <tr>
                <td className="px-2.5 py-1.5 text-[#F4F5F6]">Lip-Sync & Morph Targets</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">Active Frame</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">Spec JSON</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">Spec JSON</td>
                <td className="px-2.5 py-1.5 text-[#D6B64C]">Baked</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
