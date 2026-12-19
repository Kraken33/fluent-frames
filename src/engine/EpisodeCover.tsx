import React from "react";
import { AbsoluteFill } from "remotion";

export type EpisodeCoverProps = {
  /** Target A1 word displayed in giant warm-gold typography (e.g. "ANGRY", "HUNGRY") */
  word: string;
  /** Top gold-rimmed series badge text (default: "A1 → C1 + IRL 🔒") */
  badgeText?: string;
  /** Crisp uppercase kicker above the target word (default: "STOP SAYING") */
  kicker?: string;
  /** Wrap the target word in typographic quotes (default: true -> “ANGRY”) */
  quotes?: boolean;
  /** Optional custom accent color for the target word (default: "#FFE885") */
  wordColor?: string;
  /** Live HUD-free 3D episode scene rendered full-bleed behind the poster typography */
  children: React.ReactNode;
};

/**
 * Reusable C2 "Studio Poster" 1080×1920 Episode Cover Overlay.
 *
 * Designed for universal multi-platform framing inside a single master asset:
 *  - Full 9:16 master (`1080×1920`) for YouTube Shorts / cover upload
 *  - Centered 3:4 crop (`1080×1440`, `y = 240..1680`) for TikTok / Reels profile grids
 *  - Centered 1:1 square (`1080×1080`, `y = 420..1500`) for Instagram square grids
 *
 * All headline typography floats cleanly inside `y ≈ 364..665px` over a soft top gradient scrim
 * (zero opaque header boxes, zero strike-through slash so the target word stays 100% readable at 120px).
 */
export const EpisodeCover: React.FC<EpisodeCoverProps> = ({
  word,
  badgeText = "A1 → C1 + IRL 🔒",
  kicker = "STOP SAYING",
  quotes = true,
  wordColor = "#FFE885",
  children,
}) => {
  const displayWord = quotes ? `“${word.toUpperCase()}”` : word.toUpperCase();
  const len = displayWord.length;
  const wordFontSize = len >= 11 ? 114 : len >= 9 ? 132 : 154;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#141022",
        fontFamily: '"Arial Black", "Montserrat", "Inter", system-ui, sans-serif',
        overflow: "hidden",
      }}
    >
      {/* Full-bleed live HUD-free 3D scene */}
      {children}

      {/* Soft editorial top vignette & subtle bottom depth scrim (NO opaque rectangle box) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "linear-gradient(180deg, rgba(16,10,26,0.88) 0%, rgba(16,10,26,0.66) 28%, rgba(16,10,26,0.0) 46%, rgba(16,10,26,0.0) 76%, rgba(12,8,20,0.62) 100%)",
        }}
      />

      {/* Floating C2 Studio Poster Header inside universal safe core (y ~ 364..665px) */}
      <div
        style={{
          position: "absolute",
          left: 72,
          right: 72,
          top: 364,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 10,
          pointerEvents: "none",
          textAlign: "center",
        }}
      >
        {/* Compact gold-rimmed frosted series badge */}
        <div
          style={{
            background: "rgba(18, 16, 28, 0.86)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            border: "3.5px solid #FFE066",
            borderRadius: 999,
            padding: "8px 30px",
            boxShadow: "0 6px 0 #0d0c14, 0 0 24px rgba(255, 214, 72, 0.45)",
          }}
        >
          <span
            style={{
              fontSize: 38,
              fontWeight: 900,
              letterSpacing: "0.06em",
              color: "#FFE24A",
            }}
          >
            {badgeText}
          </span>
        </div>

        {/* Crisp bold white kicker */}
        <span
          style={{
            marginTop: 6,
            fontSize: 54,
            fontWeight: 900,
            letterSpacing: "0.12em",
            color: "#FFFFFF",
            WebkitTextStroke: "5px #0d0c14",
            paintOrder: "stroke fill",
            textShadow: "0 6px 0 #0d0c14",
          }}
        >
          {kicker}
        </span>

        {/* Giant ultra-readable target word (ZERO strike-through slash!) */}
        <span
          style={{
            fontSize: wordFontSize,
            fontWeight: 900,
            letterSpacing: "0.02em",
            lineHeight: 0.96,
            color: wordColor,
            WebkitTextStroke: "8px #0d0c14",
            paintOrder: "stroke fill",
            textShadow: "0 10px 0 #0d0c14, 0 18px 34px rgba(0, 0, 0, 0.65)",
            whiteSpace: "nowrap",
          }}
        >
          {displayWord}
        </span>
      </div>
    </AbsoluteFill>
  );
};
