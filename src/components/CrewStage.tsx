import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { CrewRun } from "../types/studio.ts";
import { formatLibraryBytes } from "../utils/libraryStore.ts";

export function CrewStage({
  crewRun,
  hasScript,
  onStartNewCrew,
  onResolveCrewDecision,
  onGoToVoiceStudio,
  onGoToMediaStage,
  onApprovePackage,
}: {
  crewRun: CrewRun | null;
  hasScript: boolean;
  onStartNewCrew: () => void;
  onResolveCrewDecision: (action: "use_script_timing" | "approve_fallback") => void;
  onGoToVoiceStudio: () => void;
  onGoToMediaStage: () => void;
  onApprovePackage: () => void;
}) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyText = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  if (!crewRun) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center p-6">
        <div className="max-w-lg text-center space-y-4 p-8 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)]">
          <div className="w-12 h-12 mx-auto rounded-[var(--r-icon)] bg-[var(--accent-subtle)] text-[var(--accent)] flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            7-Station Autonomous Crew
          </h2>
          <p className="text-sm text-[var(--secondary)] leading-relaxed">
            Your crew coordinates Scene Direction, Commercial-Safe Media Scouting, Voice Sync, Vignette Grading, FFmpeg Encoding, Craft Inspection, and YouTube Packaging in one run.
          </p>
          <button
            type="button"
            disabled={!hasScript}
            onClick={onStartNewCrew}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-50 transition"
          >
            <Play className="w-4 h-4" />
            Launch Production Crew
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-[var(--text)]">
                {crewRun.projectTitle}
              </h1>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-[var(--r-sm)] ${
                  crewRun.status === "approved" || crewRun.status === "ready_for_approval"
                    ? "bg-[var(--ok-tint)] text-[var(--ok)]"
                    : crewRun.status === "needs_input"
                    ? "bg-[var(--amber-tint)] text-[var(--amber)]"
                    : crewRun.status === "error"
                    ? "bg-[var(--danger-tint)] text-[var(--danger)]"
                    : "bg-[var(--info-tint)] text-[var(--info)]"
                }`}
              >
                {crewRun.status.replace(/_/g, " ")}
              </span>
            </div>
            <p className="text-xs text-[var(--secondary)] mt-0.5">{crewRun.summary}</p>
          </div>
          <button
            type="button"
            onClick={onStartNewCrew}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-Run Crew
          </button>
        </div>

        {crewRun.error && (
          <div className="p-4 rounded-[var(--r-md)] border border-[var(--danger)] bg-[var(--danger-tint)] text-sm text-[var(--text)]">
            {crewRun.error}
          </div>
        )}

        {crewRun.decision && crewRun.status === "needs_input" && (
          <div className="p-5 rounded-[var(--r-card)] border-2 border-[var(--amber)] bg-[var(--amber-tint)] space-y-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[var(--amber)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-[var(--text)]">
                  Crew Pause — Producer Decision Requested
                </h2>
                <p className="text-sm text-[var(--secondary)]">
                  {crewRun.decision.reason}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pl-8">
              {crewRun.decision.kind === "missing_voiceover" ? (
                <>
                  <button
                    type="button"
                    onClick={onGoToVoiceStudio}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)]"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Synthesize / Add Voiceover in Voice Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveCrewDecision("use_script_timing")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
                  >
                    Continue Silent Cut with Script Pacing
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onGoToMediaStage}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
                  >
                    Choose Scene Media Manually
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveCrewDecision("approve_fallback")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)]"
                  >
                    Approve Studio Archival Plates
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-2.5">
            {crewRun.stations.map((st) => (
              <div
                key={st.id}
                className="p-3.5 rounded-[var(--r-md)] bg-[var(--elevated)] border border-[var(--border)] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-mono text-[var(--muted)]">
                      0{st.order}
                    </span>
                    <span className="text-sm font-display font-semibold text-[var(--text)] truncate">
                      {st.name}
                    </span>
                  </div>
                  {st.status === "complete" && (
                    <CheckCircle2 className="w-4 h-4 text-[var(--ok)] shrink-0" />
                  )}
                  {st.status === "running" && (
                    <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />
                  )}
                  {st.status === "needs_input" && (
                    <AlertTriangle className="w-4 h-4 text-[var(--amber)] shrink-0" />
                  )}
                </div>
                <p className="text-xs text-[var(--secondary)]">{st.detail}</p>
                {st.status === "running" && (
                  <div className="h-1.5 rounded-full bg-[var(--inset)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${Math.max(8, st.progress)}%` }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="lg:col-span-7 space-y-4">
            {crewRun.checks.length > 0 && (
              <div className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--ok)]" />
                  Craft & Editorial Checks
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {crewRun.checks.map((ck) => (
                    <div
                      key={ck.id}
                      className="p-2.5 rounded-[var(--r-md)] bg-[var(--surface)] border border-[var(--border)] flex items-start gap-2"
                    >
                      {ck.passed ? (
                        <Check className="w-4 h-4 text-[var(--ok)] shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-[var(--amber)] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="text-xs font-semibold text-[var(--text)]">
                          {ck.label}
                        </div>
                        <div className="text-[11px] text-[var(--secondary)]">
                          {ck.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {crewRun.packageData && (
              <div className="p-4 sm:p-5 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-[var(--text)]">
                      Master Render & YouTube Package
                    </h2>
                    <p className="text-xs text-[var(--muted)] font-mono">
                      MP4 Master · {formatLibraryBytes(crewRun.packageData.fileSizeBytes)}
                    </p>
                  </div>
                  {crewRun.status === "ready_for_approval" && (
                    <button
                      type="button"
                      onClick={onApprovePackage}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] bg-[var(--ok)] text-white text-xs font-semibold hover:opacity-90 transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Approve & Unlock Package
                    </button>
                  )}
                </div>

                <div className="rounded-[var(--r-stage)] overflow-hidden bg-black border border-[var(--border)]">
                  <video
                    controls
                    preload="metadata"
                    poster={crewRun.packageData.thumbnailDownloadUrl}
                    src={`${crewRun.packageData.videoDownloadUrl}?inline=1`}
                    className="w-full aspect-video object-contain"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <a
                    href={crewRun.packageData.videoDownloadUrl}
                    download
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    MP4 Video
                  </a>
                  <a
                    href={crewRun.packageData.thumbnailDownloadUrl}
                    download
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Thumbnail
                  </a>
                  <a
                    href={crewRun.packageData.captionsDownloadUrl}
                    download
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    SRT Captions
                  </a>
                  <a
                    href={crewRun.packageData.metadataDownloadUrl}
                    download
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Metadata
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-[var(--r-md)] bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text)]">
                        YouTube Chapters
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText("chapters", crewRun.packageData!.chaptersText)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)]"
                      >
                        <ClipboardCopy className="w-3 h-3" />
                        {copiedField === "chapters" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <pre className="text-[11px] font-mono text-[var(--secondary)] whitespace-pre-wrap max-h-28 overflow-y-auto">
                      {crewRun.packageData.chaptersText}
                    </pre>
                  </div>
                  <div className="p-3 rounded-[var(--r-md)] bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text)]">
                        Archive & Source Credits
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText("credits", crewRun.packageData!.creditsText)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)]"
                      >
                        <ClipboardCopy className="w-3 h-3" />
                        {copiedField === "credits" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <pre className="text-[11px] font-mono text-[var(--secondary)] whitespace-pre-wrap max-h-28 overflow-y-auto">
                      {crewRun.packageData.creditsText}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
