import type { MusicPreset } from "../types/studio";

export interface AudioSession {
  stop: () => void;
  stream?: MediaStream;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function scheduleProceduralMusic(
  ctx: AudioContext,
  masterGain: GainNode,
  preset: Exclude<MusicPreset, "none" | "custom">,
  startTimeOffsetSec: number,
  totalDurationSec: number
): () => void {
  let stopped = false;
  const timers: number[] = [];
  const activeNodes: AudioNode[] = [];

  const bpm = preset === "golden-pulse" ? 96 : preset === "warm-acoustic" ? 78 : 66;
  const stepSec = 60 / bpm / 2;

  const progressions: Record<Exclude<MusicPreset, "none" | "custom">, number[][]> = {
    "warm-acoustic": [
      [50, 57, 62, 66, 69],
      [47, 54, 59, 62, 66],
      [43, 50, 55, 59, 66],
      [45, 52, 57, 61, 64],
    ],
    "golden-pulse": [
      [48, 55, 60, 64, 67],
      [45, 52, 57, 60, 64],
      [41, 48, 53, 57, 60],
      [43, 50, 55, 59, 62],
    ],
    "soft-piano": [
      [53, 60, 65, 69, 72],
      [50, 57, 62, 65, 69],
      [46, 53, 58, 62, 65],
      [48, 55, 60, 64, 67],
    ],
  };

  const chords = progressions[preset];
  const baseTime = ctx.currentTime + 0.05;
  const endWallTime = baseTime + Math.max(0.5, totalDurationSec - startTimeOffsetSec);

  masterGain.gain.setValueAtTime(0.0001, baseTime);
  masterGain.gain.linearRampToValueAtTime(1.0, baseTime + Math.min(1.2, totalDurationSec * 0.15));
  if (endWallTime - baseTime > 1.8) {
    masterGain.gain.setValueAtTime(1.0, endWallTime - 1.5);
    masterGain.gain.linearRampToValueAtTime(0.0001, endWallTime);
  }

  let nextStep = Math.floor(startTimeOffsetSec / stepSec);

  const scheduleAhead = () => {
    if (stopped) return;
    const lookAheadUntil = ctx.currentTime + 1.5;

    while (true) {
      const stepTime = baseTime + (nextStep * stepSec - startTimeOffsetSec);
      if (stepTime > lookAheadUntil || stepTime > endWallTime) break;

      if (stepTime >= ctx.currentTime - 0.05) {
        const chordIdx = Math.floor(nextStep / 8) % chords.length;
        const chord = chords[chordIdx];
        const stepInBar = nextStep % 8;

        if (stepInBar === 0) {
          for (let i = 0; i < 3; i++) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            const filter = ctx.createBiquadFilter();

            osc.type = preset === "golden-pulse" ? "triangle" : "sine";
            osc.frequency.setValueAtTime(midiToFreq(chord[i]), stepTime);

            filter.type = "lowpass";
            filter.frequency.setValueAtTime(preset === "golden-pulse" ? 950 : 720, stepTime);

            const dur = stepSec * 7.8;
            g.gain.setValueAtTime(0.0001, stepTime);
            g.gain.linearRampToValueAtTime(0.09, stepTime + 0.35);
            g.gain.exponentialRampToValueAtTime(0.001, stepTime + dur);

            osc.connect(filter);
            filter.connect(g);
            g.connect(masterGain);

            osc.start(stepTime);
            osc.stop(stepTime + dur + 0.05);
            activeNodes.push(osc);
          }
        }

        const playPluck =
          preset === "golden-pulse"
            ? stepInBar % 2 === 0 || stepInBar === 5
            : stepInBar === 0 || stepInBar === 2 || stepInBar === 4 || stepInBar === 6;

        if (playPluck) {
          const noteMidi =
            chord[(stepInBar + chordIdx) % chord.length] + (preset === "soft-piano" ? 12 : 0);
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = preset === "warm-acoustic" ? "triangle" : "sine";
          osc.frequency.setValueAtTime(midiToFreq(noteMidi), stepTime);

          const peak = preset === "soft-piano" ? 0.14 : 0.11;
          const decay = preset === "soft-piano" ? 1.5 : 0.85;
          g.gain.setValueAtTime(0.0001, stepTime);
          g.gain.linearRampToValueAtTime(peak, stepTime + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0008, stepTime + decay);

          osc.connect(g);
          g.connect(masterGain);
          osc.start(stepTime);
          osc.stop(stepTime + decay + 0.04);
          activeNodes.push(osc);
        }

        if (preset === "golden-pulse" && (stepInBar === 0 || stepInBar === 4)) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(115, stepTime);
          osc.frequency.exponentialRampToValueAtTime(42, stepTime + 0.14);

          g.gain.setValueAtTime(0.0001, stepTime);
          g.gain.linearRampToValueAtTime(0.22, stepTime + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0008, stepTime + 0.22);

          osc.connect(g);
          g.connect(masterGain);
          osc.start(stepTime);
          osc.stop(stepTime + 0.25);
          activeNodes.push(osc);
        }
      }

      nextStep += 1;
    }

    if (!stopped && ctx.currentTime < endWallTime) {
      const id = window.setTimeout(scheduleAhead, 400);
      timers.push(id);
    }
  };

  scheduleAhead();

  return () => {
    stopped = true;
    timers.forEach((id) => window.clearTimeout(id));
    activeNodes.forEach((node) => {
      try {
        (node as OscillatorNode).stop?.();
      } catch {
        // already stopped
      }
    });
  };
}

export function attachMontageMusicToGraph(
  ctx: AudioContext,
  destination: AudioNode,
  options: {
    preset: MusicPreset;
    customAudioBuffer: AudioBuffer | null;
    volume: number;
    startTimeOffsetSec: number;
    totalDurationSec: number;
  }
): () => void {
  if (options.preset === "none" || (options.preset === "custom" && !options.customAudioBuffer)) {
    return () => {};
  }

  const volumeGain = ctx.createGain();
  volumeGain.gain.value = Math.max(0, Math.min(1, options.volume));
  volumeGain.connect(destination);

  const masterGain = ctx.createGain();
  masterGain.connect(volumeGain);

  if (options.preset === "custom") {
    if (!options.customAudioBuffer) {
      return () => {};
    }
    const src = ctx.createBufferSource();
    src.buffer = options.customAudioBuffer;
    src.loop = true;

    const now = ctx.currentTime + 0.03;
    const remaining = Math.max(0.5, options.totalDurationSec - options.startTimeOffsetSec);
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(1.0, now + Math.min(0.8, remaining * 0.15));
    if (remaining > 1.5) {
      masterGain.gain.setValueAtTime(1.0, now + remaining - 1.2);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + remaining);
    }

    src.connect(masterGain);
    const offset = options.startTimeOffsetSec % options.customAudioBuffer.duration;
    src.start(now, offset);

    return () => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    };
  }

  return scheduleProceduralMusic(
    ctx,
    masterGain,
    options.preset,
    options.startTimeOffsetSec,
    options.totalDurationSec
  );
}

export function startMontageAudio(options: {
  preset: MusicPreset;
  customAudioBuffer: AudioBuffer | null;
  volume: number;
  startTimeOffsetSec: number;
  totalDurationSec: number;
}): AudioSession {
  if (options.preset === "none" || (options.preset === "custom" && !options.customAudioBuffer)) {
    return { stop: () => {} };
  }

  const ctx = new AudioContext();
  const stopSource = attachMontageMusicToGraph(ctx, ctx.destination, options);

  return {
    stop: () => {
      stopSource();
      ctx.close().catch(() => {});
    },
  };
}

export async function decodeUploadedAudio(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(arrayBuffer);
  } finally {
    ctx.close().catch(() => {});
  }
}
