import React, { useRef, useState } from "react";
import {
  BookmarkPlus,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type { LibraryItem, Scene } from "../types/studio.ts";
import {
  countLibraryByCategory,
  filterLibraryItems,
  formatLibraryBytes,
} from "../utils/libraryStore.ts";
import { formatTimecode } from "../utils/reelMath.ts";

type CategoryTab = "all" | "documents" | "images" | "audio" | "videos";

export function LibraryStage({
  items,
  scenes,
  hasActiveScript,
  onUploadFiles,
  onSaveCurrentScript,
  onLoadScriptFromLibrary,
  onAttachLibraryImageToScene,
  onDeleteItem,
}: {
  items: LibraryItem[];
  scenes: Scene[];
  hasActiveScript: boolean;
  onUploadFiles: (files: File[]) => void;
  onSaveCurrentScript: () => void;
  onLoadScriptFromLibrary: (item: LibraryItem) => void;
  onAttachLibraryImageToScene: (item: LibraryItem, sceneId: string) => void;
  onDeleteItem: (id: string) => void;
}) {
  const [category, setCategory] = useState<CategoryTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id || null);
  const [targetSceneId, setTargetSceneId] = useState<string>(scenes[0]?.id || "");
  const uploadRef = useRef<HTMLInputElement>(null);

  const counts = countLibraryByCategory(items);
  const filtered = filterLibraryItems(items, category, searchQuery);
  const selectedItem =
    filtered.find((x) => x.id === selectedId) || filtered[0] || null;

  const tabs: Array<{ id: CategoryTab; label: string; count: number }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "documents", label: "Scripts", count: counts.documents },
    { id: "images", label: "Images", count: counts.images },
    { id: "audio", label: "Voice & Audio", count: counts.audio },
    { id: "videos", label: "Videos", count: counts.videos },
  ];

  const renderIcon = (kind: LibraryItem["kind"]) => {
    if (kind === "video") return <Film className="w-4 h-4 text-[var(--accent)]" />;
    if (kind === "audio") return <Music className="w-4 h-4 text-[var(--accent)]" />;
    if (kind === "image") return <ImageIcon className="w-4 h-4 text-[var(--accent)]" />;
    return <FileText className="w-4 h-4 text-[var(--accent)]" />;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-4 py-4 sm:px-8 border-b border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[var(--text)]">
            Studio Archive & Library
          </h1>
          <p className="text-xs text-[var(--secondary)]">
            Persistent repository for scripts, archival plates, synthesized voices, and rendered MP4s.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveScript && (
            <button
              type="button"
              onClick={onSaveCurrentScript}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
              Save Current Script
            </button>
          )}
          <input
            ref={uploadRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) onUploadFiles(files);
              e.currentTarget.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)]"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Files
          </button>
        </div>
      </div>

      <div className="px-4 py-2.5 sm:px-8 border-b border-[var(--border)] bg-[var(--canvas)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`px-3 py-1.5 rounded-[var(--r-btn)] text-xs font-semibold transition ${
                category === t.id
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "bg-[var(--surface)] text-[var(--secondary)] hover:text-[var(--text)]"
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter library..."
            className="w-full pl-8 pr-3 py-1.5 rounded-[var(--r-md)] bg-[var(--elevated)] border border-[var(--border-strong)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        <div className="lg:col-span-7 overflow-y-auto p-4 sm:p-6 space-y-2">
          {filtered.length === 0 ? (
            <div className="p-8 text-center rounded-[var(--r-card)] border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--muted)]">
              No matching assets found in this library category.
            </div>
          ) : (
            filtered.map((item) => {
              const active = selectedItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-3 rounded-[var(--r-md)] border transition flex items-center gap-3 ${
                    active
                      ? "bg-[var(--elevated)] border-[var(--accent)] shadow-xs"
                      : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="w-11 h-11 rounded-[var(--r-sm)] bg-[var(--inset)] border border-[var(--border)] flex items-center justify-center shrink-0 overflow-hidden">
                    {item.kind === "image" && item.url ? (
                      <img
                        src={item.url}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      renderIcon(item.kind)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--text)] truncate">
                        {item.title}
                      </span>
                      {item.badgeText && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--muted)] shrink-0">
                          {item.badgeText}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--muted)] truncate font-mono">
                      {item.fileName}
                      {item.durationSeconds
                        ? ` · ${formatTimecode(item.durationSeconds)}`
                        : ""}
                      {item.sizeBytes ? ` · ${formatLibraryBytes(item.sizeBytes)}` : ""}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <aside className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--surface)] overflow-y-auto p-5">
          {selectedItem ? (
            <div className="space-y-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--accent)] font-bold">
                  {selectedItem.kind} · {selectedItem.source}
                </div>
                <h2 className="font-display text-lg font-bold text-[var(--text)] mt-0.5">
                  {selectedItem.title}
                </h2>
                <p className="text-xs text-[var(--secondary)] mt-1">
                  {selectedItem.summary || selectedItem.attribution}
                </p>
              </div>

              {selectedItem.kind === "video" && selectedItem.url && (
                <video
                  controls
                  preload="metadata"
                  poster={selectedItem.posterUrl}
                  src={`${selectedItem.url}${selectedItem.url.startsWith("/api/") ? "?inline=1" : ""}`}
                  className="w-full aspect-video rounded-[var(--r-md)] bg-black"
                />
              )}

              {selectedItem.kind === "image" && selectedItem.url && (
                <img
                  src={selectedItem.url}
                  alt={selectedItem.title}
                  className="w-full aspect-video object-cover rounded-[var(--r-md)] border border-[var(--border)]"
                />
              )}

              {selectedItem.kind === "audio" && selectedItem.url && (
                <audio controls src={selectedItem.url} className="w-full" />
              )}

              {selectedItem.kind === "document" && selectedItem.textContent && (
                <pre className="p-3 rounded-[var(--r-md)] bg-[var(--canvas)] border border-[var(--border)] text-xs font-sans text-[var(--text)] whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
                  {selectedItem.textContent}
                </pre>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {selectedItem.kind === "document" && selectedItem.loadableScript && (
                  <button
                    type="button"
                    onClick={() => onLoadScriptFromLibrary(selectedItem)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
                  >
                    Load into Script Editor
                  </button>
                )}

                {(selectedItem.kind === "image" || selectedItem.kind === "video") &&
                  scenes.length > 0 && (
                    <div className="flex items-center gap-2 w-full">
                      <select
                        value={targetSceneId || scenes[0]?.id}
                        onChange={(e) => setTargetSceneId(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-[var(--r-md)] bg-[var(--elevated)] border border-[var(--border-strong)] text-xs text-[var(--text)]"
                      >
                        {scenes.map((sc, i) => (
                          <option key={sc.id} value={sc.id}>
                            Scene {i + 1}: {sc.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          onAttachLibraryImageToScene(
                            selectedItem,
                            targetSceneId || scenes[0].id
                          )
                        }
                        className="px-3 py-1.5 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold shrink-0"
                      >
                        Use in Scene
                      </button>
                    </div>
                  )}

                {selectedItem.url && (
                  <a
                    href={selectedItem.url}
                    download={selectedItem.fileName}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border-strong)] bg-[var(--elevated)] text-xs font-semibold text-[var(--text)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                )}

                {selectedItem.deletable && (
                  <button
                    type="button"
                    onClick={() => onDeleteItem(selectedItem.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] border border-[var(--border)] text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-[var(--muted)]">
              Select an asset from the archive list to inspect it.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
