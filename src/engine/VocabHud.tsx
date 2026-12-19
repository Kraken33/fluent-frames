import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import {
  CEFR_ORDER,
  CEFR_THEME,
  SAFE_ZONES,
  type CefrLevel,
} from "../../config/channel";

export type VocabBeat = {
  level: CefrLevel;
  phrase: string;
  gloss: string;
  clockLabel?: string;
  start: number;
  end: number;
  /** When the spotlight phrase card pops in (defaults to start) */
  cardStart?: number;
};

type VocabHudProps = {
  episodeCode: string; // e.g. "EP. 01"
  packCode: string; // e.g. "PACK #01"
  baseWord: string; // e.g. "TIRED"
  hookEnd: number;
  outroStart: number;
  quizRevealTime?: number;
  quizQuestion?: string;
  quizAnswer?: string;
  quizAnswerLevel?: CefrLevel;
  /** Optional custom CTA pill text for the outro card (defaults to companion app pack CTA) */
  outroCtaLabel?: string;
  beats: VocabBeat[];
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = clamp01(x);
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/**
 * Reusable English Learner Overlay HUD (A1 -> C1 Ladder):
 *   1. Top Learner Channel Bar + Live A1..C1 Progress Ladder (with locked future tiers)
 *   2. Hook Banner: STOP SAYING "<BASE WORD>" with animated red slash
 *   3. Floating Phrase Spotlight Card synced to each CEFR beat
 *   4. Outro Quick-Recall Mini-Quiz + Companion App Pack CTA badge
 *
 * Strictly positioned inside SAFE_ZONES.combined so TikTok/Reels/Shorts UI never clips it,
 * while keeping the center portrait frame (y ~ 34%..68%) clear for the 2D character face!
 */
export const VocabHud: React.FC<VocabHudProps> = ({
  episodeCode,
  packCode,
  baseWord,
  hookEnd,
  outroStart,
  quizRevealTime,
  quizQuestion,
  quizAnswer,
  quizAnswerLevel = "B2",
  outroCtaLabel,
  beats,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const isHook = t < hookEnd;
  const isOutro = t >= outroStart;
  const activeBeat = beats.find((b) => t >= b.start && t < b.end) ?? null;

  // Highest unlocked CEFR index
  let activeIdx = -1;
  if (isOutro) {
    activeIdx = CEFR_ORDER.length;
  } else if (activeBeat) {
    activeIdx = CEFR_ORDER.indexOf(activeBeat.level);
  } else {
    for (let i = beats.length - 1; i >= 0; i--) {
      if (t >= beats[i].start) {
        activeIdx = CEFR_ORDER.indexOf(beats[i].level);
        break;
      }
    }
  }

  const hookPop = easeOutBack(t / 0.28);
  const slashProgress = clamp01((t - 0.35) / 0.25);

  const cardStart = activeBeat ? activeBeat.cardStart ?? activeBeat.start : 0;
  const cardAge = activeBeat ? t - cardStart : -1;
  const cardPop = cardAge >= 0 ? easeOutBack(cardAge / 0.24) : 0;

  const quizAge = t - outroStart;
  const quizPop = isOutro ? easeOutBack(quizAge / 0.25) : 0;
  const showQuizAnswer =
    quizRevealTime !== undefined && t >= quizRevealTime;
  const answerPop =
    showQuizAnswer && quizRevealTime !== undefined
      ? easeOutBack((t - quizRevealTime) / 0.22)
      : 0;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        paddingTop: 158,
        paddingLeft: 48,
        paddingRight: 48,
        fontFamily: '"Arial Black", "Montserrat", "Inter", system-ui, sans-serif',
      }}
    >
      {/* 1. REUSABLE TOP LEARNER BAR + A1 -> C1 LADDER */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 9,
          width: "100%",
        }}
      >
        {/* Top Pill: Channel Identity + Episode + Optional Time-of-Day */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "rgba(13, 16, 28, 0.84)",
            border: "2.5px solid rgba(255, 255, 255, 0.22)",
            borderRadius: 999,
            padding: "7px 20px",
            boxShadow: "0 6px 20px rgba(0, 0, 0, 0.45)",
          }}
        >
          <span
            style={{
              fontSize: 21,
              fontWeight: 900,
              letterSpacing: "0.08em",
              color: "#FFE047",
            }}
          >
            ENGLISH A1→C1
          </span>
          <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 20 }}>•</span>
          <span
            style={{
              fontSize: 20,
              fontWeight: 800,
              color: "#E8EEF8",
              letterSpacing: "0.05em",
            }}
          >
            {episodeCode}
          </span>
          {activeBeat?.clockLabel && (
            <>
              <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 20 }}>•</span>
              <span
                style={{
                  fontSize: 20,
                  fontWeight: 800,
                  color: "#8BE9FF",
                  letterSpacing: "0.04em",
                }}
              >
                {activeBeat.clockLabel}
              </span>
            </>
          )}
        </div>

        {/* Live 5-Tier CEFR Progress Ladder */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "rgba(11, 14, 24, 0.78)",
            border: "2.5px solid rgba(255, 255, 255, 0.16)",
            borderRadius: 18,
            padding: "8px 14px",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
          }}
        >
          {CEFR_ORDER.map((lvl, idx) => {
            const theme = CEFR_THEME[lvl];
            const isCurrent = !isOutro && activeIdx === idx;
            const isDone = activeIdx > idx;
            const isLocked = activeIdx < idx;
            return (
              <div
                key={lvl}
                style={{
                  minWidth: 112,
                  padding: "7px 14px",
                  borderRadius: 12,
                  textAlign: "center",
                  background: isCurrent
                    ? theme.bg
                    : isDone
                    ? "rgba(255, 255, 255, 0.14)"
                    : "rgba(255, 255, 255, 0.05)",
                  border: isCurrent
                    ? `3px solid ${theme.border}`
                    : isDone
                    ? "2px solid rgba(255, 255, 255, 0.35)"
                    : "2px solid rgba(255, 255, 255, 0.12)",
                  boxShadow: isCurrent
                    ? `0 0 22px ${theme.glow}, 0 4px 0 #0b0a0e`
                    : "none",
                  transform: isCurrent ? "scale(1.08)" : "scale(1)",
                  color: isCurrent
                    ? theme.text
                    : isDone
                    ? "#B8F7C8"
                    : "rgba(255,255,255,0.45)",
                  fontSize: 24,
                  fontWeight: 900,
                  letterSpacing: "0.04em",
                }}
              >
                {isDone ? `${lvl} ✓` : isLocked && lvl === "C1" ? "C1 🔒" : lvl}
              </div>
            );
          })}
        </div>

        {/* 2. HOOK CARD: STOP SAYING "<BASE WORD>" */}
        {isHook && (
          <div
            style={{
              marginTop: 14,
              transform: `scale(${hookPop.toFixed(4)}) rotate(-2deg)`,
              background: "linear-gradient(135deg, #1b1829 0%, #101424 100%)",
              border: "4px solid #ff4a4a",
              borderRadius: 24,
              padding: "16px 34px",
              textAlign: "center",
              boxShadow: "0 10px 0 #0b0a0e, 0 16px 34px rgba(255, 50, 50, 0.35)",
            }}
          >
            <div
              style={{
                fontSize: 24,
                fontWeight: 900,
                color: "#FF8585",
                letterSpacing: "0.14em",
                marginBottom: 4,
              }}
            >
              STOP SAYING
            </div>
            <div
              style={{
                position: "relative",
                display: "inline-block",
                fontSize: 64,
                fontWeight: 900,
                color: "#FFFFFF",
                letterSpacing: "0.03em",
                WebkitTextStroke: "3px #0b0a0e",
                paintOrder: "stroke fill",
              }}
            >
              “{baseWord}”
              {/* Animated red strike-through slash */}
              <div
                style={{
                  position: "absolute",
                  left: "-6%",
                  top: "52%",
                  width: `${(slashProgress * 112).toFixed(1)}%`,
                  height: 11,
                  background: "#FF2E2E",
                  border: "2.5px solid #0b0a0e",
                  borderRadius: 6,
                  transform: "translateY(-50%) rotate(-5deg)",
                  boxShadow: "0 0 18px rgba(255, 46, 46, 0.85)",
                }}
              />
            </div>
          </div>
        )}

        {/* 3. FLOATING PHRASE SPOTLIGHT CARD (A1..C1) */}
        {activeBeat && cardAge >= 0 && (
          <div
            style={{
              marginTop: 6,
              transform: `scale(${cardPop.toFixed(4)})`,
              background: "rgba(13, 16, 28, 0.92)",
              border: `4px solid ${CEFR_THEME[activeBeat.level].border}`,
              borderRadius: 22,
              padding: "10px 24px 12px",
              minWidth: 540,
              maxWidth: 780,
              textAlign: "center",
              boxShadow: `0 8px 0 #0b0a0e, 0 12px 30px ${CEFR_THEME[activeBeat.level].glow}`,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 12,
                marginBottom: 4,
              }}
            >
              <span
                style={{
                  background: CEFR_THEME[activeBeat.level].bg,
                  border: `2.5px solid ${CEFR_THEME[activeBeat.level].border}`,
                  color: CEFR_THEME[activeBeat.level].text,
                  borderRadius: 10,
                  padding: "3px 14px",
                  fontSize: 22,
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                }}
              >
                {activeBeat.level} • {CEFR_THEME[activeBeat.level].label}
              </span>
            </div>
            <div
              style={{
                fontSize: activeBeat.phrase.length > 15 ? 48 : 56,
                fontWeight: 900,
                color: activeBeat.level === "C1" ? "#FFE24A" : "#FFFFFF",
                letterSpacing: "0.02em",
                lineHeight: 1.1,
                WebkitTextStroke: "3px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: "0 5px 0 #0b0a0e",
              }}
            >
              {activeBeat.phrase}
            </div>
            <div
              style={{
                marginTop: 6,
                fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                fontSize: 26,
                fontWeight: 700,
                color: "#D9E4F5",
                letterSpacing: "0.01em",
              }}
            >
              {activeBeat.gloss}
            </div>
          </div>
        )}

        {/* 4. OUTRO MINI-QUIZ + APP PACK CTA */}
        {isOutro && (
          <div
            style={{
              marginTop: 6,
              transform: `scale(${quizPop.toFixed(4)})`,
              background: "rgba(13, 16, 28, 0.94)",
              border: "4px solid #FFE047",
              borderRadius: 22,
              padding: "12px 24px 14px",
              minWidth: 600,
              maxWidth: 780,
              textAlign: "center",
              boxShadow: "0 8px 0 #0b0a0e, 0 14px 30px rgba(255, 224, 71, 0.30)",
            }}
          >
            <div
              style={{
                fontSize: 22,
                fontWeight: 900,
                color: "#FFE047",
                letterSpacing: "0.12em",
                marginBottom: 6,
              }}
            >
              QUICK RECALL TEST
            </div>
            {quizQuestion && (
              <div
                style={{
                  fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                  fontSize: 27,
                  fontWeight: 800,
                  color: "#FFFFFF",
                  lineHeight: 1.25,
                }}
              >
                {quizQuestion}
              </div>
            )}
            {showQuizAnswer && quizAnswer && (
              <div
                style={{
                  marginTop: 10,
                  transform: `scale(${answerPop.toFixed(4)})`,
                  display: "inline-block",
                  background: CEFR_THEME[quizAnswerLevel].bg,
                  border: `3px solid ${CEFR_THEME[quizAnswerLevel].border}`,
                  borderRadius: 14,
                  padding: "6px 22px",
                  fontSize: 38,
                  fontWeight: 900,
                  color: "#FFE24A",
                  WebkitTextStroke: "2px #0b0a0e",
                  paintOrder: "stroke fill",
                }}
              >
                {quizAnswer}
              </div>
            )}
            <div
              style={{
                marginTop: 12,
                display: "flex",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  background: "linear-gradient(90deg, #ff7a18 0%, #ff4500 100%)",
                  border: "3px solid #0b0a0e",
                  borderRadius: 999,
                  padding: "7px 22px",
                  fontSize: 22,
                  fontWeight: 900,
                  color: "#FFFFFF",
                  letterSpacing: "0.05em",
                  boxShadow: "0 4px 0 #0b0a0e",
                }}
              >
                {outroCtaLabel ?? `SAVE ALL 5 VISUAL CARDS • ${packCode} IN BIO`}
              </div>
            </div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
