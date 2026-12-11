import assert from "node:assert/strict";
import test from "node:test";
import { buildSampleScenes } from "./sampleProject";
import {
  applyMeasuredVoiceToScenes,
  getNextActivePieceId,
  getVoiceLoopProgress,
  splitNarrationIntoChunks,
  stripStageDirections,
  syncVoicePiecesWithScenes,
} from "./voiceLoop";

test("stripStageDirections cleans SFX and MUSIC cues for voiceover", () => {
  const res = stripStageDirections(
    "Dawn broke over the valley. [SFX: distant bugle] Troops formed up (MUSIC: strings swell)."
  );
  assert.equal(res.strippedCount, 2);
  assert.equal(res.cleanText, "Dawn broke over the valley. Troops formed up.");
});

test("splitNarrationIntoChunks breaks long narration cleanly under word limit", () => {
  const longText = Array.from({ length: 18 }, (_, i) => `Sentence number ${i + 1} tells a documentary detail about the ridge.`).join(" ");
  const chunks = splitNarrationIntoChunks(longText, 50);
  assert.ok(chunks.length >= 3);
  for (const ch of chunks) {
    assert.ok(ch.trim().length > 0);
  }
});

test("syncVoicePiecesWithScenes preserves already completed audio pieces when unchanged", () => {
  const scenes = buildSampleScenes();
  const initial = syncVoicePiecesWithScenes(scenes, [], true);
  assert.equal(initial.length, 4);
  assert.equal(initial[0].strippedDirectionsCount, 1);

  const completedFirst = initial.map((p, i) =>
    i === 0 ? { ...p, status: "done" as const, audioUrl: "/api/artifacts/vo-0.wav", duration: 8.4 } : p
  );
  const resynced = syncVoicePiecesWithScenes(scenes, completedFirst, true);
  assert.equal(resynced[0].status, "done");
  assert.equal(resynced[0].duration, 8.4);

  const updatedScenes = applyMeasuredVoiceToScenes(scenes, resynced);
  assert.equal(updatedScenes[0].duration, 8.4);
  assert.equal(updatedScenes[0].clipAudioUrl, "/api/artifacts/vo-0.wav");
  assert.equal(getNextActivePieceId(resynced, resynced[0].id), resynced[1].id);

  const progress = getVoiceLoopProgress(resynced);
  assert.equal(progress.doneCount, 1);
  assert.equal(progress.allDone, false);
  assert.equal(progress.totalMeasuredSeconds, 8.4);
});
