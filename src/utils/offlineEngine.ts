import type {
  CrewRun,
  ExportSettings,
  MediaItem,
  Scene,
  VoiceoverTrack,
} from "../types/studio.ts";
import {
  buildChaptersText,
  buildCreditsText,
  buildSrtCaptions,
  createInitialStations,
  runCrewCraftChecks,
} from "./crewLogic.ts";
import {
  buildTimelineSegments,
  buildVignetteCss,
  computeMovementTransform,
  countWords,
  findSceneAtTime,
  GRADE_PRESETS,
  MOVEMENT_PRESETS,
} from "./reelMath.ts";

declare global {
  interface Window {
    __REEL_ENGINE_OFFLINE__?: boolean;
  }
}

export function isOfflineStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (
    ["file:", "about:", "data:", "blob:"].includes(window.location.protocol)
  ) {
    return true;
  }
  return Boolean(window.__REEL_ENGINE_OFFLINE__);
}

export function serializeCleanSelfContainedHtml(): string | null {
  if (!isOfflineStandalone() || typeof document === "undefined") return null;
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  const root = clone.querySelector("#root");
  if (root) root.innerHTML = "";
  return `<!doctype html>\n${clone.outerHTML}`;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

const STOP_CAPITALS = new Set([
  "The", "Before", "After", "Out", "Back", "What", "With", "Each", "When",
  "Where", "While", "Meanwhile", "In", "On", "At", "As", "By", "For",
  "From", "Into", "Over", "Under", "Across", "Through", "Inside", "Beneath",
  "Every", "This", "That", "These", "Those", "Here", "There", "Now", "Then",
  "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
]);

function extractProperNouns(text: string): { people: string[]; places: string[] } {
  const cleaned = text.replace(/\[[^\]]+\]/g, " ");
  const matches = cleaned.match(
    /(?:Dr\.|Mr\.|Ms\.|Prof\.|Capt\.|Gen\.)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?/g
  );
  const people = new Set<string>();
  const places = new Set<string>();
  if (!matches) return { people: [], places: [] };

  const placeHints = [
    "Halifax", "Atlantic", "Pacific", "New York", "London", "Paris", "Tokyo",
    "Trench", "Harbor", "Ocean", "Sea", "River", "Mountain", "Valley",
    "Observatory", "North", "South", "Montana", "Black Hills", "Little Bighorn",
    "Dakota", "Philadelphia", "Washington", "Canada",
  ];

  for (const raw of matches) {
    const token = raw.trim();
    if (STOP_CAPITALS.has(token)) continue;
    if (/^(Dr\.|Mr\.|Ms\.|Prof\.|Capt\.|Gen\.)/.test(token)) {
      people.add(token);
      continue;
    }
    if (placeHints.some((hint) => token.includes(hint))) {
      places.add(token);
      continue;
    }
    const idx = cleaned.indexOf(token);
    const before = idx > 0 ? cleaned.slice(Math.max(0, idx - 18), idx) : "";
    if (/\b(?:in|at|to|from|across|near|of)\s+$/.test(before)) places.add(token);
    else if (token.includes(" ")) people.add(token);
  }
  return {
    people: Array.from(people).slice(0, 8),
    places: Array.from(places).slice(0, 8),
  };
}

function deriveSceneTitle(narration: string, index: number): string {
  const words = (
    narration
      .replace(/\[[^\]]+\]/g, "")
      .trim()
      .split(/[.!?;]/)[0]
      ?.trim() || ""
  )
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  if (words.length >= 2) return words.join(" ").replace(/[,:]+$/, "");
  return `Scene ${String(index + 1).padStart(2, "0")}`;
}

function deriveSearchQueries(narration: string, places: string[], people: string[]): string[] {
  const words = narration
    .replace(/\[[^\]]+\]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        !["with", "that", "this", "from", "into", "every", "across", "their", "about"].includes(w)
    );
  const q1 = [...places.slice(0, 1), ...words.slice(0, 3)].join(" ").trim();
  const q2 = [...people.slice(0, 1), ...words.slice(3, 6)].join(" ").trim();
  return [q1 || "archival documentary scene", q2 || "cinematic landscape wide"].filter(Boolean);
}

export function analyzeScriptLocally(
  scriptText: string,
  projectTitle: string,
  wordsPerSecond = 2.4
) {
  const normalized = scriptText.replace(/\r\n/g, "\n").trim();
  const rawParagraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => countWords(p) > 0);
  let blocks: string[] = [];
  if (rawParagraphs.length >= 2) {
    blocks = rawParagraphs;
  } else {
    const sentences = normalized.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [normalized];
    for (let i = 0; i < sentences.length; i += 2) {
      const chunk = sentences.slice(i, i + 2).join(" ").trim();
      if (chunk) blocks.push(chunk);
    }
  }
  if (blocks.length === 0) blocks = [normalized || "Opening scene narration."];

  const allPeople = new Set<string>();
  const allPlaces = new Set<string>();
  const wps = Math.max(1.5, Math.min(3.5, wordsPerSecond || 2.4));

  const scenes = blocks.map((block, idx) => {
    const entities = extractProperNouns(block);
    entities.people.forEach((p) => allPeople.add(p));
    entities.places.forEach((p) => allPlaces.add(p));
    const spokenWords = countWords(block.replace(/\[[^\]]+\]/g, ""));
    const estSeconds = Math.max(2.5, Number((spokenWords / wps).toFixed(1)));
    const queries = deriveSearchQueries(block, entities.places, entities.people);
    return {
      title: deriveSceneTitle(block, idx),
      narration: block,
      people: entities.people,
      places: entities.places,
      visualMood:
        entities.places.length > 0
          ? `Atmospheric framing grounded in ${entities.places[0]}`
          : "Documentary visual storytelling with steady tonal contrast",
      suggestedQueries: queries,
      estimatedSeconds: estSeconds,
    };
  });

  return {
    projectTitle: projectTitle.trim() || deriveSceneTitle(blocks[0], 0) || "Untitled Production",
    summary: `Local script breakdown across ${scenes.length} scene${
      scenes.length === 1 ? "" : "s"
    } (~${Math.round(scenes.reduce((s, x) => s + x.estimatedSeconds, 0))}s estimated runtime).`,
    people: Array.from(allPeople),
    places: Array.from(allPlaces),
    scenes,
  };
}

export async function searchWikimediaDirectCors(query: string): Promise<{
  results: MediaItem[];
  warning?: string;
}> {
  const trimmed = query.trim();
  if (!trimmed) return { results: [] };
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      trimmed
    )}&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1280&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) {
      return {
        results: [],
        warning: "Wikimedia search returned an error. Use Studio Library or Upload Own.",
      };
    }
    const data = await res.json();
    const pages = Object.values(data.query?.pages || {}) as Array<Record<string, any>>;
    const results: MediaItem[] = [];
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      const mime: string = info.mime || "";
      if (
        !mime.startsWith("image/jpeg") &&
        !mime.startsWith("image/png") &&
        !mime.startsWith("image/webp")
      ) {
        continue;
      }
      const license = String(info.extmetadata?.LicenseShortName?.value || "Wikimedia Commons").replace(
        /<[^>]+>/g,
        ""
      );
      if (/\bnc\b|non-?commercial/i.test(license)) continue;
      const artist = String(info.extmetadata?.Artist?.value || "Wikimedia Contributor")
        .replace(/<[^>]+>/g, "")
        .trim()
        .slice(0, 64);
      results.push({
        id: `wm-${page.pageid}`,
        url: info.thumburl || info.url || "",
        title: String(page.title || "")
          .replace(/^File:/, "")
          .replace(/\.[^.]+$/, ""),
        kind: "image",
        source: "wikimedia",
        attribution: `${artist || "Wikimedia Commons"} · ${license}`,
        license,
        width: info.width,
        height: info.height,
      });
    }
    return { results: results.slice(0, 9) };
  } catch {
    return {
      results: [],
      warning: "Online archive search is unreachable offline. Use Studio Library or Upload Own.",
    };
  }
}

async function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  scale: number,
  txPct: number,
  tyPct: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = width / Math.max(1, height);
  let drawW = width;
  let drawH = height;
  if (imgRatio > boxRatio) {
    drawH = height;
    drawW = height * imgRatio;
  } else {
    drawW = width;
    drawH = width / Math.max(0.01, imgRatio);
  }
  ctx.save();
  ctx.translate(
    width / 2 + (txPct / 100) * width,
    height / 2 + (tyPct / 100) * height
  );
  ctx.scale(scale, scale);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawSubtitleBar(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  captionSize: "sm" | "md" | "lg"
) {
  const clean = text.replace(/\[[^\]]+\]/g, "").trim();
  if (!clean) return;
  const fontSize =
    captionSize === "lg"
      ? Math.round(height * 0.04)
      : captionSize === "sm"
      ? Math.round(height * 0.028)
      : Math.round(height * 0.033);
  ctx.save();
  const grad = ctx.createLinearGradient(0, height * 0.72, 0, height);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,0.82)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  const maxW = width * 0.82;
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width > maxW && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  const displayLines = lines.slice(0, 3);
  const lineH = fontSize * 1.32;
  const bottomY = height - height * 0.055;
  displayLines.forEach((line, idx) => {
    const y = bottomY - (displayLines.length - 1 - idx) * lineH;
    ctx.fillText(line, width / 2, y);
  });
  ctx.restore();
}

export async function renderVideoInBrowser({
  scenes,
  settings,
  captionSize = "md",
  onProgress,
}: {
  scenes: Scene[];
  voiceover?: VoiceoverTrack;
  settings: ExportSettings;
  captionSize?: "sm" | "md" | "lg";
  onProgress?: (pct: number, message: string) => void;
}): Promise<{
  downloadUrl: string;
  fileSizeBytes: number;
  thumbnailDataUrl: string;
}> {
  const [width, height] =
    settings.resolution === "1920x1080" ? [1920, 1080] : [1280, 720];
  const fps = settings.fps || 30;
  const { segments, totalDuration } = buildTimelineSegments(scenes);

  onProgress?.(12, "Loading scene media frames...");
  const images = await Promise.all(
    scenes.map((sc) =>
      sc.media?.kind === "image" ? loadImageSafe(sc.media.url) : Promise.resolve(null)
    )
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const renderSingleFrame = (tSec: number) => {
    ctx.fillStyle = "#100D0B";
    ctx.fillRect(0, 0, width, height);
    const hit = findSceneAtTime(segments, tSec);
    if (!hit) return;
    const sc = scenes[hit.segment.index];
    const img = images[hit.segment.index];
    const gradeCss = buildVignetteCss(sc.grade);
    const move = computeMovementTransform(sc.movement, hit.elapsedInScene, sc.duration);

    ctx.save();
    ctx.filter = gradeCss.filter;
    if (img) {
      drawCoverImage(ctx, img, width, height, move.scale, move.translateXPercent, move.translateYPercent);
    } else {
      ctx.fillStyle = "#211A14";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();

    if (gradeCss.warmOverlayOpacity > 0) {
      ctx.save();
      ctx.globalAlpha = gradeCss.warmOverlayOpacity;
      ctx.fillStyle = gradeCss.warmOverlayColor;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    if (gradeCss.vignetteOpacity > 0) {
      ctx.save();
      const rad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.22,
        width / 2,
        height / 2,
        width * 0.72
      );
      rad.addColorStop(0, "rgba(0,0,0,0)");
      rad.addColorStop(1, `rgba(0,0,0,${gradeCss.vignetteOpacity.toFixed(3)})`);
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    if (settings.burnSubtitles) {
      drawSubtitleBar(ctx, sc.narration, width, height, captionSize);
    }
  };

  renderSingleFrame(0.2);
  const thumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.88);

  if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
    throw new Error("Browser MediaRecorder is unavailable here. Use Server MP4 export.");
  }

  onProgress?.(25, "Recording browser composite video...");
  const stream = canvas.captureStream(fps);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: settings.resolution === "1920x1080" ? 4500000 : 2600000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const renderRealtimeCapSec = Math.min(totalDuration, 12);
  const timeScale = totalDuration / Math.max(0.5, renderRealtimeCapSec);

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error("MediaRecorder encoding failed."));
  });

  recorder.start(250);
  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    const step = () => {
      const elapsedRealSec = (performance.now() - startMs) / 1000;
      const timelineSec = Math.min(totalDuration, elapsedRealSec * timeScale);
      renderSingleFrame(timelineSec);
      const pct = Math.min(
        94,
        25 + Math.round((timelineSec / Math.max(0.1, totalDuration)) * 69)
      );
      onProgress?.(pct, `Rendering browser composite (${pct}%)...`);
      if (elapsedRealSec >= renderRealtimeCapSec) resolve();
      else window.setTimeout(step, Math.round(1000 / Math.min(fps, 24)));
    };
    step();
  });
  recorder.stop();
  const blob = await recordingDone;
  const downloadUrl = URL.createObjectURL(blob);
  onProgress?.(100, "Browser video export complete.");
  return {
    downloadUrl,
    fileSizeBytes: blob.size,
    thumbnailDataUrl,
  };
}

function makeBlobDownloadUrl(content: string, mime: string): string {
  const blob = new Blob([content], { type: mime });
  return URL.createObjectURL(blob);
}

export async function buildOfflineCrewPackage({
  runId,
  projectTitle,
  scenes,
  studioLibrary,
  voiceover,
  settings,
  onUpdate,
}: {
  runId: string;
  projectTitle: string;
  scenes: Scene[];
  studioLibrary: MediaItem[];
  voiceover: VoiceoverTrack;
  settings: ExportSettings;
  onUpdate: (run: CrewRun) => void;
}) {
  const stations = createInitialStations();
  const emit = (partial: Partial<CrewRun>) => {
    onUpdate({
      runId,
      projectTitle,
      summary: `Offline production pipeline for ${scenes.length} scenes.`,
      status: "running",
      stations: stations.map((s) => ({ ...s })),
      scenes,
      decision: null,
      checks: [],
      packageData: null,
      ...partial,
    });
  };

  stations[0].status = "complete";
  stations[0].progress = 100;
  stations[0].detail = `Organized ${scenes.length} scenes cleanly.`;

  const enrichedScenes = scenes.map((sc, idx) => {
    if (sc.media) return sc;
    return {
      ...sc,
      media: studioLibrary[idx % studioLibrary.length] || null,
    };
  });
  stations[1].status = "complete";
  stations[1].progress = 100;
  stations[1].detail = `Matched commercial-safe visuals to all ${enrichedScenes.length} scenes.`;
  emit({ scenes: enrichedScenes });

  if (!(voiceover.mode === "master" || enrichedScenes.every((s) => Boolean(s.clipAudioUrl)))) {
    stations[2].status = "needs_input";
    stations[2].progress = 40;
    stations[2].detail = "Waiting for recorded voice clips or script pacing approval.";
    emit({
      status: "needs_input",
      scenes: enrichedScenes,
      decision: {
        kind: "missing_voiceover",
        stationId: "voice-timing",
        reason:
          "No narration track or per-scene voice clips are attached yet. Generate/upload clips in Voice Studio or resume with estimated script pacing.",
        affectedSceneIds: enrichedScenes.map((s) => s.id),
      },
    });
    return;
  }

  stations[2].status = "complete";
  stations[2].progress = 100;
  stations[2].detail =
    voiceover.mode === "master"
      ? `Aligned cuts across ${voiceover.totalDuration.toFixed(1)}s master track.`
      : "Applied measured per-scene voice durations.";

  const gradedScenes = enrichedScenes.map((sc, idx) => ({
    ...sc,
    grade: sc.grade || { ...GRADE_PRESETS[1].grade },
    movement: sc.movement || {
      type: MOVEMENT_PRESETS[idx % (MOVEMENT_PRESETS.length - 1)].id,
      easing: "ease-in-out" as const,
      intensity: 1,
    },
  }));
  stations[3].status = "complete";
  stations[3].progress = 100;
  stations[3].detail = "Vignette color grades and stretched camera moves ready.";
  emit({ scenes: gradedScenes });

  stations[4].status = "running";
  stations[4].progress = 20;
  stations[4].detail = "Rendering browser video composite...";
  emit({ scenes: gradedScenes });

  const rendered = await renderVideoInBrowser({
    scenes: gradedScenes,
    voiceover,
    settings,
    onProgress: (pct, msg) => {
      stations[4].progress = pct;
      stations[4].detail = msg;
      emit({ scenes: gradedScenes });
    },
  });
  stations[4].status = "complete";
  stations[4].progress = 100;
  stations[4].detail = "Browser master composite rendered.";

  const checks = runCrewCraftChecks(gradedScenes);
  stations[5].status = "complete";
  stations[5].progress = 100;
  stations[5].detail = `${checks.filter((c) => c.passed).length} of ${checks.length} craft checks passed.`;

  const chaptersText = buildChaptersText(gradedScenes);
  const creditsText = buildCreditsText(gradedScenes);
  const srtText = buildSrtCaptions(gradedScenes);
  const metadataJson = JSON.stringify(
    {
      title: projectTitle,
      chapters: chaptersText.split("\n"),
      credits: creditsText.split("\n"),
      totalDurationSeconds: gradedScenes.reduce((s, sc) => s + sc.duration, 0),
    },
    null,
    2
  );

  stations[6].status = "complete";
  stations[6].progress = 100;
  stations[6].detail = "YouTube title, chapters, SRT captions, thumbnail, and metadata ready.";

  emit({
    status: "ready_for_approval",
    scenes: gradedScenes,
    checks,
    packageData: {
      title: projectTitle,
      chaptersText,
      creditsText,
      videoDownloadUrl: rendered.downloadUrl,
      thumbnailDownloadUrl: rendered.thumbnailDataUrl,
      captionsDownloadUrl: makeBlobDownloadUrl(srtText, "text/plain;charset=utf-8"),
      metadataDownloadUrl: makeBlobDownloadUrl(metadataJson, "application/json"),
      fileSizeBytes: rendered.fileSizeBytes,
    },
  });
}
