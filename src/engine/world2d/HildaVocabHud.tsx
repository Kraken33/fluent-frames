import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE_ZONES, type CefrLevel } from "../../../config/channel";
import type { WordTiming } from "../types";
import type { VocabBeat } from "../VocabHud";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutBack = (p: number) => {
  const c = clamp01(p);
  const c1 = 1.6;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};

const INK = "#4a2f40";
const PAPER = "#faf0de";
const PAPER_DARK = "#f2e2c6";
const FONT_SERIF = "'Georgia', 'Palatino', 'Avenir Next', serif";
const FONT_SANS = "'Avenir Next', 'Nunito', system-ui, sans-serif";

const HILDA_TIER_COLOR: Record<CefrLevel | "IRL", { bg: string; text: string; label: string }> = {
  A1: { bg: "#8a7882", text: "#fff9ef", label: "BEGINNER" },
  A2: { bg: "#3d7a6e", text: "#fffaf0", label: "ELEMENTARY" },
  B1: { bg: "#3a668c", text: "#fffaf0", label: "INTERMEDIATE" },
  B2: { bg: "#c46336", text: "#fffaf0", label: "UPPER-INT" },
  C1: { bg: "#7a3b75", text: "#fff8e8", label: "ADVANCED" },
  IRL: { bg: "#c98f24", text: "#261621", label: "REAL LIFE" },
};

export type HildaHudProps = {
  beats: VocabBeat[];
  words: WordTiming[];
  a1SkipSec: number;
  ladderSweepSec?: number;
  pivotTeaseStart?: number;
  pivotTeaseEnd?: number;
  teaseStartSec: number;
  teaseTemplate: string;
  irlRevealSec: number;
  irlPhrase: string;
  irlIpa: string;
  irlGloss: string;
  irlTemplate: string;
  subtitlesStartAfterSec: number;
  endPromptText?: string;
  endPromptStartSec?: number;
  showSubtitles?: boolean;
};

const TIERS: Array<CefrLevel | "IRL"> = ["A1", "A2", "B1", "B2", "C1", "IRL"];

export const HildaVocabHud: React.FC<HildaHudProps> = ({
  beats,
  words,
  a1SkipSec,
  ladderSweepSec = 4.5,
  pivotTeaseStart = 30.5,
  pivotTeaseEnd = 34.5,
  teaseStartSec,
  teaseTemplate,
  irlRevealSec,
  irlPhrase,
  irlIpa,
  irlGloss,
  irlTemplate,
  subtitlesStartAfterSec,
  endPromptText = "Which level is you? 👇",
  endPromptStartSec,
  showSubtitles = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const a1Skipped = t >= a1SkipSec;
  const inPivotTease = t >= pivotTeaseStart && t <= pivotTeaseEnd;
  const inIrlTease = t >= teaseStartSec && t < irlRevealSec;
  const isIrlUnlocked = t >= irlRevealSec;

  const activeBeat = useMemo(() => {
    if (inIrlTease || isIrlUnlocked) return null;
    return beats.find((b) => t >= b.start && t < b.end) ?? null;
  }, [beats, t, inIrlTease, isIrlUnlocked]);

  const activeTier: CefrLevel | "IRL" | null = isIrlUnlocked
    ? "IRL"
    : inIrlTease
      ? null
      : activeBeat?.level ?? null;

  // Subtitle chunking (max 3 words, sentence boundary & reveal word isolation)
  const activeSubWords = useMemo(() => {
    if (!showSubtitles || t < subtitlesStartAfterSec) return [];
    const chunks: WordTiming[][] = [];
    let cur: WordTiming[] = [];
    for (const w of words) {
      if (w.e < subtitlesStartAfterSec) continue;
      const prev = cur[cur.length - 1];
      const brk =
        cur.length >= 3 ||
        (prev && /[.!?]$/.test(prev.w)) ||
        (prev && w.s - prev.e > 0.42) ||
        (prev && (w.role === "reveal") !== (prev.role === "reveal"));
      if (brk && cur.length > 0) {
        chunks.push(cur);
        cur = [];
      }
      cur.push(w);
    }
    if (cur.length) chunks.push(cur);

    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const s = c[0].s - 0.04;
      const nextS = chunks[i + 1]?.[0].s ?? c[c.length - 1].e + 0.6;
      const e = Math.min(c[c.length - 1].e + 0.36, nextS - 0.02);
      if (t >= s && t <= e) return c;
    }
    return [];
  }, [words, t, showSubtitles, subtitlesStartAfterSec]);

  const safe = SAFE_ZONES.combined;

  // Render Cloze Card (either active CEFR tier, Golden Tease, or Golden Unlocked IRL)
  const renderCard = () => {
    if (inIrlTease || isIrlUnlocked) {
      const revealP = isIrlUnlocked ? clamp01((t - irlRevealSec) / 0.36) : 0;
      const popScale = isIrlUnlocked ? 0.85 + 0.15 * easeOutBack(revealP) : 1;
      const tmpl = isIrlUnlocked ? irlTemplate : teaseTemplate;
      const [before, after] = tmpl.split("{word}");

      return (
        <div
          style={{
            background: isIrlUnlocked
              ? "linear-gradient(180deg, #fff5d6 0%, #f5dfb0 100%)"
              : "#382433",
            border: `3.5px solid ${isIrlUnlocked ? "#b57c16" : "#e3ae42"}`,
            borderRadius: 18,
            padding: "20px 26px 18px",
            boxShadow:
              "0 8px 0 rgba(74, 47, 64, 0.36), 0 16px 32px rgba(40, 22, 34, 0.28)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span
              style={{
                background: "#d99b26",
                color: "#291823",
                borderRadius: 9,
                padding: "5px 14px",
                fontSize: 20,
                fontWeight: 900,
                fontFamily: FONT_SANS,
                letterSpacing: "0.05em",
              }}
            >
              {isIrlUnlocked ? "IRL ★ REAL LIFE" : "IRL 🔒 • REAL LIFE"}
            </span>
            {isIrlUnlocked && (
              <span
                style={{
                  fontSize: 21,
                  fontWeight: 700,
                  color: "#6b4c3b",
                  opacity: revealP,
                  fontFamily: FONT_SANS,
                }}
              >
                {irlIpa}
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: 35,
              lineHeight: 1.3,
              fontWeight: 800,
              color: isIrlUnlocked ? "#331e2c" : "#fff4dc",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "8px 10px",
            }}
          >
            {before && <span>“{before.trim()}</span>}
            {!isIrlUnlocked ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "4px 18px",
                  borderRadius: 12,
                  background: "rgba(227, 174, 66, 0.22)",
                  border: "3px dashed #f0bd54",
                  color: "#f5cb6e",
                  fontSize: 28,
                  fontFamily: FONT_SANS,
                  letterSpacing: "0.08em",
                }}
              >
                [ ████████ ]
              </span>
            ) : (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "4px 18px",
                  borderRadius: 12,
                  background: "#d99b26",
                  color: "#261621",
                  border: `2.5px solid ${INK}`,
                  transform: `scale(${popScale})`,
                }}
              >
                {irlPhrase}
              </span>
            )}
            {after && (
            <span
              style={{
                marginLeft: /^[.!?]/.test(after.trim()) ? -7 : 0,
              }}
            >
              {after.trim()}”
            </span>
          )}
          </div>

          {isIrlUnlocked && (
            <div
              style={{
                fontSize: 22,
                fontWeight: 600,
                color: "#694c5a",
                opacity: revealP,
                fontFamily: FONT_SANS,
              }}
            >
              {irlGloss}
            </div>
          )}
        </div>
      );
    }

    if (!activeBeat || !activeBeat.sentenceTemplate) return null;

    const revT = activeBeat.revealSec ?? activeBeat.start;
    const isRevealed = t >= revT;
    const revP = isRevealed ? clamp01((t - revT) / 0.34) : 0;
    const popScale = isRevealed ? 0.86 + 0.14 * easeOutBack(revP) : 1;
    const tierCol = HILDA_TIER_COLOR[activeBeat.level];
    const [before, after] = activeBeat.sentenceTemplate.split("{word}");

    return (
      <div
        style={{
          background: PAPER,
          border: `3px solid ${INK}`,
          borderRadius: 18,
          padding: "20px 26px 18px",
          boxShadow:
            "0 8px 0 rgba(74, 47, 64, 0.34), 0 14px 28px rgba(45, 25, 38, 0.22)",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span
            style={{
              background: tierCol.bg,
              color: tierCol.text,
              borderRadius: 9,
              padding: "5px 14px",
              fontSize: 20,
              fontWeight: 900,
              fontFamily: FONT_SANS,
              letterSpacing: "0.05em",
            }}
          >
            {activeBeat.level} • {tierCol.label}
          </span>
          {isRevealed && activeBeat.ipa && (
            <span
              style={{
                fontSize: 21,
                fontWeight: 700,
                color: "#735364",
                opacity: revP,
                fontFamily: FONT_SANS,
              }}
            >
              {activeBeat.ipa}
            </span>
          )}
        </div>

        <div
          style={{
            fontSize: 33,
            lineHeight: 1.3,
            fontWeight: 800,
            color: "#3b2333",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "6px 10px",
          }}
        >
          {before && <span>“{before.trim()}</span>}
          {!isRevealed ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: 164,
                height: 46,
                borderRadius: 11,
                background: "rgba(61, 122, 110, 0.12)",
                border: `3px dashed ${tierCol.bg}`,
                color: tierCol.bg,
                fontSize: 24,
                fontFamily: FONT_SANS,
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
                padding: "3px 16px",
                borderRadius: 12,
                background: tierCol.bg,
                color: tierCol.text,
                transform: `scale(${popScale})`,
              }}
            >
              {activeBeat.phrase}
            </span>
          )}
          {after && (
            <span
              style={{
                marginLeft: /^[.!?]/.test(after.trim()) ? -7 : 0,
              }}
            >
              {after.trim()}”
            </span>
          )}
        </div>

        {isRevealed && (
          <div
            style={{
              fontSize: 21,
              fontWeight: 600,
              color: "#735364",
              opacity: revP,
              fontFamily: FONT_SANS,
            }}
          >
            {activeBeat.gloss}
          </div>
        )}
      </div>
    );
  };

  const showEndPrompt =
    endPromptStartSec !== undefined && t >= endPromptStartSec;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", fontFamily: FONT_SERIF }}>
      {/* TOP BRAND BAR + 6-PILL CEFR LADDER + CLOZE CARD */}
      <div
        style={{
          position: "absolute",
          top: safe.top - 52,
          left: 56,
          right: 56,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {/* Minimal Storybook Top Eyebrow */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "0 4px",
          }}
        >
          <span
            style={{
              background: "rgba(56, 36, 51, 0.78)",
              color: "#fae8cc",
              padding: "6px 16px",
              borderRadius: 999,
              fontSize: 19,
              fontWeight: 800,
              fontFamily: FONT_SANS,
              letterSpacing: "0.08em",
              border: "2px solid rgba(250, 232, 204, 0.35)",
            }}
          >
            ENGLISH A1 → C1
          </span>
          <span
            style={{
              background: "rgba(56, 36, 51, 0.78)",
              color: "#f5c556",
              padding: "6px 16px",
              borderRadius: 999,
              fontSize: 19,
              fontWeight: 800,
              fontFamily: FONT_SANS,
              letterSpacing: "0.05em",
              border: "2px solid rgba(245, 197, 86, 0.4)",
            }}
          >
            STOP SAYING “HUNGRY”
          </span>
        </div>

        {/* 6-Pill CEFR Ladder (A1 struck-through after a1SkipSec + IRL 🔒 pulse on Pivot) */}
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            position: "relative",
          }}
        >
          {TIERS.map((tier, idx) => {
            const isA1 = tier === "A1";
            const isIrl = tier === "IRL";
            const isActive = activeTier === tier;
            const col = HILDA_TIER_COLOR[tier];

            // Light wave sweep across A2..C1 on ladderSweepSec
            const sweepU = (t - ladderSweepSec) / 0.55;
            const sweepHit =
              !isA1 && !isIrl && sweepU >= 0 && sweepU <= 1.2
                ? Math.max(0, 1 - Math.abs(sweepU * 4 - (idx - 1)) * 1.4)
                : 0;

            const irlWobble =
              isIrl && (inPivotTease || inIrlTease)
                ? Math.sin(t * 22) * 3.5
                : 0;

            return (
              <div
                key={tier}
                style={{
                  flex: isIrl ? "1.35" : "1",
                  height: 54,
                  borderRadius: 13,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: isIrl ? 21 : 23,
                  fontWeight: 900,
                  fontFamily: FONT_SANS,
                  background: isActive
                    ? col.bg
                    : isIrl && (inPivotTease || inIrlTease)
                      ? "#4a2f3d"
                      : sweepHit > 0.25
                        ? col.bg
                        : PAPER_DARK,
                  color: isActive || sweepHit > 0.25
                    ? col.text
                    : isIrl
                      ? inPivotTease || inIrlTease
                        ? "#ffd46b"
                        : "#9e6b16"
                      : isA1 && a1Skipped
                        ? "#8a707e"
                        : "#3b2333",
                  opacity: isA1 && a1Skipped ? 0.5 : 1,
                  textDecoration: isA1 && a1Skipped ? "line-through" : "none",
                  textDecorationThickness: "3.5px",
                  border: `3px solid ${
                    isIrl && (inPivotTease || inIrlTease) ? "#f0bd54" : INK
                  }`,
                  boxShadow:
                    isActive || (isIrl && (inPivotTease || inIrlTease))
                      ? "0 5px 0 rgba(74, 47, 64, 0.42)"
                      : "0 3px 0 rgba(74, 47, 64, 0.24)",
                  transform: `translateY(${isActive ? -2 : 0}px) rotate(${irlWobble}deg) scale(${
                    isActive ? 1.04 : 1 + sweepHit * 0.08
                  })`,
                }}
              >
                {isIrl ? (isIrlUnlocked ? "IRL ★" : "IRL 🔒") : tier}
              </div>
            );
          })}

          {/* Mid-Pivot Golden Pointer Chip below IRL 🔒 */}
          {inPivotTease && (
            <div
              style={{
                position: "absolute",
                right: 0,
                top: 64,
                background: "#3b2333",
                color: "#ffd66b",
                border: "2.5px solid #f0bd54",
                borderRadius: 10,
                padding: "6px 14px",
                fontSize: 18,
                fontWeight: 900,
                fontFamily: FONT_SANS,
                letterSpacing: "0.06em",
                boxShadow: "0 6px 16px rgba(0,0,0,0.3)",
              }}
            >
              ▲ REAL-LIFE BONUS
            </div>
          )}
        </div>

        {/* Active Cloze-Sentence Card */}
        {renderCard()}
      </div>

      {/* SILENT SAFE-ZONE ENGAGEMENT PILL IN FINAL 3 SECONDS */}
      {showEndPrompt && (
        <div
          style={{
            position: "absolute",
            bottom: safe.bottom + 76,
            left: 56,
            right: 56,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "rgba(56, 36, 51, 0.88)",
              color: "#fff4dc",
              border: "2.5px solid #f0bd54",
              borderRadius: 999,
              padding: "10px 26px",
              fontSize: 26,
              fontWeight: 800,
              fontFamily: FONT_SANS,
              boxShadow: "0 8px 20px rgba(24, 14, 28, 0.35)",
            }}
          >
            {endPromptText}
          </div>
        </div>
      )}

      {/* BOTTOM HILDA PAPER SUBTITLES (Cleanly in street zone, zero shoe overlap) */}
      {activeSubWords.length > 0 && (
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
              background: PAPER,
              border: `3px solid ${INK}`,
              borderRadius: 18,
              padding: "14px 26px",
              boxShadow: "0 6px 0 rgba(74, 47, 64, 0.42)",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "center",
              gap: "6px 13px",
            }}
          >
            {activeSubWords.map((w, idx) => {
              const active = t >= w.s - 0.03 && t <= w.e + 0.08;
              const isAcc = Boolean(w.accent) || w.role === "reveal";
              return (
                <span
                  key={`${w.s}-${idx}`}
                  style={{
                    fontSize: isAcc ? 48 : 42,
                    fontWeight: 900,
                    lineHeight: 1.15,
                    padding: isAcc ? "3px 14px" : "2px 3px",
                    borderRadius: 11,
                    background: isAcc ? "#d97a4a" : "transparent",
                    color: isAcc ? "#fffaf0" : "#3b2333",
                    transform: active ? "scale(1.06)" : "scale(1)",
                    opacity: t >= w.s - 0.05 ? 1 : 0.58,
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
