import React from "react";
import {
  Clapperboard,
  Cog,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  Mic,
  Play,
  Sliders,
  Sparkles,
} from "lucide-react";
import type { StageId } from "../types/settings.ts";

export interface StageConfig {
  id: StageId;
  label: string;
  shortLabel: string;
  requiresScenes?: boolean;
}

export const WORKFLOW_STAGES: StageConfig[] = [
  { id: "script", label: "Script", shortLabel: "Script" },
  { id: "crew", label: "Crew", shortLabel: "Crew" },
  { id: "media", label: "Media", shortLabel: "Media", requiresScenes: true },
  { id: "vignette", label: "Vignette", shortLabel: "Vignette", requiresScenes: true },
  { id: "voice", label: "Voice", shortLabel: "Voice", requiresScenes: true },
  { id: "preview", label: "Preview", shortLabel: "Preview", requiresScenes: true },
  { id: "library", label: "Library", shortLabel: "Library" },
];

export function isStageDisabled(stage: StageConfig, sceneCount: number): boolean {
  return Boolean(stage.requiresScenes && sceneCount === 0);
}

const STAGE_ICONS: Record<StageId, React.ReactNode> = {
  script: <FileText className="w-4 h-4" />,
  crew: <Sparkles className="w-4 h-4" />,
  media: <ImageIcon className="w-4 h-4" />,
  vignette: <Sliders className="w-4 h-4" />,
  voice: <Mic className="w-4 h-4" />,
  preview: <Play className="w-4 h-4" />,
  library: <FolderOpen className="w-4 h-4" />,
};

export function FormaDashboardPage({
  activeStage,
  sceneCount,
  voiceModeLabel,
  totalRuntimeLabel,
  projectTitle,
  settingsOpen,
  onSelectStage,
  onOpenSettings,
  onLoadSample,
}: {
  activeStage: StageId;
  sceneCount: number;
  voiceModeLabel: string;
  totalRuntimeLabel: string;
  projectTitle: string;
  settingsOpen: boolean;
  onSelectStage: (stage: StageId) => void;
  onOpenSettings: () => void;
  onLoadSample: () => void;
}) {
  return (
    <div className="tf-dash" aria-label="Studio Navigator Dashboard">
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-3 sm:px-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[var(--r-icon)] bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shadow-sm">
                <Clapperboard className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight text-[var(--text)]">
                  Reel Engine Studio Navigator
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  {projectTitle || "Untitled Documentary"} · {sceneCount} scenes · {totalRuntimeLabel} · Voice: {voiceModeLabel}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onLoadSample}
                className="px-3 py-1.5 text-xs font-semibold rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-[var(--text)] hover:bg-[var(--hover)] transition"
              >
                Load Sample Project
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--r-btn)] border transition ${
                  settingsOpen
                    ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent"
                    : "border-[var(--border-strong)] bg-[var(--elevated)] text-[var(--text)] hover:bg-[var(--hover)]"
                }`}
              >
                <Cog className="w-3.5 h-3.5" />
                Settings
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {WORKFLOW_STAGES.map((stage, i) => {
              const disabled = isStageDisabled(stage, sceneCount);
              const isActive = activeStage === stage.id && !settingsOpen;
              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectStage(stage.id)}
                  className={`text-left p-4 rounded-[var(--r-card)] border transition flex flex-col gap-2 ${
                    isActive
                      ? "bg-[var(--elevated)] border-[var(--accent)] shadow-sm"
                      : disabled
                      ? "bg-[var(--inset)] border-[var(--border)] opacity-50 cursor-not-allowed"
                      : "bg-[var(--elevated)] border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--muted)]">
                      <span>0{i + 1}</span>
                      {STAGE_ICONS[stage.id]}
                    </span>
                    {isActive && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-subtle)] text-[var(--accent)]">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="font-display font-bold text-base text-[var(--text)]">
                    {stage.label}
                  </div>
                  <p className="text-xs text-[var(--secondary)] leading-relaxed">
                    {stage.id === "script" && "Paste or upload scripts, let Gemini structure documentary scenes."}
                    {stage.id === "crew" && "Launch all 7 production stations from analysis to final YouTube bundle."}
                    {stage.id === "media" && "Match commercial-safe archival & Wikimedia frames to every scene."}
                    {stage.id === "vignette" && "Grade exposure, sepia warmth, vignette falloff & smooth Ken Burns motion."}
                    {stage.id === "voice" && "Synthesize Studio AI narration or sync ElevenLabs / recorded tracks."}
                    {stage.id === "preview" && "Watch synced playback and render broadcast H.264 YouTube MP4."}
                    {stage.id === "library" && "Browse, preview, and reuse uploaded scripts, images, voices & renders."}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FormaPanelHeader({
  projectTitle,
  activeStage,
  settingsOpen,
  dashOpen,
  sceneCount,
  totalRuntimeLabel,
  onToggleDash,
  onToggleSettings,
}: {
  projectTitle: string;
  activeStage: StageId;
  settingsOpen: boolean;
  dashOpen: boolean;
  sceneCount: number;
  totalRuntimeLabel: string;
  onToggleDash: () => void;
  onToggleSettings: () => void;
}) {
  const stageMeta = WORKFLOW_STAGES.find((s) => s.id === activeStage);
  return (
    <header className="tf-head">
      <button
        type="button"
        onClick={onToggleDash}
        aria-label={dashOpen ? "Close studio dashboard" : "Open studio dashboard"}
        aria-expanded={dashOpen}
        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--r-btn)] border text-xs font-semibold transition ${
          dashOpen
            ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent"
            : "bg-[var(--surface)] border-[var(--border)] text-[var(--text)] hover:bg-[var(--hover)]"
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span className="font-display tracking-tight font-bold">Reel Engine</span>
      </button>

      <div className="flex-1 min-w-0 flex items-center gap-2.5 px-1">
        <span className="truncate text-sm font-display font-semibold text-[var(--text)]">
          {projectTitle || "Untitled Documentary"}
        </span>
        <span className="hidden sm:inline text-xs text-[var(--muted)]">·</span>
        <span className="hidden sm:inline text-xs font-medium text-[var(--secondary)]">
          {settingsOpen ? "Studio Settings" : stageMeta?.label}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {sceneCount > 0 && (
          <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-[var(--r-md)] bg-[var(--surface)] border border-[var(--border)] text-xs font-mono text-[var(--secondary)]">
            <Film className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>{sceneCount} scenes</span>
            <span className="text-[var(--muted)]">/</span>
            <span>{totalRuntimeLabel}</span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleSettings}
          aria-label="Toggle studio settings"
          aria-pressed={settingsOpen}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--r-btn)] border text-xs font-semibold transition ${
            settingsOpen
              ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent"
              : "bg-[var(--surface)] border-[var(--border)] text-[var(--secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)]"
          }`}
        >
          <Cog className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </header>
  );
}

export function FormaCenterGrip({
  dashOpen,
  onToggle,
}: {
  dashOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="tf-grip-bar">
      <button
        type="button"
        onClick={onToggle}
        className="tf-grip"
        aria-label={dashOpen ? "Return to editor stage" : "Slide panel to navigator"}
        title="Toggle Studio Navigator (G)"
      >
        <span className="tf-grip-pill" />
      </button>
    </div>
  );
}

export function FormaBottomDock({
  activeStage,
  sceneCount,
  settingsOpen,
  onSelectStage,
}: {
  activeStage: StageId;
  sceneCount: number;
  settingsOpen: boolean;
  onSelectStage: (stage: StageId) => void;
}) {
  return (
    <nav className="tf-dock" aria-label="Production Stages">
      {WORKFLOW_STAGES.map((stage, idx) => {
        const disabled = isStageDisabled(stage, sceneCount);
        const active = activeStage === stage.id && !settingsOpen;
        return (
          <button
            key={stage.id}
            type="button"
            disabled={disabled}
            data-testid={`dock-${stage.id}`}
            onClick={() => onSelectStage(stage.id)}
            title={`${stage.label} (Shortcut ${idx + 1})`}
            aria-current={active ? "page" : undefined}
            className={`group flex flex-col sm:flex-row items-center gap-1 sm:gap-2 px-2.5 py-1.5 rounded-[var(--r-btn)] text-xs font-semibold transition whitespace-nowrap ${
              active
                ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm"
                : disabled
                ? "text-[#7a746c] opacity-45 cursor-not-allowed"
                : "text-[#e9dfd0] hover:bg-white/10"
            }`}
          >
            {STAGE_ICONS[stage.id]}
            <span className="hidden sm:inline">{stage.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
