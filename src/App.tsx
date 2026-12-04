import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Film, ImagePlus, Sparkles, Video } from "lucide-react";
import { ContactSheet } from "./components/ContactSheet";
import { LightboxModal } from "./components/LightboxModal";
import { MobileTabBar, type MobileTab } from "./components/MobileTabBar";
import { MontageStudio } from "./components/MontageStudio";
import { OfflineBanner } from "./components/OfflineBanner";
import { PrivacyModal } from "./components/PrivacyModal";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { TopBar } from "./components/TopBar";
import type {
  CurateResponse,
  MediaItem,
  MontageSettings,
  MusicPreset,
  SelectivityLevel,
} from "./types/studio";
import { processMediaFiles } from "./utils/mediaProcessing";
import { buildTimeline } from "./utils/videoRenderer";

function getInitialSettings(): MontageSettings {
  const isPhoneViewport =
    typeof window !== "undefined" && window.innerWidth < 768;
  return {
    aspectRatio: isPhoneViewport ? "9:16" : "16:9",
    colorGrade: "natural",
    transitionMode: "auto",
    paceSeconds: 3.2,
    showTitleCard: true,
    reelTitle: "Best Moments",
    showCaptions: true,
    musicPreset: "warm-acoustic",
    customAudioBuffer: null,
    customAudioName: null,
    musicVolume: 0.65,
  };
}

function mapMoodToMusic(mood: string): MusicPreset {
  if (mood === "upbeat-travel" || mood === "celebration") return "golden-pulse";
  if (mood === "cinematic-calm") return "soft-piano";
  return "warm-acoustic";
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [settings, setSettings] = useState<MontageSettings>(getInitialSettings);
  const [selectivity, setSelectivity] = useState<SelectivityLevel>("balanced");
  const [userNote, setUserNote] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isCurating, setIsCurating] = useState(false);
  const [curateSummary, setCurateSummary] = useState<string | null>(null);
  const [curateError, setCurateError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [lightboxItemId, setLightboxItemId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportTriggerCount, setExportTriggerCount] = useState(0);
  const [mobileTab, setMobileTab] = useState<MobileTab>("media");
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const itemsRef = useRef<MediaItem[]>([]);
  itemsRef.current = items;
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.objectUrl));
    };
  }, []);

  const selectedItems = useMemo(
    () =>
      [...items]
        .filter((item) => item.selected)
        .sort((a, b) => a.order - b.order),
    [items]
  );

  const { totalDurationSec } = useMemo(
    () => buildTimeline(selectedItems, settings),
    [selectedItems, settings]
  );

  const lightboxItem = useMemo(
    () => items.find((item) => item.id === lightboxItemId) ?? null,
    [items, lightboxItemId]
  );

  const handleFilesAdded = useCallback(async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setIsLoadingFiles(true);
    setUploadNotice(null);
    setCurateError(null);

    try {
      const currentMaxOrder = itemsRef.current.reduce(
        (max, item) => Math.max(max, item.order),
        0
      );
      const { items: loaded, skipped } = await processMediaFiles(
        incoming,
        currentMaxOrder
      );
      if (loaded.length > 0) {
        setItems((prev) => [...prev, ...loaded]);
      }
      if (skipped.length > 0) {
        setUploadNotice(
          `Skipped ${skipped.length} unsupported or unreadable file(s): ${skipped.slice(0, 3).join(", ")}`
        );
      }
    } finally {
      setIsLoadingFiles(false);
    }
  }, []);

  const handleRunCuration = async () => {
    if (items.length === 0 || isCurating) return;
    setIsCurating(true);
    setCurateError(null);

    try {
      const batch = items.slice(0, 36).map((item) => ({
        id: item.id,
        mediaType: item.mediaType,
        clipDurationSec:
          item.mediaType === "video"
            ? Number((item.trimEndSec - item.trimStartSec).toFixed(1))
            : undefined,
        name: item.name,
        mimeType: item.mimeType,
        data: item.thumbnailBase64,
      }));

      const res = await fetch("/api/curate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photos: batch,
          selectivity,
          userNote,
        }),
      });

      const payload = (await res.json()) as CurateResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || `Curation failed (${res.status}).`);
      }

      const evalMap = new Map(payload.evaluations.map((ev) => [ev.id, ev]));

      setItems((prev) =>
        prev.map((item) => {
          const ev = evalMap.get(item.id);
          if (!ev) return item;
          return {
            ...item,
            selected: ev.selected,
            score: ev.score,
            reason: ev.reason,
            order: ev.suggestedOrder,
            durationSec:
              item.mediaType === "video"
                ? item.durationSec
                : Math.max(1.8, Math.min(5.0, ev.suggestedDurationSec || 3.2)),
            transition:
              ev.suggestedTransition === "slide" || ev.suggestedTransition === "zoom-cut"
                ? ev.suggestedTransition
                : "crossfade",
            caption: ev.caption || "",
          };
        })
      );

      setSettings((prev) => ({
        ...prev,
        reelTitle: payload.reelTitle || prev.reelTitle,
        colorGrade:
          payload.colorGrade === "film-warm" ||
          payload.colorGrade === "crisp-editorial" ||
          payload.colorGrade === "mono-noir"
            ? payload.colorGrade
            : "natural",
        musicPreset:
          prev.musicPreset === "custom" ? "custom" : mapMoodToMusic(payload.mood),
      }));

      setCurateSummary(payload.summary);
    } catch (err: unknown) {
      setCurateError(
        err instanceof Error ? err.message : "Could not analyze media right now."
      );
    } finally {
      setIsCurating(false);
    }
  };

  const handleUpdateItem = (id: string, patch: Partial<MediaItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleMoveItem = (id: string, dir: -1 | 1) => {
    setItems((prev) => {
      const sorted = [...prev].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((item) => item.id === id);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return prev;

      const swapped = [...sorted];
      const temp = swapped[idx];
      swapped[idx] = swapped[targetIdx];
      swapped[targetIdx] = temp;

      return swapped.map((item, i) => ({ ...item, order: i + 1 }));
    });
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.objectUrl);
      return prev
        .filter((item) => item.id !== id)
        .sort((a, b) => a.order - b.order)
        .map((item, i) => ({ ...item, order: i + 1 }));
    });
  };

  const handleClearAll = () => {
    items.forEach((item) => URL.revokeObjectURL(item.objectUrl));
    setItems([]);
    setCurateSummary(null);
    setCurateError(null);
    setUploadNotice(null);
    setMobileTab("media");
  };

  const triggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const photoCount = items.filter((i) => i.mediaType === "photo").length;
  const videoCount = items.filter((i) => i.mediaType === "video").length;

  return (
    <div
      id="top"
      className={`min-h-screen bg-[#070709] text-zinc-100 ${
        items.length > 0 ? "pb-20 md:pb-0" : ""
      }`}
    >
      <TopBar
        hasMedia={items.length > 0}
        hasSelected={selectedItems.length > 0}
        isExporting={isExporting}
        onAddMediaClick={triggerFilePicker}
        onExportClick={() => {
          setMobileTab("export");
          document.getElementById("export")?.scrollIntoView({ behavior: "smooth" });
          setExportTriggerCount((c) => c + 1);
        }}
      />

      <OfflineBanner />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void handleFilesAdded(e.target.files);
          }
          e.target.value = "";
        }}
      />

      <main>
        <section
          id="upload"
          className={`border-b border-zinc-800/80 ${
            items.length === 0
              ? "py-8 sm:py-14 lg:py-20"
              : mobileTab === "media"
                ? "block py-5 md:py-8"
                : "hidden md:block md:py-8"
          }`}
        >
          <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
            {items.length === 0 ? (
              <div className="space-y-10 sm:space-y-12">
                <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
                  <div className="flex flex-col justify-center space-y-5 lg:col-span-6">
                    <p className="text-xs font-medium text-amber-400">
                      AI Photo & Video Montage App
                    </p>
                    <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-100 sm:text-5xl text-balance">
                      Turn your best photos and clips into one seamless video.
                    </h1>
                    <p className="max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
                      Pick photos and video clips right from your phone gallery. VISHORA AI
                      selects the sharpest shots, cuts duplicates, sequences the story, and
                      merges everything into a shareable HD reel with music.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={triggerFilePicker}
                        disabled={isLoadingFiles}
                        className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-300 active:scale-[0.98] sm:flex-none"
                      >
                        <ImagePlus className="h-4 w-4" />
                        {isLoadingFiles ? "Loading Media..." : "Select Photos & Videos"}
                      </button>

                      <PWAInstallButton />
                    </div>
                    <p className="text-xs text-zinc-500">
                      JPG, PNG, WebP, MP4, MOV, WebM · Up to 36 items ·{" "}
                      <button
                        type="button"
                        onClick={() => setPrivacyOpen(true)}
                        className="text-zinc-400 underline underline-offset-4 hover:text-zinc-200"
                      >
                        Privacy Policy
                      </button>
                    </p>
                  </div>

                  <div className="lg:col-span-6">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={triggerFilePicker}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          triggerFilePicker();
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        if (e.dataTransfer.files?.length) {
                          void handleFilesAdded(e.dataTransfer.files);
                        }
                      }}
                      className={`flex h-full min-h-[240px] sm:min-h-[340px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-6 sm:p-8 text-center transition-colors ${
                        isDragging
                          ? "border-amber-400 bg-amber-400/10"
                          : "border-zinc-700 bg-[#0d0d11] hover:border-zinc-500"
                      }`}
                    >
                      <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-amber-400">
                        <Film className="h-6 w-6" />
                      </div>
                      <h2 className="mt-4 font-display text-lg font-semibold text-zinc-100 sm:mt-5 sm:text-xl">
                        Tap to open phone gallery
                      </h2>
                      <p className="mt-2 max-w-sm text-xs leading-relaxed text-zinc-400 sm:text-sm">
                        Select multiple photos and video clips together, or drag and drop
                        files here.
                      </p>
                      <p className="mt-5 font-mono-tabular text-xs text-zinc-500">
                        9:16 Reels · 16:9 Wide · 1:1 Square
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 border-t border-zinc-800/80 pt-8 md:grid-cols-3 md:gap-6 md:pt-10">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                      <ImagePlus className="h-4 w-4 text-amber-400" />
                      <span>01. Mix Photos & Videos</span>
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-300">
                      Select photos and video clips together—trim start/end points and
                      keep or mute original clip audio.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      <span>02. Smart Best-Shot Selection</span>
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-300">
                      AI scores photos and video clips to keep your sharpest highlights and
                      remove duplicates.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                      <Video className="h-4 w-4 text-amber-400" />
                      <span>03. Export & Share on Phone</span>
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-300">
                      Preview live with motion, transitions, and music, then save or share
                      straight to your phone apps.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.length) {
                    void handleFilesAdded(e.dataTransfer.files);
                  }
                }}
                className={`flex flex-col items-start justify-between gap-3 rounded-2xl border px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:px-5 sm:py-4 ${
                  isDragging
                    ? "border-amber-400 bg-amber-400/10"
                    : "border-zinc-800 bg-[#0d0d11]"
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-zinc-100">
                    {isLoadingFiles
                      ? "Processing uploaded photos & videos..."
                      : `${items.length} items loaded (${photoCount} photos · ${videoCount} videos)`}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Add more media anytime or tap Pick Best Shots below.
                  </p>
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <PWAInstallButton compact />
                  <button
                    type="button"
                    onClick={triggerFilePicker}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 sm:flex-none whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Add Photos / Videos
                  </button>
                </div>
              </div>
            )}

            {uploadNotice && (
              <p className="mt-3 text-xs text-amber-300">{uploadNotice}</p>
            )}
          </div>
        </section>

        {items.length > 0 && (
          <>
            <div className={mobileTab === "media" ? "block" : "hidden md:block"}>
              <ContactSheet
                items={items}
                selectivity={selectivity}
                userNote={userNote}
                isCurating={isCurating}
                curateSummary={curateSummary}
                curateError={curateError}
                totalDurationSec={totalDurationSec}
                paceSeconds={settings.paceSeconds}
                onSelectivityChange={setSelectivity}
                onUserNoteChange={setUserNote}
                onRunCuration={() => void handleRunCuration()}
                onAddMoreClick={triggerFilePicker}
                onSelectAll={() =>
                  setItems((prev) => prev.map((item) => ({ ...item, selected: true })))
                }
                onClearAll={handleClearAll}
                onToggleItem={(id) =>
                  setItems((prev) =>
                    prev.map((item) =>
                      item.id === id ? { ...item, selected: !item.selected } : item
                    )
                  )
                }
                onMoveItem={handleMoveItem}
                onRemoveItem={handleRemoveItem}
                onInspectItem={(item) => setLightboxItemId(item.id)}
              />
            </div>

            <MontageStudio
              selectedItems={selectedItems}
              settings={settings}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              exportTriggerCount={exportTriggerCount}
              onExportStateChange={setIsExporting}
              mobileActiveTab={mobileTab}
            />
          </>
        )}
      </main>

      <footer className="hidden border-t border-zinc-800/80 py-6 md:block">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-3 px-6 text-xs text-zinc-500 sm:flex-row">
          <span>VISHORA AI</span>
          <div className="flex items-center gap-4">
            <span>Photos and video clips are rendered directly on your device.</span>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </footer>

      {items.length > 0 && (
        <MobileTabBar
          activeTab={mobileTab}
          selectedCount={selectedItems.length}
          onTabChange={setMobileTab}
        />
      )}

      <LightboxModal
        item={lightboxItem}
        onClose={() => setLightboxItemId(null)}
        onUpdateItem={handleUpdateItem}
      />

      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
