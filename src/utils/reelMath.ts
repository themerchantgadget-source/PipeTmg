import type {
  CameraMovement,
  MovementEasing,
  MovementType,
  Scene,
  VignetteGrade,
} from "../types/studio.ts";

export interface GradePreset {
  id: string;
  label: string;
  description: string;
  grade: VignetteGrade;
}

export const GRADE_PRESETS: GradePreset[] = [
  {
    id: "natural",
    label: "Clean True",
    description: "Neutral editorial color with gentle optics vignette",
    grade: {
      preset: "natural",
      exposure: 0,
      contrast: 104,
      saturation: 102,
      warmth: 0,
      vignette: 16,
      tintStrength: 0,
    },
  },
  {
    id: "warm-doc",
    label: "Warm Doc",
    description: "Golden tungsten midtones & soft edge falloff",
    grade: {
      preset: "warm-doc",
      exposure: 4,
      contrast: 112,
      saturation: 108,
      warmth: 18,
      vignette: 34,
      tintStrength: 0.14,
    },
  },
  {
    id: "archival",
    label: "Archival Print",
    description: "Subdued sepia warmth for historical plates",
    grade: {
      preset: "archival",
      exposure: -2,
      contrast: 118,
      saturation: 58,
      warmth: 30,
      vignette: 46,
      tintStrength: 0.22,
    },
  },
  {
    id: "noir",
    label: "Mono Noir",
    description: "High-contrast silver monochrome",
    grade: {
      preset: "noir",
      exposure: -4,
      contrast: 132,
      saturation: 0,
      warmth: -6,
      vignette: 54,
      tintStrength: 0.06,
    },
  },
  {
    id: "cobalt",
    label: "Deep Cobalt",
    description: "Crisp cool shadows & oceanic blues",
    grade: {
      preset: "cobalt",
      exposure: 2,
      contrast: 115,
      saturation: 106,
      warmth: -24,
      vignette: 36,
      tintStrength: 0.16,
    },
  },
  {
    id: "emerald",
    label: "Emerald Slate",
    description: "Velvety shadow tone for nature & science reels",
    grade: {
      preset: "emerald",
      exposure: -1,
      contrast: 114,
      saturation: 92,
      warmth: -12,
      vignette: 38,
      tintStrength: 0.15,
    },
  },
];

export const MOVEMENT_PRESETS: Array<{
  id: MovementType;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { id: "push-in", label: "Slow Push-In", shortLabel: "Push-In", hint: "Gentle scale forward toward focal center" },
  { id: "pull-out", label: "Slow Pull-Out", shortLabel: "Pull-Out", hint: "Gradual reveal outward" },
  { id: "pan-left", label: "Pan Left", shortLabel: "Pan Left", hint: "Steady lateral track left" },
  { id: "pan-right", label: "Pan Right", shortLabel: "Pan Right", hint: "Steady lateral track right" },
  { id: "drift", label: "Cinematic Drift", shortLabel: "Drift", hint: "Subtle diagonal glide with depth push" },
  { id: "static", label: "Locked Frame", shortLabel: "Static", hint: "Static archival hold" },
];

export function getDefaultGrade(): VignetteGrade {
  return { ...GRADE_PRESETS[1].grade };
}

export function getDefaultMovement(): CameraMovement {
  return {
    type: "push-in",
    easing: "ease-in-out",
    intensity: 1,
  };
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function estimateNarrationDuration(narration: string, wordsPerSecond = 2.4): number {
  const spoken = narration.replace(/\[[^\]]+\]/g, " ");
  const words = countWords(spoken);
  const wps = Math.max(1.4, Math.min(4.0, wordsPerSecond || 2.4));
  return Math.max(2.5, Number((words / wps).toFixed(1)));
}

export function allocateSceneDurations(
  wordCountsOrScenes: number[] | Scene[],
  totalDurationSeconds: number
): number[] {
  const weights = (wordCountsOrScenes as Array<number | Scene>).map((item) => {
    if (typeof item === "number") return Math.max(1, item);
    return Math.max(1, countWords(item.narration.replace(/\[[^\]]+\]/g, " ")));
  });
  if (weights.length === 0) return [];
  const safeTotal = Math.max(weights.length * 1.2, totalDurationSeconds);
  const sumWeights = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / sumWeights) * safeTotal);
  const rounded = raw.map((val) => Math.max(1.2, Number(val.toFixed(2))));
  const diff = Number((safeTotal - rounded.reduce((a, b) => a + b, 0)).toFixed(2));
  if (rounded.length > 0) {
    rounded[rounded.length - 1] = Math.max(
      1.2,
      Number((rounded[rounded.length - 1] + diff).toFixed(2))
    );
  }
  return rounded;
}

export interface TimelineSegment {
  index: number;
  sceneId: string;
  startTime: number;
  endTime: number;
  duration: number;
}

export function buildTimelineSegments(scenes: Scene[]): {
  segments: TimelineSegment[];
  totalDuration: number;
} {
  let cursor = 0;
  const segments: TimelineSegment[] = scenes.map((sc, index) => {
    const dur = Math.max(1.0, Number((sc.duration || 4).toFixed(2)));
    const startTime = Number(cursor.toFixed(2));
    const endTime = Number((startTime + dur).toFixed(2));
    cursor = endTime;
    return {
      index,
      sceneId: sc.id,
      startTime,
      endTime,
      duration: dur,
    };
  });
  return {
    segments,
    totalDuration: Number(cursor.toFixed(2)),
  };
}

export function findSceneAtTime(
  segments: TimelineSegment[],
  timeSeconds: number
): { segment: TimelineSegment; elapsedInScene: number } | null {
  if (segments.length === 0) return null;
  const clamped = Math.max(0, timeSeconds);
  for (const seg of segments) {
    if (clamped >= seg.startTime && clamped < seg.endTime) {
      return {
        segment: seg,
        elapsedInScene: Math.max(0, clamped - seg.startTime),
      };
    }
  }
  const last = segments[segments.length - 1];
  return {
    segment: last,
    elapsedInScene: last.duration,
  };
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function applyEasing(t: number, easing: MovementEasing): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (easing === "linear") return clamped;
  if (easing === "ease-out") return 1 - Math.pow(1 - clamped, 2.2);
  return clamped < 0.5
    ? 2 * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
}

export interface MovementTransform {
  scale: number;
  translateXPercent: number;
  translateYPercent: number;
  transform: string;
}

export function computeMovementTransform(
  movement: CameraMovement,
  elapsedInScene: number,
  duration: number
): MovementTransform {
  const progressRaw = duration > 0 ? elapsedInScene / duration : 0;
  const p = applyEasing(progressRaw, movement.easing || "ease-in-out");
  const k = Math.max(0.25, Math.min(2.2, movement.intensity || 1));

  let scale = 1.03;
  let tx = 0;
  let ty = 0;

  switch (movement.type) {
    case "push-in":
      scale = 1 + 0.14 * k * p;
      break;
    case "pull-out":
      scale = 1 + 0.15 * k * (1 - p);
      break;
    case "pan-left":
      scale = 1.08 + 0.04 * k;
      tx = 3.2 * k * (0.5 - p);
      break;
    case "pan-right":
      scale = 1.08 + 0.04 * k;
      tx = -3.2 * k * (0.5 - p);
      break;
    case "drift":
      scale = 1.05 + 0.09 * k * p;
      tx = 2.1 * k * (p - 0.5);
      ty = -1.6 * k * (p - 0.5);
      break;
    case "static":
    default:
      scale = 1.01;
      break;
  }

  const transform = `translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
  return {
    scale,
    translateXPercent: tx,
    translateYPercent: ty,
    transform,
  };
}

export interface VignetteCssResult {
  filter: string;
  vignetteOpacity: number;
  warmOverlayColor: string;
  warmOverlayOpacity: number;
}

export function buildVignetteCss(grade: VignetteGrade): VignetteCssResult {
  const brightness = Math.max(0.5, 1 + (grade.exposure || 0) / 100);
  const contrast = Math.max(0.5, (grade.contrast ?? 100) / 100);
  const saturate = Math.max(0, (grade.saturation ?? 100) / 100);
  const tempNorm = (grade.warmth ?? 0) / 50; // -1 to +1
  const sepia = tempNorm > 0 ? Math.min(0.45, tempNorm * 0.4) : 0;
  const hueRotate = tempNorm < 0 ? Math.round(tempNorm * 18) : 0;

  const filterParts = [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
  ];
  if (sepia > 0.01) filterParts.push(`sepia(${sepia.toFixed(3)})`);
  if (hueRotate !== 0) filterParts.push(`hue-rotate(${hueRotate}deg)`);

  const warmOverlayColor = tempNorm >= 0 ? "#E08B3C" : "#3E7DD1";
  const baseTint = grade.tintStrength ?? 0.12;
  const warmOverlayOpacity = Math.min(
    0.32,
    baseTint * (0.35 + Math.abs(tempNorm) * 0.85)
  );

  return {
    filter: filterParts.join(" "),
    vignetteOpacity: Math.max(0, Math.min(0.88, (grade.vignette ?? 25) / 100)),
    warmOverlayColor,
    warmOverlayOpacity: Number(warmOverlayOpacity.toFixed(3)),
  };
}
