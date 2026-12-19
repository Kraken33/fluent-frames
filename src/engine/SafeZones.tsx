import React from "react";
import { AbsoluteFill } from "remotion";
import { SAFE_ZONES } from "../../config/channel";
import type { SafeZoneMode } from "./types";

type Props = {
  mode?: SafeZoneMode;
};

/**
 * Dev-only visual guide showing platform UI overlays (YouTube Shorts, TikTok, Reels).
 * Never enabled on final exports; toggle via Remotion Studio props or `--props '{"safeZone":"combined"}'`.
 */
export const SafeZones: React.FC<Props> = ({ mode = "off" }) => {
  if (mode === "off") return null;

  const zone = SAFE_ZONES[mode];
  const label = {
    combined: "SAFE ZONE: YT SHORTS + TIKTOK + REELS",
    youtubeShorts: "SAFE ZONE: YOUTUBE SHORTS",
    tiktok: "SAFE ZONE: TIKTOK (DE)",
    instagramReels: "SAFE ZONE: INSTAGRAM REELS",
  }[mode];

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* Top danger area */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: zone.top,
          background: "rgba(255, 59, 48, 0.22)",
          borderBottom: "2px dashed rgba(255, 59, 48, 0.9)",
        }}
      />
      {/* Bottom danger area (captions/author/music bar) */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: zone.bottom,
          background: "rgba(255, 59, 48, 0.22)",
          borderTop: "2px dashed rgba(255, 59, 48, 0.9)",
        }}
      />
      {/* Right sidebar danger area (like/comment/share icons) */}
      <div
        style={{
          position: "absolute",
          top: zone.top,
          bottom: zone.bottom,
          right: 0,
          width: zone.right,
          background: "rgba(255, 184, 0, 0.2)",
          borderLeft: "2px dashed rgba(255, 184, 0, 0.9)",
        }}
      />
      {/* Left margin */}
      <div
        style={{
          position: "absolute",
          top: zone.top,
          bottom: zone.bottom,
          left: 0,
          width: zone.left,
          background: "rgba(255, 184, 0, 0.14)",
          borderRight: "2px dashed rgba(255, 184, 0, 0.7)",
        }}
      />
      {/* Label badge */}
      <div
        style={{
          position: "absolute",
          top: zone.top + 12,
          left: zone.left + 12,
          background: "rgba(0, 0, 0, 0.75)",
          color: "#4be1e8",
          padding: "8px 14px",
          borderRadius: 8,
          fontFamily: "monospace",
          fontSize: 22,
          fontWeight: 700,
        }}
      >
        {label}
      </div>
    </AbsoluteFill>
  );
};
