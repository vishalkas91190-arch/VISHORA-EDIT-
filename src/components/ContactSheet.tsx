import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Film,
  Maximize2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { MediaItem, SelectivityLevel } from "../types/studio";
import { formatBytes } from "../utils/mediaProcessing";

interface ContactSheetProps {
  items: MediaItem[];
  selectivity: SelectivityLevel;
  userNote: string;
  isCurating: boolean;
  curateSummary: string | null;
  curateError: string | null;
  totalDurationSec: number;
  paceSeconds: number;
  onSelectivityChange: (val: SelectivityLevel) => void;
  onUserNoteChange: (val: string) => void;
  onRunCuration: () => void;
  onAddMoreClick: () => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onToggleItem: (id: string) => void;
  onMoveItem: (id: string, dir: -1 | 1) => void;
  onRemoveItem: (id: string) => void;
  onInspectItem: (item: MediaItem) => void;
}

type MediaFilter = "all" | "photo" | "video";

export function ContactSheet({
  items,
  selectivity,
  userNote,
  isCurating,
  curateSummary,
  curateError,
  totalDurationSec,
  paceSeconds,
  onSelectivityChange,
  onUserNoteChange,
  onRunCuration,
  onAddMoreClick,
  onSelectAll,
  onClearAll,
  onToggleItem,
  onMoveItem,
  onRemoveItem,
  onInspectItem,
}: ContactSheetProps) {
  const [filter, setFilter] = useState<MediaFilter>("all");

  const sorted = [...items].sort((a, b) => a.order - b.order);
  const filtered =
    filter === "all" ? sorted : sorted.filter((item) => item.mediaType === filter);

  const selectedPhotosCount = sorted.filter(
    (item) => item.selected && item.mediaType === "photo"
  ).length;
  const selectedVideosCount = sorted.filter(
    (item) => item.selected && item.mediaType === "video"
  ).length;
  const selectedTotal = selectedPhotosCount + selectedVideosCount;

  return (
    <section id="curation" className="border-b border-zinc-800/80 py-6 md:py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium text-amber-400">
              01. Contact Sheet & Selection
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
              Curate Your Best Photos & Clips
            </h2>
            <p className="mt-1 font-mono-tabular text-xs text-zinc-400">
              {selectedTotal} of {sorted.length} selected ({selectedPhotosCount} photos ·{" "}
              {selectedVideosCount} videos) · {totalDurationSec.toFixed(1)}s runtime
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "photo", label: "Photos" },
                  { id: "video", label: "Videos" },
                ] as { id: MediaFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? "bg-zinc-800 text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              {(["strict", "balanced", "generous"] as SelectivityLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => onSelectivityChange(level)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    selectivity === level
                      ? "bg-zinc-800 text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRunCuration}
              disabled={isCurating || sorted.length === 0}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-300 disabled:opacity-50 sm:flex-none whitespace-nowrap shrink-0 active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4" />
              {isCurating ? "Analyzing..." : "Pick Best Shots"}
            </button>

            <button
              type="button"
              onClick={onAddMoreClick}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add More
            </button>

            <button
              type="button"
              onClick={onSelectAll}
              className="min-h-[44px] rounded-xl border border-zinc-800 bg-transparent px-3 py-2 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              Include All
            </button>

            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[44px] rounded-xl border border-zinc-800 bg-transparent px-3 py-2 text-xs font-medium text-zinc-400 transition-colors hover:text-rose-400 whitespace-nowrap shrink-0"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="mt-4">
          <input
            type="text"
            value={userNote}
            onChange={(e) => onUserNoteChange(e.target.value)}
            placeholder="Optional AI direction (e.g. keep candid smiles, scenic clips, skip blurry shots)"
            className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-[#0d0d11] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        {curateError && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
            {curateError}
          </div>
        )}

        {curateSummary && !curateError && (
          <div className="mt-4 rounded-xl border border-zinc-800 bg-[#0e0e13] px-4 py-3 text-sm text-zinc-300">
            <span className="font-medium text-amber-400">Editorial Cut: </span>
            {curateSummary}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((item) => {
            const globalIndex = sorted.findIndex((s) => s.id === item.id);
            const effectiveDur =
              item.mediaType === "video"
                ? Math.max(0.8, item.trimEndSec - item.trimStartSec)
                : Math.max(1.6, paceSeconds * (item.durationSec / 3.2));

            return (
              <div
                key={item.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border transition-colors ${
                  item.selected
                    ? "border-zinc-700 bg-[#111116]"
                    : "border-zinc-800/70 bg-[#0b0b0e] opacity-65 hover:opacity-95"
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
                  <img
                    src={item.posterUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    onClick={() => onInspectItem(item)}
                    className={`h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
                      item.selected ? "" : "grayscale-[45%]"
                    }`}
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

                  {item.mediaType === "video" && (
                    <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-zinc-100">
                      <Film className="h-3 w-3 text-amber-400" />
                      <span className="font-mono-tabular">{effectiveDur.toFixed(1)}s</span>
                    </div>
                  )}

                  {/* Always reachable on touch screens; hover reveal on desktop */}
                  <div className="absolute right-1.5 top-1.5 flex items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => onInspectItem(item)}
                      aria-label={`Inspect ${item.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-black/75 text-zinc-200 hover:bg-black hover:text-white"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-black/75 text-zinc-200 hover:bg-rose-950 hover:text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1">
                    <span className="font-mono-tabular text-[11px] font-medium text-zinc-100 sm:text-xs">
                      #{String(globalIndex + 1).padStart(2, "0")}
                      {item.score !== null ? ` · ${item.score}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleItem(item.id)}
                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        item.selected
                          ? "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                          : "border border-zinc-700 bg-zinc-900/90 text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      {item.selected ? (
                        <>
                          <Check className="h-3 w-3" />
                          Best
                        </>
                      ) : (
                        "Skipped"
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-2 p-2.5 sm:p-3">
                  <div>
                    <p className="truncate text-xs font-medium text-zinc-200">{item.name}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-400 sm:text-xs">
                      {item.reason
                        ? item.reason
                        : `${item.mediaType === "video" ? "Video" : "Photo"} · ${item.width}×${item.height} · ${formatBytes(item.fileSize)}`}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2">
                    <span className="font-mono-tabular text-[11px] text-zinc-500 truncate">
                      {effectiveDur.toFixed(1)}s · {item.transition}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveItem(item.id, -1)}
                        disabled={globalIndex === 0}
                        aria-label="Move item earlier"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-30 sm:h-8 sm:w-8"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveItem(item.id, 1)}
                        disabled={globalIndex === sorted.length - 1}
                        aria-label="Move item later"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-30 sm:h-8 sm:w-8"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
