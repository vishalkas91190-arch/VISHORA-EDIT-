import type { KenBurnsMotion, MediaItem } from "../types/studio";

const MOTIONS: KenBurnsMotion[] = ["zoom-in", "pan-right", "zoom-out", "pan-left"];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image file."));
    img.src = url;
  });
}

function createPhotoThumbnailBase64(img: HTMLImageElement, maxSide = 768): string {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
  return dataUrl.split(",")[1] || "";
}

function loadVideoMetadata(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;

    const onLoaded = () => {
      cleanup();
      if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration)) {
        reject(new Error("Invalid video stream."));
        return;
      }
      resolve(video);
    };

    const onError = () => {
      cleanup();
      reject(new Error("Could not decode video file."));
    };

    const cleanup = () => {
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("error", onError);
    };

    video.addEventListener("loadeddata", onLoaded);
    video.addEventListener("error", onError);
    video.src = url;
    video.load();
  });
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(timeSec, Math.max(0, video.duration - 0.05)));
    if (Math.abs(video.currentTime - clamped) < 0.04 && video.readyState >= 2) {
      resolve();
      return;
    }

    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = clamped;
  });
}

async function createVideoThumbnails(
  video: HTMLVideoElement
): Promise<{ posterUrl: string; stripBase64: string }> {
  const dur = Math.max(0.2, video.duration);
  const sampleTimes = [dur * 0.15, dur * 0.5, dur * 0.85];

  const tileW = 320;
  const tileH = Math.max(120, Math.round((tileW * video.videoHeight) / video.videoWidth));

  // Build 3-frame contact strip for Gemini vision analysis
  const stripCanvas = document.createElement("canvas");
  stripCanvas.width = tileW * 3;
  stripCanvas.height = tileH;
  const stripCtx = stripCanvas.getContext("2d");

  // Single poster frame for card preview
  const posterCanvas = document.createElement("canvas");
  posterCanvas.width = Math.min(720, video.videoWidth);
  posterCanvas.height = Math.round(
    (Math.min(720, video.videoWidth) * video.videoHeight) / video.videoWidth
  );
  const posterCtx = posterCanvas.getContext("2d");

  if (!stripCtx || !posterCtx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  for (let i = 0; i < sampleTimes.length; i++) {
    await seekVideo(video, sampleTimes[i]);
    stripCtx.drawImage(video, i * tileW, 0, tileW, tileH);
    if (i === 0) {
      posterCtx.drawImage(video, 0, 0, posterCanvas.width, posterCanvas.height);
    }
  }

  // Reset back to start
  await seekVideo(video, 0);

  const posterUrl = posterCanvas.toDataURL("image/jpeg", 0.82);
  const stripDataUrl = stripCanvas.toDataURL("image/jpeg", 0.76);
  return {
    posterUrl,
    stripBase64: stripDataUrl.split(",")[1] || "",
  };
}

export async function processMediaFiles(
  files: File[],
  startingOrder: number
): Promise<{ items: MediaItem[]; skipped: string[] }> {
  const items: MediaItem[] = [];
  const skipped: string[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");

    if (!isImage && !isVideo) {
      skipped.push(file.name);
      continue;
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const order = startingOrder + items.length + 1;

      if (isImage) {
        const img = await loadImage(objectUrl);
        const thumbnailBase64 = createPhotoThumbnailBase64(img);
        items.push({
          id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          mediaType: "photo",
          name: file.name,
          fileSize: file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          objectUrl,
          posterUrl: objectUrl,
          thumbnailBase64,
          mimeType: "image/jpeg",
          imageElement: img,
          trimStartSec: 0,
          trimEndSec: 0,
          clipAudioMuted: true,
          selected: true,
          order,
          durationSec: 3.2,
          transition: "crossfade",
          kenBurns: MOTIONS[(order - 1) % MOTIONS.length],
          caption: "",
          score: null,
          reason: null,
        });
      } else {
        const video = await loadVideoMetadata(objectUrl);
        const { posterUrl, stripBase64 } = await createVideoThumbnails(video);
        const fullDur = Math.max(0.8, Number(video.duration.toFixed(1)));
        const defaultEnd = fullDur > 8 ? 6.0 : fullDur;

        items.push({
          id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          mediaType: "video",
          name: file.name,
          fileSize: file.size,
          width: video.videoWidth,
          height: video.videoHeight,
          objectUrl,
          posterUrl,
          thumbnailBase64: stripBase64,
          mimeType: "image/jpeg",
          videoElement: video,
          videoDurationSec: fullDur,
          trimStartSec: 0,
          trimEndSec: defaultEnd,
          clipAudioMuted: false,
          selected: true,
          order,
          durationSec: defaultEnd,
          transition: "crossfade",
          kenBurns: "zoom-in",
          caption: "",
          score: null,
          reason: null,
        });
      }
    } catch {
      URL.revokeObjectURL(objectUrl);
      skipped.push(file.name);
    }
  }

  return { items, skipped };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
