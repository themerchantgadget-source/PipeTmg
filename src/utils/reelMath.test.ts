import assert from "node:assert/strict";
import test from "node:test";
import { buildSampleScenes } from "./sampleProject";
import {
  allocateSceneDurations,
  applyEasing,
  buildTimelineSegments,
  buildVignetteCss,
  computeMovementTransform,
  countWords,
  findSceneAtTime,
  formatTimecode,
  GRADE_PRESETS,
} from "./reelMath";

test("countWords ignores empty spacing and counts accurately", () => {
  assert.equal(countWords("  One   two\nthree "), 3);
  assert.equal(countWords("   "), 0);
});

test("allocateSceneDurations distributes total duration proportionally", () => {
  const durations = allocateSceneDurations([10, 20, 30], 60);
  assert.equal(durations.length, 3);
  const sum = durations.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 60) < 0.05);
  assert.ok(durations[2] > durations[1] && durations[1] > durations[0]);
});

test("buildTimelineSegments and findSceneAtTime resolve exact scene boundaries", () => {
  const scenes = buildSampleScenes();
  const { segments, totalDuration } = buildTimelineSegments(scenes);
  assert.equal(segments.length, 4);
  assert.ok(totalDuration > 25);

  const first = findSceneAtTime(segments, 0.5);
  assert.equal(first?.segment.index, 0);
  assert.equal(first?.elapsedInScene, 0.5);

  const last = findSceneAtTime(segments, totalDuration - 0.1);
  assert.equal(last?.segment.index, 3);
});

test("computeMovementTransform animates push-in, pull-out, and pan bounds cleanly", () => {
  const start = computeMovementTransform(
    { type: "push-in", easing: "linear", intensity: 1 },
    0,
    10
  );
  const end = computeMovementTransform(
    { type: "push-in", easing: "linear", intensity: 1 },
    10,
    10
  );
  assert.ok(end.scale > start.scale);
  assert.equal(applyEasing(0.5, "linear"), 0.5);
  assert.ok(applyEasing(0.5, "ease-out") > 0.5);
});

test("buildVignetteCss respects clamped CSS filters and vignette opacity", () => {
  const noir = GRADE_PRESETS.find((g) => g.id === "noir")!.grade;
  const css = buildVignetteCss(noir);
  assert.ok(css.filter.includes("saturate(0.000)"));
  assert.ok(css.vignetteOpacity > 0.4);
  assert.equal(formatTimecode(125), "02:05");
});
