import type {
  AspectRatioPreset,
  ColorGradePreset,
  KenBurnsMotion,
  MediaItem,
  MontageSettings,
  TransitionStyle,
} from "../types/studio";
import { attachMontageMusicToGraph } from "./audioEngine";

export interface TimelineSegment {
  type: "title" | "media";
  item?: MediaItem;
  startSec: number;
  endSec: number;
  durationSec: number;
  transition: TransitionStyle;
}

const TRANSITION_OVERLAP_SEC = 0.65;
const TITLE_CARD_DURATION_SEC = 2.4;

export function getResolutionForAspect(
  aspectRatio: AspectRatioPreset,
  mode: "preview" | "export"
): { width: number; height: number } {
  if (mode === "preview") {
    if (aspectRatio === "9:16") return { width: 540, height: 960 };
    if (aspectRatio === "1:1") return { width: 720, height: 720 };
    return { width: 960, height: 540 };
  }
  if (aspectRatio === "9:16") return { width: 1080, height: 1920 };
  if (aspectRatio === "1:1") return { width: 1080, height: 1080 };
  return { width: 1920, height: 1080 };
}

export function getItemEffectiveDuration(item: MediaItem, paceSeconds: number): number {
  if (item.mediaType === "video") {
    return Math.max(0.8, item.trimEndSec - item.trimStartSec);
  }
  return Math.max(1.6, paceSeconds * (item.durationSec / 3.2));
}

export function buildTimeline(
  selectedItems: MediaItem[],
  settings: MontageSettings
): { segments: TimelineSegment[]; totalDurationSec: number } {
  const ordered = [...selectedItems].sort((a, b) => a.order - b.order);
  const segments: TimelineSegment[] = [];
  let cursor = 0;

  if (settings.showTitleCard && settings.reelTitle.trim().length > 0 && ordered.length > 0) {
    segments.push({
      type: "title",
      startSec: 0,
      endSec: TITLE_CARD_DURATION_SEC,
      durationSec: TITLE_CARD_DURATION_SEC,
      transition: "crossfade",
    });
    cursor = TITLE_CARD_DURATION_SEC - 0.45;
  }

  for (let i = 0; i < ordered.length; i++) {
    const item = ordered[i];
    const dur = getItemEffectiveDuration(item, settings.paceSeconds);
    const transition: TransitionStyle =
      settings.transitionMode === "auto" ? item.transition : settings.transitionMode;
    const overlap = i === 0 ? 0 : Math.min(TRANSITION_OVERLAP_SEC, dur * 0.32);
    const startSec = Math.max(0, cursor - overlap);
    const endSec = startSec + dur;

    segments.push({
      type: "media",
      item,
      startSec,
      endSec,
      durationSec: dur,
      transition,
    });
    cursor = endSec;
  }

  const totalDurationSec = segments.length > 0 ? segments[segments.length - 1].endSec : 0;
  return { segments, totalDurationSec };
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * Math.max(0, Math.min(1, t))) - 1) / 2;
}

function getCanvasFilter(grade: ColorGradePreset): string {
  switch (grade) {
    case "film-warm":
      return "contrast(1.06) saturate(1.12) sepia(0.14) brightness(1.02)";
    case "crisp-editorial":
      return "contrast(1.12) saturate(1.06) brightness(1.02)";
    case "mono-noir":
      return "grayscale(1) contrast(1.18) brightness(0.98)";
    default:
      return "none";
  }
}

function drawVisualSource(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  srcWidth: number,
  srcHeight: number,
  width: number,
  height: number,
  progress: number,
  motion: KenBurnsMotion,
  isVideo: boolean,
  filterStr: string
) {
  if (!srcWidth || !srcHeight) return;

  const eased = easeInOutSine(progress);
  const srcRatio = srcWidth / srcHeight;
  const canvasRatio = width / height;
  const aspectMismatch = Math.max(srcRatio / canvasRatio, canvasRatio / srcRatio);

  let scale = 1.0;
  let panX = 0;
  let panY = 0;

  if (!isVideo) {
    if (motion === "zoom-in") {
      scale = 1.0 + eased * 0.09;
    } else if (motion === "zoom-out") {
      scale = 1.09 - eased * 0.09;
    } else if (motion === "pan-left") {
      scale = 1.07;
      panX = (0.5 - eased) * width * 0.05;
    } else if (motion === "pan-right") {
      scale = 1.07;
      panX = (eased - 0.5) * width * 0.05;
    }
  }

  ctx.save();
  ctx.filter = filterStr;

  if (aspectMismatch > 1.48) {
    const coverScale = Math.max(width / srcWidth, height / srcHeight) * 1.15;
    const bgW = srcWidth * coverScale;
    const bgH = srcHeight * coverScale;

    ctx.save();
    ctx.filter = `${filterStr === "none" ? "" : filterStr + " "}blur(28px) brightness(0.45)`;
    ctx.drawImage(source, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
    ctx.restore();

    const fitScale = Math.min((width * 0.9) / srcWidth, (height * 0.92) / srcHeight) * scale;
    const fgW = srcWidth * fitScale;
    const fgH = srcHeight * fitScale;
    const x = (width - fgW) / 2 + panX * 0.5;
    const y = (height - fgH) / 2 + panY * 0.5;

    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 32;
    ctx.drawImage(source, x, y, fgW, fgH);
  } else {
    const coverScale = Math.max(width / srcWidth, height / srcHeight) * scale;
    const drawW = srcWidth * coverScale;
    const drawH = srcHeight * coverScale;
    const x = (width - drawW) / 2 + panX;
    const y = (height - drawH) / 2 + panY;

    ctx.drawImage(source, x, y, drawW, drawH);
  }

  ctx.restore();
}

function drawTitleCard(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  width: number,
  height: number,
  progress: number
) {
  ctx.save();
  ctx.fillStyle = "#08080b";
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    width * 0.05,
    width * 0.5,
    height * 0.5,
    width * 0.65
  );
  grad.addColorStop(0, "rgba(242, 183, 5, 0.09)");
  grad.addColorStop(1, "rgba(8, 8, 11, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const fade =
    progress < 0.2
      ? progress / 0.2
      : progress > 0.8
        ? (1 - progress) / 0.2
        : 1;
  ctx.globalAlpha = Math.max(0, Math.min(1, fade));

  const titleSize = Math.round(Math.min(width, height) * 0.072);
  ctx.font = `600 ${titleSize}px "Playfair Display", Georgia, serif`;
  ctx.fillStyle = "#f4f4f5";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, width / 2, height * 0.48, width * 0.82);

  const ruleW = Math.round(width * 0.08);
  ctx.fillStyle = "#f2b705";
  ctx.fillRect(width / 2 - ruleW / 2, height * 0.48 + titleSize * 0.85, ruleW, 2);

  const subSize = Math.round(Math.min(width, height) * 0.025);
  ctx.font = `500 ${subSize}px "DM Sans", sans-serif`;
  ctx.fillStyle = "#a1a1aa";
  ctx.fillText(subtitle, width / 2, height * 0.48 + titleSize * 1.35, width * 0.8);

  ctx.restore();
}

export function renderMontageFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  segments: TimelineSegment[],
  totalDurationSec: number,
  settings: MontageSettings,
  videoOverrideMap?: Map<string, HTMLVideoElement>
) {
  ctx.fillStyle = "#060608";
  ctx.fillRect(0, 0, width, height);

  if (segments.length === 0 || totalDurationSec <= 0) return;

  const filterStr = getCanvasFilter(settings.colorGrade);
  const clampedTime = Math.max(0, Math.min(timeSec, totalDurationSec));

  const active = segments.filter(
    (seg) => clampedTime >= seg.startSec && clampedTime <= seg.endSec
  );

  for (let i = 0; i < active.length; i++) {
    const seg = active[i];
    const progress = (clampedTime - seg.startSec) / seg.durationSec;

    let alpha = 1;
    let slideOffsetX = 0;
    let zoomBoost = 1;

    if (i > 0) {
      const prev = active[i - 1];
      const overlapDur = Math.max(0.15, prev.endSec - seg.startSec);
      const t = Math.max(0, Math.min(1, (clampedTime - seg.startSec) / overlapDur));
      const eased = easeInOutSine(t);

      if (seg.transition === "slide") {
        slideOffsetX = (1 - eased) * width;
        alpha = Math.min(1, t * 2.2);
      } else if (seg.transition === "zoom-cut") {
        alpha = eased;
        zoomBoost = 1.06 - eased * 0.06;
      } else {
        alpha = eased;
      }
    }

    if (seg === segments[segments.length - 1] && totalDurationSec - clampedTime < 0.7) {
      const outAlpha = Math.max(0, (totalDurationSec - clampedTime) / 0.7);
      alpha = Math.min(alpha, outAlpha);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    if (slideOffsetX !== 0 || zoomBoost !== 1) {
      ctx.translate(width / 2 + slideOffsetX, height / 2);
      ctx.scale(zoomBoost, zoomBoost);
      ctx.translate(-width / 2, -height / 2);
    }

    if (seg.type === "title") {
      const mediaCount = segments.filter((s) => s.type === "media").length;
      drawTitleCard(
        ctx,
        settings.reelTitle,
        `${mediaCount} Selected Moments`,
        width,
        height,
        progress
      );
    } else if (seg.item) {
      const item = seg.item;
      if (item.mediaType === "video") {
        const videoEl = videoOverrideMap?.get(item.id) ?? item.videoElement;
        if (videoEl && videoEl.readyState >= 2) {
          drawVisualSource(
            ctx,
            videoEl,
            videoEl.videoWidth || item.width,
            videoEl.videoHeight || item.height,
            width,
            height,
            progress,
            item.kenBurns,
            true,
            filterStr
          );
        }
      } else if (item.imageElement) {
        drawVisualSource(
          ctx,
          item.imageElement,
          item.imageElement.naturalWidth,
          item.imageElement.naturalHeight,
          width,
          height,
          progress,
          item.kenBurns,
          false,
          filterStr
        );
      }

      if (settings.showCaptions && item.caption.trim().length > 0) {
        const capAlpha =
          progress < 0.18
            ? progress / 0.18
            : progress > 0.85
              ? (1 - progress) / 0.15
              : 1;
        ctx.save();
        ctx.globalAlpha = alpha * Math.max(0, Math.min(1, capAlpha));

        const scrimH = height * 0.22;
        const scrim = ctx.createLinearGradient(0, height - scrimH, 0, height);
        scrim.addColorStop(0, "rgba(0,0,0,0)");
        scrim.addColorStop(1, "rgba(0,0,0,0.72)");
        ctx.fillStyle = scrim;
        ctx.fillRect(0, height - scrimH, width, scrimH);

        const fontSize = Math.round(Math.min(width, height) * 0.032);
        ctx.font = `500 ${fontSize}px "Playfair Display", Georgia, serif`;
        ctx.fillStyle = "#f4f4f5";
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(item.caption, width * 0.05, height * 0.93, width * 0.85);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.35,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.32)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

export function syncPreviewVideos(
  segments: TimelineSegment[],
  timeSec: number,
  isPlaying: boolean,
  onSeekFrameReady?: () => void
) {
  for (const seg of segments) {
    const item = seg.item;
    if (seg.type !== "media" || !item || item.mediaType !== "video" || !item.videoElement) {
      continue;
    }
    const video = item.videoElement;
    const isActive = timeSec >= seg.startSec && timeSec <= seg.endSec;

    if (isActive) {
      const targetTime = Math.max(
        item.trimStartSec,
        Math.min(item.trimEndSec, item.trimStartSec + (timeSec - seg.startSec))
      );

      if (isPlaying) {
        video.muted = item.clipAudioMuted;
        video.volume = 0.85;
        if (Math.abs(video.currentTime - targetTime) > 0.35) {
          video.currentTime = targetTime;
        }
        if (video.paused) {
          video.play().catch(() => {});
        }
      } else {
        if (!video.paused) video.pause();
        if (Math.abs(video.currentTime - targetTime) > 0.05) {
          const handleSeeked = () => {
            video.removeEventListener("seeked", handleSeeked);
            onSeekFrameReady?.();
          };
          video.addEventListener("seeked", handleSeeked);
          video.currentTime = targetTime;
        }
      }
    } else {
      if (!video.paused) {
        video.pause();
      }
      // Pre-cue upcoming video clips when within 1.2s of start
      if (isPlaying && seg.startSec - timeSec > 0 && seg.startSec - timeSec < 1.2) {
        if (Math.abs(video.currentTime - item.trimStartSec) > 0.1) {
          video.currentTime = item.trimStartSec;
        }
      }
    }
  }
}

export function pauseAllPreviewVideos(items: MediaItem[]) {
  for (const item of items) {
    if (item.mediaType === "video" && item.videoElement && !item.videoElement.paused) {
      item.videoElement.pause();
    }
  }
}

function getSupportedRecorderMimeType(): { mimeType: string; extension: string } {
  const candidates = [
    { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
    { mimeType: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
    { mimeType: "video/webm", extension: "webm" },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: "video/webm", extension: "webm" };
}

function prepareExportVideo(url: string, startTimeSec: number): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.playsInline = true;
    video.muted = false;

    const cleanup = () => {
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };

    const onSeeked = () => {
      cleanup();
      resolve(video);
    };

    const onLoaded = () => {
      const target = Math.max(0, Math.min(startTimeSec, Math.max(0, video.duration - 0.05)));
      if (target <= 0.02) {
        cleanup();
        resolve(video);
      } else {
        video.addEventListener("seeked", onSeeked);
        video.currentTime = target;
      }
    };

    const onError = () => {
      cleanup();
      reject(new Error("Failed to prepare video clip for export."));
    };

    video.addEventListener("loadeddata", onLoaded);
    video.addEventListener("error", onError);
    video.src = url;
    video.load();
  });
}

export async function exportMontageVideo(options: {
  selectedItems: MediaItem[];
  settings: MontageSettings;
  onProgress: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<{ blob: Blob; extension: string; mimeType: string }> {
  const { selectedItems, settings, onProgress, signal } = options;
  const { segments, totalDurationSec } = buildTimeline(selectedItems, settings);
  if (segments.length === 0 || totalDurationSec <= 0) {
    throw new Error("Select at least one photo or video before exporting.");
  }

  const { width, height } = getResolutionForAspect(settings.aspectRatio, "export");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas for video export.");
  }

  // Prepare fresh isolated video elements for export
  const exportVideoMap = new Map<string, HTMLVideoElement>();
  const videoSegments = segments.filter(
    (s) => s.type === "media" && s.item?.mediaType === "video"
  );

  for (const seg of videoSegments) {
    if (!seg.item) continue;
    const vid = await prepareExportVideo(seg.item.objectUrl, seg.item.trimStartSec);
    exportVideoMap.set(seg.item.id, vid);
  }

  const hasUnmutedVideo = videoSegments.some((s) => s.item && !s.item.clipAudioMuted);
  const hasMusic =
    settings.musicPreset !== "none" &&
    !(settings.musicPreset === "custom" && !settings.customAudioBuffer);

  let exportAudioCtx: AudioContext | null = null;
  let stopMusic = () => {};
  let audioStream: MediaStream | null = null;

  if (hasMusic || hasUnmutedVideo) {
    exportAudioCtx = new AudioContext();
    const dest = exportAudioCtx.createMediaStreamDestination();
    audioStream = dest.stream;

    if (hasMusic) {
      stopMusic = attachMontageMusicToGraph(exportAudioCtx, dest, {
        preset: settings.musicPreset,
        customAudioBuffer: settings.customAudioBuffer,
        volume: settings.musicVolume,
        startTimeOffsetSec: 0,
        totalDurationSec,
      });
    }

    for (const seg of videoSegments) {
      if (!seg.item) continue;
      const vid = exportVideoMap.get(seg.item.id);
      if (!vid) continue;
      if (seg.item.clipAudioMuted) {
        vid.muted = true;
      } else {
        vid.muted = false;
        const srcNode = exportAudioCtx.createMediaElementSource(vid);
        const gainNode = exportAudioCtx.createGain();
        gainNode.gain.value = 0.85;
        srcNode.connect(gainNode);
        gainNode.connect(dest);
      }
    }
  } else {
    exportVideoMap.forEach((vid) => {
      vid.muted = true;
    });
  }

  renderMontageFrame(
    ctx,
    width,
    height,
    0,
    segments,
    totalDurationSec,
    settings,
    exportVideoMap
  );

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream();
  canvasStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));
  if (audioStream) {
    audioStream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
  }

  const { mimeType, extension } = getSupportedRecorderMimeType();
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  return new Promise((resolve, reject) => {
    let rafId = 0;
    let settled = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      stopMusic();
      exportVideoMap.forEach((vid) => {
        vid.pause();
        vid.src = "";
      });
      exportAudioCtx?.close().catch(() => {});
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      reject(new Error("Export cancelled."));
    };

    if (signal) {
      if (signal.aborted) {
        handleAbort();
        return;
      }
      signal.addEventListener("abort", handleAbort, { once: true });
    }

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Video encoding failed in this browser."));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      onProgress(100);
      resolve({
        blob: new Blob(chunks, { type: mimeType }),
        extension,
        mimeType,
      });
    };

    recorder.start(200);
    const startWall = performance.now();

    const tick = () => {
      if (settled) return;
      const elapsedSec = (performance.now() - startWall) / 1000;
      const clamped = Math.min(elapsedSec, totalDurationSec);

      // Drive export video clips in sync with wall clock
      for (const seg of videoSegments) {
        if (!seg.item) continue;
        const vid = exportVideoMap.get(seg.item.id);
        if (!vid) continue;

        const isActive = clamped >= seg.startSec && clamped <= seg.endSec;
        if (isActive) {
          const targetTime = Math.max(
            seg.item.trimStartSec,
            Math.min(
              seg.item.trimEndSec,
              seg.item.trimStartSec + (clamped - seg.startSec)
            )
          );
          if (Math.abs(vid.currentTime - targetTime) > 0.35) {
            vid.currentTime = targetTime;
          }
          if (vid.paused) {
            vid.play().catch(() => {});
          }
        } else if (!vid.paused) {
          vid.pause();
        }
      }

      renderMontageFrame(
        ctx,
        width,
        height,
        clamped,
        segments,
        totalDurationSec,
        settings,
        exportVideoMap
      );

      const pct = Math.min(99, Math.round((clamped / totalDurationSec) * 100));
      onProgress(pct);

      if (elapsedSec >= totalDurationSec) {
        setTimeout(() => {
          if (recorder.state !== "inactive") {
            recorder.stop();
          }
        }, 140);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
