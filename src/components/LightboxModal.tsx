import { useEffect } from "react";
import { Check, Volume2, VolumeX, X } from "lucide-react";
import type { MediaItem } from "../types/studio";
import { formatBytes } from "../utils/mediaProcessing";

interface LightboxModalProps {
  item: MediaItem | null;
  onClose: () => void;
  onUpdateItem: (id: string, patch: Partial<MediaItem>) => void;
}

export function LightboxModal({ item, onClose, onUpdateItem }: LightboxModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item) return null;

  const fullVideoDur = item.videoDurationSec ?? item.trimEndSec;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 p-0 sm:items-center sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${item.name}`}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-zinc-800 bg-[#0d0d11] sm:rounded-2xl lg:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="h-1.5 w-10 rounded-full bg-zinc-700" />
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close lightbox"
          className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900/90 text-zinc-200 transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-1 items-center justify-center bg-[#060608] p-3 sm:p-6">
          {item.mediaType === "video" ? (
            <video
              src={item.objectUrl}
              controls
              playsInline
              className="max-h-[38vh] sm:max-h-[55vh] lg:max-h-[82vh] w-auto rounded-xl bg-black"
            />
          ) : (
            <img
              src={item.objectUrl}
              alt={item.name}
              referrerPolicy="no-referrer"
              className="max-h-[38vh] sm:max-h-[55vh] lg:max-h-[82vh] w-auto rounded-xl object-contain"
            />
          )}
        </div>

        <div className="flex w-full flex-col justify-between gap-5 overflow-y-auto border-t border-zinc-800 p-5 pb-8 sm:p-6 lg:w-80 lg:border-l lg:border-t-0 pb-safe">
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100 truncate pr-10">
                {item.name}
              </h3>
              <p className="mt-1 font-mono-tabular text-xs text-zinc-400">
                {item.mediaType === "video" ? "Video" : "Photo"} · {item.width}×{item.height} ·{" "}
                {formatBytes(item.fileSize)}
                {item.score !== null ? ` · Score ${item.score}` : ""}
              </p>
            </div>

            {item.reason && (
              <div className="border-t border-zinc-800/80 pt-3.5">
                <p className="text-xs font-medium text-zinc-400">Editorial Critique</p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-200">{item.reason}</p>
              </div>
            )}

            <div className="space-y-4 border-t border-zinc-800/80 pt-3.5">
              <div>
                <label
                  htmlFor="lightbox-caption"
                  className="block text-xs font-medium text-zinc-400"
                >
                  Slide Caption
                </label>
                <input
                  id="lightbox-caption"
                  type="text"
                  value={item.caption}
                  onChange={(e) => onUpdateItem(item.id, { caption: e.target.value })}
                  placeholder="Optional caption overlay"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {item.mediaType === "video" ? (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="trim-start" className="font-medium text-zinc-400">
                        Clip Start
                      </label>
                      <span className="font-mono-tabular text-zinc-300">
                        {item.trimStartSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      id="trim-start"
                      type="range"
                      min={0}
                      max={Math.max(0, item.trimEndSec - 0.8)}
                      step={0.1}
                      value={item.trimStartSec}
                      onChange={(e) =>
                        onUpdateItem(item.id, { trimStartSec: Number(e.target.value) })
                      }
                      className="mt-2 h-6 w-full accent-amber-400"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="trim-end" className="font-medium text-zinc-400">
                        Clip End
                      </label>
                      <span className="font-mono-tabular text-zinc-300">
                        {item.trimEndSec.toFixed(1)}s / {fullVideoDur.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      id="trim-end"
                      type="range"
                      min={Math.min(fullVideoDur, item.trimStartSec + 0.8)}
                      max={fullVideoDur}
                      step={0.1}
                      value={item.trimEndSec}
                      onChange={(e) =>
                        onUpdateItem(item.id, { trimEndSec: Number(e.target.value) })
                      }
                      className="mt-2 h-6 w-full accent-amber-400"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateItem(item.id, { clipAudioMuted: !item.clipAudioMuted })
                    }
                    className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-200 hover:border-zinc-700"
                  >
                    <span className="inline-flex items-center gap-2">
                      {item.clipAudioMuted ? (
                        <VolumeX className="h-4 w-4 text-zinc-500" />
                      ) : (
                        <Volume2 className="h-4 w-4 text-amber-400" />
                      )}
                      Original Clip Audio
                    </span>
                    <span className="font-mono-tabular text-zinc-400">
                      {item.clipAudioMuted ? "Muted" : "On"}
                    </span>
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="lightbox-duration" className="font-medium text-zinc-400">
                      Relative Duration
                    </label>
                    <span className="font-mono-tabular text-zinc-300">
                      {item.durationSec.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    id="lightbox-duration"
                    type="range"
                    min={1.8}
                    max={6.0}
                    step={0.2}
                    value={item.durationSec}
                    onChange={(e) =>
                      onUpdateItem(item.id, { durationSec: Number(e.target.value) })
                    }
                    className="mt-2 h-6 w-full accent-amber-400"
                  />
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateItem(item.id, { selected: !item.selected })}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors active:scale-[0.98] ${
              item.selected
                ? "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                : "border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            <Check className="h-4 w-4" />
            {item.selected ? "Included in Video" : "Include in Video"}
          </button>
        </div>
      </div>
    </div>
  );
}
