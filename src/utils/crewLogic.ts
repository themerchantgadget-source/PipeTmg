import type { CraftCheck, CrewStation, Scene } from "../types/studio.ts";
import { buildTimelineSegments, formatTimecode } from "./reelMath.ts";

export function createInitialStations(): CrewStation[] {
  return [
    {
      id: "script-analyzer",
      order: 1,
      name: "Script & Scene Director",
      status: "pending",
      progress: 0,
      detail: "Break narration into visual scenes, people, places, and search cues.",
    },
    {
      id: "media-finder",
      order: 2,
      name: "Commercial-Safe Media Scout",
      status: "pending",
      progress: 0,
      detail: "Match archival plates and licensed stock frames to each scene.",
    },
    {
      id: "voice-timing",
      order: 3,
      name: "Voiceover & Pacing Sync",
      status: "pending",
      progress: 0,
      detail: "Measure narration audio durations or align scenes to master track.",
    },
    {
      id: "vignette-grade",
      order: 4,
      name: "Vignette Look & Camera Motion",
      status: "pending",
      progress: 0,
      detail: "Apply color grade and stretch camera movements cleanly across cuts.",
    },
    {
      id: "composite-render",
      order: 5,
      name: "Master Video Assembly",
      status: "pending",
      progress: 0,
      detail: "Encode 16:9 composite video with transitions, captions, and audio.",
    },
    {
      id: "craft-checks",
      order: 6,
      name: "Craft & Compliance Inspection",
      status: "pending",
      progress: 0,
      detail: "Verify static hold limits, motion variety, licences, and opening hook.",
    },
    {
      id: "youtube-package",
      order: 7,
      name: "YouTube Launch Packaging",
      status: "pending",
      progress: 0,
      detail: "Generate title, chapters, SRT captions, thumbnail, and credits block.",
    },
  ];
}

export function runCrewCraftChecks(scenes: Scene[]): CraftCheck[] {
  const longStaticScenes = scenes.filter(
    (s) => s.movement.type === "static" && s.duration > 12
  );
  let repeatedMotionStreak = false;
  for (let i = 2; i < scenes.length; i++) {
    if (
      scenes[i].movement.type === scenes[i - 1].movement.type &&
      scenes[i - 1].movement.type === scenes[i - 2].movement.type
    ) {
      repeatedMotionStreak = true;
      break;
    }
  }
  const missingMedia = scenes.filter((s) => !s.media);
  const nonCommercial = scenes.filter((s) =>
    (s.media?.license || "").toLowerCase().includes("non-commercial")
  );
  const firstScene = scenes[0];
  const openingHookOk = Boolean(
    firstScene && firstScene.media && firstScene.narration.trim().length > 15
  );

  return [
    {
      id: "static-hold",
      label: "Static hold length",
      detail:
        longStaticScenes.length === 0
          ? "No static holds exceed 12 seconds."
          : `${longStaticScenes.length} static scene(s) hold longer than 12s.`,
      passed: longStaticScenes.length === 0,
    },
    {
      id: "motion-variety",
      label: "Camera motion cadence",
      detail: repeatedMotionStreak
        ? "Same camera movement repeats 3+ times in a row."
        : "Camera movements vary naturally across consecutive cuts.",
      passed: !repeatedMotionStreak,
    },
    {
      id: "media-coverage",
      label: "Visual coverage",
      detail:
        missingMedia.length === 0
          ? `All ${scenes.length} scenes have visual frames attached.`
          : `${missingMedia.length} scene(s) are missing media.`,
      passed: missingMedia.length === 0,
    },
    {
      id: "license-audit",
      label: "Licence & attribution log",
      detail:
        nonCommercial.length === 0
          ? "All attached sources carry studio, public-domain, or commercial-compatible attribution."
          : `${nonCommercial.length} item(s) flagged with non-commercial restriction.`,
      passed: nonCommercial.length === 0,
    },
    {
      id: "opening-hook",
      label: "Opening hook visual",
      detail: openingHookOk
        ? "Scene 01 opens with matched imagery and spoken narration."
        : "Add media or stronger narration to Scene 01 for the opening hook.",
      passed: openingHookOk,
    },
  ];
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(
    secs
  ).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function buildSrtCaptions(scenes: Scene[]): string {
  const { segments } = buildTimelineSegments(scenes);
  return segments
    .map((seg, i) => {
      const sc = scenes[i];
      const clean = (sc?.narration || "").replace(/\[[^\]]+\]/g, "").trim();
      return `${i + 1}\n${formatSrtTime(seg.startTime)} --> ${formatSrtTime(
        seg.endTime
      )}\n${clean || sc?.title || ""}`;
    })
    .join("\n\n");
}

export function buildChaptersText(scenes: Scene[]): string {
  const { segments } = buildTimelineSegments(scenes);
  return segments
    .map((seg, i) => `${formatTimecode(seg.startTime)} ${scenes[i]?.title || `Scene ${i + 1}`}`)
    .join("\n");
}

export function buildCreditsText(scenes: Scene[]): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  scenes.forEach((sc, idx) => {
    const title = sc.media?.title || `Scene ${idx + 1} visual`;
    const attr = sc.media?.attribution || "Studio Archive";
    const lic = sc.media?.license ? ` (${sc.media.license})` : "";
    const line = `Scene ${String(idx + 1).padStart(2, "0")}: ${title} — ${attr}${lic}`;
    if (!seen.has(line)) {
      seen.add(line);
      lines.push(line);
    }
  });
  return lines.join("\n");
}
