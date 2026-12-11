import assert from "node:assert/strict";
import test from "node:test";
import type { LibraryItem } from "../types/studio";
import {
  classifyLibraryFile,
  countLibraryByCategory,
  filterLibraryItems,
  formatLibraryBytes,
  libraryItemToMediaAsset,
  mergeLibraryItems,
} from "./libraryStore";

const SAMPLE_ITEMS: LibraryItem[] = [
  {
    id: "1",
    title: "Custer Transcript",
    fileName: "custer.txt",
    kind: "document",
    source: "workspace",
    textContent: "Little Bighorn battle narrative",
    createdAt: "2026-12-11T10:00:00.000Z",
  },
  {
    id: "2",
    title: "Little Bighorn Ridge",
    fileName: "ridge.jpg",
    kind: "image",
    source: "studio",
    url: "/studio-assets/ridge.jpg",
    createdAt: "2026-12-11T11:00:00.000Z",
  },
  {
    id: "3",
    title: "Narrator Stem",
    fileName: "vo.wav",
    kind: "audio",
    source: "studio",
    url: "/api/artifacts/vo.wav",
    createdAt: "2026-12-11T12:00:00.000Z",
  },
];

test("classifyLibraryFile classifies video, audio, image, and text files", () => {
  assert.equal(classifyLibraryFile("clip.mp4", "video/mp4"), "video");
  assert.equal(classifyLibraryFile("voice.wav", ""), "audio");
  assert.equal(classifyLibraryFile("plate.webp", ""), "image");
  assert.equal(classifyLibraryFile("script.md", "text/markdown"), "document");
});

test("filterLibraryItems, countLibraryByCategory, and mergeLibraryItems work deterministically", () => {
  const counts = countLibraryByCategory(SAMPLE_ITEMS);
  assert.equal(counts.all, 3);
  assert.equal(counts.documents, 1);
  assert.equal(counts.images, 1);
  assert.equal(counts.audio, 1);

  const filtered = filterLibraryItems(SAMPLE_ITEMS, "documents", "Bighorn");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, "1");

  const merged = mergeLibraryItems(SAMPLE_ITEMS, [
    { ...SAMPLE_ITEMS[1], summary: "Enriched summary" },
  ]);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, "3"); // newest first
  assert.equal(libraryItemToMediaAsset(SAMPLE_ITEMS[1])?.source, "studio");
  assert.equal(libraryItemToMediaAsset(SAMPLE_ITEMS[0]), null);
  assert.equal(formatLibraryBytes(1536), "1.5 KB");
});
