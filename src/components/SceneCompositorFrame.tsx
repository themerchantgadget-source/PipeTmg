import React from "react";
import type { CaptionSize } from "../types/settings.ts";
import type { Scene } from "../types/studio.ts";
import { buildVignetteCss, computeMovementTransform } from "../utils/reelMath.ts";

export function SceneCompositorFrame({
  scene,
  elapsedInScene,
  showSubtitles = true,
  captionSize = "md",
  className = "",
}: {
  scene: Scene;
  elapsedInScene: number;
  showSubtitles?: boolean;
  captionSize?: CaptionSize;
  className?: string;
}) {
  const gradeCss = buildVignetteCss(scene.grade);
  const move = computeMovementTransform(
    scene.movement,
    elapsedInScene,
    scene.duration
  );
  const cleanSubtitle = scene.narration
    .replace(/\[[^\]]+\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const captionClass =
    captionSize === "lg"
      ? "text-xs sm:text-lg px-3 py-1.5 sm:px-4 sm:py-2"
      : captionSize === "sm"
      ? "text-[9px] sm:text-xs px-2 py-0.5 sm:px-2.5 sm:py-1"
      : "text-[10px] sm:text-sm px-2.5 py-1 sm:px-3.5 sm:py-1.5";

  return (
    <div
      className={`relative w-full aspect-video bg-black overflow-hidden select-none ${className}`}
    >
      {scene.media ? (
        scene.media.kind === "video" ? (
          <video
            src={scene.media.url}
            muted
            loop
            playsInline
            style={{
              filter: gradeCss.filter,
              transform: move.transform,
              transformOrigin: "center center",
            }}
            className="w-full h-full object-cover will-change-transform"
          />
        ) : (
          <img
            src={scene.media.url}
            alt={scene.media.title}
            style={{
              filter: gradeCss.filter,
              transform: move.transform,
              transformOrigin: "center center",
              objectPosition: "50% 30%",
            }}
            className="w-full h-full object-cover will-change-transform"
          />
        )
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[#18130e] text-[#a68f73] text-xs font-mono">
          No visual attached to {scene.title}
        </div>
      )}

      {gradeCss.warmOverlayOpacity > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none mix-blend-soft-light"
          style={{
            backgroundColor: gradeCss.warmOverlayColor,
            opacity: gradeCss.warmOverlayOpacity,
          }}
        />
      )}

      {gradeCss.vignetteOpacity > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(ellipse at center, transparent 42%, rgba(0,0,0,${gradeCss.vignetteOpacity.toFixed(
              3
            )}) 100%)`,
          }}
        />
      )}

      {showSubtitles && cleanSubtitle && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 pt-6 sm:pt-10 pb-2 sm:pb-3 px-2.5 sm:px-4 flex justify-center bg-gradient-to-t from-black/80 via-black/30 to-transparent">
          <div
            className={`max-w-[92%] sm:max-w-[88%] rounded-[var(--r-sm)] bg-black/70 text-white font-sans font-semibold text-center leading-snug shadow-md ${captionClass}`}
          >
            {cleanSubtitle}
          </div>
        </div>
      )}
    </div>
  );
}
