import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type {
  ExportSettings,
  Scene,
  VignetteGrade,
  VoiceoverTrack,
} from "../src/types/studio.ts";
import { buildTimelineSegments } from "../src/utils/reelMath.ts";
import { ARTIFACTS_DIR, CACHE_DIR, ensureDataDirs } from "./libraryDb.ts";
import { materializeMediaFile } from "./media.ts";

const execFileAsync = promisify(execFile);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function buildFfmpegGradeFilter(grade: VignetteGrade): string {
  const filters: string[] = [];
  const brightness = clamp(((grade.exposure || 0) / 100) * 0.75, -0.35, 0.35);
  const contrast = clamp((grade.contrast ?? 100) / 100, 0.5, 1.8);
  const saturation = clamp((grade.saturation ?? 100) / 100, 0, 2.0);
  filters.push(
    `eq=brightness=${brightness.toFixed(3)}:contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}`
  );

  const temp = clamp((grade.warmth ?? 0) / 50, -1, 1);
  const tint = clamp(grade.tintStrength ?? 0.1, 0, 0.5);
  if (Math.abs(temp) > 0.02 || tint > 0.05) {
    const strength = clamp(Math.abs(temp) * 0.24 + tint * 0.22, 0, 0.38);
    if (temp >= 0) {
      filters.push(
        `colorbalance=rm=${strength.toFixed(3)}:gm=${(strength * 0.35).toFixed(3)}:bm=${(-strength * 0.65).toFixed(3)}:rh=${(strength * 0.6).toFixed(3)}:bh=${(-strength * 0.5).toFixed(3)}`
      );
    } else {
      filters.push(
        `colorbalance=rm=${(-strength * 0.55).toFixed(3)}:bm=${strength.toFixed(3)}:bs=${(strength * 0.6).toFixed(3)}`
      );
    }
  }

  const vig = clamp((grade.vignette ?? 25) / 100, 0, 1);
  if (vig > 0.04) {
    const angle = (0.28 + vig * 0.72).toFixed(3);
    filters.push(`vignette=angle=${angle}`);
  }

  return filters.join(",");
}

function formatAssTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
  return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function splitCaptionPhraseChunks(text: string): string[] {
  const clean = text.replace(/\[[^\]]+\]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  if (words.length <= 12) return [clean];
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 10) {
    chunks.push(words.slice(i, i + 10).join(" "));
  }
  return chunks;
}

function buildAssSubtitleContent(
  scenes: Scene[],
  width: number,
  height: number,
  fadeOverlapSec: number,
  captionSize: "sm" | "md" | "lg" = "md"
): string {
  const fontSize =
    captionSize === "lg"
      ? Math.round(height * 0.045)
      : captionSize === "sm"
      ? Math.round(height * 0.032)
      : Math.round(height * 0.038);

  const header = `[Script Info]
Title: Reel Engine Captions
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,${fontSize},&H00FFFFFF,&H000000FF,&H80000000,&HB0120E0A,1,0,0,0,100,100,0,0,3,6,0,2,72,72,${Math.round(height * 0.055)},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events: string[] = [];
  let cursor = 0;
  scenes.forEach((sc, idx) => {
    const dur = Math.max(1.2, sc.duration || 4);
    const effectiveAdvance = idx < scenes.length - 1 ? Math.max(0.5, dur - fadeOverlapSec) : dur;
    const phrases = splitCaptionPhraseChunks(sc.narration);
    if (phrases.length > 0) {
      const totalChars = phrases.reduce((sum, p) => sum + p.length, 0);
      let localCursor = cursor;
      phrases.forEach((phrase, pIdx) => {
        const share = phrase.length / Math.max(1, totalChars);
        const phraseDur = share * dur;
        const start = localCursor;
        const end =
          pIdx === phrases.length - 1
            ? cursor + dur - (idx < scenes.length - 1 ? fadeOverlapSec * 0.45 : 0.08)
            : localCursor + phraseDur;
        localCursor += phraseDur;
        const safeText = phrase.replace(/[{}]/g, "").replace(/\n/g, " ");
        events.push(
          `Dialogue: 0,${formatAssTime(start)},${formatAssTime(Math.max(start + 0.4, end))},Default,,0,0,0,,{\\fad(120,120)}${safeText}`
        );
      });
    }
    cursor += effectiveAdvance;
  });

  return header + events.join("\n") + "\n";
}

async function renderSingleSceneClip({
  scene,
  index,
  width,
  height,
  fps,
  workDir,
}: {
  scene: Scene;
  index: number;
  width: number;
  height: number;
  fps: number;
  workDir: string;
}): Promise<string> {
  const duration = Math.max(1.2, Number((scene.duration || 4).toFixed(2)));
  const outClip = path.join(workDir, `scene-${index}.mp4`);

  const fallbackImg = path.resolve(process.cwd(), "public/studio-assets/halifax-harbor.jpg");
  let localMedia: string;
  try {
    localMedia = scene.media?.url
      ? await materializeMediaFile(scene.media.url)
      : fallbackImg;
  } catch {
    localMedia = fallbackImg;
  }

  const gradeFilter = buildFfmpegGradeFilter(scene.grade);

  if (scene.media?.kind === "video") {
    const vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=${fps},${gradeFilter},format=yuv420p`;
    await execFileAsync("ffmpeg", [
      "-y",
      "-stream_loop",
      "-1",
      "-i",
      localMedia,
      "-t",
      duration.toFixed(2),
      "-vf",
      vf,
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "19",
      outClip,
    ]);
    return outClip;
  }

  // First normalize/cover-crop source image to high-res oversampled canvas (2x output) for razor-sharp subpixel Ken Burns!
  const workW = width * 2;
  const workH = height * 2;
  const prepImg = path.join(workDir, `prep-${index}.png`);
  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    localMedia,
    "-vf",
    `scale=${workW}:${workH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${workW}:${workH}:(iw-${workW})/2:(ih-${workH})*0.30`,
    "-frames:v",
    "1",
    prepImg,
  ]);

  const frames = Math.max(fps, Math.round(duration * fps));
  const k = clamp(scene.movement?.intensity ?? 1, 0.25, 2.0);
  const moveType = scene.movement?.type || "push-in";
  // Smooth ease-in-out progress p in [0, 1] across frames
  const easeExpr =
    scene.movement?.easing === "linear"
      ? `(on/${frames})`
      : scene.movement?.easing === "ease-out"
      ? `(1-pow(1-min(1,on/${frames}),2.2))`
      : `(0.5*(1-cos(PI*min(1,on/${frames}))))`;

  let zExpr = "1.02";
  let xExpr = `iw/2-(iw/zoom/2)`;
  let yExpr = `ih/2-(ih/zoom/2)`;

  switch (moveType) {
    case "push-in": {
      const delta = (0.14 * k).toFixed(4);
      zExpr = `1.00+${delta}*${easeExpr}`;
      break;
    }
    case "pull-out": {
      const delta = (0.14 * k).toFixed(4);
      zExpr = `${(1 + 0.14 * k).toFixed(4)}-${delta}*${easeExpr}`;
      break;
    }
    case "pan-left": {
      const zVal = (1.1 + 0.04 * k).toFixed(4);
      zExpr = zVal;
      xExpr = `(iw-iw/zoom)*(0.82-0.64*${easeExpr})`;
      break;
    }
    case "pan-right": {
      const zVal = (1.1 + 0.04 * k).toFixed(4);
      zExpr = zVal;
      xExpr = `(iw-iw/zoom)*(0.18+0.64*${easeExpr})`;
      break;
    }
    case "drift": {
      const delta = (0.09 * k).toFixed(4);
      zExpr = `1.04+${delta}*${easeExpr}`;
      xExpr = `(iw-iw/zoom)*(0.30+0.40*${easeExpr})`;
      yExpr = `(ih-ih/zoom)*(0.65-0.30*${easeExpr})`;
      break;
    }
    case "static":
    default:
      zExpr = "1.01";
      break;
  }

  const vf = [
    `zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${frames}:s=${width}x${height}:fps=${fps}`,
    gradeFilter,
    "unsharp=3:3:0.35:3:3:0.0",
    "format=yuv420p",
  ].join(",");

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-i",
      prepImg,
      "-vf",
      vf,
      "-t",
      duration.toFixed(2),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "19",
      outClip,
    ],
    { maxBuffer: 1024 * 1024 * 8 }
  );

  return outClip;
}

async function buildCombinedAudioTrack({
  scenes,
  voiceover,
  fadeOverlapSec,
  workDir,
}: {
  scenes: Scene[];
  voiceover?: VoiceoverTrack;
  fadeOverlapSec: number;
  workDir: string;
}): Promise<string | null> {
  if (!voiceover || voiceover.mode === "none") {
    // Check if scenes still carry per-scene clipAudioUrl
    const hasClips = scenes.some((s) => Boolean(s.clipAudioUrl));
    if (!hasClips) return null;
  }

  if (voiceover?.mode === "master" && voiceover.audioUrl) {
    try {
      const masterPath = await materializeMediaFile(voiceover.audioUrl);
      const outAudio = path.join(workDir, "master-audio.m4a");
      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        masterPath,
        "-af",
        "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        outAudio,
      ]);
      return outAudio;
    } catch {
      return null;
    }
  }

  // Per-scene clips: align each clip cleanly to scene start timestamps (matching xfade timeline!)
  const hasAnyClip = scenes.some((s) => Boolean(s.clipAudioUrl));
  if (!hasAnyClip) return null;

  const inputs: string[] = [];
  const filterParts: string[] = [];
  const mixLabels: string[] = [];
  let cursorMs = 0;

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const dur = Math.max(1.2, sc.duration || 4);
    if (sc.clipAudioUrl) {
      try {
        const clipPath = await materializeMediaFile(sc.clipAudioUrl);
        const inputIdx = Math.floor(inputs.length / 2);
        inputs.push("-i", clipPath);
        const delayMs = Math.max(0, Math.round(cursorMs));
        const label = `a${inputIdx}`;
        filterParts.push(
          `[${inputIdx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs},apad=pad_dur=0.2[${label}]`
        );
        mixLabels.push(`[${label}]`);
      } catch {
        // skip unreadable clip
      }
    }
    const step = i < scenes.length - 1 ? Math.max(0.5, dur - fadeOverlapSec) : dur;
    cursorMs += step * 1000;
  }

  if (inputs.length === 0 || mixLabels.length === 0) return null;

  const outAudio = path.join(workDir, "clips-audio.m4a");
  const filterComplex =
    mixLabels.length === 1
      ? `${filterParts[0].replace(/\[[^\]]+\]$/, "[raw]")};[raw]loudnorm=I=-16:TP=-1.5:LRA=11[outa]`
      : `${filterParts.join(";")};${mixLabels.join("")}amix=inputs=${mixLabels.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[outa]`;

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      ...inputs,
      "-filter_complex",
      filterComplex,
      "-map",
      "[outa]",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      outAudio,
    ],
    { maxBuffer: 1024 * 1024 * 8 }
  );

  return outAudio;
}

export async function renderProductionWithFfmpeg({
  scenes,
  voiceover,
  settings,
  captionSize = "md",
  onProgress,
}: {
  scenes: Scene[];
  voiceover?: VoiceoverTrack;
  settings: ExportSettings;
  captionSize?: "sm" | "md" | "lg";
  onProgress?: (progress: number, detail: string) => void;
}): Promise<{
  videoFileName: string;
  videoUrl: string;
  thumbnailFileName: string;
  thumbnailUrl: string;
  fileSizeBytes: number;
  durationSeconds: number;
}> {
  ensureDataDirs();
  if (!scenes || scenes.length === 0) {
    throw new Error("Cannot render video without scenes.");
  }

  const jobHash = crypto.randomBytes(5).toString("hex");
  const workDir = path.join(CACHE_DIR, `render-${jobHash}`);
  fs.mkdirSync(workDir, { recursive: true });

  const [width, height] =
    settings.resolution === "1920x1080" ? [1920, 1080] : [1280, 720];
  const fps = settings.fps === 24 ? 24 : 30;
  const minSceneDur = Math.min(...scenes.map((s) => Math.max(1.2, s.duration || 4)));
  const fadeOverlapSec =
    settings.transition === "crossfade" && scenes.length > 1
      ? Math.min(0.6, Math.max(0.25, minSceneDur * 0.25))
      : 0;

  try {
    const clipPaths: string[] = [];
    for (let i = 0; i < scenes.length; i++) {
      const pct = Math.round(10 + (i / scenes.length) * 55);
      onProgress?.(pct, `Rendering Scene ${i + 1}/${scenes.length}: ${scenes[i].title}...`);
      const clip = await renderSingleSceneClip({
        scene: scenes[i],
        index: i,
        width,
        height,
        fps,
        workDir,
      });
      clipPaths.push(clip);
    }

    onProgress?.(68, "Assembling timeline transitions & color pass...");

    const assembledVideo = path.join(workDir, "assembled-silent.mp4");
    if (clipPaths.length === 1) {
      fs.copyFileSync(clipPaths[0], assembledVideo);
    } else if (fadeOverlapSec > 0) {
      // Crossfade sequence with xfade
      const inputs: string[] = [];
      clipPaths.forEach((cp) => inputs.push("-i", cp));
      const filterChains: string[] = [];
      let offset = Math.max(0.5, (scenes[0].duration || 4) - fadeOverlapSec);
      let prevLabel = "[0:v]";

      for (let i = 1; i < clipPaths.length; i++) {
        const outLabel = i === clipPaths.length - 1 ? "[vout]" : `[v${i}]`;
        filterChains.push(
          `${prevLabel}[${i}:v]xfade=transition=fade:duration=${fadeOverlapSec.toFixed(
            2
          )}:offset=${offset.toFixed(2)}${outLabel}`
        );
        prevLabel = outLabel;
        offset += Math.max(0.5, (scenes[i].duration || 4) - fadeOverlapSec);
      }

      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          ...inputs,
          "-filter_complex",
          filterChains.join(";"),
          "-map",
          "[vout]",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "18",
          "-pix_fmt",
          "yuv420p",
          assembledVideo,
        ],
        { maxBuffer: 1024 * 1024 * 8 }
      );
    } else {
      // Hard documentary cuts via concat demuxer
      const concatListPath = path.join(workDir, "concat.txt");
      fs.writeFileSync(
        concatListPath,
        clipPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
        "utf8"
      );
      await execFileAsync("ffmpeg", [
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        concatListPath,
        "-c",
        "copy",
        assembledVideo,
      ]);
    }

    onProgress?.(82, "Mixing broadcast audio & documentary captions...");

    const mixedAudio = await buildCombinedAudioTrack({
      scenes,
      voiceover,
      fadeOverlapSec,
      workDir,
    });

    const videoFileName = `reel-engine-${jobHash}.mp4`;
    const finalVideoPath = path.join(ARTIFACTS_DIR, videoFileName);

    let subtitleFilterArg: string | null = null;
    if (settings.burnSubtitles) {
      const assPath = path.join(workDir, "captions.ass");
      fs.writeFileSync(
        assPath,
        buildAssSubtitleContent(scenes, width, height, fadeOverlapSec, captionSize),
        "utf8"
      );
      // Escape colon/backslash cleanly for FFmpeg filter string
      const escapedAssPath = assPath.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
      subtitleFilterArg = `ass=${escapedAssPath}`;
    }

    const finalArgs: string[] = ["-y", "-i", assembledVideo];
    if (mixedAudio) {
      finalArgs.push("-i", mixedAudio);
    } else {
      // Include silent stereo audio track so YouTube & media players handle container consistently
      finalArgs.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000");
    }

    if (subtitleFilterArg) {
      finalArgs.push("-vf", subtitleFilterArg, "-c:v", "libx264", "-preset", "medium", "-crf", "19");
    } else {
      finalArgs.push("-c:v", "copy");
    }

    finalArgs.push(
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-af",
      "apad",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      finalVideoPath
    );

    await execFileAsync("ffmpeg", finalArgs, { maxBuffer: 1024 * 1024 * 8 });

    onProgress?.(94, "Extracting graded YouTube thumbnail...");
    const thumbnailFileName = `thumb-${jobHash}.jpg`;
    const thumbnailPath = path.join(ARTIFACTS_DIR, thumbnailFileName);
    await execFileAsync("ffmpeg", [
      "-y",
      "-ss",
      "1.2",
      "-i",
      finalVideoPath,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      thumbnailPath,
    ]);

    const stat = fs.statSync(finalVideoPath);
    const { totalDuration } = buildTimelineSegments(scenes);
    onProgress?.(100, "Master MP4 ready.");

    return {
      videoFileName,
      videoUrl: `/api/artifacts/${encodeURIComponent(videoFileName)}`,
      thumbnailFileName,
      thumbnailUrl: `/api/artifacts/${encodeURIComponent(thumbnailFileName)}`,
      fileSizeBytes: stat.size,
      durationSeconds: totalDuration,
    };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
}
