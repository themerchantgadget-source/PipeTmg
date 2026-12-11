import React, { useEffect, useMemo, useRef, useState } from "react";
import { CrewStage } from "./components/CrewStage.tsx";
import { LibraryStage } from "./components/LibraryStage.tsx";
import { MediaFinderModal } from "./components/MediaFinderModal.tsx";
import { MediaStage } from "./components/MediaStage.tsx";
import { PreviewExportStage } from "./components/PreviewExportStage.tsx";
import { ScriptStage } from "./components/ScriptStage.tsx";
import { SettingsStage } from "./components/SettingsStage.tsx";
import {
  FormaBottomDock,
  FormaCenterGrip,
  FormaDashboardPage,
  FormaPanelHeader,
  WORKFLOW_STAGES,
} from "./components/TopBar.tsx";
import { VignetteStage } from "./components/VignetteStage.tsx";
import { VoiceLoopStage } from "./components/VoiceLoopStage.tsx";
import {
  DEFAULT_STUDIO_SETTINGS,
  FONT_PAIRINGS,
  LIBRARY_STORAGE_KEY,
  SAVED_PROJECTS_STORAGE_KEY,
  type StageId,
  STUDIO_SETTINGS_STORAGE_KEY,
  type StudioSettings,
  TEXT_SCALE_PX,
  THEME_PRESETS,
  WORKSPACE_STORAGE_KEY,
} from "./types/settings.ts";
import type {
  AudioPiece,
  CameraMovement,
  CrewRun,
  ExportJob,
  ExportSettings,
  LibraryItem,
  MediaItem,
  SavedProjectSnapshot,
  Scene,
  VignetteGrade,
  VoiceoverTrack,
} from "./types/studio.ts";
import { measureAudioFile } from "./utils/audioUtils.ts";
import {
  classifyLibraryFile,
  libraryItemToMediaAsset,
  mergeLibraryItems,
} from "./utils/libraryStore.ts";
import {
  analyzeScriptLocally,
  buildOfflineCrewPackage,
  isOfflineStandalone,
  renderVideoInBrowser,
} from "./utils/offlineEngine.ts";
import {
  allocateSceneDurations,
  buildTimelineSegments,
  formatTimecode,
  GRADE_PRESETS,
  MOVEMENT_PRESETS,
} from "./utils/reelMath.ts";
import {
  buildSampleScenes,
  SAMPLE_PROJECT_TITLE,
  SAMPLE_SCRIPT_TEXT,
  STUDIO_MEDIA_LIBRARY,
} from "./utils/sampleProject.ts";
import {
  applyMeasuredVoiceToScenes,
  getNextActivePieceId,
  syncVoicePiecesWithScenes,
} from "./utils/voiceLoop.ts";

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeStorageGet(key: string): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage errors in sandboxed iframes
  }
}

function safeStorageRemove(key: string): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors in sandboxed iframes
  }
}

export default function App() {
  const [settings, setSettings] = useState<StudioSettings>(() => ({
    ...DEFAULT_STUDIO_SETTINGS,
    ...safeJsonParse<Partial<StudioSettings>>(
      safeStorageGet(STUDIO_SETTINGS_STORAGE_KEY),
      {}
    ),
  }));

  const initialWorkspace = useMemo(() => {
    return safeJsonParse<{
      projectTitle?: string;
      scriptText?: string;
      analysisSummary?: string;
      extractedPeople?: string[];
      extractedPlaces?: string[];
      scenes?: Scene[];
      voicePieces?: AudioPiece[];
      voiceover?: VoiceoverTrack;
      exportSettings?: ExportSettings;
    }>(safeStorageGet(WORKSPACE_STORAGE_KEY), {});
  }, []);

  const [activeStage, setActiveStage] = useState<StageId>("script");
  const [dashOpen, setDashOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [projectTitle, setProjectTitle] = useState(
    initialWorkspace.projectTitle || ""
  );
  const [scriptText, setScriptText] = useState(initialWorkspace.scriptText || "");
  const [lastAnalyzedScript, setLastAnalyzedScript] = useState(
    initialWorkspace.scriptText || ""
  );
  const [analysisSummary, setAnalysisSummary] = useState(
    initialWorkspace.analysisSummary || ""
  );
  const [extractedPeople, setExtractedPeople] = useState<string[]>(
    initialWorkspace.extractedPeople || []
  );
  const [extractedPlaces, setExtractedPlaces] = useState<string[]>(
    initialWorkspace.extractedPlaces || []
  );

  const [scenes, setScenes] = useState<Scene[]>(initialWorkspace.scenes || []);
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(
    initialWorkspace.scenes?.[0]?.id || null
  );

  const [voicePieces, setVoicePieces] = useState<AudioPiece[]>(
    initialWorkspace.voicePieces || []
  );
  const [activePieceId, setActivePieceId] = useState<string | null>(null);
  const [voiceover, setVoiceover] = useState<VoiceoverTrack>(
    initialWorkspace.voiceover || {
      mode: "none",
      fileName: null,
      audioUrl: null,
      totalDuration: 0,
      peaks: [],
    }
  );

  const [exportSettings, setExportSettings] = useState<ExportSettings>(
    initialWorkspace.exportSettings || {
      resolution: settings.defaultResolution,
      fps: settings.defaultFps,
      transition: settings.defaultTransition,
      burnSubtitles: settings.defaultBurnSubtitles,
    }
  );

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isAutoMatching, setIsAutoMatching] = useState(false);
  const [synthesizingPieceId, setSynthesizingPieceId] = useState<string | null>(null);
  const [isSynthesizingAll, setIsSynthesizingAll] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [crewRun, setCrewRun] = useState<CrewRun | null>(null);
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [finderState, setFinderState] = useState<{
    sceneId: string;
    query?: string;
  } | null>(null);

  const [savedProjects, setSavedProjects] = useState<SavedProjectSnapshot[]>(() =>
    safeJsonParse<SavedProjectSnapshot[]>(
      safeStorageGet(SAVED_PROJECTS_STORAGE_KEY),
      []
    )
  );

  const [localLibrary, setLocalLibrary] = useState<LibraryItem[]>(() =>
    safeJsonParse<LibraryItem[]>(safeStorageGet(LIBRARY_STORAGE_KEY), [])
  );
  const [serverLibrary, setServerLibrary] = useState<LibraryItem[]>([]);

  const studioSeedLibrary = useMemo<LibraryItem[]>(
    () =>
      STUDIO_MEDIA_LIBRARY.map((m) => ({
        id: m.id,
        title: m.title,
        fileName: m.url.split("/").pop() || `${m.id}.jpg`,
        kind: "image",
        source: "studio",
        url: m.url,
        mimeType: "image/jpeg",
        badgeText: "Studio Plate",
        summary: "Built-in documentary studio archive photograph",
        attribution: m.attribution,
        createdAt: "2026-01-01T00:00:00.000Z",
        deletable: false,
      })),
    []
  );

  const libraryItems = useMemo(
    () => mergeLibraryItems(serverLibrary, localLibrary, studioSeedLibrary),
    [serverLibrary, localLibrary, studioSeedLibrary]
  );

  // Apply theme, font pairing, scale, and motion attributes to document root
  useEffect(() => {
    const root = document.documentElement;
    const themeMeta =
      THEME_PRESETS.find((t) => t.id === settings.theme) || THEME_PRESETS[0];
    const fontMeta =
      FONT_PAIRINGS.find((f) => f.id === settings.fontPairing) ||
      FONT_PAIRINGS[0];

    root.dataset.theme = themeMeta.id;
    root.dataset.kind = themeMeta.kind;
    root.dataset.chrome = settings.chromeRadius;
    root.style.setProperty("--font-display", fontMeta.display);
    root.style.setProperty("--font-sans", fontMeta.sans);
    root.style.setProperty(
      "--ui-font-size",
      TEXT_SCALE_PX[settings.textScale] || "16px"
    );
    root.classList.toggle("reduce-motion", settings.reducedMotion);

    try {
      localStorage.setItem(STUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  // Persist workspace snapshot
  useEffect(() => {
    if (!settings.autoSaveWorkspace) return;
    try {
      localStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify({
          projectTitle,
          scriptText,
          analysisSummary,
          extractedPeople,
          extractedPlaces,
          scenes,
          voicePieces,
          voiceover,
          exportSettings,
        })
      );
    } catch {
      // quota exceeded ignore
    }
  }, [
    settings.autoSaveWorkspace,
    projectTitle,
    scriptText,
    analysisSummary,
    extractedPeople,
    extractedPlaces,
    scenes,
    voicePieces,
    voiceover,
    exportSettings,
  ]);

  // Load initial Studio Library from server
  const refreshServerLibrary = async () => {
    if (isOfflineStandalone()) return;
    try {
      const res = await fetch("/api/library");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items)) setServerLibrary(data.items);
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void refreshServerLibrary();
  }, []);

  // Keep AudioPieces synced when scenes or narration change
  useEffect(() => {
    if (scenes.length === 0) {
      setVoicePieces([]);
      return;
    }
    setVoicePieces((prev) =>
      syncVoicePiecesWithScenes(
        scenes,
        prev,
        settings.autoStripStageDirections
      )
    );
  }, [scenes, settings.autoStripStageDirections]);

  // Global keyboard shortcuts (1-7 stages, G dashboard, Escape close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const inInput =
        tag === "input" || tag === "textarea" || tag === "select";
      if (e.key === "Escape") {
        if (finderState) {
          setFinderState(null);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (dashOpen) {
          setDashOpen(false);
          return;
        }
      }
      if (inInput) return;

      if (e.key.toLowerCase() === "g") {
        setDashOpen((d) => !d);
        return;
      }
      if (e.key === ",") {
        setSettingsOpen((s) => !s);
        setDashOpen(false);
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= 7) {
        const target = WORKFLOW_STAGES[num - 1];
        if (target && (!target.requiresScenes || scenes.length > 0)) {
          setActiveStage(target.id);
          setSettingsOpen(false);
          setDashOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dashOpen, settingsOpen, finderState, scenes.length]);

  const pickGradeByPreset = (presetId?: string): VignetteGrade => {
    const found = GRADE_PRESETS.find((g) => g.id === presetId);
    return { ...(found?.grade || GRADE_PRESETS[1].grade) };
  };

  const applyAnalyzedPayload = (payload: {
    projectTitle: string;
    summary: string;
    people: string[];
    places: string[];
    scenes: Array<{
      title: string;
      narration: string;
      people: string[];
      places: string[];
      visualMood: string;
      suggestedQueries: string[];
      estimatedSeconds: number;
      suggestedPresetId?: string;
      suggestedMovement?: CameraMovement["type"];
    }>;
  }) => {
    const built: Scene[] = payload.scenes.map((sc, idx) => ({
      id: `scene-${Date.now()}-${idx}`,
      index: idx,
      title: sc.title,
      narration: sc.narration,
      people: sc.people || [],
      places: sc.places || [],
      visualMood: sc.visualMood || "Documentary framing",
      suggestedQueries: sc.suggestedQueries || [sc.title],
      media: null,
      grade: pickGradeByPreset(sc.suggestedPresetId || settings.defaultGradePreset),
      movement: {
        type:
          sc.suggestedMovement ||
          MOVEMENT_PRESETS[idx % (MOVEMENT_PRESETS.length - 1)].id,
        easing: "ease-in-out",
        intensity: 1,
      },
      duration: sc.estimatedSeconds,
    }));

    setProjectTitle(payload.projectTitle);
    setAnalysisSummary(payload.summary);
    setExtractedPeople(payload.people || []);
    setExtractedPlaces(payload.places || []);
    setScenes(built);
    setSelectedSceneId(built[0]?.id || null);
    setLastAnalyzedScript(scriptText);
    setVoiceover({
      mode: "none",
      fileName: null,
      audioUrl: null,
      totalDuration: 0,
      peaks: [],
    });
    return built;
  };

  const handleLoadSampleProject = () => {
    const built = buildSampleScenes();
    setProjectTitle(SAMPLE_PROJECT_TITLE);
    setScriptText(SAMPLE_SCRIPT_TEXT);
    setLastAnalyzedScript(SAMPLE_SCRIPT_TEXT);
    setAnalysisSummary(
      "Loaded Sample Production: 4 archival oceanographic scenes featuring Dr. Marie Tharp across Halifax and the North Atlantic."
    );
    setExtractedPeople(["Dr. Marie Tharp", "Deck Engineers", "Cartographers"]);
    setExtractedPlaces(["Halifax", "North Atlantic", "New York", "Abyssal Trench"]);
    setScenes(built);
    setSelectedSceneId(built[0]?.id || null);
    setVoiceover({
      mode: "none",
      fileName: null,
      audioUrl: null,
      totalDuration: 0,
      peaks: [],
    });
    setAnalysisError(null);
    setDashOpen(false);
    setSettingsOpen(false);
    setActiveStage("vignette");
  };

  const handleAnalyzeScript = async () => {
    if (!scriptText.trim()) return;
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      if (isOfflineStandalone()) {
        const local = analyzeScriptLocally(
          scriptText,
          projectTitle,
          settings.wordsPerSecond
        );
        applyAnalyzedPayload(local);
      } else {
        const res = await fetch("/api/analyze-script", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scriptText,
            projectTitle,
            wordsPerSecond: settings.wordsPerSecond,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Script analysis failed on server.");
        }
        applyAnalyzedPayload(data);
      }
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : "Could not analyze script."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAutoMatchAllMedia = async () => {
    if (scenes.length === 0) return;
    setIsAutoMatching(true);
    try {
      const res = await fetch("/api/media/auto-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenes }),
      });
      if (!res.ok) throw new Error("Archive match failed");
      const data = await res.json();
      if (Array.isArray(data.scenes)) {
        setScenes(data.scenes);
      }
    } catch {
      // leave existing media intact
    } finally {
      setIsAutoMatching(false);
    }
  };

  // Poll active Crew run
  const crewPollRef = useRef<number | null>(null);
  const startPollingCrew = (runId: string) => {
    if (crewPollRef.current) window.clearInterval(crewPollRef.current);
    crewPollRef.current = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/crew/${encodeURIComponent(runId)}`);
        if (!res.ok) return;
        const data = (await res.json()) as CrewRun;
        setCrewRun(data);
        if (data.scenes && data.scenes.length > 0) {
          setScenes(data.scenes);
          if (!selectedSceneId) setSelectedSceneId(data.scenes[0].id);
        }
        if (data.projectTitle) setProjectTitle(data.projectTitle);
        if (data.summary) setAnalysisSummary(data.summary);

        if (
          data.status === "needs_input" ||
          data.status === "ready_for_approval" ||
          data.status === "approved" ||
          data.status === "error"
        ) {
          if (crewPollRef.current) {
            window.clearInterval(crewPollRef.current);
            crewPollRef.current = null;
          }
          if (data.status === "ready_for_approval") {
            void refreshServerLibrary();
          }
        }
      } catch {
        // transient poll error ignore
      }
    }, 900);
  };

  useEffect(() => {
    return () => {
      if (crewPollRef.current) window.clearInterval(crewPollRef.current);
    };
  }, []);

  const handleStartCrew = async () => {
    if (!scriptText.trim() && scenes.length === 0) return;
    setActiveStage("crew");
    setSettingsOpen(false);
    setDashOpen(false);
    setAnalysisError(null);

    const scriptChanged =
      scriptText.trim() && scriptText.trim() !== lastAnalyzedScript.trim();

    if (isOfflineStandalone()) {
      const localScenes =
        scenes.length > 0 && !scriptChanged
          ? scenes
          : applyAnalyzedPayload(
              analyzeScriptLocally(
                scriptText,
                projectTitle,
                settings.wordsPerSecond
              )
            );
      await buildOfflineCrewPackage({
        runId: `offline-${Date.now()}`,
        projectTitle: projectTitle || "Untitled Production",
        scenes: localScenes,
        studioLibrary: STUDIO_MEDIA_LIBRARY,
        voiceover,
        settings: exportSettings,
        onUpdate: (run) => setCrewRun(run),
      });
      return;
    }

    try {
      const res = await fetch("/api/crew/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scriptText,
          projectTitle,
          wordsPerSecond: settings.wordsPerSecond,
          existingScenes: scriptChanged ? [] : scenes,
          voiceoverMode: voiceover.mode,
          masterAudioUrl: voiceover.audioUrl,
          masterAudioName: voiceover.fileName,
          masterAudioDuration: voiceover.totalDuration,
          masterAudioPeaks: voiceover.peaks,
          settings: exportSettings,
          captionSize: settings.captionSize,
        }),
      });
      const initialRun = (await res.json()) as CrewRun;
      setCrewRun(initialRun);
      if (scriptChanged) setLastAnalyzedScript(scriptText);
      startPollingCrew(initialRun.runId);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : "Could not launch crew."
      );
    }
  };

  const handleResolveCrewDecision = async (
    action: "use_script_timing" | "approve_fallback" | "apply_voice_pieces"
  ) => {
    if (!crewRun) return;
    if (isOfflineStandalone()) return;
    const res = await fetch(
      `/api/crew/${encodeURIComponent(crewRun.runId)}/resolve`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          scenes,
          voiceover,
          settings: exportSettings,
          captionSize: settings.captionSize,
        }),
      }
    );
    const updated = (await res.json()) as CrewRun;
    setCrewRun(updated);
    startPollingCrew(updated.runId);
  };

  const handleApproveCrewPackage = async () => {
    if (!crewRun) return;
    if (isOfflineStandalone()) {
      setCrewRun({ ...crewRun, status: "approved" });
      return;
    }
    const res = await fetch(
      `/api/crew/${encodeURIComponent(crewRun.runId)}/approve`,
      { method: "POST" }
    );
    if (res.ok) {
      const data = (await res.json()) as CrewRun;
      setCrewRun(data);
    }
  };

  const uploadMediaOrAudioFile = async (
    file: File
  ): Promise<{ url: string; libraryItem?: LibraryItem }> => {
    if (isOfflineStandalone()) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(new Error("Read failed"));
        r.readAsDataURL(file);
      });
      return { url: dataUrl };
    }
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/media/upload", {
      method: "POST",
      body: form,
    });
    if (!res.ok) throw new Error("Upload failed on server.");
    const data = await res.json();
    if (data.libraryItem) {
      setServerLibrary((prev) => mergeLibraryItems([data.libraryItem], prev));
    }
    return { url: data.url, libraryItem: data.libraryItem };
  };

  const handleFinderUpload = async (file: File): Promise<MediaItem | null> => {
    try {
      const { url } = await uploadMediaOrAudioFile(file);
      const isVid = file.type.startsWith("video/");
      return {
        id: `up-${Date.now()}`,
        url,
        title: file.name.replace(/\.[^.]+$/, ""),
        kind: isVid ? "video" : "image",
        source: "upload",
        attribution: "Uploaded Production Asset",
        license: "User Uploaded",
      };
    } catch {
      return null;
    }
  };

  const handleUploadMasterAudio = async (file: File) => {
    try {
      const [{ duration, peaks }, uploaded] = await Promise.all([
        measureAudioFile(file),
        uploadMediaOrAudioFile(file),
      ]);
      const allocated = allocateSceneDurations(scenes, duration);
      setScenes((prev) =>
        prev.map((sc, i) => ({ ...sc, duration: allocated[i] ?? sc.duration }))
      );
      setVoiceover({
        mode: "master",
        fileName: file.name,
        audioUrl: uploaded.url,
        totalDuration: duration,
        peaks,
      });
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : "Could not attach master audio."
      );
    }
  };

  const handleAttachPieceAudio = async (piece: AudioPiece, file: File) => {
    setVoiceError(null);
    try {
      const [{ duration }, uploaded] = await Promise.all([
        measureAudioFile(file),
        uploadMediaOrAudioFile(file),
      ]);
      const nextPieces = voicePieces.map((p) =>
        p.id === piece.id
          ? {
              ...p,
              status: "done" as const,
              audioUrl: uploaded.url,
              fileName: file.name,
              duration,
            }
          : p
      );
      setVoicePieces(nextPieces);
      const nextScenes = applyMeasuredVoiceToScenes(scenes, nextPieces);
      setScenes(nextScenes);
      setVoiceover((prev) => ({ ...prev, mode: "per-scene" }));
      if (settings.autoAdvanceVoiceCard) {
        setActivePieceId(getNextActivePieceId(nextPieces, piece.id));
      }
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : "Could not load voice audio file."
      );
    }
  };

  const synthesizeSinglePiece = async (
    piece: AudioPiece,
    currentPieces: AudioPiece[],
    currentScenes: Scene[]
  ): Promise<{ pieces: AudioPiece[]; scenes: Scene[] }> => {
    const res = await fetch("/api/voice/synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: piece.cleanText,
        voiceName: settings.ttsVoiceName,
        label: piece.sceneTitle,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Failed generating audio for ${piece.label}.`);
    }
    if (data.libraryItem) {
      setServerLibrary((prev) => mergeLibraryItems([data.libraryItem], prev));
    }
    const nextPieces = currentPieces.map((p) =>
      p.id === piece.id
        ? {
            ...p,
            status: "done" as const,
            audioUrl: data.url,
            fileName: data.fileName,
            duration: Number(data.duration),
          }
        : p
    );
    const nextScenes = applyMeasuredVoiceToScenes(currentScenes, nextPieces);
    setVoicePieces(nextPieces);
    setScenes(nextScenes);
    setVoiceover((prev) => ({
      ...prev,
      mode: "per-scene",
      peaks: Array.isArray(data.peaks) && prev.peaks.length === 0 ? data.peaks : prev.peaks,
    }));
    return { pieces: nextPieces, scenes: nextScenes };
  };

  const handleSynthesizePiece = async (piece: AudioPiece) => {
    setVoiceError(null);
    setSynthesizingPieceId(piece.id);
    try {
      const { pieces } = await synthesizeSinglePiece(piece, voicePieces, scenes);
      if (settings.autoAdvanceVoiceCard) {
        setActivePieceId(getNextActivePieceId(pieces, piece.id));
      }
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : "Voiceover synthesis failed."
      );
    } finally {
      setSynthesizingPieceId(null);
    }
  };

  const handleSynthesizeAllPieces = async () => {
    setVoiceError(null);
    setIsSynthesizingAll(true);
    let workingPieces = [...voicePieces];
    let workingScenes = [...scenes];
    try {
      for (const piece of workingPieces) {
        if (piece.status === "done" && piece.audioUrl) continue;
        setSynthesizingPieceId(piece.id);
        const result = await synthesizeSinglePiece(
          piece,
          workingPieces,
          workingScenes
        );
        workingPieces = result.pieces;
        workingScenes = result.scenes;
      }
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : "Batch voice synthesis interrupted."
      );
    } finally {
      setSynthesizingPieceId(null);
      setIsSynthesizingAll(false);
    }
  };

  const handleStartExport = async () => {
    if (scenes.length === 0) return;

    if (isOfflineStandalone()) {
      setExportJob({
        jobId: "local",
        status: "rendering",
        progress: 10,
        message: "Rendering browser composite...",
      });
      try {
        const res = await renderVideoInBrowser({
          scenes,
          voiceover,
          settings: exportSettings,
          captionSize: settings.captionSize,
          onProgress: (pct, message) =>
            setExportJob({
              jobId: "local",
              status: "rendering",
              progress: pct,
              message,
            }),
        });
        setExportJob({
          jobId: "local",
          status: "complete",
          progress: 100,
          message: "Export complete.",
          downloadUrl: res.downloadUrl,
          thumbnailDownloadUrl: res.thumbnailDataUrl,
          fileSizeBytes: res.fileSizeBytes,
        });
      } catch (err) {
        setExportJob({
          jobId: "local",
          status: "error",
          progress: 0,
          message: "Browser export failed.",
          error: err instanceof Error ? err.message : "Export failed",
        });
      }
      return;
    }

    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectTitle,
        scenes,
        voiceoverMode: voiceover.mode,
        masterAudioUrl: voiceover.audioUrl,
        settings: exportSettings,
        captionSize: settings.captionSize,
      }),
    });
    const initial = (await res.json()) as ExportJob;
    setExportJob(initial);

    const poll = window.setInterval(async () => {
      try {
        const r = await fetch(`/api/export/${encodeURIComponent(initial.jobId)}`);
        if (!r.ok) return;
        const job = (await r.json()) as ExportJob;
        setExportJob(job);
        if (job.status === "complete" || job.status === "error") {
          window.clearInterval(poll);
          if (job.status === "complete") void refreshServerLibrary();
        }
      } catch {
        // ignore transient poll blip
      }
    }, 900);
  };

  const handleSaveProjectSnapshot = () => {
    const { totalDuration } = buildTimelineSegments(scenes);
    const snap: SavedProjectSnapshot = {
      id: `snap-${Date.now()}`,
      title: projectTitle || "Untitled Documentary",
      sceneCount: scenes.length,
      durationSeconds: totalDuration,
      updatedAt: new Date().toISOString(),
      projectTitle,
      scriptText,
      analysisSummary,
      extractedPeople,
      extractedPlaces,
      scenes,
      voicePieces,
      voiceover,
      exportSettings,
    };
    const next = [snap, ...savedProjects.slice(0, 7)];
    setSavedProjects(next);
    try {
      localStorage.setItem(SAVED_PROJECTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSaveScriptToLibrary = async () => {
    if (!scriptText.trim()) return;
    if (!isOfflineStandalone()) {
      try {
        const res = await fetch("/api/library/save-document", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: projectTitle || "Saved Documentary Script",
            textContent: scriptText,
            summary: `${scriptText.trim().split(/\s+/).length} words`,
          }),
        });
        const data = await res.json();
        if (data.item) {
          setServerLibrary((prev) => mergeLibraryItems([data.item], prev));
          return;
        }
      } catch {
        // fallback below
      }
    }
    const localDoc: LibraryItem = {
      id: `loc-doc-${Date.now()}`,
      title: projectTitle || "Saved Documentary Script",
      fileName: `${(projectTitle || "script").toLowerCase().replace(/\s+/g, "-")}.txt`,
      kind: "document",
      source: "workspace",
      badgeText: "TXT",
      summary: `${scriptText.trim().split(/\s+/).length} words`,
      textContent: scriptText,
      createdAt: new Date().toISOString(),
      deletable: true,
      loadableScript: true,
    };
    const next = mergeLibraryItems([localDoc], localLibrary);
    setLocalLibrary(next);
    safeStorageSet(LIBRARY_STORAGE_KEY, JSON.stringify(next));
  };

  const handleUploadLibraryFiles = async (files: File[]) => {
    for (const file of files) {
      if (!isOfflineStandalone()) {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/library/upload", {
          method: "POST",
          body: form,
        });
        if (res.ok) {
          const data = await res.json();
          if (data.item) {
            setServerLibrary((prev) => mergeLibraryItems([data.item], prev));
          }
        }
      } else {
        const kind = classifyLibraryFile(file.name, file.type);
        const url = URL.createObjectURL(file);
        const localItem: LibraryItem = {
          id: `loc-${Date.now()}`,
          title: file.name.replace(/\.[^.]+$/, ""),
          fileName: file.name,
          kind,
          source: "upload",
          url,
          sizeBytes: file.size,
          createdAt: new Date().toISOString(),
          deletable: true,
          loadableScript: kind === "document",
        };
        const next = mergeLibraryItems([localItem], localLibrary);
        setLocalLibrary(next);
      }
    }
  };

  const handleDeleteLibraryItem = async (id: string) => {
    setServerLibrary((prev) => prev.filter((x) => x.id !== id));
    setLocalLibrary((prev) => {
      const next = prev.filter((x) => x.id !== id);
      safeStorageSet(LIBRARY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    if (!isOfflineStandalone()) {
      await fetch(`/api/library/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }).catch(() => {});
    }
  };

  const { totalDuration } = buildTimelineSegments(scenes);
  const totalRuntimeLabel =
    scenes.length > 0 ? formatTimecode(totalDuration) : "00:00";

  const voiceModeLabel =
    voiceover.mode === "master"
      ? "Master Track"
      : voiceover.mode === "per-scene"
      ? "Per-Scene"
      : "Script Timing";

  const finderScene = finderState
    ? scenes.find((s) => s.id === finderState.sceneId) || null
    : null;

  return (
    <div className={`tf-app ${dashOpen ? "dash-open" : ""}`}>
      <FormaDashboardPage
        activeStage={activeStage}
        sceneCount={scenes.length}
        voiceModeLabel={voiceModeLabel}
        totalRuntimeLabel={totalRuntimeLabel}
        projectTitle={projectTitle}
        settingsOpen={settingsOpen}
        onSelectStage={(stage) => {
          setActiveStage(stage);
          setSettingsOpen(false);
          setDashOpen(false);
        }}
        onOpenSettings={() => {
          setSettingsOpen(true);
          setDashOpen(false);
        }}
        onLoadSample={handleLoadSampleProject}
      />

      <section className="tf-panel" aria-label="Studio Workspace">
        <FormaPanelHeader
          projectTitle={projectTitle}
          activeStage={activeStage}
          settingsOpen={settingsOpen}
          dashOpen={dashOpen}
          sceneCount={scenes.length}
          totalRuntimeLabel={totalRuntimeLabel}
          onToggleDash={() => setDashOpen((d) => !d)}
          onToggleSettings={() => {
            setSettingsOpen((s) => !s);
            setDashOpen(false);
          }}
        />

        <div className="tf-stage">
          {settingsOpen ? (
            <SettingsStage
              settings={settings}
              onUpdateSettings={(partial) =>
                setSettings((prev) => ({ ...prev, ...partial }))
              }
              onResetDefaults={() => setSettings(DEFAULT_STUDIO_SETTINGS)}
              onClearLocalWorkspace={() => {
                safeStorageRemove(WORKSPACE_STORAGE_KEY);
                safeStorageRemove(SAVED_PROJECTS_STORAGE_KEY);
                setProjectTitle("");
                setScriptText("");
                setScenes([]);
                setVoicePieces([]);
                setCrewRun(null);
                setExportJob(null);
                setSettingsOpen(false);
                setActiveStage("script");
              }}
              onClose={() => setSettingsOpen(false)}
            />
          ) : activeStage === "script" ? (
            <ScriptStage
              projectTitle={projectTitle}
              scriptText={scriptText}
              analysisSummary={analysisSummary}
              extractedPeople={extractedPeople}
              extractedPlaces={extractedPlaces}
              scenes={scenes}
              wordsPerSecond={settings.wordsPerSecond}
              isAnalyzing={isAnalyzing}
              analysisError={analysisError}
              savedProjects={savedProjects}
              hasUnsavedDraft={
                scriptText.trim().length > 0 &&
                scriptText.trim() !== lastAnalyzedScript.trim()
              }
              onChangeTitle={setProjectTitle}
              onChangeScript={setScriptText}
              onLoadSample={handleLoadSampleProject}
              onAnalyzeScript={handleAnalyzeScript}
              onStartCrew={handleStartCrew}
              onClearScript={() => {
                setScriptText("");
                setAnalysisError(null);
              }}
              onSaveProjectSnapshot={handleSaveProjectSnapshot}
              onSaveScriptToLibrary={handleSaveScriptToLibrary}
              onLoadSavedProject={(snap) => {
                setProjectTitle(snap.projectTitle);
                setScriptText(snap.scriptText);
                setLastAnalyzedScript(snap.scriptText);
                setAnalysisSummary(snap.analysisSummary);
                setExtractedPeople(snap.extractedPeople);
                setExtractedPlaces(snap.extractedPlaces);
                setScenes(snap.scenes);
                setSelectedSceneId(snap.scenes[0]?.id || null);
                setVoicePieces(snap.voicePieces);
                setVoiceover(snap.voiceover);
                setExportSettings(snap.exportSettings);
              }}
              onGoToMedia={() => setActiveStage("media")}
            />
          ) : activeStage === "crew" ? (
            <CrewStage
              crewRun={crewRun}
              hasScript={Boolean(scriptText.trim() || scenes.length > 0)}
              onStartNewCrew={handleStartCrew}
              onResolveCrewDecision={(act) => void handleResolveCrewDecision(act)}
              onGoToVoiceStudio={() => setActiveStage("voice")}
              onGoToMediaStage={() => setActiveStage("media")}
              onApprovePackage={() => void handleApproveCrewPackage()}
            />
          ) : activeStage === "media" ? (
            <MediaStage
              scenes={scenes}
              isAutoMatching={isAutoMatching}
              onOpenFinder={(sceneId, query) =>
                setFinderState({ sceneId, query })
              }
              onAutoMatchAll={() => void handleAutoMatchAllMedia()}
              onContinueToVignette={() => setActiveStage("vignette")}
            />
          ) : activeStage === "vignette" ? (
            <VignetteStage
              scenes={scenes}
              selectedSceneId={selectedSceneId}
              voiceover={voiceover}
              captionSize={settings.captionSize}
              onSelectScene={setSelectedSceneId}
              onUpdateSceneGrade={(id, grade) =>
                setScenes((prev) =>
                  prev.map((sc) => (sc.id === id ? { ...sc, grade } : sc))
                )
              }
              onUpdateSceneMovement={(id, movement) =>
                setScenes((prev) =>
                  prev.map((sc) => (sc.id === id ? { ...sc, movement } : sc))
                )
              }
              onApplyGradeToAll={(grade) =>
                setScenes((prev) =>
                  prev.map((sc) => ({ ...sc, grade: { ...grade } }))
                )
              }
              onAdjustScenesDuration={(durations) =>
                setScenes((prev) =>
                  prev.map((sc, i) => ({
                    ...sc,
                    duration: durations[i] ?? sc.duration,
                  }))
                )
              }
              onUploadMasterAudio={(file) => void handleUploadMasterAudio(file)}
              onGoToVoiceStudio={() => setActiveStage("voice")}
              onGoToPreview={() => setActiveStage("preview")}
            />
          ) : activeStage === "voice" ? (
            <VoiceLoopStage
              pieces={voicePieces}
              scenes={scenes}
              voiceover={voiceover}
              activePieceId={activePieceId}
              ttsVoiceName={settings.ttsVoiceName}
              synthesizingPieceId={synthesizingPieceId}
              isSynthesizingAll={isSynthesizingAll}
              voiceError={voiceError}
              crewWaitingForVoice={
                crewRun?.status === "needs_input" &&
                crewRun.decision?.kind === "missing_voiceover"
              }
              onSelectVoiceName={(ttsVoiceName) =>
                setSettings((prev) => ({ ...prev, ttsVoiceName }))
              }
              onSynthesizePiece={(piece) => void handleSynthesizePiece(piece)}
              onSynthesizeAll={() => void handleSynthesizeAllPieces()}
              onAttachPieceAudio={(piece, f) =>
                void handleAttachPieceAudio(piece, f)
              }
              onUploadMasterTrack={(f) => void handleUploadMasterAudio(f)}
              onUpdateSceneNarration={(sceneId, narration) =>
                setScenes((prev) =>
                  prev.map((sc) =>
                    sc.id === sceneId ? { ...sc, narration } : sc
                  )
                )
              }
              onSelectPiece={setActivePieceId}
              onResumeCrewWithVoice={() => {
                setActiveStage("crew");
                void handleResolveCrewDecision("apply_voice_pieces");
              }}
              onGoToVignette={() => setActiveStage("vignette")}
            />
          ) : activeStage === "preview" ? (
            <PreviewExportStage
              projectTitle={projectTitle}
              scenes={scenes}
              voiceover={voiceover}
              exportSettings={exportSettings}
              exportJob={exportJob}
              captionSize={settings.captionSize}
              onChangeExportSettings={setExportSettings}
              onStartExport={() => void handleStartExport()}
            />
          ) : (
            <LibraryStage
              items={libraryItems}
              scenes={scenes}
              hasActiveScript={Boolean(scriptText.trim())}
              onUploadFiles={(files) => void handleUploadLibraryFiles(files)}
              onSaveCurrentScript={() => void handleSaveScriptToLibrary()}
              onLoadScriptFromLibrary={(item) => {
                if (item.textContent) {
                  setProjectTitle(item.title);
                  setScriptText(item.textContent);
                  setActiveStage("script");
                }
              }}
              onAttachLibraryImageToScene={(item, sceneId) => {
                const media = libraryItemToMediaAsset(item);
                if (!media) return;
                setScenes((prev) =>
                  prev.map((sc) =>
                    sc.id === sceneId ? { ...sc, media } : sc
                  )
                );
                setSelectedSceneId(sceneId);
                setActiveStage("media");
              }}
              onDeleteItem={(id) => void handleDeleteLibraryItem(id)}
            />
          )}
        </div>

        <FormaCenterGrip
          dashOpen={dashOpen}
          onToggle={() => setDashOpen((d) => !d)}
        />
      </section>

      <FormaBottomDock
        activeStage={activeStage}
        sceneCount={scenes.length}
        settingsOpen={settingsOpen}
        onSelectStage={(stage) => {
          setActiveStage(stage);
          setSettingsOpen(false);
          setDashOpen(false);
        }}
      />

      {finderScene && (
        <MediaFinderModal
          scene={finderScene}
          initialQuery={finderState?.query}
          studioLibrary={STUDIO_MEDIA_LIBRARY}
          libraryItems={libraryItems}
          onSelectMedia={(media) => {
            setScenes((prev) =>
              prev.map((sc) =>
                sc.id === finderScene.id ? { ...sc, media } : sc
              )
            );
          }}
          onUploadFile={handleFinderUpload}
          onClose={() => setFinderState(null)}
        />
      )}
    </div>
  );
}
