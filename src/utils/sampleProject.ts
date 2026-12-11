import type { MediaItem, Scene } from "../types/studio.ts";
import { GRADE_PRESETS } from "./reelMath.ts";

export const SAMPLE_PROJECT_TITLE = "The Silent Cartographers";

export const SAMPLE_SCRIPT_TEXT = `Before dawn in Halifax, a converted steel trawler slipped past the harbor breakwater with four miles of piano wire coiled on its stern. [SFX: distant harbor foghorn] Engineers aboard checked the brass sounding drum one last time as fog swallowed the quay.

Out across the North Atlantic, deck crews dropped acoustic depth charges every twelve minutes through rolling slate swells. Each returning echo etched a jagged black spike onto continuous paper rolls that nobody on board had time to read.

Back in a cramped New York drafting room, Dr. Marie Tharp spread six transatlantic sounding profiles across her oak table. Pencil in hand, she noticed the same deep V-shaped notch splitting every single ridge line down the center of the ocean.

[MUSIC: swelling strings] What looked like a flat featureless plain on Victorian globes was in truth a forty-thousand-mile volcanic mountain chain. With ink dividers and patient cross-sections, Marie Tharp revealed the living seam of our planet beneath the abyssal trench.`;

export const STUDIO_MEDIA_LIBRARY: MediaItem[] = [
  {
    id: "studio-halifax-harbor",
    url: "/studio-assets/halifax-harbor.jpg",
    title: "Halifax Dawn Research Vessel",
    kind: "image",
    source: "studio",
    attribution: "Reel Engine Studio Archive",
    license: "Studio Royalty-Free",
    width: 1920,
    height: 1080,
  },
  {
    id: "studio-atlantic-sonar",
    url: "/studio-assets/atlantic-sonar.jpg",
    title: "North Atlantic Hydrographic Winch",
    kind: "image",
    source: "studio",
    attribution: "Reel Engine Studio Archive",
    license: "Studio Royalty-Free",
    width: 1920,
    height: 1080,
  },
  {
    id: "studio-tharp-maps",
    url: "/studio-assets/tharp-maps.jpg",
    title: "New York Bathymetric Drafting Table",
    kind: "image",
    source: "studio",
    attribution: "Reel Engine Studio Archive",
    license: "Studio Royalty-Free",
    width: 1920,
    height: 1080,
  },
  {
    id: "studio-abyssal-ridge",
    url: "/studio-assets/abyssal-ridge.jpg",
    title: "Mid-Atlantic Ridge Swells",
    kind: "image",
    source: "studio",
    attribution: "Reel Engine Studio Archive",
    license: "Studio Royalty-Free",
    width: 1920,
    height: 1080,
  },
];

export function buildSampleScenes(): Scene[] {
  const baseTime = Date.now();
  const warmDoc = { ...GRADE_PRESETS[1].grade };
  const archival = { ...GRADE_PRESETS[2].grade };
  const cobalt = { ...GRADE_PRESETS[4].grade };

  return [
    {
      id: `scene-${baseTime}-0`,
      index: 0,
      title: "Halifax Harbor Departure",
      narration:
        "Before dawn in Halifax, a converted steel trawler slipped past the harbor breakwater with four miles of piano wire coiled on its stern. [SFX: distant harbor foghorn] Engineers aboard checked the brass sounding drum one last time as fog swallowed the quay.",
      people: ["Deck Engineers"],
      places: ["Halifax"],
      visualMood: "Foggy amber harbor dawn, steel hull silhouette",
      suggestedQueries: ["historic research ship harbor fog", "halifax pier dawn vessel"],
      media: STUDIO_MEDIA_LIBRARY[0],
      grade: archival,
      movement: {
        type: "push-in",
        easing: "ease-in-out",
        intensity: 1,
      },
      duration: 6.8,
    },
    {
      id: `scene-${baseTime}-1`,
      index: 1,
      title: "North Atlantic Echo Soundings",
      narration:
        "Out across the North Atlantic, deck crews dropped acoustic depth charges every twelve minutes through rolling slate swells. Each returning echo etched a jagged black spike onto continuous paper rolls that nobody on board had time to read.",
      people: ["Deck Engineers"],
      places: ["North Atlantic"],
      visualMood: "Stormy slate ocean deck, brass sounding winch",
      suggestedQueries: ["oceanographic research vessel deck winch", "north atlantic rough seas"],
      media: STUDIO_MEDIA_LIBRARY[1],
      grade: cobalt,
      movement: {
        type: "pan-right",
        easing: "ease-in-out",
        intensity: 1,
      },
      duration: 7.2,
    },
    {
      id: `scene-${baseTime}-2`,
      index: 2,
      title: "The V-Shaped Rift on Paper",
      narration:
        "Back in a cramped New York drafting room, Dr. Marie Tharp spread six transatlantic sounding profiles across her oak table. Pencil in hand, she noticed the same deep V-shaped notch splitting every single ridge line down the center of the ocean.",
      people: ["Dr. Marie Tharp", "Cartographers"],
      places: ["New York"],
      visualMood: "Warm tungsten drafting table, hand-inked ocean contours",
      suggestedQueries: ["vintage cartography drafting table", "bathymetric ocean floor map"],
      media: STUDIO_MEDIA_LIBRARY[2],
      grade: warmDoc,
      movement: {
        type: "drift",
        easing: "ease-in-out",
        intensity: 1,
      },
      duration: 7,
    },
    {
      id: `scene-${baseTime}-3`,
      index: 3,
      title: "Living Seam of the Planet",
      narration:
        "[MUSIC: swelling strings] What looked like a flat featureless plain on Victorian globes was in truth a forty-thousand-mile volcanic mountain chain. With ink dividers and patient cross-sections, Marie Tharp revealed the living seam of our planet beneath the abyssal trench.",
      people: ["Dr. Marie Tharp"],
      places: ["Abyssal Trench", "North Atlantic"],
      visualMood: "Aerial deep cobalt swells breaking over volcanic ridge",
      suggestedQueries: ["deep ocean ridge aerial water", "mid atlantic ocean swells"],
      media: STUDIO_MEDIA_LIBRARY[3],
      grade: cobalt,
      movement: {
        type: "pull-out",
        easing: "ease-in-out",
        intensity: 1.1,
      },
      duration: 7.4,
    },
  ];
}
