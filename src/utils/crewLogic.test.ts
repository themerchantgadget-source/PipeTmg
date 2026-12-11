import assert from "node:assert/strict";
import test from "node:test";
import { buildSampleScenes } from "./sampleProject";
import {
  buildChaptersText,
  buildCreditsText,
  buildSrtCaptions,
  createInitialStations,
  formatSrtTime,
  runCrewCraftChecks,
} from "./crewLogic";

test("createInitialStations defines all 7 ordered pipeline stations", () => {
  const stations = createInitialStations();
  assert.equal(stations.length, 7);
  assert.deepEqual(
    stations.map((s) => s.order),
    [1, 2, 3, 4, 5, 6, 7]
  );
});

test("runCrewCraftChecks passes all 5 checks on sample documentary scenes", () => {
  const scenes = buildSampleScenes();
  const checks = runCrewCraftChecks(scenes);
  assert.equal(checks.length, 5);
  assert.ok(checks.every((c) => c.passed));
});

test("runCrewCraftChecks flags repeated movement streak of 3+ cuts", () => {
  const scenes = buildSampleScenes().map((s) => ({
    ...s,
    movement: { ...s.movement, type: "push-in" as const },
  }));
  const checks = runCrewCraftChecks(scenes);
  const motionCheck = checks.find((c) => c.id === "motion-variety");
  assert.equal(motionCheck?.passed, false);
});

test("SRT captions, YouTube chapters, and archive credits format cleanly", () => {
  const scenes = buildSampleScenes();
  assert.equal(formatSrtTime(65.25), "00:01:05,250");
  const srt = buildSrtCaptions(scenes);
  assert.ok(srt.includes("1\n00:00:00,000 -->"));
  assert.ok(!srt.includes("[SFX:"));
  const chapters = buildChaptersText(scenes);
  assert.ok(chapters.startsWith("00:00 Halifax Harbor Departure"));
  const credits = buildCreditsText(scenes);
  assert.ok(credits.includes("Scene 01:"));
});
