import React, { useRef, useState } from "react";
import { Mic, Upload, Volume2 } from "lucide-react";
import type { Scene, VoiceoverTrack } from "../types/studio.ts";
import { buildFallbackPeaks } from "../utils/audioUtils.ts";
import { buildTimelineSegments, formatTimecode } from "../utils/reelMath.ts";

export function VoiceoverDock({
  scenes,
  voiceover,
  currentTime,
  onSeek,
  onAdjustScenesDuration,
  onUploadMasterAudio,
  onOpenVoiceStudio,
}: {
  scenes: Scene[];
  voiceover: VoiceoverTrack;
  currentTime: number;
  onSeek: (time: number) => void;
  onAdjustScenesDuration: (updatedDurations: number[]) => void;
  onUploadMasterAudio: (file: File) => void;
  onOpenVoiceStudio: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [draggingHandle, setDraggingHandle] = useState<number | null>(null);

  const { segments, totalDuration } = buildTimelineSegments(scenes);
  const peaks =
    voiceover.peaks.length > 0 ? voiceover.peaks : buildFallbackPeaks(72);

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingHandle !== null || !trackRef.current || totalDuration <= 0) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(Number((ratio * totalDuration).toFixed(2)));
  };

  const handleBoundaryMouseDown = (boundaryIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!trackRef.current || totalDuration <= 0) return;
    setDraggingHandle(boundaryIdx);
    const rect = trackRef.current.getBoundingClientRect();
    const initialDurs = scenes.map((s) => s.duration);
    const segLeft = segments[boundaryIdx];
    const segRight = segments[boundaryIdx + 1];
    const combined = segLeft.duration + segRight.duration;

    const onMove = (ev: MouseEvent) => {
      const ratio = Math.max(
        0,
        Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width))
      );
      const targetTime = ratio * totalDuration;
      const newLeft = Math.max(
        1.5,
        Math.min(combined - 1.5, targetTime - segLeft.startTime)
      );
      const newRight = Math.max(1.5, combined - newLeft);
      const next = [...initialDurs];
      next[boundaryIdx] = Number(newLeft.toFixed(2));
      next[boundaryIdx + 1] = Number(newRight.toFixed(2));
      onAdjustScenesDuration(next);
    };

    const onUp = () => {
      setDraggingHandle(null);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const playheadPct =
    totalDuration > 0
      ? Math.max(0, Math.min(100, (currentTime / totalDuration) * 100))
      : 0;

  return (
    <div className="p-3 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span className="font-display font-bold text-[var(--text)]">
            Timeline & Voiceover Dock
          </span>
          <span className="font-mono text-[11px] text-[var(--muted)]">
            {voiceover.mode === "master"
              ? `Master Track (${voiceover.fileName || "audio"})`
              : voiceover.mode === "per-scene"
              ? "Per-Scene Voice Clips"
              : "Estimated Script Cadence"}{" "}
            · {formatTimecode(totalDuration)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadMasterAudio(f);
              e.currentTarget.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--r-sm)] border border-[var(--border-strong)] bg-[var(--surface)] text-[11px] font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
          >
            <Upload className="w-3 h-3" />
            Master Track
          </button>
          <button
            type="button"
            onClick={onOpenVoiceStudio}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--r-sm)] bg-[var(--accent-subtle)] text-[var(--accent)] text-[11px] font-semibold hover:opacity-90"
          >
            <Mic className="w-3 h-3" />
            Voice Studio
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        onClick={handleTrackClick}
        className="relative h-14 rounded-[var(--r-md)] bg-[var(--inset)] border border-[var(--border)] overflow-hidden cursor-pointer select-none"
      >
        <div className="absolute inset-0 flex items-center px-1 gap-[2px] opacity-35 pointer-events-none">
          {peaks.map((pk, idx) => (
            <div
              key={idx}
              className="flex-1 rounded-full bg-[var(--accent)]"
              style={{ height: `${Math.max(12, pk * 82)}%` }}
            />
          ))}
        </div>

        <div className="relative z-10 flex h-full w-full">
          {segments.map((seg, i) => {
            const pct = totalDuration > 0 ? (seg.duration / totalDuration) * 100 : 0;
            return (
              <div
                key={seg.sceneId}
                style={{ width: `${pct}%` }}
                className="relative h-full border-r border-[var(--border-strong)] last:border-r-0 px-1.5 py-1 flex flex-col justify-between overflow-hidden"
              >
                <span className="text-[10px] font-mono font-bold text-[var(--text)] truncate">
                  {String(i + 1).padStart(2, "0")} · {scenes[i]?.duration.toFixed(1)}s
                </span>
                {i < segments.length - 1 && (
                  <button
                    type="button"
                    aria-label={`Drag cut boundary after scene ${i + 1}`}
                    onMouseDown={(e) => handleBoundaryMouseDown(i, e)}
                    className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-[var(--accent)]/60 z-20"
                  />
                )}
              </div>
            );
          })}
        </div>

        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[var(--accent)] z-30 pointer-events-none"
          style={{ left: `${playheadPct}%` }}
        />
      </div>
    </div>
  );
}
