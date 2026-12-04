import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Film,
  Music,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Upload,
  X,
} from "lucide-react";
import type {
  AspectRatioPreset,
  ColorGradePreset,
  MediaItem,
  MontageSettings,
  MusicPreset,
  TransitionStyle,
} from "../types/studio";
import { decodeUploadedAudio, startMontageAudio, type AudioSession } from "../utils/audioEngine";
import {
  buildTimeline,
  exportMontageVideo,
  getResolutionForAspect,
  pauseAllPreviewVideos,
  renderMontageFrame,
  syncPreviewVideos,
} from "../utils/videoRenderer";
import type { MobileTab } from "./MobileTabBar";

interface MontageStudioProps {
  selectedItems: MediaItem[];
  settings: MontageSettings;
  onUpdateSettings: (patch: Partial<MontageSettings>) => void;
  exportTriggerCount: number;
  onExportStateChange: (exporting: boolean) => void;
  mobileActiveTab: MobileTab;
}

function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function MontageStudio({
  selectedItems,
  settings,
  onUpdateSettings,
  exportTriggerCount,
  onExportStateChange,
  mobileActiveTab,
}: MontageStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const audioSessionRef = useRef<AudioSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedVideo, setExportedVideo] = useState<{
    url: string;
    blob: Blob;
    mimeType: string;
    filename: string;
    sizeMb: string;
  } | null>(null);

  const { segments, totalDurationSec } = useMemo(
    () => buildTimeline(selectedItems, settings),
    [selectedItems, settings]
  );

  const previewRes = useMemo(
    () => getResolutionForAspect(settings.aspectRatio, "preview"),
    [settings.aspectRatio]
  );

  const paintFrameAt = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!ctx) return;
      renderMontageFrame(
        ctx,
        previewRes.width,
        previewRes.height,
        timeSec,
        segments,
        totalDurationSec,
        settings
      );
    },
    [previewRes, segments, totalDurationSec, settings]
  );

  useEffect(() => {
    if (playheadSec > totalDurationSec) {
      setPlayheadSec(0);
      setIsPlaying(false);
    }
  }, [totalDurationSec, playheadSec]);

  useEffect(() => {
    if (isPlaying) return;
    paintFrameAt(playheadSec);
    syncPreviewVideos(segments, playheadSec, false, () => paintFrameAt(playheadSec));
  }, [isPlaying, playheadSec, segments, paintFrameAt]);

  useEffect(() => {
    if (!isPlaying || totalDurationSec <= 0) {
      audioSessionRef.current?.stop();
      audioSessionRef.current = null;
      pauseAllPreviewVideos(selectedItems);
      return;
    }

    const startOffset = playheadSec >= totalDurationSec - 0.05 ? 0 : playheadSec;
    const startWall = performance.now();
    let rafId = 0;

    audioSessionRef.current = startMontageAudio({
      preset: settings.musicPreset,
      customAudioBuffer: settings.customAudioBuffer,
      volume: settings.musicVolume,
      startTimeOffsetSec: startOffset,
      totalDurationSec,
    });

    const tick = () => {
      const elapsed = (performance.now() - startWall) / 1000;
      const nextTime = startOffset + elapsed;

      if (nextTime >= totalDurationSec) {
        setPlayheadSec(totalDurationSec);
        setIsPlaying(false);
        pauseAllPreviewVideos(selectedItems);
        return;
      }

      syncPreviewVideos(segments, nextTime, true);
      setPlayheadSec(nextTime);
      paintFrameAt(nextTime);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      audioSessionRef.current?.stop();
      audioSessionRef.current = null;
      pauseAllPreviewVideos(selectedItems);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, totalDurationSec, segments, settings, previewRes]);

  useEffect(() => {
    return () => {
      if (exportedVideo?.url) {
        URL.revokeObjectURL(exportedVideo.url);
      }
    };
  }, [exportedVideo]);

  const handleTogglePlay = () => {
    if (totalDurationSec <= 0) return;
    if (!isPlaying && playheadSec >= totalDurationSec - 0.08) {
      setPlayheadSec(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleExport = async () => {
    if (selectedItems.length === 0 || isExporting) return;
    setIsPlaying(false);
    pauseAllPreviewVideos(selectedItems);
    setExportError(null);
    setExportProgress(0);
    setIsExporting(true);
    onExportStateChange(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await exportMontageVideo({
        selectedItems,
        settings,
        onProgress: (pct) => setExportProgress(pct),
        signal: controller.signal,
      });

      const url = URL.createObjectURL(result.blob);
      const safeTitle = (settings.reelTitle || "vishora-ai-montage")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const filename = `${safeTitle || "vishora-ai-montage"}.${result.extension}`;
      const sizeMb = `${(result.blob.size / (1024 * 1024)).toFixed(1)} MB`;

      setExportedVideo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          url,
          blob: result.blob,
          mimeType: result.mimeType,
          filename,
          sizeMb,
        };
      });

      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Export failed.";
      if (msg !== "Export cancelled.") {
        setExportError(msg);
      }
    } finally {
      abortRef.current = null;
      setIsExporting(false);
      onExportStateChange(false);
    }
  };

  const handleNativeShare = async () => {
    if (!exportedVideo || typeof navigator.share !== "function") return;
    try {
      const file = new File([exportedVideo.blob], exportedVideo.filename, {
        type: exportedVideo.mimeType,
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: settings.reelTitle || "VISHORA AI",
        });
      }
    } catch {
      // User dismissed share sheet
    }
  };

  useEffect(() => {
    if (exportTriggerCount > 0) {
      void handleExport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportTriggerCount]);

  const handleCancelExport = () => {
    abortRef.current?.abort();
  };

  const handleAudioUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buffer = await decodeUploadedAudio(file);
      onUpdateSettings({
        musicPreset: "custom",
        customAudioBuffer: buffer,
        customAudioName: file.name,
      });
    } catch {
      setExportError("Could not decode that audio file. Try an MP3, WAV, or M4A file.");
    }
  };

  const showPreviewPanel = mobileActiveTab === "preview";
  const showStylePanel = mobileActiveTab === "style";
  const showExportPanel = mobileActiveTab === "export";
  const canShareFiles =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <section
      id="preview"
      className={`py-6 md:py-10 ${
        mobileActiveTab === "media" ? "hidden md:block" : "block"
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="mb-5 md:mb-6">
          <p className="text-xs font-medium text-amber-400">02. Video Preview & Direction</p>
          <h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            {showStylePanel
              ? "Style, Pace & Soundtrack"
              : showExportPanel
                ? "Title & Export Video"
                : "Assemble & Export Your Film"}
          </h2>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left: Cinema Monitor & Timeline Rail */}
          <div
            className={`space-y-4 lg:col-span-7 ${
              showPreviewPanel ? "block" : "hidden md:block"
            }`}
          >
            <div className="flex items-center justify-center rounded-2xl border border-zinc-800 bg-[#050507] p-3 sm:p-6">
              {selectedItems.length === 0 ? (
                <div className="flex aspect-video w-full flex-col items-center justify-center text-center">
                  <Film className="h-8 w-8 text-zinc-600" />
                  <p className="mt-3 text-sm font-medium text-zinc-300">
                    No photos or clips selected yet
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Include at least one photo or video to preview your montage.
                  </p>
                </div>
              ) : (
                <canvas
                  ref={canvasRef}
                  width={previewRes.width}
                  height={previewRes.height}
                  className={`max-h-[54vh] md:max-h-[560px] w-auto rounded-xl bg-black shadow-2xl ${
                    settings.aspectRatio === "9:16"
                      ? "aspect-[9/16] max-w-[300px]"
                      : settings.aspectRatio === "1:1"
                        ? "aspect-square max-w-[460px]"
                        : "aspect-video w-full"
                  }`}
                />
              )}
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-[#0d0d11] px-3.5 py-3 sm:gap-4 sm:px-4">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={selectedItems.length === 0}
                aria-label={isPlaying ? "Pause preview" : "Play preview"}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 transition-colors hover:bg-amber-300 disabled:opacity-40 shrink-0 active:scale-95"
              >
                {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setPlayheadSec(0);
                }}
                disabled={selectedItems.length === 0}
                aria-label="Restart preview"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <input
                type="range"
                min={0}
                max={Math.max(0.1, totalDurationSec)}
                step={0.05}
                value={Math.min(playheadSec, totalDurationSec)}
                disabled={selectedItems.length === 0}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPlayheadSec(Number(e.target.value));
                }}
                aria-label="Timeline scrubber"
                className="h-6 w-full accent-amber-400"
              />

              <span className="font-mono-tabular text-xs text-zinc-300 whitespace-nowrap shrink-0">
                {formatTimecode(playheadSec)} / {formatTimecode(totalDurationSec)}
              </span>
            </div>

            {segments.length > 0 && (
              <div className="flex gap-2 overflow-x-auto rounded-2xl border border-zinc-800 bg-[#0d0d11] p-3">
                {segments.map((seg, i) => {
                  const isCurrent =
                    playheadSec >= seg.startSec && playheadSec <= seg.endSec;
                  if (seg.type === "title") {
                    return (
                      <button
                        key={`seg-title-${i}`}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setPlayheadSec(seg.startSec + 0.1);
                        }}
                        className={`flex h-16 w-24 shrink-0 flex-col items-center justify-center rounded-xl border px-2 text-center transition-colors ${
                          isCurrent
                            ? "border-amber-400 bg-amber-400/10 text-amber-200"
                            : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                        }`}
                      >
                        <span className="font-editorial text-[11px] font-medium truncate w-full">
                          {settings.reelTitle || "Title"}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-zinc-500">
                          Intro
                        </span>
                      </button>
                    );
                  }
                  if (!seg.item) return null;
                  return (
                    <button
                      key={seg.item.id}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setPlayheadSec(seg.startSec + 0.1);
                      }}
                      className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border transition-all ${
                        isCurrent
                          ? "border-amber-400 ring-1 ring-amber-400/60"
                          : "border-zinc-800 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={seg.item.posterUrl}
                        alt={seg.item.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      {seg.item.mediaType === "video" && (
                        <Film className="absolute left-1.5 top-1.5 h-3 w-3 text-amber-400 drop-shadow" />
                      )}
                      <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 font-mono-tabular text-[10px] text-zinc-200">
                        {seg.durationSec.toFixed(1)}s
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Direction Controls & Export (Split on mobile between Style and Export tabs) */}
          <div
            id="export"
            className={`space-y-6 rounded-2xl border border-zinc-800 bg-[#0d0d11] p-5 sm:p-6 lg:col-span-5 ${
              showStylePanel || showExportPanel ? "block" : "hidden md:block"
            }`}
          >
            {/* Style Controls (visible on Style tab on mobile, always on desktop) */}
            <div className={`space-y-6 ${showStylePanel ? "block" : "hidden md:block"}`}>
              <div>
                <p className="text-xs font-medium text-zinc-400">Video Format</p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "9:16", label: "9:16 Reel" },
                      { id: "16:9", label: "16:9 Wide" },
                      { id: "1:1", label: "1:1 Square" },
                    ] as { id: AspectRatioPreset; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateSettings({ aspectRatio: item.id })}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        settings.aspectRatio === item.id
                          ? "border-amber-400 bg-amber-400/15 text-amber-200"
                          : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 border-t border-zinc-800/80 pt-5">
                <div>
                  <p className="text-xs font-medium text-zinc-400">Transition Style</p>
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: "auto", label: "Auto" },
                        { id: "crossfade", label: "Fade" },
                        { id: "slide", label: "Slide" },
                        { id: "zoom-cut", label: "Zoom" },
                      ] as { id: "auto" | TransitionStyle; label: string }[]
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onUpdateSettings({ transitionMode: item.id })}
                        className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                          settings.transitionMode === item.id
                            ? "border-amber-400 bg-amber-400/15 text-amber-200"
                            : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="pace-slider" className="font-medium text-zinc-400">
                      Average Photo Pace
                    </label>
                    <span className="font-mono-tabular text-zinc-300">
                      {settings.paceSeconds.toFixed(1)}s per photo
                    </span>
                  </div>
                  <input
                    id="pace-slider"
                    type="range"
                    min={1.8}
                    max={5.0}
                    step={0.2}
                    value={settings.paceSeconds}
                    onChange={(e) =>
                      onUpdateSettings({ paceSeconds: Number(e.target.value) })
                    }
                    className="mt-2 h-6 w-full accent-amber-400"
                  />
                </div>
              </div>

              <div className="border-t border-zinc-800/80 pt-5">
                <p className="text-xs font-medium text-zinc-400">Color Grade</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: "natural", label: "Natural" },
                      { id: "film-warm", label: "Film Warm" },
                      { id: "crisp-editorial", label: "Crisp" },
                      { id: "mono-noir", label: "Noir" },
                    ] as { id: ColorGradePreset; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateSettings({ colorGrade: item.id })}
                      className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        settings.colorGrade === item.id
                          ? "border-amber-400 bg-amber-400/15 text-amber-200"
                          : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-zinc-800/80 pt-5">
                <div className="flex items-center justify-between">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                    <Music className="h-3.5 w-3.5" />
                    Background Soundtrack
                  </p>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Audio
                  </button>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleAudioUpload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "warm-acoustic", label: "Warm Acoustic" },
                      { id: "golden-pulse", label: "Golden Pulse" },
                      { id: "soft-piano", label: "Soft Piano" },
                      { id: "none", label: "No Audio" },
                    ] as { id: MusicPreset; label: string }[]
                  ).map((track) => (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onUpdateSettings({ musicPreset: track.id })}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        settings.musicPreset === track.id
                          ? "border-amber-400 bg-amber-400/15 text-amber-200"
                          : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {track.label}
                    </button>
                  ))}
                </div>

                {settings.customAudioName && (
                  <div className="flex min-h-[44px] items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ musicPreset: "custom" })}
                      className={`truncate text-left font-medium ${
                        settings.musicPreset === "custom"
                          ? "text-amber-300"
                          : "text-zinc-400"
                      }`}
                    >
                      Custom: {settings.customAudioName}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          musicPreset: "warm-acoustic",
                          customAudioBuffer: null,
                          customAudioName: null,
                        })
                      }
                      aria-label="Remove custom audio"
                      className="ml-2 flex h-8 w-8 items-center justify-center text-zinc-500 hover:text-zinc-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {settings.musicPreset !== "none" && (
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="music-vol" className="text-zinc-400">
                        Music Volume
                      </label>
                      <span className="font-mono-tabular text-zinc-300">
                        {Math.round(settings.musicVolume * 100)}%
                      </span>
                    </div>
                    <input
                      id="music-vol"
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={settings.musicVolume}
                      onChange={(e) =>
                        onUpdateSettings({ musicVolume: Number(e.target.value) })
                      }
                      className="mt-2 h-6 w-full accent-amber-400"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Title & Export Controls (visible on Export tab on mobile, always on desktop) */}
            <div
              className={`space-y-5 ${
                showExportPanel ? "block" : "hidden md:block md:border-t md:border-zinc-800/80 md:pt-5"
              }`}
            >
              <div className="space-y-3">
                <label
                  htmlFor="reel-title"
                  className="block text-xs font-medium text-zinc-400"
                >
                  Opening Title Card
                </label>
                <input
                  id="reel-title"
                  type="text"
                  value={settings.reelTitle}
                  onChange={(e) => onUpdateSettings({ reelTitle: e.target.value })}
                  placeholder="e.g. Golden Hour Highlights"
                  className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
                />
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={settings.showTitleCard}
                      onChange={(e) =>
                        onUpdateSettings({ showTitleCard: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-zinc-700 accent-amber-400"
                    />
                    Show Opening Title
                  </label>
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={settings.showCaptions}
                      onChange={(e) =>
                        onUpdateSettings({ showCaptions: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-zinc-700 accent-amber-400"
                    />
                    Show Frame Captions
                  </label>
                </div>
              </div>

              <div className="space-y-3 border-t border-zinc-800/80 pt-5">
                {exportError && (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                    {exportError}
                  </p>
                )}

                {isExporting ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">
                        Rendering HD Video...
                      </span>
                      <span className="font-mono-tabular text-amber-400">
                        {exportProgress}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-900">
                      <div
                        className="h-full bg-amber-400 transition-all duration-150"
                        style={{ width: `${exportProgress}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelExport}
                      className="min-h-[44px] w-full rounded-xl border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900"
                    >
                      Cancel Render
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleExport()}
                    disabled={selectedItems.length === 0}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-300 disabled:opacity-40 active:scale-[0.98]"
                  >
                    <Download className="h-4 w-4" />
                    Export HD Video ({selectedItems.length} Clips)
                  </button>
                )}

                {exportedVideo && !isExporting && (
                  <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-200">
                          {exportedVideo.filename}
                        </p>
                        <p className="font-mono-tabular text-zinc-500">
                          {exportedVideo.sizeMb} · Ready
                        </p>
                      </div>
                      <a
                        href={exportedVideo.url}
                        download={exportedVideo.filename}
                        className="inline-flex min-h-[38px] items-center rounded-lg border border-zinc-700 px-3 py-1.5 font-medium text-amber-300 hover:bg-zinc-900 shrink-0"
                      >
                        Save
                      </a>
                    </div>

                    {canShareFiles && (
                      <button
                        type="button"
                        onClick={() => void handleNativeShare()}
                        className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 text-xs font-medium text-zinc-100 hover:bg-zinc-800"
                      >
                        <Share2 className="h-3.5 w-3.5 text-amber-400" />
                        Share Video to Apps
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
