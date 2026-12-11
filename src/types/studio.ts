export type MediaSource = "studio" | "wikimedia" | "loc" | "upload" | "stock";

export interface MediaItem {
  id: string;
  url: string;
  title: string;
  kind: "image" | "video";
  source: MediaSource;
  attribution?: string;
  license?: string;
  width?: number;
  height?: number;
  duration?: number;
}

export type MovementType =
  | "static"
  | "push-in"
  | "pull-out"
  | "pan-left"
  | "pan-right"
  | "drift";

export type MovementEasing = "linear" | "ease-in-out" | "ease-out";

export interface VignetteGrade {
  preset: string;
  exposure: number; // -50 to 50
  contrast: number; // 50 to 150
  saturation: number; // 0 to 200
  warmth: number; // -50 to 50
  vignette: number; // 0 to 100
  tintStrength?: number; // 0 to 0.5
}

export interface CameraMovement {
  type: MovementType;
  easing: MovementEasing;
  intensity: number; // 0.5 to 1.5
}

export interface Scene {
  id: string;
  index: number;
  title: string;
  narration: string;
  people: string[];
  places: string[];
  visualMood: string;
  suggestedQueries: string[];
  media: MediaItem | null;
  grade: VignetteGrade;
  movement: CameraMovement;
  duration: number;
  clipAudioUrl?: string;
  clipDuration?: number;
}

export type AudioPieceStatus = "needs_voice" | "done";

export interface AudioPiece {
  id: string;
  sceneId: string;
  sceneIndex: number;
  pieceIndex: number;
  label: string;
  sceneTitle: string;
  rawText: string;
  cleanText: string;
  strippedDirectionsCount: number;
  status: AudioPieceStatus;
  audioUrl: string | null;
  fileName: string | null;
  duration: number | null;
}

export interface VoiceoverTrack {
  mode: "none" | "master" | "per-scene";
  fileName: string | null;
  audioUrl: string | null;
  totalDuration: number;
  peaks: number[];
}

export interface ExportSettings {
  resolution: "1280x720" | "1920x1080";
  fps: 24 | 30;
  transition: "crossfade" | "cut";
  burnSubtitles: boolean;
}

export interface ExportJob {
  jobId: string;
  status: "queued" | "rendering" | "complete" | "error";
  progress: number;
  message: string;
  downloadUrl?: string;
  thumbnailDownloadUrl?: string;
  fileSizeBytes?: number;
  error?: string;
}

export type CrewStationStatus =
  | "pending"
  | "running"
  | "needs_input"
  | "complete"
  | "error";

export interface CrewStation {
  id: string;
  order: number;
  name: string;
  status: CrewStationStatus;
  progress: number;
  detail: string;
}

export interface CrewDecision {
  kind: "missing_voiceover" | "missing_media" | "uncertain_license";
  stationId: string;
  reason: string;
  affectedSceneIds: string[];
}

export interface CraftCheck {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
}

export interface CrewPackageData {
  title: string;
  chaptersText: string;
  creditsText: string;
  videoDownloadUrl: string;
  thumbnailDownloadUrl: string;
  captionsDownloadUrl: string;
  metadataDownloadUrl: string;
  fileSizeBytes: number;
}

export type CrewRunStatus =
  | "running"
  | "needs_input"
  | "ready_for_approval"
  | "approved"
  | "error";

export interface CrewRun {
  runId: string;
  projectTitle: string;
  summary: string;
  status: CrewRunStatus;
  stations: CrewStation[];
  scenes: Scene[];
  decision: CrewDecision | null;
  checks: CraftCheck[];
  packageData: CrewPackageData | null;
  error?: string;
}

export type LibraryKind = "document" | "image" | "audio" | "video";

export interface LibraryItem {
  id: string;
  title: string;
  fileName: string;
  kind: LibraryKind;
  source: string;
  url?: string;
  posterUrl?: string;
  mimeType?: string;
  badgeText?: string;
  summary?: string;
  sizeBytes?: number;
  durationSeconds?: number;
  textContent?: string;
  attribution?: string;
  createdAt: string;
  deletable?: boolean;
  loadableScript?: boolean;
  loadableProjectJson?: boolean;
}

export interface SavedProjectSnapshot {
  id: string;
  title: string;
  sceneCount: number;
  durationSeconds: number;
  updatedAt: string;
  projectTitle: string;
  scriptText: string;
  analysisSummary: string;
  extractedPeople: string[];
  extractedPlaces: string[];
  scenes: Scene[];
  voicePieces: AudioPiece[];
  voiceover: VoiceoverTrack;
  exportSettings: ExportSettings;
}
