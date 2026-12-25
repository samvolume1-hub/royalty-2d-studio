import React, { useMemo, useState } from 'react';
import { AssetCategory, AssetRecord, CharacterSpec, ParticleEffectType } from '../types/studio';
import { sanitizeSvg } from '../services/svgSanitizer';
import { LIBRARY_RULES, inferBehaviorForAsset } from '../services/libraryBehaviors';
import { convertAssetToSmartComponent } from '../services/smartComponent';
import { CharacterSvg } from './CharacterSvg';
import { Search, Star, Upload, Plus, X, Trash2, Sparkles, RotateCcw } from 'lucide-react';

interface AssetLibraryViewProps {
  assets: AssetRecord[];
  autoConvertGlobal?: boolean;
  onToggleAutoConvertGlobal?: (enabled: boolean) => void;
  onToggleAssetAutoConvert?: (id: string, enabled: boolean) => void;
  onToggleFavorite: (id: string) => void;
  onImportAsset: (asset: AssetRecord) => void;
  onDeleteCustomAsset: (id: string) => void;
  onLoadCharacter: (spec: CharacterSpec) => void;
  onApplyHair: (hairId: NonNullable<AssetRecord['hairStyleId']>) => void;
  onApplyTop: (topId: NonNullable<AssetRecord['topStyleId']>) => void;
  onFitAccessory: (accId: NonNullable<AssetRecord['accessoryId']>, label: string) => void;
  onPlacePropOnScene: (asset: AssetRecord) => void;
  onApplyVfx: (vfx: ParticleEffectType) => void;
  onOpenVectorizerWithImage: (dataUrl: string, name: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'warning' | 'error') => void;
}

const CATEGORIES: Array<{ id: AssetCategory | 'all' | 'favorites'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'characters', label: 'Characters' },
  { id: 'hair', label: 'Hair' },
  { id: 'clothing', label: 'Clothing' },
  { id: 'props', label: 'Props & Acc' },
  { id: 'environments', label: 'Environments' },
  { id: 'buildings', label: 'Buildings' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'animals', label: 'Animals' },
  { id: 'vfx', label: 'VFX' },
  { id: 'references', label: 'Reference Sheets' },
];

export const AssetLibraryView: React.FC<AssetLibraryViewProps> = ({
  assets,
  autoConvertGlobal = true,
  onToggleAutoConvertGlobal,
  onToggleAssetAutoConvert,
  onToggleFavorite,
  onImportAsset,
  onDeleteCustomAsset,
  onLoadCharacter,
  onApplyHair,
  onApplyTop,
  onFitAccessory,
  onPlacePropOnScene,
  onApplyVfx,
  onOpenVectorizerWithImage,
  onNotify,
}) => {
  const [category, setCategory] = useState<AssetCategory | 'all' | 'favorites'>('all');
  const [query, setQuery] = useState('');
  const [inspectAsset, setInspectAsset] = useState<AssetRecord | null>(null);
  const [localAutoMap, setLocalAutoMap] = useState<Record<string, boolean>>({});
  const [localGlobalAuto, setLocalGlobalAuto] = useState(true);
  const isGlobalAuto = onToggleAutoConvertGlobal ? autoConvertGlobal : localGlobalAuto;

  const isAssetAutoEnabled = (asset: AssetRecord) => {
    if (localAutoMap[asset.id] !== undefined) return localAutoMap[asset.id];
    return asset.autoConvertEnabled !== false;
  };

  const toggleAssetAuto = (asset: AssetRecord, val: boolean) => {
    if (onToggleAssetAutoConvert) {
      onToggleAssetAutoConvert(asset.id, val);
    } else {
      setLocalAutoMap((prev) => ({ ...prev, [asset.id]: val }));
    }
    onNotify(
      val
        ? `Auto-convert ON for "${asset.name}".`
        : `Auto-convert OFF for "${asset.name}" (loads as raw asset).`,
      'info'
    );
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (category === 'favorites' && !a.favorite) return false;
      if (category !== 'all' && category !== 'favorites' && a.category !== category) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.subcategory.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q)) ||
        a.source.toLowerCase().includes(q)
      );
    });
  }, [assets, category, query]);

  const editableCount = assets.filter((a) => a.kind !== 'reference_sheet').length;
  const refCount = assets.filter((a) => a.kind === 'reference_sheet').length;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

    if (isSvg) {
      const text = await file.text();
      const { safeSvg, warnings } = sanitizeSvg(text);
      if (!safeSvg) {
        onNotify(warnings[0] || 'Invalid SVG file.', 'error');
        return;
      }
      let rec: AssetRecord = {
        id: `custom_${Date.now()}`,
        name: file.name.replace(/\.svg$/i, ''),
        category: 'props',
        subcategory: 'Imported SVG',
        kind: 'imported_svg',
        source: `User Import (${file.name})`,
        license: 'User Owned',
        tags: ['imported', 'svg', 'custom'],
        favorite: false,
        collections: ['Custom Imports'],
        dimensions: { width: 240, height: 240 },
        rigReady: false,
        views: ['front'],
        fileFormat: 'SVG',
        svgContent: safeSvg,
        autoConvertEnabled: isGlobalAuto,
        createdAt: new Date().toISOString(),
      };
      if (isGlobalAuto) {
        const { smartAsset, meta } = convertAssetToSmartComponent(rec);
        rec = smartAsset;
        onImportAsset(rec);
        onNotify(`✓ Auto-converted "${rec.name}" to Smart Component (${meta.detectedCategory} · ${meta.detectedBehavior} · ${meta.nodeCount} nodes).`, 'info');
      } else {
        onImportAsset(rec);
        onNotify(
          warnings.length > 0 ? `Imported "${rec.name}" (${warnings.length} item(s) sanitized).` : `Imported raw SVG "${rec.name}" (auto-convert OFF).`,
          warnings.length > 0 ? 'warning' : 'info'
        );
      }
      return;
    }

    if (!file.type.startsWith('image/')) {
      onNotify('Supported import formats: SVG, PNG, JPEG, WebP.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const rec: AssetRecord = {
        id: `custom_${Date.now()}`,
        name: file.name.replace(/\.(png|jpg|jpeg|webp)$/i, ''),
        category: 'references',
        subcategory: 'Imported Raster',
        kind: 'imported_raster',
        source: `User Import (${file.name})`,
        license: 'User Owned',
        tags: ['imported', 'raster', 'custom'],
        favorite: false,
        collections: ['Custom Imports'],
        dimensions: { width: 512, height: 512 },
        rigReady: false,
        views: ['front'],
        fileFormat: file.type.split('/')[1].toUpperCase(),
        thumbnailUrl: dataUrl,
        notes: 'Imported raster reference — convert via Vector Reconstruction to create editable vector paths.',
        createdAt: new Date().toISOString(),
      };
      onImportAsset(rec);
      onNotify(`Imported raster "${rec.name}" into library.`, 'info');
    };
    reader.readAsDataURL(file);
  };

  const handlePrimaryAction = (asset: AssetRecord) => {
    const autoOn = isGlobalAuto && isAssetAutoEnabled(asset);
    const preparedAsset: AssetRecord =
      autoOn && asset.svgContent && asset.kind !== 'smart_component'
        ? convertAssetToSmartComponent(asset).smartAsset
        : {
            ...asset,
            behavior: autoOn ? asset.behavior || inferBehaviorForAsset(asset) : undefined,
          };

    if (preparedAsset.kind === 'character_preset' && preparedAsset.characterPreset) {
      onLoadCharacter(preparedAsset.characterPreset as CharacterSpec);
    } else if (preparedAsset.hairStyleId) {
      onApplyHair(preparedAsset.hairStyleId);
    } else if (preparedAsset.topStyleId) {
      onApplyTop(preparedAsset.topStyleId);
    } else if (preparedAsset.accessoryId) {
      onFitAccessory(preparedAsset.accessoryId, preparedAsset.name);
    } else if (preparedAsset.vfxType) {
      onApplyVfx(preparedAsset.vfxType);
    } else if (preparedAsset.svgContent) {
      onPlacePropOnScene(preparedAsset);
    } else if (preparedAsset.thumbnailUrl) {
      setInspectAsset(preparedAsset);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#202226] overflow-hidden">
      {/* Header Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#3E434B] bg-[#282B30] px-3 py-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[14px] font-semibold text-[#F4F5F6]">Production Asset Library</h2>
            <span className="text-[11px] text-[#9AA2AE]">
              {editableCount} editable assets · {refCount} reference boards
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            title="Automatically convert imported/loaded SVG assets into Intelligent Smart Components with auto-behavior, scale & grounding"
            className="flex items-center gap-1.5 border border-[#3E434B] bg-[#202226] px-2 py-1 text-[10.5px] text-[#C8CCD2] cursor-pointer"
          >
            <input
              type="checkbox"
              checked={isGlobalAuto}
              onChange={(e) => {
                if (onToggleAutoConvertGlobal) {
                  onToggleAutoConvertGlobal(e.target.checked);
                } else {
                  setLocalGlobalAuto(e.target.checked);
                }
              }}
            />
            <Sparkles className={`h-3 w-3 ${isGlobalAuto ? 'text-[#D6B64C]' : 'text-[#7D8590]'}`} />
            <span>Auto-Convert Smart</span>
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-[#7D8590]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search assets, tags, source…"
              className="w-48 border border-[#3E434B] bg-[#1C1F23] pl-7 pr-2 py-1 text-[11px] text-[#F4F5F6]"
            />
          </div>
          <button
            type="button"
            title="Reset library search and filters"
            onClick={() => {
              setCategory('all');
              setQuery('');
              setLocalGlobalAuto(true);
              if (onToggleAutoConvertGlobal) onToggleAutoConvertGlobal(true);
            }}
            className="flex items-center gap-1 border border-[#3E434B] bg-[#30343A] px-2 py-1 text-[10.5px] text-[#B8BDC4] hover:text-[#D6B64C]"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
          <label className="flex cursor-pointer items-center gap-1.5 bg-[#D6B64C] px-2.5 py-1 text-[11px] font-semibold text-[#181A1D] hover:bg-[#E5C965]">
            <Upload className="h-3.5 w-3.5" />
            Import Asset
            <input type="file" accept=".svg,.png,.jpg,.jpeg,.webp" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* Category Filter Strip + Active Library Rule Hint */}
      <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-[#3E434B] bg-[#24272C] px-3 py-1.5">
        <div className="flex items-center gap-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-2 py-1 text-[11px] whitespace-nowrap shrink-0 border transition-colors ${
                category === c.id
                  ? 'border-[#D6B64C]/70 bg-[#363B43] text-[#D6B64C]'
                  : 'border-transparent text-[#B8BDC4] hover:bg-[#30343A] hover:text-[#F4F5F6]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {category !== 'all' && category !== 'favorites' && LIBRARY_RULES[category] && (
          <span className="text-[10px] text-[#D6B64C] whitespace-nowrap shrink-0 font-mono">
            Rule: {LIBRARY_RULES[category].label}
          </span>
        )}
      </div>

      {/* Asset Grid */}
      <div className="flex-1 overflow-y-auto p-3">
        {filtered.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center border border-dashed border-[#3E434B] text-[12px] text-[#7D8590]">
            No assets match "{query}". Clear your search or import a custom SVG/PNG asset.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
            {filtered.map((asset) => {
              const isRef = asset.kind === 'reference_sheet' || asset.kind === 'imported_raster';
              return (
                <div
                  key={asset.id}
                  className="group flex flex-col border border-[#3E434B] bg-[#282B30] hover:border-[#D6B64C]/70 transition-colors"
                >
                  {/* Thumbnail Area */}
                  <div
                    onClick={() => setInspectAsset(asset)}
                    className="relative flex h-32 cursor-pointer items-center justify-center overflow-hidden border-b border-[#3E434B] bg-[#1C1F23] p-2"
                  >
                    {asset.kind === 'character_preset' && asset.characterPreset ? (
                      <svg viewBox="-110 -210 220 390" className="h-full w-full">
                        <CharacterSvg character={asset.characterPreset as CharacterSpec} />
                      </svg>
                    ) : asset.svgContent ? (
                      <div
                        className="h-full w-full flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                        dangerouslySetInnerHTML={{ __html: sanitizeSvg(asset.svgContent).safeSvg }}
                      />
                    ) : asset.thumbnailUrl ? (
                      <img
                        src={asset.thumbnailUrl}
                        alt={asset.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="text-center">
                        <div className="font-mono text-[10px] text-[#D6B64C]">{asset.fileFormat}</div>
                        <div className="text-[10.5px] text-[#9AA2AE] mt-1">{asset.subcategory}</div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(asset.id);
                      }}
                      className="absolute right-1.5 top-1.5 bg-[#202226]/80 p-1 text-[#B8BDC4] hover:text-[#D6B64C]"
                      title="Toggle favorite"
                    >
                      <Star className={`h-3.5 w-3.5 ${asset.favorite ? 'fill-[#D6B64C] text-[#D6B64C]' : ''}`} />
                    </button>
                  </div>

                  {/* Details */}
                  <div className="flex flex-1 flex-col justify-between p-2 space-y-2">
                    <div className="space-y-1">
                      <div className="truncate text-[11.5px] font-medium text-[#F4F5F6]" title={asset.name}>
                        {asset.name}
                      </div>
                      <div className="text-[10px] text-[#8C949E] truncate">
                        {asset.kind === 'reference_sheet' ? 'Reference only' : asset.fileFormat} · {asset.subcategory}
                      </div>
                      {!isRef && (
                        <div className="flex items-center justify-between gap-1 text-[9.5px] pt-0.5">
                          <span className="font-mono text-[#D6B64C] truncate">
                            {(asset.behavior || inferBehaviorForAsset(asset)).type.replace('_', ' ')}
                          </span>
                          <label className="flex items-center gap-1 text-[#9AA2AE] cursor-pointer shrink-0" title="Auto-convert this asset to Smart Component on load">
                            <input
                              type="checkbox"
                              checked={isAssetAutoEnabled(asset)}
                              onChange={(e) => toggleAssetAuto(asset, e.target.checked)}
                            />
                            <span>Smart</span>
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handlePrimaryAction(asset)}
                        className="flex flex-1 items-center justify-center gap-1 border border-[#3E434B] bg-[#30343A] py-1 text-[10.5px] text-[#F4F5F6] hover:bg-[#383D44]"
                      >
                        <Plus className="h-3 w-3 text-[#D6B64C]" />
                        {isRef ? 'Inspect' : asset.kind === 'character_preset' ? 'Load Rig' : asset.vfxType ? 'Apply VFX' : asset.svgContent ? 'Place' : 'Smart Fit'}
                      </button>
                      {asset.id.startsWith('custom_') && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomAsset(asset.id)}
                          className="border border-[#3E434B] bg-[#24272C] p-1 text-[#9AA2AE] hover:text-[#E07A5F]"
                          title="Delete imported asset"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* In-Window Asset Inspector Modal */}
      {inspectAsset && (
        <div
          onClick={() => setInspectAsset(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col border border-[#3E434B] bg-[#282B30]"
          >
            <div className="flex items-center justify-between border-b border-[#3E434B] bg-[#202226] px-4 py-2.5">
              <div>
                <div className="text-[13px] font-semibold text-[#F4F5F6]">{inspectAsset.name}</div>
                <div className="text-[10.5px] text-[#9AA2AE]">
                  {inspectAsset.source} · {inspectAsset.license} · {inspectAsset.dimensions.width}×{inspectAsset.dimensions.height}
                </div>
              </div>
              <button type="button" onClick={() => setInspectAsset(null)} className="text-[#9AA2AE] hover:text-[#F4F5F6]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-[#181A1D] p-4 min-h-[260px]">
              {inspectAsset.thumbnailUrl ? (
                <img src={inspectAsset.thumbnailUrl} alt={inspectAsset.name} referrerPolicy="no-referrer" className="max-h-[60vh] max-w-full object-contain" />
              ) : inspectAsset.svgContent ? (
                <div className="h-64 w-64 flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: sanitizeSvg(inspectAsset.svgContent).safeSvg }} />
              ) : inspectAsset.characterPreset ? (
                <svg viewBox="-120 -210 240 400" className="h-72 w-60">
                  <CharacterSvg character={inspectAsset.characterPreset as CharacterSpec} />
                </svg>
              ) : (
                <div className="text-[#9AA2AE] text-[12px]">{inspectAsset.fileFormat} Preset</div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-[#3E434B] bg-[#24272C] px-4 py-2.5 text-[11px] gap-3">
              <div className="text-[#B8BDC4] max-w-lg space-y-1">
                <div>
                  {inspectAsset.notes || `Format: ${inspectAsset.fileFormat} · Auto-Behavior: ${(inspectAsset.behavior || inferBehaviorForAsset(inspectAsset)).type} · Grounded: ${(inspectAsset.behavior || inferBehaviorForAsset(inspectAsset)).grounded ? 'Yes' : 'Free'}`}
                </div>
                {inspectAsset.smartMeta && (
                  <div className="text-[10px] font-mono text-[#D6B64C]">
                    Smart Component: {inspectAsset.smartMeta.summary}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {inspectAsset.kind !== 'reference_sheet' && (
                  <label className="flex items-center gap-1 text-[10.5px] text-[#B8BDC4] border border-[#3E434B] bg-[#1E2126] px-2 py-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAssetAutoEnabled(inspectAsset)}
                      onChange={(e) => toggleAssetAuto(inspectAsset, e.target.checked)}
                    />
                    Auto-Convert
                  </label>
                )}
                {inspectAsset.thumbnailUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenVectorizerWithImage(inspectAsset.thumbnailUrl!, inspectAsset.name);
                      setInspectAsset(null);
                    }}
                    className="border border-[#3E434B] bg-[#30343A] px-3 py-1.5 text-[#F4F5F6] hover:bg-[#383D44]"
                  >
                    Vectorize Reference
                  </button>
                )}
                {inspectAsset.kind !== 'reference_sheet' && (
                  <button
                    type="button"
                    onClick={() => {
                      handlePrimaryAction(inspectAsset);
                      setInspectAsset(null);
                    }}
                    className="bg-[#D6B64C] px-3 py-1.5 font-semibold text-[#181A1D] hover:bg-[#E5C965]"
                  >
                    Use Asset
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
