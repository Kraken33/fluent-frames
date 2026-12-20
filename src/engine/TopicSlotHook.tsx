import React, { useId, useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE_ZONES } from "../../config/channel";
import {
  evalReelPos,
  evalReelVel,
  REEL_TIMING,
  TOPIC_REEL,
  type ReelTiming,
} from "../../config/topicReel";
import type { ModernCharConfig } from "./modernChar";

export type TopicSlotHookProps = {
  /** Target topic ID from TOPIC_REEL (e.g. "angry", "hungry", "tired") */
  targetId: string;
  /** Optional character config (kept optional for backwards-compatible episode calls) */
  heroCfg?: ModernCharConfig;
  /** Optional custom timing override (defaults to shared REEL_TIMING) */
  timing?: ReelTiming;
  /** Optional small subtitle lead-in line rendered cleanly above the spinner pill during spin */
  leadInText?: string;
  /** Optional punctuation suffix shown on the locked target word (default: "!") */
  lockedSuffix?: string;
  /** Optional prefix prepended to every spinning reel word (e.g. "I'M " -> "I'M SCARED!") */
  wordPrefix?: string;
  /** Timestamp when the inline pill smoothly fades out into normal Subtitles (default: 1.85s) */
  exitStart?: number;
  /** Duration of the smooth fade-out handoff into normal Subtitles (default: 0.22s) */
  exitDur?: number;
  /** Deprecated alias kept optional for backwards compatibility */
  eyebrowLabel?: string;
};

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

const easeOutBackSoft = (x: number) => {
  const t = clamp01(x);
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/**
 * Inline Subtitle-Zone Word Spinner (`TopicSlotHook`):
 * Sits cleanly in the exact bottom subtitle focal zone (`bottom ≈ 464px`, centered at `x = 540`,
 * strictly inside `SAFE_ZONES.combined`) — 0% overlap with the character's face and 0% clutter
 * under the top CEFR ladder. Styled cohesively with `Subtitles.tsx`'s warm golden accent pill,
 * with crisp minimal inward chevrons on both sides and smooth vertical word cycling synced 1:1
 * to `evalReelPos(t)` and `synth_word_picker_hook` in `scripts/audio/dsp.py`.
 */
export const TopicSlotHook: React.FC<TopicSlotHookProps> = ({
  targetId,
  timing = REEL_TIMING,
  leadInText = "STOP SAYING THIS WORD...",
  lockedSuffix = "!",
  wordPrefix = "",
  exitStart,
  exitDur,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rawId = useId();
  const blurFilterId = useMemo(
    () => `inline-reel-vblur-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`,
    [rawId]
  );

  const effExitStart = exitStart ?? timing.EXIT_START;
  const effExitDur = exitDur ?? timing.EXIT_DUR;

  const t = frame / fps;
  const exitEnd = effExitStart + effExitDur;

  const targetIndex = useMemo(() => {
    const idx = TOPIC_REEL.findIndex((entry) => entry.id === targetId);
    return idx >= 0 ? idx : 0;
  }, [targetId]);

  const leadInTokens = useMemo(
    () => leadInText.trim().split(/\s+/).filter(Boolean),
    [leadInText]
  );

  // Unmount completely once handoff into Subtitles finishes
  if (t >= exitEnd) {
    return null;
  }

  const N = TOPIC_REEL.length;
  const pos = evalReelPos(t, timing);
  const vel = evalReelVel(t, timing);
  const absVel = Math.abs(vel);

  // Vertical-only blur ONLY during high-speed rush (|vel| >= 10 words/sec);
  // 0 blur throughout the readable deceleration window (0.55-1.55s) & wobble!
  const blurY = absVel < 10.0 ? 0 : clamp((absVel - 10.0) * 0.45, 0, 8);
  const applyMotionBlur = blurY >= 0.35;

  // Lock state (1.85s): refined warm golden rim glow + gentle scale pop (1.0 -> 1.07)
  const isLocked = t >= timing.LOCK_TIME;
  const lockAge = Math.max(0, t - timing.LOCK_TIME);
  const lockPopRaw = isLocked ? easeOutBackSoft(lockAge / 0.18) : 0;
  const pillLockScale = isLocked ? 1 + 0.07 * clamp(lockPopRaw, 0, 1.12) : 1;

  // Clean fade handoff into normal Subtitles at the exact same Y-position
  const isExiting = t >= effExitStart;
  const exitP = isExiting ? clamp01((t - effExitStart) / Math.max(0.01, effExitDur)) : 0;
  const exitOpacity = 1 - exitP * exitP * (3 - 2 * exitP);
  const exitScale = 1 - 0.04 * exitP;

  // Entrance pop on Frame 0 (gentle, instantaneous readability)
  const introP = clamp01(t / 0.14);
  const introScale = 0.94 + 0.06 * introP;

  // Lead-in subtitle line ("STOP SAYING THIS WORD...") stays clear through readable decel, fading on lock
  const leadInFadeIn = clamp01((t - 0.02) / 0.10);
  const leadInFadeOut = 1 - clamp01((t - (timing.LOCK_TIME - 0.14)) / 0.13);
  const leadInOpacity = leadInFadeIn * leadInFadeOut * exitOpacity;

  // Minimal side chevron inward nudge on every integer word crossing + soft tight snap on lock
  let chevronNudge = 0;
  let chevronPulse = 0;
  if (!isLocked && absVel > 0.25) {
    const speedNorm = clamp(absVel / 12, 0.28, 1);
    const frac = vel >= 0 ? pos - Math.floor(pos) : Math.ceil(pos) - pos;
    const kick = Math.exp(-frac * 7.5) * speedNorm;
    chevronNudge = kick * 6.5;
    chevronPulse = kick;
  } else if (isLocked) {
    const settle = clamp01(lockAge / 0.14);
    chevronNudge = 5.0 * settle;
    chevronPulse = Math.max(0, 1 - lockAge * 2.4);
  }

  const centerSlot = Math.round(pos);
  const visibleSlots = [centerSlot - 1, centerSlot, centerSlot + 1];

  const PILL_W = wordPrefix ? 560 : 472;
  const PILL_H = 112;
  const ROW_STEP_Y = 92;

  const getWordFontSize = (text: string) => {
    const len = text.length;
    return len >= 14 ? 42 : len >= 12 ? 46 : len >= 10 ? 50 : len >= 8 ? 54 : 62;
  };
  const lockedWinnerText = `${wordPrefix}${TOPIC_REEL[targetIndex].word}${lockedSuffix}`;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: SAFE_ZONES.combined.bottom + 24,
        fontFamily: '"Arial Black", "Montserrat", "Inter", system-ui, sans-serif',
      }}
    >
      {/* Hidden inline SVG filter mounted ONLY while high-speed vertical motion blur is active */}
      {applyMotionBlur && !isLocked && (
        <svg
          width={0}
          height={0}
          style={{ position: "absolute", pointerEvents: "none" }}
          aria-hidden="true"
        >
          <defs>
            <filter
              id={blurFilterId}
              x="-5%"
              y="-40%"
              width="110%"
              height="180%"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation={`0 ${blurY.toFixed(2)}`}
              />
            </filter>
          </defs>
        </svg>
      )}

      {/* Stacked container cleanly centered at x = 540 inside SAFE_ZONES.combined */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
          opacity: exitOpacity,
        }}
      >
        {/* Crisp spoken lead-in subtitle line above the pill (0.05 - 1.35s) */}
        {leadInTokens.length > 0 && leadInOpacity > 0.01 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "center",
              gap: "4px 12px",
              opacity: leadInOpacity,
              transform: `translateY(${((1 - leadInFadeOut) * 6).toFixed(1)}px)`,
              fontSize: 40,
              fontWeight: 900,
              letterSpacing: "0.02em",
              lineHeight: 1.12,
              textTransform: "uppercase",
            }}
          >
            {leadInTokens.map((word, idx) => {
              const step = 1.20 / Math.max(1, leadInTokens.length);
              const ws = 0.05 + idx * step;
              const we = ws + step;
              const isSpoken = t >= ws - 0.02 && t <= we + 0.06;
              return (
                <span
                  key={`${word}-${idx}`}
                  style={{
                    color: isSpoken ? "#8BE9FF" : "#FFFFFF",
                    WebkitTextStroke: "3.4px #0b0a0e",
                    paintOrder: "stroke fill",
                    textShadow: "0 5px 0 #0b0a0e, 0 8px 18px rgba(0, 0, 0, 0.68)",
                  }}
                >
                  {word}
                </span>
              );
            })}
          </div>
        )}

        {/* Inline Spinner Row: Left Chevron ▸ [ Golden Word Pill ] ◂ Right Chevron */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            transform: `scale(${(introScale * pillLockScale * exitScale).toFixed(4)})`,
            transformOrigin: "50% 50%",
          }}
        >
          {/* Left inward chevron ▸ */}
          <svg
            width={28}
            height={32}
            viewBox="0 0 28 32"
            aria-hidden="true"
            style={{
              transform: `translateX(${chevronNudge.toFixed(2)}px) scale(${(
                1 +
                0.08 * chevronPulse
              ).toFixed(3)})`,
              filter: isLocked
                ? "drop-shadow(0 4px 0 #0b0a0e) drop-shadow(0 0 12px rgba(255, 218, 72, 0.72))"
                : "drop-shadow(0 4px 0 #0b0a0e)",
              flexShrink: 0,
            }}
          >
            <path
              d="M5 5.5 L23 16 L5 26.5 Z"
              fill={isLocked ? "#FFE24A" : "#FFD966"}
              stroke="#0b0a0e"
              strokeWidth={3.2}
              strokeLinejoin="round"
            />
          </svg>

          {/* Clipped Golden-Rimmed Subtitle Word Window */}
          <div
            style={{
              position: "relative",
              width: PILL_W,
              height: PILL_H,
              display: isLocked ? "flex" : "block",
              alignItems: isLocked ? "center" : undefined,
              justifyContent: isLocked ? "center" : undefined,
              borderRadius: 22,
              overflow: "hidden",
              background: isLocked
                ? "linear-gradient(180deg, rgba(46, 30, 10, 0.92) 0%, rgba(24, 17, 11, 0.96) 100%)"
                : "linear-gradient(180deg, rgba(20, 18, 26, 0.90) 0%, rgba(12, 11, 18, 0.94) 100%)",
              border: isLocked
                ? "3.5px solid #FFE24A"
                : "3px solid rgba(255, 224, 71, 0.82)",
              boxShadow: isLocked
                ? "0 7px 0 #0b0a0e, 0 0 28px rgba(255, 212, 42, 0.58), inset 0 0 24px rgba(255, 168, 24, 0.24)"
                : "0 7px 0 #0b0a0e, 0 12px 28px rgba(0, 0, 0, 0.48), inset 0 0 18px rgba(255, 165, 20, 0.14)",
              boxSizing: "border-box",
            }}
          >
            {isLocked ? (
              /* Plain static centered locked winner (zero nested compositor layers / zero tile drops!) */
              <span
                style={{
                  fontSize: getWordFontSize(lockedWinnerText),
                  fontWeight: 900,
                  letterSpacing: "0.02em",
                  lineHeight: 1,
                  color: "#FFE24A",
                  WebkitTextStroke: "4px #0b0a0e",
                  paintOrder: "stroke fill",
                  textShadow:
                    "0 5px 0 #0b0a0e, 0 0 18px rgba(255, 212, 42, 0.72)",
                  whiteSpace: "nowrap",
                }}
              >
                {lockedWinnerText}
              </span>
            ) : (
              <>
                {/* 3 visible vertically cycling words */}
                {visibleSlots.map((slot) => {
                  const offset = slot - pos;
                  if (Math.abs(offset) > 1.65) return null;

                  const topicIdx =
                    (((targetIndex - timing.TOTAL_STEPS + slot) % N) + N) % N;
                  const topic = TOPIC_REEL[topicIdx];
                  const displayWord = `${wordPrefix}${topic.word}`;

                  const yOffset = offset * ROW_STEP_Y;
                  const dist = Math.abs(offset);
                  const rowScale = 1 - clamp(dist * 0.14, 0, 0.22);
                  const rowOpacity = clamp(1 - dist * 0.72, 0.18, 1);

                  return (
                    <div
                      key={slot}
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: PILL_H / 2 + yOffset - 42,
                        height: 84,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        transform: `scale(${rowScale.toFixed(4)})`,
                        opacity: rowOpacity,
                        filter: applyMotionBlur ? `url(#${blurFilterId})` : undefined,
                      }}
                    >
                      <span
                        style={{
                          fontSize: getWordFontSize(displayWord),
                          fontWeight: 900,
                          letterSpacing: "0.02em",
                          lineHeight: 1,
                          color: "#FFF8DF",
                          WebkitTextStroke: "4px #0b0a0e",
                          paintOrder: "stroke fill",
                          textShadow: "0 5px 0 #0b0a0e",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {displayWord}
                      </span>
                    </div>
                  );
                })}

                {/* Soft top & bottom inner glass feather mask during spin */}
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: 0,
                    height: 24,
                    background:
                      "linear-gradient(180deg, rgba(16, 14, 20, 0.84) 0%, rgba(16, 14, 20, 0) 100%)",
                    pointerEvents: "none",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 24,
                    background:
                      "linear-gradient(0deg, rgba(16, 14, 20, 0.84) 0%, rgba(16, 14, 20, 0) 100%)",
                    pointerEvents: "none",
                  }}
                />
              </>
            )}
          </div>

          {/* Right inward chevron ◂ */}
          <svg
            width={28}
            height={32}
            viewBox="0 0 28 32"
            aria-hidden="true"
            style={{
              transform: `translateX(${(-chevronNudge).toFixed(2)}px) scale(${(
                1 +
                0.08 * chevronPulse
              ).toFixed(3)})`,
              filter: isLocked
                ? "drop-shadow(0 4px 0 #0b0a0e) drop-shadow(0 0 12px rgba(255, 218, 72, 0.72))"
                : "drop-shadow(0 4px 0 #0b0a0e)",
              flexShrink: 0,
            }}
          >
            <path
              d="M23 5.5 L5 16 L23 26.5 Z"
              fill={isLocked ? "#FFE24A" : "#FFD966"}
              stroke="#0b0a0e"
              strokeWidth={3.2}
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </AbsoluteFill>
  );
};
