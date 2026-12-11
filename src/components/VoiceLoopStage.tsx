import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Loader2,
  Mic,
  Play,
  Sparkles,
  Upload,
  Volume2,
} from "lucide-react";
import type { StudioSettings } from "../types/settings.ts";
import type { AudioPiece, Scene, VoiceoverTrack } from "../types/studio.ts";
import { formatTimecode } from "../utils/reelMath.ts";
import { getVoiceLoopProgress } from "../utils/voiceLoop.ts";

const STUDIO_VOICES: Array<{
  id: StudioSettings["ttsVoiceName"];
  label: string;
  tone: string;
}> = [
  { id: "Charon", label: "Charon", tone: "Deep Documentary" },
  { id: "Kore", label: "Kore", tone: "Crisp Editorial" },
  { id: "Fenrir", label: "Fenrir", tone: "Gravel Baritone" },
  { id: "Puck", label: "Puck", tone: "Brisk Storyteller" },
  { id: "Zephyr", label: "Zephyr", tone: "Warm Warmth" },
];

export function VoiceLoopStage({
  pieces,
  scenes,
  voiceover,
  activePieceId,
  ttsVoiceName,
  synthesizingPieceId,
  isSynthesizingAll,
  voiceError,
  crewWaitingForVoice,
  onSelectVoiceName,
  onSynthesizePiece,
  onSynthesizeAll,
  onAttachPieceAudio,
  onUploadMasterTrack,
  onUpdateSceneNarration,
  onSelectPiece,
  onResumeCrewWithVoice,
  onGoToVignette,
}: {
  pieces: AudioPiece[];
  scenes: Scene[];
  voiceover: VoiceoverTrack;
  activePieceId: string | null;
  ttsVoiceName: StudioSettings["ttsVoiceName"];
  synthesizingPieceId: string | null;
  isSynthesizingAll: boolean;
  voiceError: string | null;
  crewWaitingForVoice: boolean;
  onSelectVoiceName: (voice: StudioSettings["ttsVoiceName"]) => void;
  onSynthesizePiece: (piece: AudioPiece) => void;
  onSynthesizeAll: () => void;
  onAttachPieceAudio: (piece: AudioPiece, file: File) => void;
  onUploadMasterTrack: (file: File) => void;
  onUpdateSceneNarration: (sceneId: string, newNarration: string) => void;
  onSelectPiece: (id: string) => void;
  onResumeCrewWithVoice: () => void;
  onGoToVignette: () => void;
}) {
  const masterInputRef = useRef<HTMLInputElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const progress = getVoiceLoopProgress(pieces);

  const handleCopy = async (piece: AudioPiece) => {
    try {
      await navigator.clipboard.writeText(piece.cleanText);
      setCopiedId(piece.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              Voiceover & Sync Studio
            </h1>
            <p className="text-sm text-[var(--secondary)]">
              Synthesize Studio AI narration per scene, or copy clean script lines for ElevenLabs and drop recordings back in ({progress.doneCount}/{progress.totalCount} clips ready).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select Studio AI Voice"
              value={ttsVoiceName}
              onChange={(e) =>
                onSelectVoiceName(e.target.value as StudioSettings["ttsVoiceName"])
              }
              className="px-3 py-2 rounded-[var(--r-btn)] bg-[var(--elevated)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text)]"
            >
              {STUDIO_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.tone}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={isSynthesizingAll || pieces.length === 0}
              data-testid="generate-all-voices-btn"
              onClick={onSynthesizeAll}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-50 shadow-sm transition"
            >
              {isSynthesizingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {isSynthesizingAll ? "Synthesizing Voices..." : "Generate All Voices (AI)"}
            </button>

            <input
              ref={masterInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadMasterTrack(f);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => masterInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Master Audio
            </button>
          </div>
        </div>

        {voiceError && (
          <div
            role="alert"
            className="p-3.5 rounded-[var(--r-md)] border border-[var(--danger)] bg-[var(--danger-tint)] text-sm text-[var(--text)] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
            <span>{voiceError}</span>
          </div>
        )}

        {crewWaitingForVoice && (progress.allDone || voiceover.mode === "master") && (
          <div className="p-4 rounded-[var(--r-card)] bg-[var(--ok-tint)] border border-[var(--ok)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text)]">
              <CheckCircle2 className="w-5 h-5 text-[var(--ok)]" />
              Voice tracks complete — Production Crew is ready to resume rendering!
            </div>
            <button
              type="button"
              onClick={onResumeCrewWithVoice}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] bg-[var(--ok)] text-white text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              Resume Crew Pipeline
            </button>
          </div>
        )}

        {voiceover.mode === "master" && voiceover.audioUrl && (
          <div className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--accent)] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
                <Volume2 className="w-4 h-4 text-[var(--accent)]" />
                Master Narration Track: {voiceover.fileName}
              </div>
              <span className="text-xs font-mono text-[var(--muted)]">
                {formatTimecode(voiceover.totalDuration)} · Auto-allocated across {scenes.length} scenes
              </span>
            </div>
            <audio controls src={voiceover.audioUrl} className="w-full h-9" />
          </div>
        )}

        <div className="space-y-3">
          {pieces.map((piece) => {
            const isActive = activePieceId === piece.id;
            const isSynth = synthesizingPieceId === piece.id;
            const scene = scenes.find((s) => s.id === piece.sceneId);
            return (
              <div
                key={piece.id}
                onClick={() => onSelectPiece(piece.id)}
                data-testid={`voice-piece-${piece.sceneIndex}`}
                className={`p-4 rounded-[var(--r-card)] border transition space-y-3 ${
                  isActive
                    ? "bg-[var(--elevated)] border-[var(--accent)] shadow-sm"
                    : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[var(--accent)]">
                      {piece.label}
                    </span>
                    <span className="font-display font-bold text-sm text-[var(--text)]">
                      {piece.sceneTitle}
                    </span>
                    {piece.strippedDirectionsCount > 0 && (
                      <span className="text-[11px] font-mono text-[var(--muted)]">
                        ({piece.strippedDirectionsCount} stage cues stripped)
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {piece.status === "done" && piece.duration !== null ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--ok-tint)] text-[var(--ok)] text-xs font-mono font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {piece.duration.toFixed(2)}s
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-[var(--muted)]">
                        Needs audio
                      </span>
                    )}
                  </div>
                </div>

                {scene && (
                  <textarea
                    value={scene.narration}
                    onChange={(e) => onUpdateSceneNarration(scene.id, e.target.value)}
                    rows={2}
                    aria-label={`Narration for ${piece.sceneTitle}`}
                    className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border)] text-sm text-[var(--text)] leading-relaxed focus:outline-none focus:border-[var(--accent)]"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSynth || isSynthesizingAll}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSynthesizePiece(piece);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-50 transition"
                    >
                      {isSynth ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Mic className="w-3.5 h-3.5" />
                      )}
                      {isSynth ? "Synthesizing..." : "Synthesize Voice (AI)"}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopy(piece);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
                    >
                      {copiedId === piece.id ? (
                        <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === piece.id ? "Copied Clean Text" : "Copy Clean Script"}
                    </button>

                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Drop Audio Clip
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onAttachPieceAudio(piece, f);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>

                  {piece.audioUrl && (
                    <audio
                      controls
                      preload="metadata"
                      src={piece.audioUrl}
                      onClick={(e) => e.stopPropagation()}
                      className="h-8 max-w-full sm:w-64"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onGoToVignette}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
          >
            Inspect Timing in Vignette →
          </button>
        </div>
      </div>
    </div>
  );
}
