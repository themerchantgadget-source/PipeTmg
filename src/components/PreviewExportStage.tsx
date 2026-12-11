import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Captions,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Maximize2,
  Pause,
  Play,
  SkipBack,
} from "lucide-react";
import type { CaptionSize } from "../types/settings.ts";
import type {
  ExportJob,
  ExportSettings,
  Scene,
  VoiceoverTrack,
} from "../types/studio.ts";
import { formatLibraryBytes } from "../utils/libraryStore.ts";
import {
  buildTimelineSegments,
  findSceneAtTime,
  formatTimecode,
} from "../utils/reelMath.ts";
import { SceneCompositorFrame } from "./SceneCompositorFrame.tsx";

export function PreviewExportStage({
  projectTitle,
  scenes,
  voiceover,
  exportSettings,
  exportJob,
  captionSize,
  onChangeExportSettings,
  onStartExport,
}: {
  projectTitle: string;
  scenes: Scene[];
  voiceover: VoiceoverTrack;
  exportSettings: ExportSettings;
  exportJob: ExportJob | null;
  captionSize: CaptionSize;
  onChangeExportSettings: (settings: ExportSettings) => void;
  onStartExport: () => void;
}) {
  const { segments, totalDuration } = buildTimelineSegments(scenes);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [showCaptions, setShowCaptions] = useState(exportSettings.burnSubtitles);
  const playerBoxRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const lastLoadedAudioUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const hit = findSceneAtTime(segments, currentTime);
  const activeScene = hit ? scenes[hit.segment.index] : scenes[0];

  // Sync audio element to timeline playback (master track or active per-scene clip)
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;

    const targetUrl =
      voiceover.mode === "master" && voiceover.audioUrl
        ? voiceover.audioUrl
        : activeScene?.clipAudioUrl || null;

    if (!targetUrl) {
      audioEl.pause();
      return;
    }

    if (lastLoadedAudioUrlRef.current !== targetUrl) {
      lastLoadedAudioUrlRef.current = targetUrl;
      audioEl.src = targetUrl;
      const offset =
        voiceover.mode === "master"
          ? currentTime
          : hit?.elapsedInScene || 0;
      audioEl.currentTime = Math.max(0, offset);
    }

    if (isPlaying) {
      void audioEl.play().catch(() => {});
    } else {
      audioEl.pause();
    }
  }, [
    isPlaying,
    voiceover.mode,
    voiceover.audioUrl,
    activeScene?.clipAudioUrl,
  ]);

  useEffect(() => {
    if (!isPlaying) return;
    lastTickRef.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, totalDuration]);

  const jumpTo = (time: number) => {
    setCurrentTime(time);
    const audioEl = audioRef.current;
    if (audioEl && voiceover.mode === "master" && voiceover.audioUrl) {
      audioEl.currentTime = Math.max(0, time);
    }
  };

  const toggleFullscreen = () => {
    const el = playerBoxRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen?.();
    }
  };

  if (!activeScene) return null;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Theater Preview Player */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold text-[var(--text)]">
                Master Preview & Export
              </h1>
              <p className="text-xs text-[var(--secondary)]">
                {projectTitle || "Untitled Documentary"} · {scenes.length} scenes · {formatTimecode(totalDuration)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCaptions((c) => !c)}
              className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border text-xs font-semibold transition ${
                showCaptions
                  ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-[var(--accent)]"
                  : "bg-[var(--elevated)] border-[var(--border)] text-[var(--secondary)]"
              }`}
            >
              <Captions className="w-3.5 h-3.5" />
              Captions {showCaptions ? "On" : "Off"}
            </button>
          </div>

          <div
            ref={playerBoxRef}
            className="rounded-[var(--r-stage)] overflow-hidden bg-black border border-[var(--border-strong)] shadow-xl relative"
          >
            <audio ref={audioRef} className="hidden" />
            <SceneCompositorFrame
              scene={activeScene}
              elapsedInScene={hit?.elapsedInScene || 0}
              showSubtitles={showCaptions}
              captionSize={captionSize}
            />
            <div className="px-2.5 sm:px-4 py-2.5 bg-[#120e0b] text-white flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-label="Restart playback from beginning"
                onClick={() => {
                  setIsPlaying(false);
                  jumpTo(0);
                }}
                className="shrink-0 p-1.5 rounded hover:bg-white/10"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={isPlaying ? "Pause documentary preview" : "Play documentary preview"}
                onClick={() => setIsPlaying((p) => !p)}
                className="shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? "Pause" : "Play"}
              </button>
              <span className="shrink-0 text-xs font-mono text-white/80">
                {formatTimecode(currentTime)}
              </span>
              <input
                type="range"
                aria-label="Preview timeline scrub"
                min={0}
                max={Math.max(0.5, totalDuration)}
                step={0.05}
                value={currentTime}
                onChange={(e) => {
                  setIsPlaying(false);
                  jumpTo(Number(e.target.value));
                }}
                className="flex-1 min-w-0 accent-[var(--accent)]"
              />
              <span className="shrink-0 text-xs font-mono text-white/70">
                {formatTimecode(totalDuration)}
              </span>
              <button
                type="button"
                aria-label="Toggle fullscreen player"
                onClick={toggleFullscreen}
                className="shrink-0 p-1.5 rounded hover:bg-white/10"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {segments.map((seg, i) => {
              const sc = scenes[i];
              const isCurrent = sc?.id === activeScene.id;
              return (
                <button
                  key={seg.sceneId}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpTo(seg.startTime);
                  }}
                  className={`shrink-0 px-3 py-2 rounded-[var(--r-md)] border text-left transition min-w-[136px] ${
                    isCurrent
                      ? "bg-[var(--elevated)] border-[var(--accent)]"
                      : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="text-[11px] font-mono font-bold text-[var(--accent)]">
                    Scene {String(i + 1).padStart(2, "0")} · {sc.duration.toFixed(1)}s
                  </div>
                  <div className="text-xs font-semibold text-[var(--text)] truncate max-w-[140px]">
                    {sc.title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right FFmpeg Render & Export Panel */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              <Film className="w-4 h-4 text-[var(--accent)]" />
              YouTube Master Export
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  Resolution
                </span>
                <select
                  value={exportSettings.resolution}
                  onChange={(e) =>
                    onChangeExportSettings({
                      ...exportSettings,
                      resolution: e.target.value as ExportSettings["resolution"],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text)]"
                >
                  <option value="1280x720">1280×720 HD (Fast Broadcast)</option>
                  <option value="1920x1080">1920×1080 Full HD Master</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--secondary)]">
                    Frame Rate
                  </span>
                  <select
                    value={exportSettings.fps}
                    onChange={(e) =>
                      onChangeExportSettings({
                        ...exportSettings,
                        fps: Number(e.target.value) as 24 | 30,
                      })
                    }
                    className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text)]"
                  >
                    <option value={30}>30 fps</option>
                    <option value={24}>24 fps Cinema</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--secondary)]">
                    Transitions
                  </span>
                  <select
                    value={exportSettings.transition}
                    onChange={(e) =>
                      onChangeExportSettings({
                        ...exportSettings,
                        transition: e.target.value as "crossfade" | "cut",
                      })
                    }
                    className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text)]"
                  >
                    <option value="crossfade">Crossfade</option>
                    <option value="cut">Clean Hard Cut</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportSettings.burnSubtitles}
                  onChange={(e) =>
                    onChangeExportSettings({
                      ...exportSettings,
                      burnSubtitles: e.target.checked,
                    })
                  }
                  className="accent-[var(--accent)] w-4 h-4"
                />
                <span className="text-xs font-medium text-[var(--text)]">
                  Burn broadcast subtitles into MP4
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={
                exportJob?.status === "queued" || exportJob?.status === "rendering"
              }
              data-testid="export-mp4-btn"
              onClick={onStartExport}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-50 shadow-sm transition"
            >
              {exportJob?.status === "queued" || exportJob?.status === "rendering" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Film className="w-4 h-4" />
              )}
              {exportJob?.status === "queued" || exportJob?.status === "rendering"
                ? `Encoding MP4 (${exportJob.progress}%)`
                : "Render Master MP4"}
            </button>

            {exportJob && (
              <div className="p-3.5 rounded-[var(--r-md)] bg-[var(--surface)] border border-[var(--border)] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text)]">{exportJob.message}</span>
                  <span className="font-mono text-[var(--accent)]">
                    {exportJob.progress}%
                  </span>
                </div>

                {(exportJob.status === "queued" ||
                  exportJob.status === "rendering") && (
                  <div className="h-2 rounded-full bg-[var(--inset)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${Math.max(5, exportJob.progress)}%` }}
                    />
                  </div>
                )}

                {exportJob.status === "error" && (
                  <div className="flex items-start gap-2 text-xs text-[var(--danger)] max-h-36 overflow-y-auto">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="min-w-0 break-words overflow-hidden">{exportJob.error || "Render failed"}</span>
                  </div>
                )}

                {exportJob.status === "complete" && exportJob.downloadUrl && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ok)]">
                      <CheckCircle2 className="w-4 h-4" />
                      Ready for YouTube ·{" "}
                      {formatLibraryBytes(exportJob.fileSizeBytes)}
                    </div>
                    <video
                      controls
                      preload="metadata"
                      poster={exportJob.thumbnailDownloadUrl}
                      src={`${exportJob.downloadUrl}?inline=1`}
                      className="w-full aspect-video rounded-[var(--r-sm)] bg-black"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={exportJob.downloadUrl}
                        download
                        data-testid="download-mp4-link"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download MP4
                      </a>
                      {exportJob.thumbnailDownloadUrl && (
                        <a
                          href={exportJob.thumbnailDownloadUrl}
                          download
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Thumbnail
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
