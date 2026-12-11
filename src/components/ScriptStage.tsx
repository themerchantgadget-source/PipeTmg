import React, { useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import type { SavedProjectSnapshot, Scene } from "../types/studio.ts";
import { countWords, formatTimecode } from "../utils/reelMath.ts";

export function ScriptStage({
  projectTitle,
  scriptText,
  analysisSummary,
  extractedPeople,
  extractedPlaces,
  scenes,
  wordsPerSecond,
  isAnalyzing,
  analysisError,
  savedProjects,
  hasUnsavedDraft,
  onChangeTitle,
  onChangeScript,
  onLoadSample,
  onAnalyzeScript,
  onStartCrew,
  onClearScript,
  onSaveProjectSnapshot,
  onSaveScriptToLibrary,
  onLoadSavedProject,
  onGoToMedia,
}: {
  projectTitle: string;
  scriptText: string;
  analysisSummary: string;
  extractedPeople: string[];
  extractedPlaces: string[];
  scenes: Scene[];
  wordsPerSecond: number;
  isAnalyzing: boolean;
  analysisError: string | null;
  savedProjects: SavedProjectSnapshot[];
  hasUnsavedDraft: boolean;
  onChangeTitle: (val: string) => void;
  onChangeScript: (val: string) => void;
  onLoadSample: () => void;
  onAnalyzeScript: () => void;
  onStartCrew: () => void;
  onClearScript: () => void;
  onSaveProjectSnapshot: () => void;
  onSaveScriptToLibrary: () => void;
  onLoadSavedProject: (snap: SavedProjectSnapshot) => void;
  onGoToMedia: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [librarySavedNotice, setLibrarySavedNotice] = useState(false);

  const wordCount = countWords(scriptText);
  const estSeconds = Math.max(0, Math.round(wordCount / Math.max(1.5, wordsPerSecond)));

  const handleScriptFile = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    const cleanedTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    if (!projectTitle.trim() || projectTitle === "Untitled Documentary") {
      onChangeTitle(cleanedTitle || "Imported Documentary Script");
    }
    onChangeScript(raw);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1 flex-1 min-w-[280px]">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
              Script & Story Director
            </h1>
            <p className="text-sm text-[var(--secondary)]">
              Paste your narration or podcast transcript, break it into documentary scenes with Gemini, or launch all 7 crew stations at once.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.srt,.vtt,text/plain"
              className="hidden"
              onChange={(e) => {
                void handleScriptFile(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Script
            </button>
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              Load Sample Project
            </button>
            {scriptText.trim().length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSaveScriptToLibrary();
                    setLibrarySavedNotice(true);
                    window.setTimeout(() => setLibrarySavedNotice(false), 2200);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--secondary)] hover:text-[var(--text)] transition"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  {librarySavedNotice ? "Saved to Library" : "Save Script"}
                </button>
                <button
                  type="button"
                  onClick={onClearScript}
                  aria-label="Clear script editor"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--r-btn)] border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--danger)] transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {analysisError && (
          <div
            role="alert"
            className="p-3.5 rounded-[var(--r-md)] border border-[var(--danger)] bg-[var(--danger-tint)] text-sm text-[var(--text)] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
            <span>{analysisError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="p-4 sm:p-5 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-4 shadow-sm">
              <div>
                <label
                  htmlFor="project-title-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5"
                >
                  Production Title
                </label>
                <input
                  id="project-title-input"
                  type="text"
                  value={projectTitle}
                  onChange={(e) => onChangeTitle(e.target.value)}
                  placeholder="e.g. Custer's Last Stand: Truth vs. Legend"
                  className="w-full px-3.5 py-2.5 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-base font-display font-semibold text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="script-editor-textarea"
                    className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]"
                  >
                    Script or Transcript
                  </label>
                  <div className="flex items-center gap-3 text-xs font-mono text-[var(--muted)]">
                    <span>{wordCount.toLocaleString()} words</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      ~{formatTimecode(estSeconds)}
                    </span>
                  </div>
                </div>
                <textarea
                  id="script-editor-textarea"
                  value={scriptText}
                  onChange={(e) => onChangeScript(e.target.value)}
                  rows={12}
                  placeholder="Paste your documentary script, essay, or full podcast transcript here. Optional cues like [SFX: distant thunder] or [MUSIC: strings] are kept visually and stripped automatically in Voice Studio..."
                  className="w-full px-3.5 py-3 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-sm text-[var(--text)] leading-relaxed font-sans resize-y focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs text-[var(--muted)]">
                  {hasUnsavedDraft && scenes.length > 0
                    ? "Script edited — re-analyze to refresh scene breakdown."
                    : scenes.length > 0
                    ? `${scenes.length} documentary scenes structured & ready.`
                    : "Ready for Gemini AI Scene Director."}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isAnalyzing || !scriptText.trim()}
                    data-testid="analyze-script-btn"
                    onClick={onAnalyzeScript}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--text)] hover:bg-[var(--hover)] disabled:opacity-50 transition"
                  >
                    {isAnalyzing ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                    ) : (
                      <Wand2 className="w-4 h-4 text-[var(--accent)]" />
                    )}
                    {isAnalyzing ? "Directing Scenes..." : "Analyze Script Only"}
                  </button>
                  <button
                    type="button"
                    disabled={isAnalyzing || !scriptText.trim()}
                    data-testid="make-my-video-btn"
                    onClick={onStartCrew}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-50 shadow-sm transition"
                  >
                    <Sparkles className="w-4 h-4" />
                    Make My Video
                  </button>
                </div>
              </div>
            </div>

            {scenes.length > 0 && (
              <div className="p-4 rounded-[var(--r-card)] bg-[var(--surface)] border border-[var(--border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--ok)]" />
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">
                      Structured Scene Breakdown ({scenes.length})
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onSaveProjectSnapshot}
                      className="text-xs font-semibold px-2.5 py-1 rounded-[var(--r-sm)] border border-[var(--border-strong)] bg-[var(--elevated)] text-[var(--text)] hover:bg-[var(--hover)]"
                    >
                      Save Snapshot
                    </button>
                    <button
                      type="button"
                      onClick={onGoToMedia}
                      className="text-xs font-semibold px-3 py-1 rounded-[var(--r-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                    >
                      Open Media Stage →
                    </button>
                  </div>
                </div>
                {analysisSummary && (
                  <p className="text-xs text-[var(--secondary)] leading-relaxed">
                    {analysisSummary}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {scenes.map((sc, i) => (
                    <div
                      key={sc.id}
                      className="p-3 rounded-[var(--r-md)] bg-[var(--elevated)] border border-[var(--border)] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-[var(--accent)]">
                          Scene {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--muted)]">
                          {sc.duration.toFixed(1)}s · {sc.movement.type}
                        </span>
                      </div>
                      <div className="font-display font-semibold text-xs text-[var(--text)] truncate">
                        {sc.title}
                      </div>
                      <p className="text-xs text-[var(--secondary)] line-clamp-2 leading-relaxed">
                        {sc.narration}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
                Extracted Entities
              </div>
              <div className="space-y-2.5">
                <div>
                  <div className="text-[11px] font-semibold text-[var(--muted)] mb-1">
                    Key Figures
                  </div>
                  {extractedPeople.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {extractedPeople.map((p) => (
                        <span
                          key={p}
                          className="px-2 py-0.5 text-xs rounded-[var(--r-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--muted)] italic">
                      Detected automatically on analysis
                    </p>
                  )}
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[var(--muted)] mb-1">
                    Locations & Landmarks
                  </div>
                  {extractedPlaces.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {extractedPlaces.map((pl) => (
                        <span
                          key={pl}
                          className="px-2 py-0.5 text-xs rounded-[var(--r-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
                        >
                          {pl}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--muted)] italic">
                      Detected automatically on analysis
                    </p>
                  )}
                </div>
              </div>
            </div>

            {savedProjects.length > 0 && (
              <div className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  <FolderOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Saved Workspaces
                </div>
                <div className="space-y-2">
                  {savedProjects.slice(0, 4).map((snap) => (
                    <button
                      key={snap.id}
                      type="button"
                      onClick={() => onLoadSavedProject(snap)}
                      className="w-full text-left p-2.5 rounded-[var(--r-md)] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] transition"
                    >
                      <div className="text-xs font-semibold text-[var(--text)] truncate">
                        {snap.title}
                      </div>
                      <div className="text-[11px] text-[var(--muted)] font-mono">
                        {snap.sceneCount} scenes · {formatTimecode(snap.durationSeconds)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
