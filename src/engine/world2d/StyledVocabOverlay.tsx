import React from "react";
import { AbsoluteFill } from "remotion";
import { SAFE_ZONES } from "../../../config/channel";
import type { WordTiming } from "../types";
import { STYLE_2D_THEMES, type Style2DId } from "./types";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutBack = (p: number) => {
  const c = clamp01(p);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};

type Props = {
  styleId: Style2DId;
  epTimeSec: number;
  revealSec: number;
  words: WordTiming[];
  showStyleBanner?: boolean;
};

const TIERS = ["A1", "A2", "B1", "B2", "C1", "IRL 🔒"] as const;

export const StyledVocabOverlay: React.FC<Props> = ({
  styleId,
  epTimeSec,
  revealSec,
  words,
  showStyleBanner = true,
}) => {
  const theme = STYLE_2D_THEMES[styleId];
  const h = theme.hud;

  const isRevealed = epTimeSec >= revealSec;
  const revealP = isRevealed ? clamp01((epTimeSec - revealSec) / 0.34) : 0;
  const popScale = isRevealed ? 0.86 + 0.14 * easeOutBack(revealP) : 1;

  // Find active short subtitle chunk (2-4 words around current epTimeSec)
  const visibleWords = React.useMemo(() => {
    const slice = words.filter((w) => w.s >= 11.75 && w.e <= 16.8);
    // Group into clean short phrases (max 3 words or sentence end / accent)
    const chunks: WordTiming[][] = [];
    let cur: WordTiming[] = [];
    for (const w of slice) {
      const prev = cur[cur.length - 1];
      const shouldBreak =
        cur.length >= 3 ||
        (prev && /[.!?]$/.test(prev.w)) ||
        (prev && w.role === "reveal") ||
        (prev && prev.role === "reveal");
      if (shouldBreak && cur.length > 0) {
        chunks.push(cur);
        cur = [];
      }
      cur.push(w);
    }
    if (cur.length) chunks.push(cur);

    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const start = c[0].s - 0.04;
      const nextStart = chunks[i + 1]?.[0].s ?? c[c.length - 1].e + 0.45;
      const end = Math.min(c[c.length - 1].e + 0.35, nextStart - 0.02);
      if (epTimeSec >= start && epTimeSec <= end) {
        return c;
      }
    }
    return [];
  }, [words, epTimeSec]);

  const safe = SAFE_ZONES.combined;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", fontFamily: h.fontFamily }}>
      {/* Top Style Comparison Tag (above safe zone top so it doesn't crowd the HUD) */}
      {showStyleBanner && (
        <div
          style={{
            position: "absolute",
            top: 86,
            left: 56,
            right: 56,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              background: h.cardBg,
              border:
                h.cardBorderWidth > 0
                  ? `${Math.max(2, h.cardBorderWidth * 0.7)}px solid ${h.cardBorder}`
                  : "none",
              borderRadius: Math.min(18, h.cardRadius),
              padding: "12px 22px",
              boxShadow: h.cardShadow,
              backdropFilter: h.backdropBlur,
              display: "flex",
              flexDirection: "column",
              gap: 3,
            }}
          >
            <div
              style={{
                fontSize: 27,
                fontWeight: 900,
                letterSpacing: "0.04em",
                color: h.cardText,
              }}
            >
              {theme.badgeTitle}
            </div>
            <div
              style={{
                fontSize: 19,
                fontWeight: 600,
                color: h.cardMuted,
              }}
            >
              {theme.badgeSubtitle}
            </div>
          </div>

          <div
            style={{
              background: h.pillActiveBg,
              color: h.pillActiveText,
              border:
                h.cardBorderWidth > 0
                  ? `${Math.max(2, h.cardBorderWidth * 0.7)}px solid ${h.pillActiveBorder}`
                  : "none",
              borderRadius: 999,
              padding: "10px 20px",
              fontSize: 22,
              fontWeight: 900,
              boxShadow: h.cardShadow,
            }}
          >
            {theme.index} / 4
          </div>
        </div>
      )}

      {/* TOP RETENTION v3 CEFR LADDER + CLOZE VOCAB CARD (Inside SAFE_ZONES.combined) */}
      <div
        style={{
          position: "absolute",
          top: safe.top - 14,
          left: 56,
          right: 56,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {/* Top Brand + 6-Pill CEFR Ladder (A1 struck through!) */}
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {TIERS.map((tier) => {
            const isA1 = tier === "A1";
            const isA2 = tier === "A2";
            const isIrl = tier.startsWith("IRL");
            return (
              <div
                key={tier}
                style={{
                  flex: isIrl ? "1.35" : "1",
                  height: 54,
                  borderRadius: Math.min(16, h.cardRadius * 0.65),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: isIrl ? 22 : 24,
                  fontWeight: 900,
                  letterSpacing: "0.03em",
                  background: isA2 ? h.pillActiveBg : h.pillBg,
                  color: isA2
                    ? h.pillActiveText
                    : isIrl
                      ? "#f5c542"
                      : isA1
                        ? h.cardMuted
                        : h.cardText,
                  opacity: isA1 ? 0.48 : 1,
                  textDecoration: isA1 ? "line-through" : "none",
                  textDecorationThickness: isA1 ? "3px" : undefined,
                  border:
                    h.cardBorderWidth > 0
                      ? `${isA2 ? Math.max(3, h.cardBorderWidth * 0.8) : Math.max(2, h.cardBorderWidth * 0.6)}px solid ${isA2 ? h.pillActiveBorder : h.pillBorder}`
                      : "none",
                  boxShadow:
                    styleId === "pop_comic"
                      ? isA2
                        ? "0 5px 0 #1b1429"
                        : "0 4px 0 #1b1429"
                      : isA2
                        ? "0 6px 18px rgba(0,0,0,0.28)"
                        : "none",
                  transform: isA2 ? "translateY(-2px) scale(1.04)" : "none",
                }}
              >
                {tier}
              </div>
            );
          })}
        </div>

        {/* Retention v3 Cloze-Sentence Slot-In Card */}
        <div
          style={{
            background: h.cardBg,
            border:
              h.cardBorderWidth > 0
                ? `${h.cardBorderWidth}px solid ${h.cardBorder}`
                : "none",
            borderRadius: h.cardRadius,
            padding: "22px 26px 20px",
            boxShadow: h.cardShadow,
            backdropFilter: h.backdropBlur,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {/* Card Header Row: Level Chip + Inline IPA on Reveal */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span
              style={{
                background: h.pillActiveBg,
                color: h.pillActiveText,
                border:
                  styleId === "pop_comic" ? "3px solid #1b1429" : "none",
                borderRadius: 10,
                padding: "5px 14px",
                fontSize: 21,
                fontWeight: 900,
                letterSpacing: "0.05em",
              }}
            >
              A2 • ELEMENTARY
            </span>

            {isRevealed && (
              <span
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: h.cardMuted,
                  opacity: revealP,
                }}
              >
                /ˈnɜːrvəs/
              </span>
            )}
          </div>

          {/* Cloze Sentence with Snapping Word Pill */}
          <div
            style={{
              fontSize: 34,
              lineHeight: 1.32,
              fontWeight: 800,
              color: h.cardText,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "8px 10px",
            }}
          >
            <span>“I get so</span>
            {!isRevealed ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: 168,
                  height: 48,
                  borderRadius: 12,
                  background: h.slotBlankBg,
                  border: `3px dashed ${h.slotBlankBorder}`,
                  color: h.slotBlankBorder,
                  fontSize: 24,
                  fontWeight: 900,
                  letterSpacing: "0.14em",
                }}
              >
                ••••••
              </span>
            ) : (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "4px 18px",
                  borderRadius: 13,
                  background: h.slotFilledBg,
                  color: h.slotFilledText,
                  border:
                    styleId === "pop_comic" ? "3.5px solid #1b1429" : "none",
                  transform: `scale(${popScale})`,
                  boxShadow:
                    styleId === "pop_comic"
                      ? "0 4px 0 #1b1429"
                      : "0 6px 18px rgba(38, 178, 152, 0.38)",
                }}
              >
                nervous
              </span>
            )}
            <span>waiting for a reply.”</span>
          </div>

          {/* Crisp 1-line B1 Gloss appearing smoothly upon reveal */}
          {isRevealed && (
            <div
              style={{
                fontSize: 22,
                fontWeight: 600,
                color: h.cardMuted,
                opacity: revealP,
                marginTop: 2,
              }}
            >
              worried and jumpy while waiting for something
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM STYLED KINETIC SUBTITLES (Cleanly below sidewalk curb & above TikTok safe bottom) */}
      {visibleWords.length > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: safe.bottom - 52,
            left: 56,
            right: 56,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: h.subBg,
              border:
                h.cardBorderWidth > 0
                  ? `${h.cardBorderWidth}px solid ${h.cardBorder}`
                  : "none",
              borderRadius: Math.min(22, h.cardRadius),
              padding: "16px 28px",
              boxShadow: h.subShadow,
              backdropFilter: h.backdropBlur,
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "center",
              gap: "8px 14px",
            }}
          >
            {visibleWords.map((w, idx) => {
              const active = epTimeSec >= w.s - 0.03 && epTimeSec <= w.e + 0.08;
              const isAccent = Boolean(w.accent) || w.role === "reveal";
              return (
                <span
                  key={`${w.s}-${idx}`}
                  style={{
                    fontSize: isAccent ? 50 : 44,
                    fontWeight: 900,
                    lineHeight: 1.15,
                    padding: isAccent ? "4px 16px" : "2px 4px",
                    borderRadius: 12,
                    background: isAccent ? h.subAccentBg : "transparent",
                    color: isAccent ? h.subAccentText : h.subText,
                    border:
                      isAccent && styleId === "pop_comic"
                        ? "3.5px solid #1b1429"
                        : "none",
                    transform: active ? "scale(1.07)" : "scale(1)",
                    opacity: epTimeSec >= w.s - 0.05 ? 1 : 0.62,
                    textShadow: !isAccent ? h.subStroke : "none",
                  }}
                >
                  {w.w}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
