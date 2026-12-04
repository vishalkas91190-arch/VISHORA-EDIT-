export type MediaKind = "photo" | "video";
export type TransitionStyle = "crossfade" | "slide" | "zoom-cut";
export type KenBurnsMotion = "zoom-in" | "zoom-out" | "pan-left" | "pan-right";
export type AspectRatioPreset = "16:9" | "9:16" | "1:1";
export type ColorGradePreset = "natural" | "film-warm" | "crisp-editorial" | "mono-noir";
export type MusicPreset = "none" | "warm-acoustic" | "golden-pulse" | "soft-piano" | "custom";
export type SelectivityLevel = "strict" | "balanced" | "generous";

export interface MediaItem {
  id: string;
  mediaType: MediaKind;
  name: string;
  fileSize: number;
  width: number;
  height: number;
  objectUrl: string;
  posterUrl: string;
  thumbnailBase64: string;
  mimeType: string;
  imageElement?: HTMLImageElement;
  videoElement?: HTMLVideoElement;
  videoDurationSec?: number;
  trimStartSec: number;
  trimEndSec: number;
  clipAudioMuted: boolean;
  selected: boolean;
  order: number;
  durationSec: number;
  transition: TransitionStyle;
  kenBurns: KenBurnsMotion;
  caption: string;
  score: number | null;
  reason: string | null;
}

export interface MontageSettings {
  aspectRatio: AspectRatioPreset;
  colorGrade: ColorGradePreset;
  transitionMode: "auto" | TransitionStyle;
  paceSeconds: number;
  showTitleCard: boolean;
  reelTitle: string;
  showCaptions: boolean;
  musicPreset: MusicPreset;
  customAudioBuffer: AudioBuffer | null;
  customAudioName: string | null;
  musicVolume: number;
}

export interface CurateEvaluation {
  id: string;
  selected: boolean;
  score: number;
  reason: string;
  suggestedOrder: number;
  suggestedDurationSec: number;
  suggestedTransition: TransitionStyle;
  caption: string;
}

export interface CurateResponse {
  reelTitle: string;
  mood: string;
  colorGrade: ColorGradePreset;
  summary: string;
  evaluations: CurateEvaluation[];
}
