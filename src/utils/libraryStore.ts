import type { LibraryItem, LibraryKind, MediaItem } from "../types/studio.ts";

export function classifyLibraryFile(fileName: string, mimeType = ""): LibraryKind {
  const mime = mimeType.toLowerCase();
  const ext = fileName.toLowerCase().split(".").pop() || "";
  if (mime.startsWith("video/") || ["mp4", "webm", "mov", "m4v", "mkv"].includes(ext)) {
    return "video";
  }
  if (mime.startsWith("audio/") || ["mp3", "wav", "m4a", "aac", "ogg"].includes(ext)) {
    return "audio";
  }
  if (
    mime.startsWith("image/") ||
    ["jpg", "jpeg", "png", "webp", "gif", "avif", "svg"].includes(ext)
  ) {
    return "image";
  }
  return "document";
}

export function filterLibraryItems(
  items: LibraryItem[],
  category: "all" | "documents" | "images" | "audio" | "videos",
  searchQuery = ""
): LibraryItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (category === "documents" && item.kind !== "document") return false;
    if (category === "images" && item.kind !== "image") return false;
    if (category === "audio" && item.kind !== "audio") return false;
    if (category === "videos" && item.kind !== "video") return false;
    if (!q) return true;
    return [
      item.title,
      item.fileName,
      item.summary || "",
      item.badgeText || "",
      item.textContent || "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

export function countLibraryByCategory(items: LibraryItem[]) {
  let documents = 0;
  let images = 0;
  let audio = 0;
  let videos = 0;
  for (const item of items) {
    if (item.kind === "document") documents += 1;
    else if (item.kind === "image") images += 1;
    else if (item.kind === "audio") audio += 1;
    else if (item.kind === "video") videos += 1;
  }
  return {
    all: items.length,
    documents,
    images,
    audio,
    videos,
  };
}

export function mergeLibraryItems(...groups: LibraryItem[][]): LibraryItem[] {
  const byKey = new Map<string, LibraryItem>();
  for (const group of groups) {
    for (const item of group) {
      const dedupeKey = item.url ? `${item.kind}:${item.url}` : item.id;
      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, item);
      } else {
        byKey.set(dedupeKey, {
          ...existing,
          ...item,
          posterUrl: item.posterUrl || existing.posterUrl,
          textContent: item.textContent || existing.textContent,
          summary: item.summary || existing.summary,
          durationSeconds: item.durationSeconds ?? existing.durationSeconds,
          sizeBytes: item.sizeBytes ?? existing.sizeBytes,
        });
      }
    }
  }
  return Array.from(byKey.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export function formatLibraryBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function libraryItemToMediaAsset(item: LibraryItem): MediaItem | null {
  if ((item.kind !== "image" && item.kind !== "video") || !item.url) return null;
  return {
    id: `lib-${item.id}`,
    url: item.url,
    title: item.title,
    kind: item.kind,
    source: item.source === "studio" ? "studio" : "upload",
    attribution: item.attribution || "Reel Engine Library",
    license:
      item.source === "studio" ? "Studio Royalty-Free" : "User Library Asset",
  };
}
