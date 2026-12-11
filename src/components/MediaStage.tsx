import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Search,
  Sparkles,
  Video,
} from "lucide-react";
import type { Scene } from "../types/studio.ts";

export function MediaStage({
  scenes,
  isAutoMatching,
  onOpenFinder,
  onAutoMatchAll,
  onContinueToVignette,
}: {
  scenes: Scene[];
  isAutoMatching: boolean;
  onOpenFinder: (sceneId: string, initialQuery?: string) => void;
  onAutoMatchAll: () => void;
  onContinueToVignette: () => void;
}) {
  const matchedCount = scenes.filter((s) => Boolean(s.media)).length;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              Media & Visual Scouting
            </h1>
            <p className="text-sm text-[var(--secondary)]">
              Attach authentic public-domain archival plates, Wikimedia photographs, or uploaded footage ({matchedCount}/{scenes.length} matched).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isAutoMatching || scenes.length === 0}
              data-testid="auto-match-media-btn"
              onClick={onAutoMatchAll}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] disabled:opacity-50 transition"
            >
              {isAutoMatching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              {isAutoMatching ? "Scouting Archives..." : "Auto-Match Archive Media"}
            </button>
            <button
              type="button"
              onClick={onContinueToVignette}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)] transition"
            >
              Continue to Vignette
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {scenes.map((sc, idx) => (
            <article
              key={sc.id}
              data-testid={`media-scene-card-${idx}`}
              className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] flex flex-col sm:flex-row gap-4"
            >
              <div className="w-full sm:w-48 shrink-0">
                <div className="aspect-video rounded-[var(--r-md)] bg-[var(--inset)] border border-[var(--border)] overflow-hidden relative flex items-center justify-center">
                  {sc.media ? (
                    sc.media.kind === "video" ? (
                      <video
                        src={sc.media.url}
                        muted
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={sc.media.url}
                        alt={sc.media.title}
                        className="w-full h-full object-cover"
                      />
                    )
                  ) : (
                    <div className="text-center px-3 py-4 text-xs text-[var(--muted)] space-y-1">
                      <ImageIcon className="w-5 h-5 mx-auto opacity-60" />
                      <div>No frame attached</div>
                    </div>
                  )}
                  {sc.media && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white uppercase">
                      {sc.media.source}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenFinder(sc.id, sc.suggestedQueries?.[0] || sc.title)}
                  className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] transition"
                >
                  <Search className="w-3.5 h-3.5" />
                  {sc.media ? "Replace Visual" : "Find Media"}
                </button>
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between space-y-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-[var(--accent)]">
                      Scene {String(idx + 1).padStart(2, "0")} · {sc.duration.toFixed(1)}s
                    </span>
                    {sc.media ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ok)]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Attached
                      </span>
                    ) : (
                      <span className="text-[11px] text-[var(--amber)] font-medium">
                        Needs Frame
                      </span>
                    )}
                  </div>
                  <h2 className="font-display font-bold text-sm text-[var(--text)]">
                    {sc.title}
                  </h2>
                  <p className="text-xs text-[var(--secondary)] line-clamp-3 leading-relaxed">
                    {sc.narration}
                  </p>
                </div>

                <div className="space-y-1.5">
                  {sc.media && (
                    <div className="text-[11px] text-[var(--muted)] truncate flex items-center gap-1">
                      {sc.media.kind === "video" ? (
                        <Video className="w-3 h-3 shrink-0" />
                      ) : (
                        <ImageIcon className="w-3 h-3 shrink-0" />
                      )}
                      <span className="truncate">
                        {sc.media.title} · {sc.media.attribution || "Archive"}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {(sc.suggestedQueries || []).slice(0, 3).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onOpenFinder(sc.id, q)}
                        className="px-2 py-0.5 text-[11px] rounded-[var(--r-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--secondary)] hover:border-[var(--accent)] hover:text-[var(--text)] transition"
                      >
                        🔍 {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
