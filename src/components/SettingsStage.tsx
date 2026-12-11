import React, { useState } from "react";
import { Check, Copy, Download, Loader2, RotateCcw, Trash2 } from "lucide-react";
import {
  FONT_PAIRINGS,
  type StudioSettings,
  THEME_PRESETS,
} from "../types/settings.ts";
import {
  isOfflineStandalone,
  serializeCleanSelfContainedHtml,
} from "../utils/offlineEngine.ts";
import { GRADE_PRESETS, MOVEMENT_PRESETS } from "../utils/reelMath.ts";

export function SettingsStage({
  settings,
  onUpdateSettings,
  onResetDefaults,
  onClearLocalWorkspace,
  onClose,
}: {
  settings: StudioSettings;
  onUpdateSettings: (partial: Partial<StudioSettings>) => void;
  onResetDefaults: () => void;
  onClearLocalWorkspace: () => void;
  onClose: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [copyingHtml, setCopyingHtml] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [manualCopyHtml, setManualCopyHtml] = useState<string | null>(null);

  const getStandaloneHtml = async (): Promise<string> => {
    const inline = serializeCleanSelfContainedHtml();
    if (inline) return inline;
    const res = await fetch("/api/offline-bundle?raw=1");
    if (!res.ok) throw new Error("Could not generate offline HTML bundle.");
    return res.text();
  };

  const handleCopyOfflineHtml = async () => {
    setCopyingHtml(true);
    try {
      const html = await getStandaloneHtml();
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(html);
          copied = true;
        }
      } catch {
        // Sandboxed iframe blocked async clipboard write; try execCommand fallback
      }
      if (!copied) {
        try {
          const ta = document.createElement("textarea");
          ta.value = html;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand("copy");
          document.body.removeChild(ta);
        } catch {
          copied = false;
        }
      }
      if (copied) {
        setCopiedHtml(true);
        window.setTimeout(() => setCopiedHtml(false), 2600);
      } else {
        setManualCopyHtml(html);
      }
    } finally {
      setCopyingHtml(false);
    }
  };

  const handleDownloadOfflineHtml = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isOfflineStandalone()) return;
    e.preventDefault();
    const html = serializeCleanSelfContainedHtml();
    if (!html) return;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reel-engine-offline.html";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6 bg-[var(--canvas)]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text)]">
              Studio Preferences & Appearance
            </h1>
            <p className="text-sm text-[var(--secondary)]">
              Customize theme palette, editorial typography, narration voice, and default render specifications.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            Studio Color Theme
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {THEME_PRESETS.map((theme) => {
              const active = settings.theme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: theme.id })}
                  className={`p-3 rounded-[var(--r-card)] border text-left transition space-y-2.5 ${
                    active
                      ? "bg-[var(--elevated)] border-[var(--accent)] ring-2 ring-[var(--accent)]"
                      : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-5 h-5 rounded-full border border-black/15"
                      style={{ background: theme.swatchBg }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-black/15"
                      style={{ background: theme.swatchSurface }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-black/15"
                      style={{ background: theme.swatchAccent }}
                    />
                  </div>
                  <div className="text-xs font-bold text-[var(--text)]">
                    {theme.label}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Typography & Interface
            </h2>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--secondary)]">
                Font Pairing
              </span>
              <select
                value={settings.fontPairing}
                onChange={(e) =>
                  onUpdateSettings({
                    fontPairing: e.target.value as StudioSettings["fontPairing"],
                  })
                }
                className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
              >
                {FONT_PAIRINGS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} — {f.sample}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  UI Scale
                </span>
                <select
                  value={settings.textScale}
                  onChange={(e) =>
                    onUpdateSettings({
                      textScale: e.target.value as StudioSettings["textScale"],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
                >
                  <option value="compact">Compact</option>
                  <option value="standard">Standard</option>
                  <option value="comfortable">Comfortable</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  Corner Geometry
                </span>
                <select
                  value={settings.chromeRadius}
                  onChange={(e) =>
                    onUpdateSettings({
                      chromeRadius: e.target.value as StudioSettings["chromeRadius"],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
                >
                  <option value="rounded">Soft Studio</option>
                  <option value="crisp">Architectural Crisp</option>
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) =>
                  onUpdateSettings({ reducedMotion: e.target.checked })
                }
                className="accent-[var(--accent)] w-4 h-4"
              />
              <span className="text-xs font-medium text-[var(--text)]">
                Reduce panel transition animations
              </span>
            </label>
          </div>

          <div className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border)] space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Narration & Director Defaults
            </h2>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--secondary)]">
                Default Studio AI Voice
              </span>
              <select
                value={settings.ttsVoiceName}
                onChange={(e) =>
                  onUpdateSettings({
                    ttsVoiceName: e.target.value as StudioSettings["ttsVoiceName"],
                  })
                }
                className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
              >
                <option value="Charon">Charon — Deep Documentary</option>
                <option value="Kore">Kore — Crisp Editorial</option>
                <option value="Fenrir">Fenrir — Gravel Baritone</option>
                <option value="Puck">Puck — Brisk Storyteller</option>
                <option value="Zephyr">Zephyr — Warm Storyteller</option>
              </select>
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[var(--secondary)]">
                  Estimated Reading Pace
                </span>
                <span className="font-mono text-[var(--muted)]">
                  {settings.wordsPerSecond.toFixed(1)} words/sec
                </span>
              </div>
              <input
                type="range"
                min={1.6}
                max={3.4}
                step={0.1}
                value={settings.wordsPerSecond}
                onChange={(e) =>
                  onUpdateSettings({ wordsPerSecond: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  Default Film Grade
                </span>
                <select
                  value={settings.defaultGradePreset}
                  onChange={(e) =>
                    onUpdateSettings({ defaultGradePreset: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
                >
                  {GRADE_PRESETS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  Caption Size
                </span>
                <select
                  value={settings.captionSize}
                  onChange={(e) =>
                    onUpdateSettings({
                      captionSize: e.target.value as StudioSettings["captionSize"],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
                >
                  <option value="sm">Compact</option>
                  <option value="md">Standard</option>
                  <option value="lg">Bold Display</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoStripStageDirections}
                  onChange={(e) =>
                    onUpdateSettings({ autoStripStageDirections: e.target.checked })
                  }
                  className="accent-[var(--accent)] w-4 h-4"
                />
                <span className="text-xs text-[var(--text)]">
                  Strip stage cues [SFX]/[MUSIC] in Voice Studio
                </span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoAdvanceVoiceCard}
                  onChange={(e) =>
                    onUpdateSettings({ autoAdvanceVoiceCard: e.target.checked })
                  }
                  className="accent-[var(--accent)] w-4 h-4"
                />
                <span className="text-xs text-[var(--text)]">
                  Auto-advance after uploading or generating a voice clip
                </span>
              </label>
            </div>
          </div>
        </section>

        <section className="p-4 rounded-[var(--r-card)] bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-[var(--text)]">
              Studio Workspace Storage & Offline Snapshot
            </div>
            <div className="text-xs text-[var(--muted)]">
              Download the standalone HTML studio or clear cached browser state.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyOfflineHtml}
              disabled={copyingHtml}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] disabled:opacity-60"
            >
              {copyingHtml ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : copiedHtml ? (
                <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedHtml ? "Copied Full HTML" : "Copy Offline HTML"}
            </button>
            <a
              href="/api/offline-bundle"
              download="reel-engine-offline.html"
              onClick={handleDownloadOfflineHtml}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
            >
              <Download className="w-3.5 h-3.5" />
              Download Offline HTML
            </a>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border)] text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClearLocalWorkspace();
                  setConfirmClear(false);
                }}
                className="px-3 py-1.5 rounded-[var(--r-btn)] bg-[var(--danger)] text-white text-xs font-semibold"
              >
                Confirm Reset
              </button>
            )}
          </div>
        </section>

        {manualCopyHtml && (
          <section className="p-4 rounded-[var(--r-card)] bg-[var(--elevated)] border border-[var(--border-strong)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[var(--text)]">
                Self-Contained Offline HTML ({Math.round(manualCopyHtml.length / 1024)} KB) — Select & Copy (Ctrl/Cmd+C)
              </div>
              <button
                type="button"
                onClick={() => setManualCopyHtml(null)}
                className="text-xs font-semibold text-[var(--secondary)] hover:text-[var(--text)]"
              >
                Close
              </button>
            </div>
            <textarea
              readOnly
              value={manualCopyHtml}
              onFocus={(e) => e.currentTarget.select()}
              rows={5}
              className="w-full p-2.5 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border)] font-mono text-[11px] text-[var(--text)]"
            />
          </section>
        )}
      </div>
    </div>
  );
}
