import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import fs from "node:fs";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import type {
  CrewRun,
  ExportJob,
  ExportSettings,
  LibraryItem,
  Scene,
  VoiceoverTrack,
} from "./src/types/studio.ts";
import {
  buildChaptersText,
  buildCreditsText,
  buildSrtCaptions,
  createInitialStations,
  runCrewCraftChecks,
} from "./src/utils/crewLogic.ts";
import {
  allocateSceneDurations,
  GRADE_PRESETS,
  MOVEMENT_PRESETS,
} from "./src/utils/reelMath.ts";
import {
  analyzeScriptWithGemini,
  synthesizeVoiceoverWithGemini,
  type TtsVoiceName,
} from "./server/ai.ts";
import { renderProductionWithFfmpeg } from "./server/ffmpegRender.ts";
import { buildSelfContainedOfflineHtml } from "./server/offlineBundle.ts";
import {
  addLibraryItem,
  ARTIFACTS_DIR,
  deleteLibraryItem,
  ensureDataDirs,
  readLibraryItems,
  resolveArtifactFilePath,
  UPLOADS_DIR,
} from "./server/libraryDb.ts";
import { materializeMediaFile, searchCommercialSafeMedia } from "./server/media.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
ensureDataDirs();

const app = express();
app.use(express.json({ limit: "25mb" }));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".bin";
    const safeBase = path
      .basename(file.originalname || "upload", ext)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 32);
    const id = crypto.randomBytes(4).toString("hex");
    cb(null, `${safeBase || "asset"}-${id}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 120 * 1024 * 1024 } });

const crewRuns = new Map<string, CrewRun>();
const exportJobs = new Map<string, ExportJob>();

function pickGradeByPresetId(presetId?: string) {
  const match = GRADE_PRESETS.find((g) => g.id === presetId);
  return { ...(match?.grade || GRADE_PRESETS[1].grade) };
}

function saveTextArtifact(filename: string, content: string): string {
  ensureDataDirs();
  const safeName = path.basename(filename);
  fs.writeFileSync(path.join(ARTIFACTS_DIR, safeName), content, "utf8");
  return `/api/artifacts/${encodeURIComponent(safeName)}`;
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
});

// ---------------------------------------------------------------------------
// Gemini Script Analysis
// ---------------------------------------------------------------------------
app.post("/api/analyze-script", async (req, res) => {
  try {
    const { scriptText, projectTitle, wordsPerSecond, targetSceneCount } =
      req.body || {};
    if (!scriptText || typeof scriptText !== "string") {
      res.status(400).json({ error: "scriptText is required." });
      return;
    }
    const result = await analyzeScriptWithGemini({
      scriptText,
      projectTitle,
      wordsPerSecond: Number(wordsPerSecond) || 2.4,
      targetSceneCount: targetSceneCount ? Number(targetSceneCount) : undefined,
    });
    res.json(result);
  } catch (err) {
    console.error("Script analysis failed:", err);
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : "Failed to analyze script with Gemini.",
    });
  }
});

// ---------------------------------------------------------------------------
// Gemini TTS Voice Synthesis
// ---------------------------------------------------------------------------
app.post("/api/voice/synthesize", async (req, res) => {
  try {
    const { text, voiceName, style, label } = req.body || {};
    if (!text || typeof text !== "string") {
      res.status(400).json({ error: "text is required." });
      return;
    }
    const allowedVoices: TtsVoiceName[] = [
      "Charon",
      "Kore",
      "Fenrir",
      "Puck",
      "Zephyr",
    ];
    const voice = allowedVoices.includes(voiceName)
      ? (voiceName as TtsVoiceName)
      : "Charon";
    const result = await synthesizeVoiceoverWithGemini({
      text,
      voiceName: voice,
      style:
        typeof style === "string" && style.trim() ? style.trim() : undefined,
      labelHint: typeof label === "string" ? label : "voiceover",
    });

    const item: LibraryItem = {
      id: `lib-vo-${crypto.randomBytes(4).toString("hex")}`,
      title: label ? `Voiceover: ${label}` : `Studio Voice (${voice})`,
      fileName: result.fileName,
      kind: "audio",
      source: "studio",
      url: result.url,
      mimeType: "audio/wav",
      badgeText: `TTS · ${voice}`,
      summary: `${result.duration.toFixed(1)}s documentary narration`,
      sizeBytes: result.sizeBytes,
      durationSeconds: result.duration,
      attribution: `Studio Voice (${voice})`,
      createdAt: new Date().toISOString(),
      deletable: true,
    };
    addLibraryItem(item);

    res.json({ ...result, libraryItem: item });
  } catch (err) {
    console.error("Voice synthesis failed:", err);
    const status = Number((err as any)?.status) || 500;
    res.status(status).json({
      error:
        err instanceof Error ? err.message : "Failed to synthesize voiceover.",
    });
  }
});

// ---------------------------------------------------------------------------
// Commercial-Safe Media Search, Proxy & Auto-Match (Wikimedia Commons + LOC)
// ---------------------------------------------------------------------------
app.get("/api/media/proxy", async (req, res) => {
  try {
    const target = String(req.query.url || "").trim();
    if (!target) {
      res.status(400).send("Missing url");
      return;
    }
    const parsed = new URL(target);
    const host = parsed.hostname.toLowerCase();
    const allowed =
      host === "wikimedia.org" ||
      host.endsWith(".wikimedia.org") ||
      host === "loc.gov" ||
      host.endsWith(".loc.gov");
    if (!allowed) {
      res.status(403).send("Host not allowlisted for media proxy");
      return;
    }
    const localPath = await materializeMediaFile(target);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(localPath);
  } catch (err) {
    console.warn("Media proxy failed:", err instanceof Error ? err.message : err);
    res.status(502).send("Upstream image unavailable");
  }
});

app.get("/api/media/search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const payload = await searchCommercialSafeMedia(q);
    res.json(payload);
  } catch (err) {
    console.error("Media search failed:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Media search failed.",
      results: [],
    });
  }
});

app.post("/api/media/auto-match", async (req, res) => {
  try {
    const { scenes } = req.body || {};
    if (!Array.isArray(scenes)) {
      res.status(400).json({ error: "scenes array required." });
      return;
    }
    const usedIds = new Set<string>(
      scenes
        .map((s: Scene) => s.media?.id)
        .filter((id): id is string => Boolean(id))
    );
    const updated: Scene[] = [];
    for (const sc of scenes as Scene[]) {
      const candidateQueries = [
        ...(Array.isArray(sc.suggestedQueries) ? sc.suggestedQueries : []),
        sc.people?.[0] ? `${sc.people[0]} historical` : "",
        sc.places?.[0] ? `${sc.places[0]} historical` : "",
        sc.title,
      ].filter(Boolean);
      let picked = null;
      for (const q of candidateQueries) {
        const search = await searchCommercialSafeMedia(q);
        const match =
          search.results.find((r) => !usedIds.has(r.id)) || search.results[0];
        if (match) {
          usedIds.add(match.id);
          picked = match;
          break;
        }
      }
      updated.push(picked ? { ...sc, media: picked } : sc);
    }
    res.json({ scenes: updated });
  } catch (err) {
    console.error("Auto-match media error:", err);
    res.status(500).json({ error: "Failed to auto-match archive media." });
  }
});

// ---------------------------------------------------------------------------
// Media & Voice Upload
// ---------------------------------------------------------------------------
app.post("/api/media/upload", upload.single("file"), (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No file uploaded." });
      return;
    }
    const url = `/api/artifacts/${encodeURIComponent(file.filename)}`;
    const isVideo = file.mimetype.startsWith("video/");
    const isAudio = file.mimetype.startsWith("audio/");
    const kind = isVideo ? "video" : isAudio ? "audio" : "image";
    const title = file.originalname.replace(/\.[^.]+$/, "");

    const libraryItem: LibraryItem = {
      id: `lib-${crypto.randomBytes(5).toString("hex")}`,
      title,
      fileName: file.originalname,
      kind,
      source: "upload",
      url,
      mimeType: file.mimetype,
      badgeText: isAudio ? "Audio" : isVideo ? "Clip" : "Image",
      summary: "Uploaded production asset",
      sizeBytes: file.size,
      attribution: "Uploaded Production Asset",
      createdAt: new Date().toISOString(),
      deletable: true,
    };
    addLibraryItem(libraryItem);

    res.json({
      url,
      filename: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      libraryItem,
    });
  } catch (err) {
    console.error("Media upload failed:", err);
    res.status(500).json({ error: "Failed to upload file." });
  }
});

// ---------------------------------------------------------------------------
// Studio Library CRUD
// ---------------------------------------------------------------------------
app.get("/api/library", (_req, res) => {
  res.json({ items: readLibraryItems() });
});

app.post("/api/library/upload", upload.single("file"), (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No file uploaded." });
      return;
    }
    const mime = file.mimetype || "application/octet-stream";
    const lower = `${mime} ${file.originalname}`.toLowerCase();
    const kind: LibraryItem["kind"] = lower.includes("video/")
      ? "video"
      : lower.includes("audio/")
      ? "audio"
      : lower.includes("text/") || /\.(txt|md|srt|vtt|json|reel\.json)$/.test(lower)
      ? "document"
      : "image";

    let textContent: string | undefined;
    if (kind === "document") {
      textContent = fs.readFileSync(file.path, "utf8").slice(0, 180000);
    }

    const item: LibraryItem = {
      id: `lib-${crypto.randomBytes(5).toString("hex")}`,
      title: String(req.body?.title || file.originalname.replace(/\.[^.]+$/, "")),
      fileName: file.originalname,
      kind,
      source: "upload",
      url: `/api/artifacts/${encodeURIComponent(file.filename)}`,
      mimeType: mime,
      badgeText: file.originalname.split(".").pop()?.toUpperCase() || kind.toUpperCase(),
      summary: "Saved in studio library",
      sizeBytes: file.size,
      durationSeconds: req.body?.duration ? Number(req.body.duration) : undefined,
      attribution: "Uploaded Studio Asset",
      textContent,
      createdAt: new Date().toISOString(),
      deletable: true,
      loadableProjectJson: file.originalname.toLowerCase().endsWith(".reel.json"),
      loadableScript: /\.(txt|md|srt)$/i.test(file.originalname),
    };
    addLibraryItem(item);
    res.json({ item });
  } catch (err) {
    console.error("Library upload error:", err);
    res.status(500).json({ error: "Library upload failed." });
  }
});

app.post("/api/library/save-document", (req, res) => {
  try {
    const {
      title,
      fileName: rawFileName,
      textContent,
      summary,
      badgeText = "TXT",
      loadableScript = true,
    } = req.body || {};
    if (!textContent || typeof textContent !== "string") {
      res.status(400).json({ error: "textContent is required." });
      return;
    }
    const id = `lib-doc-${crypto.randomBytes(4).toString("hex")}`;
    const safeSlug = String(title || "script")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 32);
    const fileName = rawFileName || `${safeSlug || "document"}-${id}.txt`;
    const url = saveTextArtifact(`${safeSlug || "doc"}-${id}.txt`, textContent);

    const item: LibraryItem = {
      id,
      title: String(title || "Saved Script"),
      fileName,
      kind: "document",
      source: "workspace",
      url,
      mimeType: "text/plain",
      badgeText,
      summary: summary || "Saved Studio Script",
      sizeBytes: Buffer.byteLength(textContent, "utf8"),
      attribution: "Studio Project",
      textContent,
      createdAt: new Date().toISOString(),
      deletable: true,
      loadableScript: Boolean(loadableScript),
    };
    addLibraryItem(item);
    res.json({ item });
  } catch (err) {
    console.error("Save document error:", err);
    res.status(500).json({ error: "Failed to save script to library." });
  }
});

app.delete("/api/library/:id", (req, res) => {
  const ok = deleteLibraryItem(req.params.id);
  res.json({ ok });
});

// ---------------------------------------------------------------------------
// Artifacts Serving (?inline=1 or attachment download)
// ---------------------------------------------------------------------------
app.get("/api/artifacts/:filename", (req, res) => {
  const filePath = resolveArtifactFilePath(req.params.filename);
  if (!filePath) {
    res.status(404).json({ error: "Artifact not found." });
    return;
  }
  const inline = req.query.inline === "1" || req.query.inline === "true";
  if (inline) {
    res.sendFile(filePath);
  } else {
    res.download(filePath, path.basename(filePath));
  }
});

// ---------------------------------------------------------------------------
// Production Crew Pipeline (7 Stations + Human-in-the-Loop)
// ---------------------------------------------------------------------------
async function executeCrewRenderStages({
  run,
  voiceover,
  settings,
  captionSize,
}: {
  run: CrewRun;
  voiceover?: VoiceoverTrack;
  settings: ExportSettings;
  captionSize?: "sm" | "md" | "lg";
}) {
  try {
    run.stations[3].status = "running";
    run.stations[3].progress = 50;
    run.stations[3].detail = "Applying Vignette color look and varied camera motion...";

    const gradedScenes = run.scenes.map((sc, idx) => ({
      ...sc,
      grade: sc.grade || pickGradeByPresetId(undefined),
      movement: sc.movement || {
        type: MOVEMENT_PRESETS[idx % (MOVEMENT_PRESETS.length - 1)].id,
        easing: "ease-in-out" as const,
        intensity: 1,
      },
    }));
    run.scenes = gradedScenes;
    run.stations[3].status = "complete";
    run.stations[3].progress = 100;
    run.stations[3].detail = "Vignette color grades & stretched Ken Burns motion ready.";

    run.stations[4].status = "running";
    run.stations[4].progress = 10;
    run.stations[4].detail = "Starting FFmpeg composite encoder...";

    const rendered = await renderProductionWithFfmpeg({
      scenes: gradedScenes,
      voiceover,
      settings,
      captionSize,
      onProgress: (pct, detail) => {
        run.stations[4].progress = pct;
        run.stations[4].detail = detail;
      },
    });
    run.stations[4].status = "complete";
    run.stations[4].progress = 100;
    run.stations[4].detail = `Master MP4 encoded (${(rendered.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB).`;

    const checks = runCrewCraftChecks(gradedScenes);
    run.checks = checks;
    run.stations[5].status = "complete";
    run.stations[5].progress = 100;
    run.stations[5].detail = `${checks.filter((c) => c.passed).length} of ${checks.length} craft checks passed.`;

    const chaptersText = buildChaptersText(gradedScenes);
    const creditsText = buildCreditsText(gradedScenes);
    const srtText = buildSrtCaptions(gradedScenes);
    const metadataJson = JSON.stringify(
      {
        title: run.projectTitle,
        chapters: chaptersText.split("\n"),
        credits: creditsText.split("\n"),
        totalDurationSeconds: rendered.durationSeconds,
        resolution: settings.resolution,
        fps: settings.fps,
      },
      null,
      2
    );

    const srtUrl = saveTextArtifact(`captions-${run.runId}.srt`, srtText);
    const metaUrl = saveTextArtifact(`youtube-meta-${run.runId}.json`, metadataJson);

    run.stations[6].status = "complete";
    run.stations[6].progress = 100;
    run.stations[6].detail = "Title, chapters, SRT captions, thumbnail, and metadata ready.";

    // Also archive exported video into Studio Library automatically
    addLibraryItem({
      id: `lib-vid-${run.runId}`,
      title: run.projectTitle,
      fileName: rendered.videoFileName,
      kind: "video",
      source: "render",
      url: rendered.videoUrl,
      posterUrl: rendered.thumbnailUrl,
      mimeType: "video/mp4",
      badgeText: "Master MP4",
      summary: `${gradedScenes.length} scenes · ${rendered.durationSeconds.toFixed(1)}s`,
      sizeBytes: rendered.fileSizeBytes,
      durationSeconds: rendered.durationSeconds,
      attribution: "Reel Engine Master",
      createdAt: new Date().toISOString(),
      deletable: true,
    });

    run.packageData = {
      title: run.projectTitle,
      chaptersText,
      creditsText,
      videoDownloadUrl: rendered.videoUrl,
      thumbnailDownloadUrl: rendered.thumbnailUrl,
      captionsDownloadUrl: srtUrl,
      metadataDownloadUrl: metaUrl,
      fileSizeBytes: rendered.fileSizeBytes,
    };
    run.decision = null;
    run.status = "ready_for_approval";
  } catch (err) {
    console.error("Crew render stage error:", err);
    run.status = "error";
    run.error = err instanceof Error ? err.message : "Production pipeline failed.";
    const active = run.stations.find((s) => s.status === "running");
    if (active) {
      active.status = "error";
      active.detail = run.error;
    }
  }
}

app.post("/api/crew/start", async (req, res) => {
  try {
    const {
      scriptText,
      projectTitle,
      wordsPerSecond = 2.4,
      existingScenes,
      voiceoverMode = "none",
      masterAudioUrl,
      masterAudioName,
      masterAudioDuration = 0,
      masterAudioPeaks = [],
      settings,
      captionSize = "md",
    } = req.body || {};

    const runId = `run-${crypto.randomBytes(4).toString("hex")}`;
    const stations = createInitialStations();
    const exportCfg: ExportSettings = {
      resolution: settings?.resolution === "1920x1080" ? "1920x1080" : "1280x720",
      fps: settings?.fps === 24 ? 24 : 30,
      transition: settings?.transition === "cut" ? "cut" : "crossfade",
      burnSubtitles: settings?.burnSubtitles !== false,
    };

    const voiceTrack: VoiceoverTrack = {
      mode: voiceoverMode,
      audioUrl: masterAudioUrl || null,
      fileName: masterAudioName || null,
      totalDuration: Number(masterAudioDuration || 0),
      peaks: Array.isArray(masterAudioPeaks) ? masterAudioPeaks : [],
    };

    let scenes: Scene[] = Array.isArray(existingScenes) ? existingScenes : [];
    const run: CrewRun = {
      runId,
      projectTitle: String(projectTitle || "Untitled Documentary"),
      summary: "Preparing production pipeline...",
      status: "running",
      stations,
      scenes,
      decision: null,
      checks: [],
      packageData: null,
    };
    crewRuns.set(runId, run);
    res.json(run);

    void (async () => {
      try {
        run.stations[0].status = "running";
        run.stations[0].progress = 25;
        if (scenes.length === 0 && scriptText) {
          const analyzed = await analyzeScriptWithGemini({
            scriptText,
            projectTitle,
            wordsPerSecond: Number(wordsPerSecond) || 2.4,
          });
          run.projectTitle = analyzed.projectTitle;
          run.summary = analyzed.summary;
          scenes = analyzed.scenes.map((sc, idx) => ({
            id: `scene-${Date.now()}-${idx}`,
            index: idx,
            title: sc.title,
            narration: sc.narration,
            people: sc.people,
            places: sc.places,
            visualMood: sc.visualMood,
            suggestedQueries: sc.suggestedQueries,
            media: null,
            grade: pickGradeByPresetId(sc.suggestedPresetId),
            movement: {
              type:
                sc.suggestedMovement ||
                MOVEMENT_PRESETS[idx % (MOVEMENT_PRESETS.length - 1)].id,
              easing: "ease-in-out",
              intensity: 1,
            },
            duration: sc.estimatedSeconds,
          }));
        }
        run.scenes = scenes;
        run.stations[0].status = "complete";
        run.stations[0].progress = 100;
        run.stations[0].detail = `Organized ${scenes.length} cohesive visual scenes.`;

        run.stations[1].status = "running";
        run.stations[1].progress = 15;
        const usedIds = new Set<string>(
          scenes
            .map((s) => s.media?.id)
            .filter((id): id is string => Boolean(id))
        );
        for (let i = 0; i < scenes.length; i++) {
          if (!scenes[i].media) {
            const queries =
              scenes[i].suggestedQueries?.length > 0
                ? scenes[i].suggestedQueries
                : [scenes[i].title];
            for (const q of queries) {
              const search = await searchCommercialSafeMedia(q);
              const pick =
                search.results.find((r) => !usedIds.has(r.id)) ||
                search.results[0];
              if (pick) {
                usedIds.add(pick.id);
                scenes[i] = { ...scenes[i], media: pick };
                break;
              }
            }
          }
          run.stations[1].progress = Math.round(
            ((i + 1) / Math.max(1, scenes.length)) * 100
          );
        }
        run.scenes = scenes;

        const missingMedia = scenes.filter((s) => !s.media);
        if (missingMedia.length > 0) {
          run.stations[1].status = "needs_input";
          run.stations[1].detail = `${missingMedia.length} scene(s) need visual media attached.`;
          run.status = "needs_input";
          run.decision = {
            kind: "missing_media",
            stationId: "media-finder",
            reason: `Could not auto-match commercial-safe archive plates for ${missingMedia.length} scene(s).`,
            affectedSceneIds: missingMedia.map((s) => s.id),
          };
          return;
        }
        run.stations[1].status = "complete";
        run.stations[1].progress = 100;
        run.stations[1].detail = `Matched verified visuals to all ${scenes.length} scenes.`;

        const hasMaster =
          voiceTrack.mode === "master" && Boolean(voiceTrack.audioUrl);
        const hasAllClips =
          scenes.length > 0 && scenes.every((s) => Boolean(s.clipAudioUrl));

        if (!hasMaster && !hasAllClips) {
          run.stations[2].status = "needs_input";
          run.stations[2].progress = 40;
          run.stations[2].detail =
            "Waiting for voiceover audio or script pacing approval.";
          run.status = "needs_input";
          run.decision = {
            kind: "missing_voiceover",
            stationId: "voice-timing",
            reason:
              "No narration track or per-scene voice clips are attached yet. Synthesize/upload clips in Voice Studio or resume with estimated script pacing.",
            affectedSceneIds: scenes.map((s) => s.id),
          };
          return;
        }

        if (hasMaster && voiceTrack.totalDuration > 0) {
          const allocated = allocateSceneDurations(
            scenes,
            voiceTrack.totalDuration
          );
          run.scenes = scenes.map((sc, i) => ({
            ...sc,
            duration: allocated[i] ?? sc.duration,
          }));
        }
        run.stations[2].status = "complete";
        run.stations[2].progress = 100;
        run.stations[2].detail = hasMaster
          ? `Aligned cuts across ${voiceTrack.totalDuration.toFixed(1)}s master track.`
          : "Applied measured per-scene voiceover clip durations.";

        await executeCrewRenderStages({
          run,
          voiceover: voiceTrack,
          settings: exportCfg,
          captionSize,
        });
      } catch (err) {
        console.error("Crew pipeline error:", err);
        run.status = "error";
        run.error =
          err instanceof Error
            ? err.message
            : "Crew pipeline encountered an error.";
      }
    })();
  } catch (err) {
    console.error("Crew start failed:", err);
    res.status(500).json({ error: "Could not start production crew." });
  }
});

app.get("/api/crew/:runId", (req, res) => {
  const run = crewRuns.get(req.params.runId);
  if (!run) {
    res.status(404).json({ error: "Crew run not found." });
    return;
  }
  res.json(run);
});

app.post("/api/crew/:runId/resolve", async (req, res) => {
  const run = crewRuns.get(req.params.runId);
  if (!run) {
    res.status(404).json({ error: "Crew run not found." });
    return;
  }
  const { action, scenes: updatedScenesPayload, sceneId, media, voiceover, settings, captionSize } =
    req.body || {};
  run.status = "running";
  run.decision = null;

  if (action === "use_script_timing") {
    run.stations[2].status = "complete";
    run.stations[2].progress = 100;
    run.stations[2].detail = "Resumed using estimated script reading cadence.";
  } else if (action === "apply_voice_pieces" && Array.isArray(updatedScenesPayload)) {
    run.scenes = updatedScenesPayload;
    run.stations[2].status = "complete";
    run.stations[2].progress = 100;
    run.stations[2].detail = "Applied measured voiceover clips to scenes.";
  } else if (action === "assign_scene_media" && sceneId && media) {
    run.scenes = run.scenes.map((sc) =>
      sc.id === sceneId ? { ...sc, media } : sc
    );
    run.stations[1].status = "complete";
    run.stations[1].progress = 100;
  } else if (action === "approve_fallback") {
    run.stations[1].status = "complete";
    run.stations[1].progress = 100;
  }

  res.json(run);

  const voiceTrack: VoiceoverTrack = voiceover || {
    mode: run.scenes.every((s) => Boolean(s.clipAudioUrl)) ? "per-scene" : "none",
    fileName: null,
    audioUrl: null,
    totalDuration: 0,
    peaks: [],
  };
  const exportCfg: ExportSettings = {
    resolution:
      settings?.resolution === "1920x1080" ? "1920x1080" : "1280x720",
    fps: settings?.fps === 24 ? 24 : 30,
    transition: settings?.transition === "cut" ? "cut" : "crossfade",
    burnSubtitles: settings?.burnSubtitles !== false,
  };

  void executeCrewRenderStages({
    run,
    voiceover: voiceTrack,
    settings: exportCfg,
    captionSize: captionSize || "md",
  });
});

app.post("/api/crew/:runId/approve", (req, res) => {
  const run = crewRuns.get(req.params.runId);
  if (!run) {
    res.status(404).json({ error: "Crew run not found." });
    return;
  }
  run.status = "approved";
  res.json(run);
});

// ---------------------------------------------------------------------------
// Direct Export MP4 Job (Preview & Export Stage)
// ---------------------------------------------------------------------------
app.post("/api/export", async (req, res) => {
  try {
    const {
      projectTitle,
      scenes,
      voiceoverMode,
      masterAudioUrl,
      settings,
      captionSize = "md",
    } = req.body || {};
    if (!Array.isArray(scenes) || scenes.length === 0) {
      res.status(400).json({ error: "No scenes supplied for export." });
      return;
    }
    const jobId = `job-${crypto.randomBytes(4).toString("hex")}`;
    const job: ExportJob = {
      jobId,
      status: "queued",
      progress: 5,
      message: "Queuing FFmpeg export job...",
    };
    exportJobs.set(jobId, job);
    res.json(job);

    const exportCfg: ExportSettings = {
      resolution:
        settings?.resolution === "1920x1080" ? "1920x1080" : "1280x720",
      fps: settings?.fps === 24 ? 24 : 30,
      transition: settings?.transition === "cut" ? "cut" : "crossfade",
      burnSubtitles: settings?.burnSubtitles !== false,
    };

    const voiceTrack: VoiceoverTrack = {
      mode: voiceoverMode || "none",
      fileName: null,
      audioUrl: masterAudioUrl || null,
      totalDuration: 0,
      peaks: [],
    };

    void (async () => {
      try {
        job.status = "rendering";
        const result = await renderProductionWithFfmpeg({
          scenes,
          voiceover: voiceTrack,
          settings: exportCfg,
          captionSize,
          onProgress: (pct, detail) => {
            job.progress = pct;
            job.message = detail;
          },
        });
        job.status = "complete";
        job.progress = 100;
        job.message = "Master MP4 export complete.";
        job.downloadUrl = result.videoUrl;
        job.thumbnailDownloadUrl = result.thumbnailUrl;
        job.fileSizeBytes = result.fileSizeBytes;

        addLibraryItem({
          id: `lib-exp-${jobId}`,
          title: String(projectTitle || "Exported Production"),
          fileName: result.videoFileName,
          kind: "video",
          source: "render",
          url: result.videoUrl,
          posterUrl: result.thumbnailUrl,
          mimeType: "video/mp4",
          badgeText: "Master MP4",
          summary: `${scenes.length} scenes · ${result.durationSeconds.toFixed(1)}s`,
          sizeBytes: result.fileSizeBytes,
          durationSeconds: result.durationSeconds,
          attribution: "Reel Engine Master",
          createdAt: new Date().toISOString(),
          deletable: true,
        });
      } catch (err) {
        console.error("Export FFmpeg error:", err);
        job.status = "error";
        job.error = err instanceof Error ? err.message : "FFmpeg export failed.";
        job.message = job.error;
      }
    })();
  } catch (err) {
    console.error("Export request error:", err);
    res.status(500).json({ error: "Failed to initiate export." });
  }
});

app.get("/api/export/:jobId", (req, res) => {
  const job = exportJobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: "Export job not found." });
    return;
  }
  res.json(job);
});

// ---------------------------------------------------------------------------
// Offline Bundle Fallback Endpoint (Settings Stage)
// ---------------------------------------------------------------------------
app.get("/api/offline-bundle", (req, res) => {
  try {
    const html = buildSelfContainedOfflineHtml();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (req.query.raw !== "1") {
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="reel-engine-offline.html"'
      );
    }
    res.send(html);
  } catch (err) {
    console.error("Offline bundle build error:", err);
    res.status(500).json({ error: "Failed to build offline HTML bundle." });
  }
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware or Static Production Serving
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  const PORT = Number(process.env.PORT || 3000);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Reel Engine Studio server running at http://localhost:${PORT}`);
  });
}

startServer();
