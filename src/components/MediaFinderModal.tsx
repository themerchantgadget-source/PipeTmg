import React, { useEffect, useState } from "react";
import {
  Check,
  FolderOpen,
  Globe,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import type { LibraryItem, MediaItem, Scene } from "../types/studio.ts";
import { libraryItemToMediaAsset } from "../utils/libraryStore.ts";
import { isOfflineStandalone, searchWikimediaDirectCors } from "../utils/offlineEngine.ts";

export function MediaFinderModal({
  scene,
  initialQuery,
  studioLibrary,
  libraryItems,
  onSelectMedia,
  onUploadFile,
  onClose,
}: {
  scene: Scene;
  initialQuery?: string;
  studioLibrary: MediaItem[];
  libraryItems: LibraryItem[];
  onSelectMedia: (media: MediaItem) => void;
  onUploadFile: (file: File) => Promise<MediaItem | null>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"studio" | "archive" | "upload">("archive");
  const [query, setQuery] = useState(
    initialQuery || scene.suggestedQueries?.[0] || scene.title
  );
  const [results, setResults] = useState<MediaItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const runSearch = async (qStr: string) => {
    const trimmed = qStr.trim();
    if (!trimmed) return;
    setIsSearching(true);
    setWarning(null);
    try {
      if (isOfflineStandalone()) {
        const res = await searchWikimediaDirectCors(trimmed);
        setResults(res.results);
        setWarning(res.warning || null);
      } else {
        const res = await fetch(
          `/api/media/search?q=${encodeURIComponent(trimmed)}`
        );
        const data = await res.json();
        setResults(Array.isArray(data.results) ? data.results : []);
        setWarning(data.warning || null);
      }
    } catch {
      setWarning("Could not reach archive search right now. Check connection or upload your own.");
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    void runSearch(query);
    // Run search once on modal open with initial query
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const userLibraryAssets: MediaItem[] = libraryItems
    .filter((it) => it.kind === "image" || it.kind === "video")
    .map(libraryItemToMediaAsset)
    .filter((x): x is MediaItem => Boolean(x));

  const combinedLibrary = [...userLibraryAssets, ...studioLibrary];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Find Media for ${scene.title}`}
      className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[86dvh] rounded-[var(--r-sheet)] bg-[var(--canvas)] border border-[var(--border-strong)] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-3 bg-[var(--elevated)]">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[var(--text)] truncate">
              Choose Visual — {scene.title}
            </h2>
            <p className="text-xs text-[var(--muted)] truncate">
              {scene.visualMood}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media finder"
            className="p-1.5 rounded-[var(--r-md)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center gap-2 bg-[var(--surface)]">
          <button
            type="button"
            onClick={() => setTab("archive")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] text-xs font-semibold transition ${
              tab === "archive"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--secondary)] hover:bg-[var(--hover)]"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Wikimedia & Archive Search
          </button>
          <button
            type="button"
            onClick={() => setTab("studio")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] text-xs font-semibold transition ${
              tab === "studio"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--secondary)] hover:bg-[var(--hover)]"
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Studio Library ({combinedLibrary.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("upload")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-btn)] text-xs font-semibold transition ${
              tab === "upload"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--secondary)] hover:bg-[var(--hover)]"
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Own
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {tab === "archive" && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(query);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Library of Congress & Wikimedia Commons..."
                  className="flex-1 px-3.5 py-2 rounded-[var(--r-md)] bg-[var(--elevated)] border border-[var(--border-strong)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--r-btn)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {isSearching ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  Search
                </button>
              </form>

              {warning && (
                <div className="p-3 rounded-[var(--r-md)] bg-[var(--amber-tint)] border border-[var(--amber)] text-xs text-[var(--text)]">
                  {warning}
                </div>
              )}

              {isSearching ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-[var(--muted)]">
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
                  Searching Library of Congress & Wikimedia Commons...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {results.map((item) => {
                    const selected = scene.media?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectMedia(item);
                          onClose();
                        }}
                        className={`text-left rounded-[var(--r-md)] overflow-hidden border transition bg-[var(--elevated)] flex flex-col ${
                          selected
                            ? "border-[var(--accent)] ring-2 ring-[var(--accent)]"
                            : "border-[var(--border)] hover:border-[var(--accent)]"
                        }`}
                      >
                        <div className="aspect-video bg-[var(--inset)] relative overflow-hidden">
                          <img
                            src={item.url}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white uppercase">
                            {item.source}
                          </span>
                          {selected && (
                            <span className="absolute top-1.5 right-1.5 p-1 rounded-full bg-[var(--accent)] text-white">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="p-2.5 space-y-0.5">
                          <div className="text-xs font-semibold text-[var(--text)] line-clamp-1">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[var(--muted)] line-clamp-1">
                            {item.attribution}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === "studio" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {combinedLibrary.map((item) => {
                const selected = scene.media?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectMedia(item);
                      onClose();
                    }}
                    className={`text-left rounded-[var(--r-md)] overflow-hidden border transition bg-[var(--elevated)] ${
                      selected
                        ? "border-[var(--accent)] ring-2 ring-[var(--accent)]"
                        : "border-[var(--border)] hover:border-[var(--accent)]"
                    }`}
                  >
                    <div className="aspect-video bg-[var(--inset)] relative overflow-hidden">
                      {item.kind === "video" ? (
                        <video src={item.url} muted className="w-full h-full object-cover" />
                      ) : (
                        <img src={item.url} alt={item.title} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <div className="text-xs font-semibold text-[var(--text)] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[var(--muted)] truncate">
                        {item.license || item.attribution}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === "upload" && (
            <label className="block border-2 border-dashed border-[var(--border-strong)] rounded-[var(--r-card)] p-10 text-center cursor-pointer hover:border-[var(--accent)] bg-[var(--elevated)] transition">
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setIsUploading(true);
                  const media = await onUploadFile(file);
                  setIsUploading(false);
                  if (media) {
                    onSelectMedia(media);
                    onClose();
                  }
                }}
              />
              {isUploading ? (
                <div className="space-y-2 text-sm text-[var(--muted)]">
                  <Loader2 className="w-8 h-8 mx-auto animate-spin text-[var(--accent)]" />
                  <div>Uploading asset to Studio Server...</div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Upload className="w-8 h-8 mx-auto text-[var(--accent)]" />
                  <div className="font-display font-bold text-sm text-[var(--text)]">
                    Click to upload an image or video clip
                  </div>
                  <p className="text-xs text-[var(--muted)]">
                    Supports JPG, PNG, WebP, MP4, WebM, MOV
                  </p>
                </div>
              )}
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
