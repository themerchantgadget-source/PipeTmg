import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  CopyCheck,
  Pause,
  Play,
  RotateCcw,
  Sliders,
} from "lucide-react";
import type { CaptionSize } from "../types/settings.ts";
import type {
  CameraMovement,
  MovementEasing,
  MovementType,
  Scene,
  VignetteGrade,
  VoiceoverTrack,
} from "../types/studio.ts";
import {
  buildTimelineSegments,
  findSceneAtTime,
  formatTimecode,
  getDefaultGrade,
  getDefaultMovement,
  GRADE_PRESETS,
  MOVEMENT_PRESETS,
} from "../utils/reelMath.ts";
import { SceneCompositorFrame } from "./SceneCompositorFrame.tsx";
import { VoiceoverDock } from "./VoiceoverDock.tsx";

export function VignetteStage({
  scenes,
  selectedSceneId,
  voiceover,
  captionSize,
  onSelectScene,
  onUpdateSceneGrade,
  onUpdateSceneMovement,
  onApplyGradeToAll,
  onAdjustScenesDuration,
  onUploadMasterAudio,
  onGoToVoiceStudio,
  onGoToPreview,
}: {
  scenes: Scene[];
  selectedSceneId: string | null;
  voiceover: VoiceoverTrack;
  captionSize: CaptionSize;
  onSelectScene: (id: string) => void;
  onUpdateSceneGrade: (id: string, grade: VignetteGrade) => void;
  onUpdateSceneMovement: (id: string, movement: CameraMovement) => void;
  onApplyGradeToAll: (grade: VignetteGrade) => void;
  onAdjustScenesDuration: (updatedDurations: number[]) => void;
  onUploadMasterAudio: (file: File) => void;
  onGoToVoiceStudio: () => void;
  onGoToPreview: () => void;
}) {
  const activeScene =
    scenes.find((s) => s.id === selectedSceneId) || scenes[0];
  const { segments, totalDuration } = buildTimelineSegments(scenes);
  const activeSegment =
    segments.find((s) => s.sceneId === activeScene?.id) || segments[0];

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(activeSegment?.startTime || 0);
  const [appliedAllNotice, setAppliedAllNotice] = useState(false);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  useEffect(() => {
    if (!isPlaying && activeSegment) {
      setCurrentTime(activeSegment.startTime + activeSegment.duration * 0.35);
    }
  }, [activeSegment?.sceneId, isPlaying]);

  useEffect(() => {
    if (!isPlaying) return;
    lastTickRef.current = performance.now();
    const loop = (now: number) => {
      const dt = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, totalDuration]);

  if (!activeScene) return null;

  const hit = findSceneAtTime(segments, currentTime);
  const playingScene = hit ? scenes[hit.segment.index] : activeScene;
  const displayScene = isPlaying ? playingScene : activeScene;
  const elapsedInDisplay = isPlaying
    ? hit?.elapsedInScene || 0
    : Math.max(
        0,
        Math.min(
          activeScene.duration,
          currentTime - (activeSegment?.startTime || 0)
        )
      );

  const g = activeScene.grade;
  const m = activeScene.movement;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
      {/* Left Scene Rail */}
      <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--border)] bg-[var(--surface)] overflow-x-auto lg:overflow-y-auto p-3 flex lg:flex-col gap-2">
        <div className="hidden lg:flex items-center justify-between px-1 pb-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            Cut Sheet ({scenes.length})
          </span>
        </div>
        {scenes.map((sc, idx) => {
          const isSelected = sc.id === activeScene.id;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onSelectScene(sc.id);
              }}
              className={`shrink-0 w-44 lg:w-full text-left p-2 rounded-[var(--r-md)] border transition flex items-center gap-2.5 ${
                isSelected
                  ? "bg-[var(--elevated)] border-[var(--accent)] shadow-xs"
                  : "bg-[var(--canvas)] border-[var(--border)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="w-14 aspect-video rounded-[var(--r-sm)] overflow-hidden bg-black shrink-0">
                {sc.media && (
                  <img
                    src={sc.media.url}
                    alt={sc.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-mono text-[var(--accent)] font-bold">
                  {String(idx + 1).padStart(2, "0")} · {sc.duration.toFixed(1)}s
                </div>
                <div className="text-xs font-semibold text-[var(--text)] truncate">
                  {sc.title}
                </div>
                <div className="text-[10px] text-[var(--muted)] truncate">
                  {sc.grade.preset} · {sc.movement.type}
                </div>
              </div>
            </button>
          );
        })}
      </aside>

      {/* Center Live Compositor & Timeline */}
      <main className="shrink-0 lg:shrink lg:flex-1 min-w-0 lg:min-h-0 flex flex-col justify-between p-4 sm:p-5 lg:overflow-y-auto gap-4 bg-[var(--canvas)]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-[var(--text)]">
                Vignette Color & Motion Suite
              </h1>
              <p className="text-xs text-[var(--secondary)]">
                Scene {displayScene.index + 1}: {displayScene.title}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[var(--r-btn)] bg-[var(--elevated)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 text-[var(--accent)]" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-[var(--accent)]" />
                )}
                {isPlaying ? "Pause Preview" : "Play Live Motion"}
              </button>
              <button
                type="button"
                onClick={onGoToPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)]"
              >
                Preview & Export
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-[var(--r-stage)] overflow-hidden border border-[var(--border-strong)] shadow-md">
            <SceneCompositorFrame
              scene={displayScene}
              elapsedInScene={elapsedInDisplay}
              showSubtitles
              captionSize={captionSize}
            />
          </div>

          <div className="flex items-center gap-3 px-1">
            <span className="text-xs font-mono text-[var(--muted)] w-12">
              {formatTimecode(currentTime)}
            </span>
            <input
              type="range"
              aria-label="Scrub Vignette timeline"
              min={0}
              max={Math.max(0.5, totalDuration)}
              step={0.05}
              value={currentTime}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentTime(Number(e.target.value));
              }}
              className="flex-1 accent-[var(--accent)]"
            />
            <span className="text-xs font-mono text-[var(--muted)] w-12 text-right">
              {formatTimecode(totalDuration)}
            </span>
          </div>
        </div>

        <VoiceoverDock
          scenes={scenes}
          voiceover={voiceover}
          currentTime={currentTime}
          onSeek={(t) => {
            setIsPlaying(false);
            setCurrentTime(t);
          }}
          onAdjustScenesDuration={onAdjustScenesDuration}
          onUploadMasterAudio={onUploadMasterAudio}
          onOpenVoiceStudio={onGoToVoiceStudio}
        />
      </main>

      {/* Right Grade & Camera Controls */}
      <aside className="lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--surface)] lg:overflow-y-auto p-4 space-y-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" />
              Film Grade Look
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onApplyGradeToAll(g);
                  setAppliedAllNotice(true);
                  window.setTimeout(() => setAppliedAllNotice(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--r-sm)] bg-[var(--elevated)] border border-[var(--border-strong)] text-[11px] font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
              >
                {appliedAllNotice ? (
                  <Check className="w-3 h-3 text-[var(--ok)]" />
                ) : (
                  <CopyCheck className="w-3 h-3" />
                )}
                {appliedAllNotice ? "Applied" : "Apply All"}
              </button>
              <button
                type="button"
                aria-label="Reset scene color grade"
                onClick={() => onUpdateSceneGrade(activeScene.id, getDefaultGrade())}
                className="p-1 rounded-[var(--r-sm)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {GRADE_PRESETS.map((preset) => {
              const active = g.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateSceneGrade(activeScene.id, { ...preset.grade })
                  }
                  className={`px-2.5 py-1.5 rounded-[var(--r-md)] border text-left text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent"
                      : "bg-[var(--elevated)] border-[var(--border)] text-[var(--text)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5 pt-1">
            {[
              { key: "exposure" as const, label: "Exposure", min: -50, max: 50, val: g.exposure },
              { key: "contrast" as const, label: "Contrast", min: 50, max: 150, val: g.contrast },
              { key: "saturation" as const, label: "Saturation", min: 0, max: 200, val: g.saturation },
              { key: "warmth" as const, label: "Warmth", min: -50, max: 50, val: g.warmth },
              { key: "vignette" as const, label: "Vignette", min: 0, max: 100, val: g.vignette },
            ].map((slider) => (
              <label key={slider.key} className="block space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--secondary)] font-medium">{slider.label}</span>
                  <span className="font-mono text-[var(--muted)]">{slider.val}</span>
                </div>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  value={slider.val}
                  onChange={(e) =>
                    onUpdateSceneGrade(activeScene.id, {
                      ...g,
                      [slider.key]: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[var(--accent)]"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--border)] pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Camera Movement
            </span>
            <button
              type="button"
              aria-label="Reset camera movement"
              onClick={() => onUpdateSceneMovement(activeScene.id, getDefaultMovement())}
              className="p-1 rounded-[var(--r-sm)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {MOVEMENT_PRESETS.map((mv) => {
              const active = m.type === mv.id;
              return (
                <button
                  key={mv.id}
                  type="button"
                  onClick={() =>
                    onUpdateSceneMovement(activeScene.id, {
                      ...m,
                      type: mv.id as MovementType,
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-[var(--r-md)] border text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent"
                      : "bg-[var(--elevated)] border-[var(--border)] text-[var(--text)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {mv.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <label className="block space-y-1">
              <span className="text-xs text-[var(--secondary)] font-medium">
                Motion Curve
              </span>
              <select
                value={m.easing}
                onChange={(e) =>
                  onUpdateSceneMovement(activeScene.id, {
                    ...m,
                    easing: e.target.value as MovementEasing,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-[var(--r-md)] bg-[var(--elevated)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
              >
                <option value="ease-in-out">Smooth Ease In-Out</option>
                <option value="ease-out">Gentle Deceleration</option>
                <option value="linear">Steady Broadcast Linear</option>
              </select>
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--secondary)] font-medium">
                  Motion Intensity
                </span>
                <span className="font-mono text-[var(--muted)]">
                  {m.intensity.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={m.intensity}
                onChange={(e) =>
                  onUpdateSceneMovement(activeScene.id, {
                    ...m,
                    intensity: Number(e.target.value),
                  })
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>
          </div>
        </div>
      </aside>
    </div>
  );
}
