import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ARTIFACTS_DIR, CACHE_DIR, ensureDataDirs } from "./libraryDb.ts";

let aiClient: GoogleGenAI | null = null;
let ttsAiClient: GoogleGenAI | null = null;

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not configured in server environment secrets."
    );
  }
  return key;
}

export function getAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
    });
  }
  return aiClient;
}

export function getTtsAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!ttsAiClient) {
    ttsAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
    });
  }
  return ttsAiClient;
}

export interface AnalyzedSceneOutput {
  title: string;
  narration: string;
  people: string[];
  places: string[];
  visualMood: string;
  suggestedQueries: string[];
  estimatedSeconds: number;
  suggestedPresetId?: string;
  suggestedMovement?: "push-in" | "pull-out" | "pan-left" | "pan-right" | "drift" | "static";
}

export interface ScriptAnalysisOutput {
  projectTitle: string;
  summary: string;
  people: string[];
  places: string[];
  scenes: AnalyzedSceneOutput[];
}

export async function analyzeScriptWithGemini({
  scriptText,
  projectTitle,
  wordsPerSecond = 2.4,
  targetSceneCount,
}: {
  scriptText: string;
  projectTitle?: string;
  wordsPerSecond?: number;
  targetSceneCount?: number;
}): Promise<ScriptAnalysisOutput> {
  const trimmed = scriptText.trim();
  if (!trimmed) {
    throw new Error("Script text is empty.");
  }

  const ai = getAiClient();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const isLongTranscript = wordCount > 550;
  const desiredCount = targetSceneCount
    ? Math.max(3, Math.min(16, targetSceneCount))
    : isLongTranscript
    ? 8
    : Math.max(3, Math.min(8, Math.ceil(wordCount / 75)));

  const prompt = [
    "You are an Emmy-winning documentary film director and script supervisor for Reel Engine, a Script-to-YouTube production studio.",
    `Target speaking pace: ${wordsPerSecond.toFixed(1)} words/second.`,
    projectTitle?.trim()
      ? `Suggested project title: "${projectTitle.trim()}". Refine or preserve it if fitting.`
      : "Invent a compelling documentary YouTube title.",
    isLongTranscript
      ? [
          `The user provided a long transcript/source (${wordCount} words).`,
          `Distill and adapt it into a cohesive, taut ${desiredCount}-scene YouTube documentary mini-film (~65 to 120 seconds total runtime, roughly 20-35 spoken words per scene) that preserves the historical facts, key quotes/turning points, emotional arc, and nuance of the entire script without losing any pivotal beat.`,
          "Write crisp, vivid spoken narration for each scene (clean prose ready for voiceover; no timestamps like [44:56] or speaker labels).",
        ].join(" ")
      : [
          `Segment this script into ${desiredCount} cohesive documentary visual scenes (or preserve natural paragraph beats).`,
          "Keep narration faithful to the author's wording (preserving optional sound cues like [SFX: ...] or [MUSIC: ...]).",
        ].join(" "),
    "For EACH scene:",
    "- title: concise 3-6 word chapter headline",
    "- narration: spoken voiceover copy (20-65 words per scene for optimal pacing)",
    "- people: notable historical figures / characters featured in that scene",
    "- places: specific locations / landmarks / regions featured",
    "- visualMood: cinematographer lighting, composition, and era texture note",
    "- suggestedQueries: 2 concrete public-domain / archival image search queries suitable for Wikimedia Commons or Library of Congress (e.g., specific historical person portraits, specific locations, archival maps, era engravings or landscapes — avoid abstract phrases)",
    "- estimatedSeconds: spoken word duration based on wordsPerSecond (min 4.0s)",
    "- suggestedPresetId: one of [warm-doc, archival, noir, cobalt, emerald, natural]",
    "- suggestedMovement: one of [push-in, pull-out, pan-left, pan-right, drift] — alternate movements cleanly across adjacent scenes!",
    "",
    "SOURCE SCRIPT:",
    trimmed.slice(0, 90000),
  ].join("\n");

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          projectTitle: { type: Type.STRING },
          summary: { type: Type.STRING },
          people: { type: Type.ARRAY, items: { type: Type.STRING } },
          places: { type: Type.ARRAY, items: { type: Type.STRING } },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                narration: { type: Type.STRING },
                people: { type: Type.ARRAY, items: { type: Type.STRING } },
                places: { type: Type.ARRAY, items: { type: Type.STRING } },
                visualMood: { type: Type.STRING },
                suggestedQueries: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                estimatedSeconds: { type: Type.NUMBER },
                suggestedPresetId: { type: Type.STRING },
                suggestedMovement: { type: Type.STRING },
              },
              required: [
                "title",
                "narration",
                "people",
                "places",
                "visualMood",
                "suggestedQueries",
                "estimatedSeconds",
                "suggestedPresetId",
                "suggestedMovement",
              ],
            },
          },
        },
        required: ["projectTitle", "summary", "people", "places", "scenes"],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response while analyzing the script.");
  }

  const parsed = JSON.parse(rawText) as ScriptAnalysisOutput;
  if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
    throw new Error("Gemini did not produce any scenes for this script.");
  }

  const movements = ["push-in", "pan-right", "drift", "pull-out", "pan-left"] as const;
  const presets = ["archival", "warm-doc", "noir", "cobalt", "emerald", "natural"];

  const normalizedScenes: AnalyzedSceneOutput[] = parsed.scenes.map((sc, idx) => {
    const cleanNarr = String(sc.narration || "").trim();
    const spokenWords = cleanNarr.replace(/\[[^\]]+\]/g, " ").split(/\s+/).filter(Boolean).length;
    const computedSec = Math.max(
      3.5,
      Number((spokenWords / Math.max(1.5, Math.min(3.5, wordsPerSecond))).toFixed(1))
    );
    const mvCandidate = sc.suggestedMovement as AnalyzedSceneOutput["suggestedMovement"];
    const chosenMove =
      mvCandidate && ["push-in", "pull-out", "pan-left", "pan-right", "drift", "static"].includes(mvCandidate)
        ? mvCandidate
        : movements[idx % movements.length];

    const presetCandidate = sc.suggestedPresetId;
    const chosenPreset =
      presetCandidate && presets.includes(presetCandidate)
        ? presetCandidate
        : presets[idx % presets.length];

    return {
      title: String(sc.title || `Scene ${idx + 1}`).trim(),
      narration: cleanNarr,
      people: Array.isArray(sc.people) ? sc.people.filter(Boolean) : [],
      places: Array.isArray(sc.places) ? sc.places.filter(Boolean) : [],
      visualMood: String(sc.visualMood || "Cinematic documentary framing").trim(),
      suggestedQueries:
        Array.isArray(sc.suggestedQueries) && sc.suggestedQueries.length > 0
          ? sc.suggestedQueries.filter(Boolean).slice(0, 3)
          : [String(sc.title || "historical documentary landscape")],
      estimatedSeconds: Math.max(3.5, Number(sc.estimatedSeconds || computedSec)),
      suggestedPresetId: chosenPreset,
      suggestedMovement: chosenMove,
    };
  });

  return {
    projectTitle: String(parsed.projectTitle || projectTitle || "Untitled Documentary").trim(),
    summary: String(parsed.summary || "").trim(),
    people: Array.isArray(parsed.people) ? parsed.people.filter(Boolean) : [],
    places: Array.isArray(parsed.places) ? parsed.places.filter(Boolean) : [],
    scenes: normalizedScenes,
  };
}

export type TtsVoiceName = "Charon" | "Kore" | "Fenrir" | "Puck" | "Zephyr";

function getWavDurationFromBuffer(wav: Buffer): number {
  if (wav.length < 44) return 4;
  // Parse WAV header: channels at 22 (uint16), sampleRate at 24 (uint32), byteRate at 28 (uint32)
  const byteRate = wav.readUInt32LE(28);
  let dataSize = wav.length - 44;
  // Scan subchunks safely in case metadata subchunks precede 'data'
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const chunkId = wav.toString("ascii", offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    if (chunkId === "data") {
      dataSize = Math.min(chunkSize, wav.length - (offset + 8));
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  if (byteRate <= 0) return 4;
  return Math.max(0.8, Number((dataSize / byteRate).toFixed(2)));
}

function buildWavPeaksFromBuffer(wav: Buffer, barCount = 80): number[] {
  if (wav.length <= 44) return Array.from({ length: barCount }, () => 0.45);
  const pcmOffset = 44;
  const totalSamples = Math.floor((wav.length - pcmOffset) / 2);
  if (totalSamples <= 0) return Array.from({ length: barCount }, () => 0.45);
  const step = Math.max(1, Math.floor(totalSamples / barCount));
  const peaks: number[] = [];
  let maxVal = 1;
  for (let i = 0; i < barCount; i++) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(totalSamples, start + step);
    for (let s = start; s < end; s++) {
      const bytePos = pcmOffset + s * 2;
      if (bytePos + 2 <= wav.length) {
        const sample = Math.abs(wav.readInt16LE(bytePos));
        if (sample > peak) peak = sample;
      }
    }
    peaks.push(peak);
    if (peak > maxVal) maxVal = peak;
  }
  return peaks.map((p) => Number(Math.max(0.08, p / maxVal).toFixed(3)));
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
}

function buildVoiceoverResponse(
  wavBuffer: Buffer,
  labelHint: string
): {
  fileName: string;
  url: string;
  duration: number;
  peaks: number[];
  sizeBytes: number;
} {
  const slug = labelHint
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const hash = crypto.randomBytes(4).toString("hex");
  const fileName = `vo-${slug || "clip"}-${hash}.wav`;
  const outPath = path.join(ARTIFACTS_DIR, fileName);
  fs.writeFileSync(outPath, wavBuffer);

  const duration = getWavDurationFromBuffer(wavBuffer);
  const peaks = buildWavPeaksFromBuffer(wavBuffer, 80);

  return {
    fileName,
    url: `/api/artifacts/${encodeURIComponent(fileName)}`,
    duration,
    peaks,
    sizeBytes: wavBuffer.length,
  };
}

export async function synthesizeVoiceoverWithGemini({
  text,
  voiceName = "Charon",
  style = "Warm, authoritative documentary narrator with measured cinematic phrasing",
  labelHint = "voiceover",
}: {
  text: string;
  voiceName?: TtsVoiceName;
  style?: string;
  labelHint?: string;
}): Promise<{
  fileName: string;
  url: string;
  duration: number;
  peaks: number[];
  sizeBytes: number;
}> {
  ensureDataDirs();
  const cleanText = text.replace(/\[[^\]]+\]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleanText) {
    throw new Error("Voiceover text is empty.");
  }

  const cacheKey = crypto
    .createHash("sha256")
    .update(`${voiceName}\n${style}\n${cleanText}`)
    .digest("hex")
    .slice(0, 20);
  const ttsCacheDir = path.join(CACHE_DIR, "tts");
  fs.mkdirSync(ttsCacheDir, { recursive: true });
  const cacheWavPath = path.join(ttsCacheDir, `tts-${cacheKey}.wav`);
  if (fs.existsSync(cacheWavPath)) {
    const cachedWav = fs.readFileSync(cacheWavPath);
    if (cachedWav.length > 44) {
      return buildVoiceoverResponse(cachedWav, labelHint);
    }
  }

  const ttsAi = getTtsAiClient();
  const models: Array<"gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts"> = [
    "gemini-3.8-flash-lite-tts",
    "gemini-3.8-flash-tts",
  ];

  let lastErr: unknown = null;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      const response = await ttsAi.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style,
                },
              } as any,
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error("Gemini TTS did not return audio data.");
      }

      const wavBuffer = Buffer.from(base64Audio, "base64");
      try {
        fs.writeFileSync(cacheWavPath, wavBuffer);
      } catch {
        // non-fatal cache write error
      }
      return buildVoiceoverResponse(wavBuffer, labelHint);
    } catch (err) {
      lastErr = err;
      if (isQuotaError(err) && i < models.length - 1) {
        continue;
      }
      break;
    }
  }

  if (isQuotaError(lastErr)) {
    const quotaErr = new Error(
      "Gemini TTS daily free-tier quota reached (429). Import or drop recorded audio clips, or upgrade your Gemini API key billing to keep synthesizing."
    ) as Error & { status?: number };
    quotaErr.status = 429;
    throw quotaErr;
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("Failed to synthesize voiceover with Gemini TTS.");
}
