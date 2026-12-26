import React, { useEffect, useRef, useState } from 'react';
import { AudioMarker, StudioProject, VisemeId } from '../types/studio';
import { Upload, Plus, Trash2, Volume2, Wand2, RotateCcw } from 'lucide-react';

interface AudioLipSyncViewProps {
  project: StudioProject;
  currentFrame: number;
  onUpdateAudio: (patch: Partial<StudioProject['audio']>) => void;
  onChangeFrame: (frame: number) => void;
  onPreviewViseme: (v: VisemeId) => void;
  onSyncMarkersToTrack: () => void;
  onNotify: (msg: string, tone?: 'info' | 'warning' | 'error') => void;
}

const VISEMES: VisemeId[] = ['Rest', 'AI', 'E', 'O', 'U', 'FV', 'L', 'MBP', 'WQ'];

export const AudioLipSyncView: React.FC<AudioLipSyncViewProps> = ({
  project,
  currentFrame,
  onUpdateAudio,
  onChangeFrame,
  onPreviewViseme,
  onSyncMarkersToTrack,
  onNotify,
}) => {
  const waveRef = useRef<HTMLCanvasElement | null>(null);
  const [newViseme, setNewViseme] = useState<VisemeId>('AI');
  const [newLabel, setNewLabel] = useState('');
  const [decoding, setDecoding] = useState(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const audio = project.audio;
  const fps = project.settings.fps;

  useEffect(() => {
    const audioElement = audioElRef.current;
    if (!audioElement) return;
    if (audio.audioUrl) {
      audioElement.src = audio.audioUrl;
      audioElement.load();
    } else {
      audioElement.removeAttribute('src');
      audioElement.load();
    }
  }, [audio.audioUrl, audio.fileName]);

  useEffect(() => {
    const canvas = waveRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#181A1D';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#2B3038';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const peaks = audio.samplePeaks.length > 0
      ? audio.samplePeaks
      : Array.from({ length: 140 }, (_, i) => 0.1 + Math.abs(Math.sin(i * 0.25)) * 0.25 * (i % 7 === 0 ? 1.8 : 1));

    const barW = w / peaks.length;
    ctx.fillStyle = audio.samplePeaks.length > 0 ? '#D6B64C' : '#454C56';
    peaks.forEach((p, idx) => {
      const bh = Math.max(2, p * (h * 0.85));
      ctx.fillRect(idx * barW, (h - bh) / 2, Math.max(1, barW - 1), bh);
    });

    // Draw dialogue markers
    const maxFrame = Math.max(project.settings.endFrame, 1);
    audio.markers.forEach((m) => {
      const x = (m.frame / maxFrame) * w;
      ctx.strokeStyle = '#5FA8D3';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.fillStyle = '#5FA8D3';
      ctx.font = '10px IBM Plex Mono, monospace';
      ctx.fillText(m.viseme, x + 3, 14);
    });

    // Playhead
    const px = (currentFrame / maxFrame) * w;
    ctx.strokeStyle = '#E5C965';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }, [audio.samplePeaks, audio.markers, currentFrame, project.settings.endFrame]);

  const handleImportAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDecoding(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const ch = decoded.getChannelData(0);
      const buckets = 180;
      const blockSize = Math.max(1, Math.floor(ch.length / buckets));
      const peaks: number[] = [];
      for (let i = 0; i < buckets; i++) {
        let sum = 0;
        const start = i * blockSize;
        for (let j = 0; j < blockSize && start + j < ch.length; j++) {
          sum = Math.max(sum, Math.abs(ch[start + j]));
        }
        peaks.push(Math.min(1, sum));
      }
      await ctx.close();

      const audioUrl = URL.createObjectURL(file);
      if (audioElRef.current) audioElRef.current.src = audioUrl;

      onUpdateAudio({
        fileName: file.name,
        durationSec: Number(decoded.duration.toFixed(2)),
        samplePeaks: peaks,
        markers: [],
        audioUrl,
        cloudAssetId: undefined,
        mediaItemId: undefined,
        muted: false,
      });
      onNotify(`Decoded "${file.name}" (${decoded.duration.toFixed(1)}s).`, 'info');
    } catch {
      onNotify('Could not decode audio file. Please try WAV, MP3, or OGG.', 'error');
    } finally {
      setDecoding(false);
    }
  };

  const handleAutoAmplitudeMarkers = () => {
    if (audio.samplePeaks.length === 0) {
      onNotify('Import an audio file first to generate amplitude-driven mouth timing.', 'warning');
      return;
    }
    const maxF = project.settings.endFrame;
    const markers: AudioMarker[] = [];
    const step = 12;
    for (let i = 0; i < audio.samplePeaks.length; i += step) {
      const peak = audio.samplePeaks[i];
      const frame = Math.max(1, Math.min(maxF, Math.round((i / audio.samplePeaks.length) * maxF)));
      const viseme: VisemeId = peak > 0.65 ? 'AI' : peak > 0.42 ? 'O' : peak > 0.22 ? 'E' : peak > 0.12 ? 'MBP' : 'Rest';
      markers.push({
        id: `auto_m_${i}`,
        timeSec: Number((frame / fps).toFixed(2)),
        frame,
        viseme,
        label: `Peak ${Math.round(peak * 100)}%`,
      });
    }
    onUpdateAudio({ markers });
    onNotify(`Generated ${markers.length} amplitude-driven viseme markers (local heuristic, not speech recognition).`, 'info');
  };

  const handleAddMarker = () => {
    const marker: AudioMarker = {
      id: `m_${Date.now()}`,
      timeSec: Number((currentFrame / fps).toFixed(2)),
      frame: currentFrame,
      viseme: newViseme,
      label: newLabel.trim() || newViseme,
    };
    onUpdateAudio({ markers: [...audio.markers, marker].sort((a, b) => a.frame - b.frame) });
    setNewLabel('');
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#202226] p-4 overflow-y-auto space-y-4">
      <div className="flex items-center justify-between border-b border-[#3E434B] pb-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#F4F5F6]">Audio & Lip-Sync Studio</h2>
          <p className="text-[11.5px] text-[#9AA2AE]">
            Import a session-only preview or choose a project audio asset for a durable, character-specific source; place viseme markers and bake them into the timeline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 border border-[#3E434B] bg-[#30343A] px-3 py-1.5 text-[11.5px] text-[#F4F5F6] hover:bg-[#383D44]">
            <Upload className="h-3.5 w-3.5 text-[#D6B64C]" />
            {decoding ? 'Decoding…' : 'Import Audio'}
            <input type="file" accept="audio/*" onChange={handleImportAudio} className="hidden" />
          </label>
          <label className="flex items-center gap-1.5 text-[10.5px] text-[#B8BDC4]">
            Character source
            <select
              data-testid="character-audio-source"
              aria-label="Character audio source"
              value={audio.mediaItemId || ''}
              onChange={(event) => {
                const media = (project.mediaItems || []).find((item) => item.id === event.target.value && item.kind === 'audio');
                if (!media) {
                  onUpdateAudio({
                    fileName: null,
                    durationSec: 0,
                    samplePeaks: [],
                    markers: [],
                    audioUrl: undefined,
                    cloudAssetId: undefined,
                    mediaItemId: undefined,
                  });
                  return;
                }
                const audioUrl = media.objectUrl || media.dataUrl;
                onUpdateAudio({
                  fileName: media.name,
                  durationSec: media.durationSec || 0,
                  samplePeaks: media.samplePeaks || [],
                  markers: [],
                  audioUrl,
                  cloudAssetId: media.cloudAssetId,
                  mediaItemId: media.id,
                  muted: media.muted ?? false,
                });
              }}
              className="max-w-[190px] border border-[#3E434B] bg-[#1E2126] px-2 py-1 text-[10.5px] text-[#F4F5F6]"
            >
              <option value="">Unlinked / session import</option>
              {(project.mediaItems || []).filter((item) => item.kind === 'audio').map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {item.id.slice(-6)}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={handleAutoAmplitudeMarkers}
            className="flex items-center gap-1.5 border border-[#3E434B] bg-[#30343A] px-3 py-1.5 text-[11.5px] text-[#F4F5F6] hover:bg-[#383D44]"
          >
            <Wand2 className="h-3.5 w-3.5 text-[#D6B64C]" />
            Amplitude Sync
          </button>
          <button
            type="button"
            onClick={onSyncMarkersToTrack}
            className="bg-[#D6B64C] px-3 py-1.5 text-[11.5px] font-semibold text-[#181A1D] hover:bg-[#E5C965]"
          >
            Push to Timeline Track
          </button>
          <button
            type="button"
            title="Reset audio markers and preview"
            onClick={() => {
              onUpdateAudio({ markers: [], fileName: null, durationSec: 0, samplePeaks: [], audioUrl: undefined, cloudAssetId: undefined, mediaItemId: undefined });
              onPreviewViseme('Rest');
              onNotify('Reset audio & lip-sync parameters to default.', 'info');
            }}
            className="flex items-center gap-1 border border-[#3E434B] bg-[#30343A] px-2.5 py-1.5 text-[11px] text-[#B8BDC4] hover:text-[#D6B64C]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Audio Meta & Waveform */}
      <div className="border border-[#3E434B] bg-[#282B30] p-3 space-y-2.5">
        <div className="flex items-center justify-between text-[11.5px]">
          <div className="flex items-center gap-2 text-[#B8BDC4]">
            <Volume2 className="h-4 w-4 text-[#D6B64C]" />
            <span>{audio.fileName || 'No audio imported (preview waveform placeholder shown)'}</span>
            <span className="text-[#7D8590]">·</span>
            <span className="font-mono tabular-nums">{audio.durationSec.toFixed(2)}s</span>
          </div>
          <span className="text-[10.5px] text-[#7D8590]">
            Note: Amplitude Sync uses local audio loudness, not cloud speech recognition.
          </span>
        </div>

        <canvas
          ref={waveRef}
          width={960}
          height={120}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = (e.clientX - rect.left) / Math.max(1, rect.width);
            onChangeFrame(Math.max(1, Math.min(project.settings.endFrame, Math.round(frac * project.settings.endFrame))));
          }}
          className="h-28 w-full cursor-pointer border border-[#3E434B]"
        />
        <audio ref={audioElRef} controls className={`h-8 w-full ${audio.fileName ? '' : 'hidden'}`} />
      </div>

      {/* Viseme Palette & Marker Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4">
        <div className="border border-[#3E434B] bg-[#282B30] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#F4F5F6]">Dialogue & Viseme Markers ({audio.markers.length})</span>
            <div className="flex items-center gap-1.5">
              <select
                value={newViseme}
                onChange={(e) => {
                  const v = e.target.value as VisemeId;
                  setNewViseme(v);
                  onPreviewViseme(v);
                }}
                className="border border-[#3E434B] bg-[#1C1F23] px-1.5 py-1 text-[11px] font-mono"
              >
                {VISEMES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
              <input
                type="text"
                placeholder="Syllable / cue"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="w-28 border border-[#3E434B] bg-[#1C1F23] px-2 py-1 text-[11px]"
              />
              <button
                type="button"
                onClick={handleAddMarker}
                className="flex items-center gap-1 bg-[#383D44] border border-[#4A505A] px-2 py-1 text-[11px] hover:bg-[#444A54]"
              >
                <Plus className="h-3 w-3 text-[#D6B64C]" /> F{currentFrame}
              </button>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto border border-[#3E434B]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#22252A] text-[#9AA2AE] border-b border-[#3E434B]">
                <tr>
                  <th className="px-2.5 py-1.5">Frame</th>
                  <th className="px-2.5 py-1.5">Time</th>
                  <th className="px-2.5 py-1.5">Viseme</th>
                  <th className="px-2.5 py-1.5">Cue</th>
                  <th className="px-2.5 py-1.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {audio.markers.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => {
                      onChangeFrame(m.frame);
                      onPreviewViseme(m.viseme);
                    }}
                    className="border-b border-[#30343A] hover:bg-[#30343A] cursor-pointer"
                  >
                    <td className="px-2.5 py-1.5 font-mono tabular-nums text-[#D6B64C]">{m.frame}</td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums text-[#B8BDC4]">{m.timeSec.toFixed(2)}s</td>
                    <td className="px-2.5 py-1.5 font-mono text-[#F4F5F6]">{m.viseme}</td>
                    <td className="px-2.5 py-1.5 text-[#B8BDC4]">{m.label}</td>
                    <td className="px-2.5 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateAudio({ markers: audio.markers.filter((x) => x.id !== m.id) });
                        }}
                        className="text-[#7D8590] hover:text-[#E07A5F]"
                      >
                        <Trash2 className="h-3.5 w-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="border border-[#3E434B] bg-[#282B30] p-3 space-y-2.5">
          <div className="text-[12px] font-semibold text-[#F4F5F6]">Mouth Shape Preview Board</div>
          <div className="grid grid-cols-3 gap-1.5">
            {VISEMES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setNewViseme(v);
                  onPreviewViseme(v);
                }}
                className={`border p-2 text-center transition-colors ${
                  project.character.viseme === v
                    ? 'border-[#D6B64C] bg-[#363B43] text-[#D6B64C]'
                    : 'border-[#3E434B] bg-[#202226] text-[#B8BDC4] hover:bg-[#2E3238]'
                }`}
              >
                <div className="font-mono text-[12px] font-semibold">{v}</div>
                <div className="text-[9.5px] text-[#7D8590] mt-0.5">
                  {v === 'Rest' ? 'Closed' : v === 'AI' ? 'Open ah' : v === 'E' ? 'Wide ee' : v === 'O' ? 'Round oh' : v === 'U' ? 'Tight oo' : v === 'FV' ? 'Lip bite' : v === 'L' ? 'Tongue' : v === 'MBP' ? 'Pressed' : 'Puckered'}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
