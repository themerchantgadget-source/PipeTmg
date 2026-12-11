export type StageId =
  | "script"
  | "crew"
  | "media"
  | "vignette"
  | "voice"
  | "preview"
  | "library";

export type StudioThemeId =
  | "warm-cream"
  | "espresso-dark"
  | "crisp-daylight"
  | "obsidian-mono";

export type FontPairingId =
  | "outfit-jakarta"
  | "georgia-editorial"
  | "mono-studio"
  | "classic-sans";

export type ChromeRadiusStyle = "rounded" | "crisp";
export type TextScaleId = "compact" | "standard" | "comfortable";
export type CaptionSize = "sm" | "md" | "lg";

export interface StudioSettings {
  theme: StudioThemeId;
  fontPairing: FontPairingId;
  chromeRadius: ChromeRadiusStyle;
  textScale: TextScaleId;
  reducedMotion: boolean;
  captionSize: CaptionSize;
  wordsPerSecond: number;
  defaultGradePreset: string;
  defaultMovementType:
    | "push-in"
    | "pull-out"
    | "pan-left"
    | "pan-right"
    | "drift"
    | "static";
  defaultResolution: "1280x720" | "1920x1080";
  defaultFps: 24 | 30;
  defaultTransition: "crossfade" | "cut";
  defaultBurnSubtitles: boolean;
  ttsVoiceName: "Charon" | "Kore" | "Fenrir" | "Puck" | "Zephyr";
  autoStripStageDirections: boolean;
  autoAdvanceVoiceCard: boolean;
  autoSaveWorkspace: boolean;
}

export const STUDIO_SETTINGS_STORAGE_KEY = "reel-engine-studio-settings-v2";
export const WORKSPACE_STORAGE_KEY = "reel-engine-workspace-v2";
export const SAVED_PROJECTS_STORAGE_KEY = "reel-engine-saved-projects-v2";
export const LIBRARY_STORAGE_KEY = "reel-engine-local-library-v2";

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  theme: "warm-cream",
  fontPairing: "outfit-jakarta",
  chromeRadius: "rounded",
  textScale: "standard",
  reducedMotion: false,
  captionSize: "md",
  wordsPerSecond: 2.4,
  defaultGradePreset: "warm-doc",
  defaultMovementType: "push-in",
  defaultResolution: "1280x720",
  defaultFps: 30,
  defaultTransition: "crossfade",
  defaultBurnSubtitles: true,
  ttsVoiceName: "Charon",
  autoStripStageDirections: true,
  autoAdvanceVoiceCard: true,
  autoSaveWorkspace: true,
};

export const TEXT_SCALE_PX: Record<TextScaleId, string> = {
  compact: "14.5px",
  standard: "16px",
  comfortable: "17.5px",
};

export const THEME_PRESETS: Array<{
  id: StudioThemeId;
  label: string;
  kind: "light" | "dark";
  swatchBg: string;
  swatchSurface: string;
  swatchAccent: string;
}> = [
  {
    id: "warm-cream",
    label: "Warm Cream",
    kind: "light",
    swatchBg: "#FBF6EC",
    swatchSurface: "#F3EAD9",
    swatchAccent: "#C24E21",
  },
  {
    id: "espresso-dark",
    label: "Espresso Suite",
    kind: "dark",
    swatchBg: "#17110C",
    swatchSurface: "#2A2016",
    swatchAccent: "#F08A4B",
  },
  {
    id: "crisp-daylight",
    label: "Crisp Daylight",
    kind: "light",
    swatchBg: "#F8FAFC",
    swatchSurface: "#FFFFFF",
    swatchAccent: "#1D4ED8",
  },
  {
    id: "obsidian-mono",
    label: "Obsidian Mono",
    kind: "dark",
    swatchBg: "#0E1116",
    swatchSurface: "#1B222C",
    swatchAccent: "#E09F3E",
  },
];

export const FONT_PAIRINGS: Array<{
  id: FontPairingId;
  label: string;
  sample: string;
  display: string;
  sans: string;
}> = [
  {
    id: "outfit-jakarta",
    label: "Outfit + Jakarta",
    sample: "Modern documentary title & crisp copy",
    display: '"Outfit", "Avenir Next", "Segoe UI", system-ui, sans-serif',
    sans: '"Plus Jakarta Sans", "Avenir Next", system-ui, sans-serif',
  },
  {
    id: "georgia-editorial",
    label: "Georgia Editorial",
    sample: "Broadsheet serif & documentary body",
    display: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
    sans: '"Plus Jakarta Sans", system-ui, sans-serif',
  },
  {
    id: "mono-studio",
    label: "JetBrains Studio",
    sample: "Timecode 00:14:08 · Technical cut room",
    display: '"JetBrains Mono", ui-monospace, monospace',
    sans: '"Plus Jakarta Sans", system-ui, sans-serif',
  },
  {
    id: "classic-sans",
    label: "System Sans",
    sample: "Neutral OS-native clarity",
    display: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    sans: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  },
];
