import fs from "node:fs";
import path from "node:path";
import type { LibraryItem } from "../src/types/studio.ts";

export const DATA_ROOT = path.resolve(process.cwd(), ".reel-engine-data");
export const UPLOADS_DIR = path.join(DATA_ROOT, "uploads");
export const ARTIFACTS_DIR = path.join(DATA_ROOT, "artifacts");
export const CACHE_DIR = path.join(DATA_ROOT, "cache");
const LIBRARY_JSON = path.join(DATA_ROOT, "library.json");

export function ensureDataDirs(): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  if (!fs.existsSync(LIBRARY_JSON)) {
    fs.writeFileSync(LIBRARY_JSON, "[]", "utf8");
  }
}

export function readLibraryItems(): LibraryItem[] {
  ensureDataDirs();
  try {
    const raw = fs.readFileSync(LIBRARY_JSON, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLibraryItems(items: LibraryItem[]): void {
  ensureDataDirs();
  fs.writeFileSync(LIBRARY_JSON, JSON.stringify(items, null, 2), "utf8");
}

export function addLibraryItem(item: LibraryItem): LibraryItem {
  const items = readLibraryItems().filter((x) => x.id !== item.id);
  items.unshift(item);
  writeLibraryItems(items);
  return item;
}

export function deleteLibraryItem(id: string): boolean {
  const items = readLibraryItems();
  const target = items.find((x) => x.id === id);
  if (!target) return false;
  const remaining = items.filter((x) => x.id !== id);
  writeLibraryItems(remaining);

  if (target.url?.startsWith("/api/artifacts/")) {
    const fname = path.basename(target.url.split("?")[0]);
    for (const dir of [UPLOADS_DIR, ARTIFACTS_DIR]) {
      const fp = path.join(dir, fname);
      if (fs.existsSync(fp)) {
        try {
          fs.unlinkSync(fp);
        } catch {
          // ignore cleanup failures
        }
      }
    }
  }
  return true;
}

export function resolveArtifactFilePath(filename: string): string | null {
  const safeName = path.basename(filename);
  if (!safeName || safeName === "." || safeName === "..") return null;
  for (const dir of [ARTIFACTS_DIR, UPLOADS_DIR, CACHE_DIR]) {
    const candidate = path.join(dir, safeName);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}
