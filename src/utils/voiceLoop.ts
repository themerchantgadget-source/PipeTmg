import type { AudioPiece, Scene } from "../types/studio.ts";
import { countWords } from "./reelMath.ts";

export function stripStageDirections(text: string): {
  cleanText: string;
  strippedCount: number;
} {
  let strippedCount = 0;
  const cleanText = text
    .replace(/\[[^\]]+\]/g, () => {
      strippedCount += 1;
      return " ";
    })
    .replace(/\((?:SFX|MUSIC|CUE|PAUSE|B-ROLL|VISUAL|CAMERA|NOTE|BEAT)[^)]*\)/gi, () => {
      strippedCount += 1;
      return " ";
    })
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .trim();
  return { cleanText, strippedCount };
}

export function splitNarrationIntoChunks(cleanText: string, maxWordsPerPiece = 95): string[] {
  if (cleanText.trim().split(/\s+/).filter(Boolean).length <= maxWordsPerPiece) {
    return [cleanText.trim()];
  }
  const sentences =
    cleanText.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [cleanText];
  const chunks: string[] = [];
  let buffer = "";
  for (const sentence of sentences) {
    const candidate = buffer ? `${buffer} ${sentence.trim()}` : sentence.trim();
    if (countWords(candidate) > maxWordsPerPiece && buffer) {
      chunks.push(buffer.trim());
      buffer = sentence.trim();
    } else {
      buffer = candidate;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks.length > 0 ? chunks : [cleanText.trim()];
}

export function syncVoicePiecesWithScenes(
  scenes: Scene[],
  existingPieces: AudioPiece[],
  autoStrip = true
): AudioPiece[] {
  const nextPieces: AudioPiece[] = [];
  for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
    const sc = scenes[sIdx];
    const stripped = autoStrip
      ? stripStageDirections(sc.narration)
      : { cleanText: sc.narration.trim(), strippedCount: 0 };
    const chunks = splitNarrationIntoChunks(stripped.cleanText || sc.narration);
    const totalParts = chunks.length;
    const existingForScene = existingPieces.filter((p) => p.sceneId === sc.id);
    const sceneTextUnchanged =
      existingForScene.length === totalParts &&
      existingForScene.every((p, idx) => p.cleanText === chunks[idx]);

    for (let pIdx = 0; pIdx < totalParts; pIdx++) {
      const id = `${sc.id}::part-${pIdx}`;
      const existing = sceneTextUnchanged ? existingForScene[pIdx] : undefined;
      const label =
        totalParts > 1
          ? `Scene ${String(sIdx + 1).padStart(2, "0")} · Part ${pIdx + 1}/${totalParts}`
          : `Scene ${String(sIdx + 1).padStart(2, "0")}`;

      if (existing && existing.status === "done" && existing.audioUrl) {
        nextPieces.push({
          ...existing,
          id,
          sceneIndex: sIdx,
          pieceIndex: pIdx,
          label,
          sceneTitle: sc.title,
          rawText: sc.narration,
        });
      } else {
        nextPieces.push({
          id,
          sceneId: sc.id,
          sceneIndex: sIdx,
          pieceIndex: pIdx,
          label,
          sceneTitle: sc.title,
          rawText: sc.narration,
          cleanText: chunks[pIdx] || sc.narration.trim(),
          strippedDirectionsCount: pIdx === 0 ? stripped.strippedCount : 0,
          status: "needs_voice",
          audioUrl: null,
          fileName: null,
          duration: null,
        });
      }
    }
  }
  return nextPieces;
}

export function applyMeasuredVoiceToScenes(
  scenes: Scene[],
  pieces: AudioPiece[]
): Scene[] {
  return scenes.map((sc) => {
    const scPieces = pieces.filter((p) => p.sceneId === sc.id);
    if (scPieces.length === 0) return sc;
    const donePieces = scPieces.filter((p) => p.status === "done" && p.duration !== null);
    if (donePieces.length === scPieces.length) {
      const totalMeasured = donePieces.reduce((sum, p) => sum + (p.duration || 0), 0);
      return {
        ...sc,
        duration: Math.max(1.5, Number(totalMeasured.toFixed(2))),
        clipAudioUrl: scPieces[0].audioUrl || undefined,
        clipDuration: Number(totalMeasured.toFixed(2)),
      };
    }
    return {
      ...sc,
      clipAudioUrl: undefined,
      clipDuration: undefined,
    };
  });
}

export function getNextActivePieceId(
  pieces: AudioPiece[],
  afterPieceId?: string | null
): string | null {
  if (pieces.length === 0) return null;
  if (afterPieceId) {
    const idx = pieces.findIndex((p) => p.id === afterPieceId);
    if (idx !== -1) {
      const after = pieces.slice(idx + 1).find((p) => p.status === "needs_voice");
      if (after) return after.id;
    }
  }
  return pieces.find((p) => p.status === "needs_voice")?.id || null;
}

export function getVoiceLoopProgress(pieces: AudioPiece[]): {
  doneCount: number;
  totalCount: number;
  allDone: boolean;
  totalMeasuredSeconds: number;
} {
  const totalCount = pieces.length;
  const donePieces = pieces.filter((p) => p.status === "done");
  const doneCount = donePieces.length;
  const totalMeasuredSeconds = Number(
    donePieces.reduce((sum, p) => sum + (p.duration || 0), 0).toFixed(2)
  );
  return {
    doneCount,
    totalCount,
    allDone: totalCount > 0 && doneCount === totalCount,
    totalMeasuredSeconds,
  };
}
