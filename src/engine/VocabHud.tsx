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
  /**
   * Optional Retention v3 reveal timestamp (seconds).
   * - When omitted, preserves 100% legacy v2 immediate-reveal behavior.
   * - When paired with `sentenceTemplate` (recommended v3 Context -> Word -> Construction mode):
   *   `[cardStart, revealSec)` displays the example construction with a clean glowing blank slot
   *   where `{word}` goes (no quiz badge or countdown bar); at `t >= revealSec`, `phrase` snaps
   *   into that slot as a tier-colored highlight pill with spring pop + inline IPA + 1-line gloss.
   * - When set WITHOUT `sentenceTemplate` (legacy mystery mode): renders `[ ? ? ? ]` / `clueHint`.
   */
  revealSec?: number;
  /**
   * Optional Cloze-Sentence template with `{word}` placeholder (e.g. `"I get so {word} waiting for a reply."`).
   * Enables Retention v3 Cloze-Sentence Slot-In mode on the top card.
   */
  sentenceTemplate?: string;
  /** Optional custom mystery badge text while `t < revealSec` (legacy mystery mode only) */
  guessBadge?: string;
  /** Optional 1-line mystery prompt/clue shown while `t < revealSec` (legacy mystery mode only) */
  guessPrompt?: string;
  /** Optional masked hint hero text shown while `t < revealSec` (legacy mystery mode only) */
  clueHint?: string;
  /** Optional IPA pronunciation chip rendered inline next to the level badge after reveal (zero extra height) */
  ipa?: string;
};

export type VocabHudBonusCard = {
  phrase: string;
  gloss: string;
  /** Optional pill header above the phrase (defaults to `${label} • REAL LIFE`) */
  badgeLabel?: string;
  /** Timestamp when the bonus card pops in (defaults to current unlock frame) */
  startSec?: number;
  /** Optional timestamp when the bonus card smoothly fades out (for seamless loop reset) */
  endSec?: number;
  /** Optional Cloze-Sentence template with `{word}` placeholder for golden slot-in reveal */
  sentenceTemplate?: string;
  /** Optional IPA pronunciation chip shown inline next to the unlocked IRL badge */
  ipa?: string;
};

export type VocabHudBonusMysteryCard = {
  /** Optional pill header above the masked bar (defaults to `${label} 🔒 • REAL LIFE` in cloze mode or `${label} 🔒 • GUESS`) */
  badge?: string;
  /** 1-line prompt shown in legacy mystery mode (optional in cloze mode when `sentenceTemplate` is provided) */
  prompt?: string;
  /** Optional masked hero text (defaults to "[ ████████ ]") */
  maskText?: string;
  /** Optional Cloze-Sentence template with `{word}` placeholder rendered with a golden redacted slot */
  sentenceTemplate?: string;
};

export type VocabHudBonusTier = {
  /** Short pill label when unlocked (default: "IRL") */
  label?: string;
  /** Pill label while still locked (default: `${label} 🔒`) */
  lockedLabel?: string;
  /** Gently pulses/highlights the locked 6th pill during hook handoff or tease */
  teaseActive?: boolean;
  /** Optional compact golden pointer-chip shown directly below the locked `IRL 🔒` pill during mid-pivot tease */
  teaseTag?: string;
  /** Optional 0..1 charging progress rendered along the bottom of the locked IRL pill & mystery card during tease */
  teaseProgress?: number;
  /** Optional dark-gold mystery card rendered in the top spotlight slot while `teaseActive && !unlocked` */
  mysteryCard?: VocabHudBonusMysteryCard;
  /** Unlocks the 6th bonus tier and lights it up as the active spotlight level */
  unlocked?: boolean;
  /** Optional spotlight phrase card rendered once unlocked */
  card?: VocabHudBonusCard;
};

export type VocabHudEndPrompt = {
  text: string;
  startSec: number;
  endSec: number;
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
  /** Optional 6th bonus tier on the CEFR ladder (e.g. IRL / NATIVE) */
  bonusTier?: VocabHudBonusTier;
  /** Optional CEFR levels skipped immediately (e.g. `["A1"]` in Retention v3): renders dimmed with clean strike-through */
  skippedLevels?: CefrLevel[];
  /** Optional timestamp (seconds) to fire a sleek left-to-right traveling light wave across non-skipped CEFR pills (e.g. "from A2 to C1") */
  ladderSweepStartSec?: number;
  /** Duration (seconds) of the CEFR ladder traveling light wave (default: 0.55) */
  ladderSweepDurSec?: number;
  /** Hide the legacy "STOP SAYING" hook card when using TopicSlotHook */
  hideHookBanner?: boolean;
  /** Optional subtle silent safe-zone engagement pill (above subtitles, below center face) */
  endPrompt?: VocabHudEndPrompt;
  /** Optional seamless-loop flag resetting the top CEFR ladder back to Frame 0 neutral state */
  loopReset?: boolean;
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = clamp01(x);
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

type ClozeParts = {
  before: string;
  attachedPunct: string;
  afterRest: string;
};

function splitClozeTemplate(template?: string): ClozeParts | null {
  if (!template) return null;
  const idx = template.indexOf("{word}");
  if (idx === -1) return null;
  const before = template.slice(0, idx).trim();
  const afterRaw = template.slice(idx + "{word}".length);
  const punctMatch = afterRaw.match(/^([.,!?;:…"'”]+)(.*)$/);
  const attachedPunct = punctMatch ? punctMatch[1] : "";
  const afterRest = (punctMatch ? punctMatch[2] : afterRaw).trim();
  return { before, attachedPunct, afterRest };
}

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
  bonusTier,
  skippedLevels,
  ladderSweepStartSec,
  ladderSweepDurSec = 0.55,
  hideHookBanner = false,
  endPrompt,
  loopReset = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const hasBonusTier = Boolean(bonusTier);
  const bonusLabel = bonusTier?.label ?? "IRL";
  const bonusLockedLabel = bonusTier?.lockedLabel ?? `${bonusLabel} 🔒`;
  const bonusUnlocked = Boolean(bonusTier?.unlocked);
  const bonusTease = Boolean(bonusTier?.teaseActive) && !bonusUnlocked;
  const bonusTeaseProgress =
    bonusTier?.teaseProgress !== undefined ? clamp01(bonusTier.teaseProgress) : undefined;
  const skippedSet = skippedLevels && skippedLevels.length > 0 ? new Set(skippedLevels) : null;
  const nonSkippedLevels = CEFR_ORDER.filter((lvl) => !skippedSet?.has(lvl));
  const sweepDur = Math.max(0.15, ladderSweepDurSec);
  const sweepActive =
    ladderSweepStartSec !== undefined &&
    t >= ladderSweepStartSec &&
    t <= ladderSweepStartSec + sweepDur;
  const sweepProgress = sweepActive
    ? clamp01((t - ladderSweepStartSec!) / sweepDur)
    : -1;

  const isHook = t < hookEnd;
  const isOutro = t >= outroStart;
  const activeBeat = beats.find((b) => t >= b.start && t < b.end) ?? null;

  // Highest unlocked CEFR index
  let activeIdx = -1;
  if (loopReset) {
    activeIdx = -1;
  } else if (isOutro || bonusUnlocked) {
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

  // Retention v3 Reveal state machine (inactive when `revealSec` is omitted)
  const activeCloze = splitClozeTemplate(activeBeat?.sentenceTemplate);
  const isClozeMode = Boolean(activeBeat && activeCloze && activeBeat.revealSec !== undefined);
  const hasRevealGate = Boolean(activeBeat && activeBeat.revealSec !== undefined);
  const isGuessPhase = Boolean(
    activeBeat && activeBeat.revealSec !== undefined && t < activeBeat.revealSec
  );
  const isRevealedV3 = Boolean(
    activeBeat && activeBeat.revealSec !== undefined && t >= activeBeat.revealSec
  );
  const guessSpan =
    hasRevealGate && activeBeat?.revealSec !== undefined
      ? Math.max(0.15, activeBeat.revealSec - cardStart)
      : 1;
  const guessProgress = isGuessPhase ? clamp01((t - cardStart) / guessSpan) : 0;
  const timeToReveal =
    isGuessPhase && activeBeat?.revealSec !== undefined ? activeBeat.revealSec - t : 99;
  const guessPulse = isGuessPhase ? 0.5 + 0.5 * Math.sin(t * (isClozeMode ? 6.5 : 10.0)) : 0;
  const guessFinalBreath =
    isGuessPhase && !isClozeMode && timeToReveal <= 0.60 ? clamp01(1 - timeToReveal / 0.60) : 0;
  const mysteryCardScale =
    cardPop * (1 + 0.045 * guessFinalBreath * (0.65 + 0.35 * Math.sin(t * 16.0)));

  const revAge =
    isRevealedV3 && activeBeat?.revealSec !== undefined
      ? Math.max(0, t - activeBeat.revealSec)
      : 0;
  const bamCardScale = isRevealedV3
    ? isClozeMode
      ? 1 + 0.055 * Math.exp(-revAge * 13.0) * Math.cos(revAge * 26.0)
      : 1 + 0.16 * Math.exp(-revAge * 12.0) * Math.cos(revAge * 26.0)
    : cardPop;
  const clozeSlotPop = isRevealedV3
    ? 1 + 0.20 * Math.exp(-revAge * 13.0) * Math.cos(revAge * 26.0)
    : 1;
  const bamCardFlash = isRevealedV3 && revAge < 0.16 ? (1 - revAge / 0.16) * 0.52 : 0;
  const bamPillScale = isRevealedV3 ? 1.08 + 0.14 * Math.exp(-revAge * 14.0) : 1.08;
  const bamPillFlash = isRevealedV3 && revAge < 0.18 ? 1 - revAge / 0.18 : 0;
  const glossRevealP = isRevealedV3 ? clamp01((revAge - 0.067) / 0.16) : 1;

  const bonusClozeTemplate =
    bonusTier?.card?.sentenceTemplate ?? bonusTier?.mysteryCard?.sentenceTemplate;
  const bonusCloze = splitClozeTemplate(bonusClozeTemplate);
  const showBonusMysteryCard = Boolean(
    bonusTease && !bonusUnlocked && bonusTier?.mysteryCard && !activeBeat
  );
  const bonusCardEnd = bonusTier?.card?.endSec;
  const bonusCardFadeOut =
    bonusCardEnd !== undefined ? clamp01((bonusCardEnd - t) / 0.26) : 1;
  const showBonusCard = Boolean(
    bonusUnlocked &&
      bonusTier?.card &&
      !activeBeat &&
      (bonusCardEnd === undefined || t < bonusCardEnd)
  );
  const bonusCardStart = bonusTier?.card?.startSec ?? 0;
  const bonusCardAge = showBonusCard ? Math.max(0, t - bonusCardStart) : -1;
  const bonusHasV3Reveal = Boolean(bonusTier?.mysteryCard || bonusCloze);
  const bonusCardPop =
    showBonusCard && bonusCardAge >= 0
      ? bonusHasV3Reveal
        ? bonusCloze
          ? 1 + 0.06 * Math.exp(-bonusCardAge * 13.0) * Math.cos(bonusCardAge * 26.0)
          : 1 + 0.16 * Math.exp(-bonusCardAge * 12.0) * Math.cos(bonusCardAge * 26.0)
        : easeOutBack(bonusCardAge / 0.24)
      : 0;
  const bonusSlotPop =
    showBonusCard && bonusCardAge >= 0
      ? 1 + 0.22 * Math.exp(-bonusCardAge * 13.0) * Math.cos(bonusCardAge * 26.0)
      : 1;
  const bonusCardFlash =
    showBonusCard && bonusHasV3Reveal && bonusCardAge >= 0 && bonusCardAge < 0.18
      ? (1 - bonusCardAge / 0.18) * 0.56
      : 0;
  const bonusGlossRevealP =
    showBonusCard && bonusCloze && bonusCardAge >= 0
      ? clamp01((bonusCardAge - 0.067) / 0.16)
      : 1;
  const bonusShimmerPct = ((t * 95) % 160) - 30;

  const quizAge = t - outroStart;
  const quizPop = isOutro ? easeOutBack(quizAge / 0.25) : 0;
  const showQuizAnswer =
    quizRevealTime !== undefined && t >= quizRevealTime;
  const answerPop =
    showQuizAnswer && quizRevealTime !== undefined
      ? easeOutBack((t - quizRevealTime) / 0.22)
      : 0;

  const showEndPrompt =
    endPrompt !== undefined &&
    t >= endPrompt.startSec &&
    t <= endPrompt.endSec;
  const endPromptFadeIn = showEndPrompt && endPrompt
    ? clamp01((t - endPrompt.startSec) / 0.26)
    : 0;
  const endPromptPop = showEndPrompt ? easeOutBack(endPromptFadeIn) : 0;
  const endPromptFadeOut = showEndPrompt && endPrompt
    ? clamp01((endPrompt.endSec - t) / 0.16)
    : 0;
  const endPromptOpacity = Math.min(endPromptFadeIn, endPromptFadeOut);

  const bonusTeasePulse = bonusTease ? 0.5 + 0.5 * Math.sin(t * 9.0) : 0;
  const bonusTeaseScale = bonusTease ? 1 + 0.055 * bonusTeasePulse : 1;
  const showBonusTeaseTag = Boolean(
    bonusTease && !showBonusMysteryCard && bonusTier?.teaseTag && !activeBeat
  );
  const bonusTeaseShakeDeg = showBonusTeaseTag
    ? Math.sin(t * 22.0) * 3.0 * (0.45 + 0.55 * bonusTeasePulse)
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

        {/* Live CEFR Progress Ladder (5-tier default, or compact 6-tier when bonusTier is enabled) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: hasBonusTier ? 6 : 10,
            background: "rgba(11, 14, 24, 0.78)",
            border: "2.5px solid rgba(255, 255, 255, 0.16)",
            borderRadius: 18,
            padding: hasBonusTier ? "8px 12px" : "8px 14px",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
          }}
        >
          {CEFR_ORDER.map((lvl, idx) => {
            const theme = CEFR_THEME[lvl];
            const isSkipped = Boolean(skippedSet?.has(lvl));
            const isCurrent = !isSkipped && !isOutro && !bonusUnlocked && activeIdx === idx;
            const isDone = !isSkipped && activeIdx > idx;
            const isLocked = !isSkipped && activeIdx < idx;
            const isCurrentGuess = isCurrent && isGuessPhase;
            const isCurrentBam = isCurrent && isRevealedV3;

            // Optional sleek left-to-right traveling light wave across non-skipped CEFR pills
            let sweepIntensity = 0;
            let sweepSheenPct = -40;
            if (sweepActive && !isSkipped) {
              const orderIdx = nonSkippedLevels.indexOf(lvl);
              const count = Math.max(1, nonSkippedLevels.length);
              const pillCenter = (orderIdx + 0.5) / count;
              const dist = (sweepProgress - pillCenter) * count;
              const sigma = 0.72;
              sweepIntensity = Math.exp(-0.5 * (dist / sigma) * (dist / sigma));
              sweepSheenPct = 50 + dist * 78;
            }
            const hasSweep = sweepIntensity > 0.04;

            const baseScale = isCurrentGuess
              ? isClozeMode
                ? 1.04 + 0.025 * guessPulse
                : 1.03 + 0.04 * guessPulse
              : isCurrentBam
              ? bamPillScale
              : isCurrent
              ? 1.08
              : 1;
            const pillScale = hasSweep ? Math.max(baseScale, 1 + 0.07 * sweepIntensity) : baseScale;

            return (
              <div
                key={lvl}
                style={{
                  position: "relative",
                  overflow: "hidden",
                  boxSizing: "border-box",
                  minWidth: hasBonusTier ? 92 : 112,
                  padding: hasBonusTier ? "7px 8px" : "7px 14px",
                  borderRadius: 12,
                  textAlign: "center",
                  whiteSpace: "nowrap",
                  background: isSkipped
                    ? "rgba(255, 255, 255, 0.04)"
                    : hasSweep && !isCurrent
                    ? theme.bg
                    : isCurrentGuess
                    ? "rgba(15, 20, 36, 0.90)"
                    : isCurrent
                    ? theme.bg
                    : isDone
                    ? "rgba(255, 255, 255, 0.14)"
                    : "rgba(255, 255, 255, 0.05)",
                  border: isSkipped
                    ? "2px solid rgba(255, 118, 118, 0.28)"
                    : hasSweep
                    ? `3px solid ${sweepIntensity > 0.65 ? "#FFFFFF" : theme.border}`
                    : isCurrentGuess
                    ? `3px solid ${theme.border}`
                    : isCurrent
                    ? `3px solid ${bamPillFlash > 0.02 ? "#FFFFFF" : theme.border}`
                    : isDone
                    ? "2px solid rgba(255, 255, 255, 0.35)"
                    : "2px solid rgba(255, 255, 255, 0.12)",
                  boxShadow: hasSweep
                    ? `0 0 ${(24 * sweepIntensity + 6).toFixed(1)}px ${theme.glow}, 0 4px 0 #0b0a0e`
                    : isCurrentGuess
                    ? `0 0 ${(14 + 12 * guessPulse).toFixed(1)}px ${theme.glow}, 0 4px 0 #0b0a0e`
                    : isCurrent
                    ? `0 0 ${(22 + 16 * bamPillFlash).toFixed(1)}px ${theme.glow}, 0 4px 0 #0b0a0e`
                    : "none",
                  transform: `scale(${pillScale.toFixed(4)})`,
                  color: isSkipped
                    ? "rgba(255, 255, 255, 0.36)"
                    : hasSweep
                    ? theme.text
                    : isCurrentGuess
                    ? "#F0F6FF"
                    : isCurrent
                    ? theme.text
                    : isDone
                    ? "#B8F7C8"
                    : "rgba(255,255,255,0.45)",
                  fontSize: hasBonusTier ? 21 : 24,
                  fontWeight: 900,
                  letterSpacing: "0.04em",
                }}
              >
                {hasSweep && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background: `linear-gradient(110deg, rgba(255,255,255,0) ${Math.max(
                        0,
                        sweepSheenPct - 28
                      ).toFixed(0)}%, rgba(255,255,255,${(0.45 * sweepIntensity).toFixed(
                        3
                      )}) ${Math.max(0, Math.min(100, sweepSheenPct)).toFixed(
                        0
                      )}%, rgba(255,255,255,0) ${Math.min(100, sweepSheenPct + 28).toFixed(0)}%)`,
                      pointerEvents: "none",
                    }}
                  />
                )}
                <span
                  style={{
                    position: "relative",
                    zIndex: 1,
                    textDecoration: isSkipped ? "line-through" : "none",
                    textDecorationColor: isSkipped ? "rgba(255, 102, 102, 0.85)" : undefined,
                    textDecorationThickness: isSkipped ? "3px" : undefined,
                  }}
                >
                  {isSkipped
                    ? `${lvl} ✗`
                    : isCurrentGuess && !isClozeMode
                    ? `${lvl} ?`
                    : isDone
                    ? `${lvl} ✓`
                    : !hasBonusTier && isLocked && lvl === "C1"
                    ? "C1 🔒"
                    : lvl}
                </span>
                {/* 4px bottom charging bar during legacy Mystery Guess Phase (hidden in clean Cloze Mode) */}
                {isCurrentGuess && !isClozeMode && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 4,
                      background: "rgba(255, 255, 255, 0.14)",
                    }}
                  >
                    <div
                      style={{
                        width: `${(guessProgress * 100).toFixed(1)}%`,
                        height: "100%",
                        background: theme.border,
                        boxShadow: `0 0 10px ${theme.glow}`,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}

          {hasBonusTier && (
            <div style={{ position: "relative" }}>
              <div
                style={{
                  position: "relative",
                  overflow: "hidden",
                  boxSizing: "border-box",
                  minWidth: 92,
                  padding: "7px 8px",
                  borderRadius: 12,
                  textAlign: "center",
                  whiteSpace: "nowrap",
                  background: bonusUnlocked
                    ? "linear-gradient(135deg, #c95d18 0%, #f09c24 100%)"
                    : showBonusTeaseTag
                    ? "linear-gradient(135deg, rgba(214, 124, 22, 0.90) 0%, rgba(248, 190, 54, 0.96) 100%)"
                    : bonusTease
                    ? `rgba(245, 178, 56, ${(0.18 + 0.16 * bonusTeasePulse).toFixed(3)})`
                    : "rgba(255, 214, 92, 0.08)",
                  border: bonusUnlocked
                    ? "3px solid #FFE47A"
                    : showBonusTeaseTag
                    ? "3px solid #FFF4B8"
                    : bonusTease
                    ? "2.5px solid #FFD864"
                    : "2px solid rgba(255, 216, 100, 0.34)",
                  boxShadow: bonusUnlocked
                    ? "0 0 24px rgba(255, 210, 77, 0.72), 0 4px 0 #0b0a0e"
                    : showBonusTeaseTag
                    ? `0 0 ${(22 + 14 * bonusTeasePulse).toFixed(1)}px rgba(255, 214, 72, 0.94), 0 0 0 3px rgba(255, 232, 132, ${(
                        0.45 +
                        0.35 * bonusTeasePulse
                      ).toFixed(3)}), 0 4px 0 #0b0a0e`
                    : bonusTease
                    ? `0 0 ${(12 + 12 * bonusTeasePulse).toFixed(1)}px rgba(255, 210, 77, 0.65)`
                    : "none",
                  transform: bonusUnlocked
                    ? "scale(1.08)"
                    : showBonusTeaseTag
                    ? `scale(${(1.08 + 0.05 * bonusTeasePulse).toFixed(4)}) rotate(${bonusTeaseShakeDeg.toFixed(2)}deg)`
                    : `scale(${bonusTeaseScale.toFixed(4)})`,
                  color:
                    bonusUnlocked || showBonusTeaseTag
                      ? "#FFFDF6"
                      : bonusTease
                      ? "#FFE68A"
                      : "rgba(255, 232, 168, 0.72)",
                  fontSize: 21,
                  fontWeight: 900,
                  letterSpacing: "0.04em",
                }}
              >
                <span style={{ position: "relative", zIndex: 1 }}>
                  {bonusUnlocked ? `${bonusLabel} ★` : bonusLockedLabel}
                </span>
                {bonusTease && bonusTeaseProgress !== undefined && !bonusCloze && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 4,
                      background: "rgba(255, 216, 100, 0.18)",
                    }}
                  >
                    <div
                      style={{
                        width: `${(bonusTeaseProgress * 100).toFixed(1)}%`,
                        height: "100%",
                        background: "#FFE47A",
                        boxShadow: "0 0 10px rgba(255, 218, 92, 0.85)",
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Compact golden pointer-chip directly beneath IRL 🔒 during mid-pivot tease */}
              {showBonusTeaseTag && bonusTier?.teaseTag && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 13px)",
                    right: -2,
                    zIndex: 5,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    transform: `translateY(${(-2.5 * bonusTeasePulse).toFixed(1)}px)`,
                  }}
                >
                  <div
                    style={{
                      width: 0,
                      height: 0,
                      marginRight: 36,
                      borderLeft: "8px solid transparent",
                      borderRight: "8px solid transparent",
                      borderBottom: "9px solid #FFE47A",
                      filter: "drop-shadow(0 -2px 6px rgba(255, 214, 72, 0.75))",
                    }}
                  />
                  <div
                    style={{
                      background:
                        "linear-gradient(135deg, rgba(28, 22, 34, 0.94) 0%, rgba(16, 18, 30, 0.96) 100%)",
                      border: "2.5px solid #FFE47A",
                      borderRadius: 999,
                      padding: "6px 16px",
                      boxShadow:
                        "0 5px 0 #0b0a0e, 0 0 20px rgba(255, 212, 74, 0.58)",
                      fontSize: 19,
                      fontWeight: 900,
                      letterSpacing: "0.06em",
                      color: "#FFE98A",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {bonusTier.teaseTag}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. HOOK CARD: STOP SAYING "<BASE WORD>" */}
        {isHook && !hideHookBanner && (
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

        {/* 3. FLOATING PHRASE SPOTLIGHT CARD (A1..C1: Cloze Slot-In in v3, Legacy Mystery, or Instant v2) */}
        {activeBeat && cardAge >= 0 && isClozeMode && activeCloze && (() => {
          const theme = CEFR_THEME[activeBeat.level];
          const resolvedLen =
            activeCloze.before.length +
            activeBeat.phrase.length +
            activeCloze.attachedPunct.length +
            activeCloze.afterRest.length +
            2;
          const sentenceFontSize = resolvedLen > 42 ? 30 : 33;
          const blankMinW = Math.min(240, Math.max(118, activeBeat.phrase.length * 14));

          return (
            <div
              style={{
                position: "relative",
                overflow: "hidden",
                marginTop: 6,
                transform: `scale(${(isGuessPhase ? cardPop : bamCardScale).toFixed(4)})`,
                background: "rgba(13, 17, 30, 0.93)",
                border: `4px solid ${theme.border}`,
                borderRadius: 22,
                padding: "10px 26px 12px",
                minWidth: 580,
                maxWidth: 800,
                textAlign: "center",
                boxShadow: `0 8px 0 #0b0a0e, 0 12px ${(isGuessPhase ? 26 + 10 * guessPulse : 30 + 18 * bamCardFlash).toFixed(0)}px ${theme.glow}`,
              }}
            >
              {!isGuessPhase && bamCardFlash > 0.01 && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: `radial-gradient(circle at 50% 45%, rgba(255,255,255,${bamCardFlash.toFixed(
                      3
                    )}) 0%, ${theme.glow} 65%, rgba(255,255,255,0) 100%)`,
                    pointerEvents: "none",
                  }}
                />
              )}
              {/* Clean Editorial Tier Badge Row (IPA chip revealed only at t >= revealSec) */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 8,
                }}
              >
                <span
                  style={{
                    background: isGuessPhase ? "rgba(255, 255, 255, 0.10)" : theme.bg,
                    border: `2.5px solid ${theme.border}`,
                    color: isGuessPhase ? "#F0F6FF" : theme.text,
                    borderRadius: 10,
                    padding: "2px 14px",
                    fontSize: 21,
                    fontWeight: 900,
                    letterSpacing: "0.06em",
                  }}
                >
                  {activeBeat.level} • {theme.label}
                </span>
                {!isGuessPhase && activeBeat.ipa && (
                  <span
                    style={{
                      background: "rgba(255, 255, 255, 0.10)",
                      border: "2px solid rgba(255, 255, 255, 0.24)",
                      color: "#D9E7FF",
                      borderRadius: 10,
                      padding: "2px 12px",
                      fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                      fontSize: 20,
                      fontWeight: 700,
                      letterSpacing: "0.01em",
                    }}
                  >
                    {activeBeat.ipa}
                  </span>
                )}
              </div>

              {/* Construction Sentence with Sleek Blank Slot -> Highlighted Word Pill */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: "6px 10px",
                  fontFamily: '"Montserrat", "Inter", system-ui, sans-serif',
                  fontSize: sentenceFontSize,
                  fontWeight: 900,
                  lineHeight: 1.28,
                  color: "#F4F8FF",
                  WebkitTextStroke: "2px #0b0a0e",
                  paintOrder: "stroke fill",
                  textShadow: "0 4px 0 #0b0a0e",
                }}
              >
                {activeCloze.before && <span>{activeCloze.before}</span>}
                <span style={{ display: "inline-flex", alignItems: "baseline", gap: 2 }}>
                  {isGuessPhase ? (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minWidth: blankMinW,
                        height: sentenceFontSize + 12,
                        padding: "0 14px",
                        borderRadius: 12,
                        background: `rgba(255, 255, 255, ${(0.07 + 0.05 * guessPulse).toFixed(3)})`,
                        border: `2.5px solid ${theme.border}`,
                        boxShadow: `0 0 ${(10 + 10 * guessPulse).toFixed(0)}px ${theme.glow}, inset 0 0 12px rgba(255,255,255,0.06)`,
                        WebkitTextStroke: "0px transparent",
                        textShadow: "none",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-block",
                          width: "76%",
                          height: 4,
                          borderRadius: 999,
                          background: theme.border,
                          opacity: 0.65 + 0.35 * guessPulse,
                          transform: "translateY(7px)",
                        }}
                      />
                    </span>
                  ) : (
                    <span
                      style={{
                        display: "inline-block",
                        padding: "2px 15px",
                        borderRadius: 12,
                        background: theme.bg,
                        border: `2.5px solid ${bamCardFlash > 0.05 ? "#FFFFFF" : theme.border}`,
                        color: activeBeat.level === "C1" ? "#FFE24A" : "#FFFFFF",
                        transform: `scale(${clozeSlotPop.toFixed(4)})`,
                        boxShadow: `0 4px 0 #0b0a0e, 0 0 ${(16 + 14 * bamCardFlash).toFixed(0)}px ${theme.glow}`,
                        letterSpacing: "0.015em",
                        WebkitTextStroke: "2px #0b0a0e",
                        paintOrder: "stroke fill",
                        textShadow: "0 3px 0 #0b0a0e",
                      }}
                    >
                      {activeBeat.phrase}
                    </span>
                  )}
                  {activeCloze.attachedPunct && <span>{activeCloze.attachedPunct}</span>}
                </span>
                {activeCloze.afterRest && <span>{activeCloze.afterRest}</span>}
              </div>

              {/* Compact 1-line simple B1 gloss fading cleanly below on reveal */}
              {!isGuessPhase && activeBeat.gloss && (
                <div
                  style={{
                    marginTop: 6,
                    opacity: glossRevealP,
                    transform: `translateY(${((1 - glossRevealP) * 5).toFixed(1)}px)`,
                    fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#CFE0F7",
                    lineHeight: 1.2,
                    letterSpacing: "0.01em",
                  }}
                >
                  {activeBeat.gloss}
                </div>
              )}
            </div>
          );
        })()}

        {activeBeat && cardAge >= 0 && !isClozeMode && isGuessPhase && (
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              marginTop: 6,
              transform: `scale(${mysteryCardScale.toFixed(4)})`,
              background: "rgba(13, 17, 31, 0.92)",
              border: `4px solid ${CEFR_THEME[activeBeat.level].border}`,
              borderRadius: 22,
              padding: "10px 24px 12px",
              minWidth: 540,
              maxWidth: 780,
              textAlign: "center",
              boxShadow: `0 8px 0 #0b0a0e, 0 12px ${(26 + 14 * guessFinalBreath).toFixed(0)}px ${CEFR_THEME[activeBeat.level].glow}`,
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
                  background: "rgba(255, 255, 255, 0.10)",
                  border: `2.5px solid ${CEFR_THEME[activeBeat.level].border}`,
                  color: "#F3F8FF",
                  borderRadius: 10,
                  padding: "3px 14px",
                  fontSize: 22,
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                }}
              >
                {activeBeat.guessBadge ?? `GUESS • LEVEL ${activeBeat.level}`}
              </span>
            </div>
            <div
              style={{
                fontSize: (activeBeat.clueHint ?? "[ ? ? ? ]").length > 15 ? 48 : 56,
                fontWeight: 900,
                color: "#E8F3FF",
                letterSpacing: "0.08em",
                lineHeight: 1.1,
                WebkitTextStroke: "3px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: `0 5px 0 #0b0a0e, 0 0 ${(14 + 12 * guessPulse).toFixed(0)}px ${CEFR_THEME[activeBeat.level].glow}`,
              }}
            >
              {activeBeat.clueHint ?? "[ ? ? ? ]"}
            </div>
            <div
              style={{
                marginTop: 6,
                fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                fontSize: 26,
                fontWeight: 700,
                color: "#CFE2FA",
                letterSpacing: "0.01em",
              }}
            >
              {activeBeat.guessPrompt ?? "Think fast — what's the word?"}
            </div>
            {/* 6px countdown charge bar */}
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: 6,
                background: "rgba(255, 255, 255, 0.12)",
              }}
            >
              <div
                style={{
                  width: `${(guessProgress * 100).toFixed(1)}%`,
                  height: "100%",
                  background: `linear-gradient(90deg, ${CEFR_THEME[activeBeat.level].bg} 0%, ${CEFR_THEME[activeBeat.level].border} 85%, #FFFFFF 100%)`,
                  boxShadow: `0 0 12px ${CEFR_THEME[activeBeat.level].glow}`,
                }}
              />
            </div>
          </div>
        )}

        {activeBeat && cardAge >= 0 && !isClozeMode && !isGuessPhase && (
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              marginTop: 6,
              transform: `scale(${bamCardScale.toFixed(4)})`,
              background: "rgba(13, 16, 28, 0.92)",
              border: `4px solid ${CEFR_THEME[activeBeat.level].border}`,
              borderRadius: 22,
              padding: "10px 24px 12px",
              minWidth: 540,
              maxWidth: 780,
              textAlign: "center",
              boxShadow: `0 8px 0 #0b0a0e, 0 12px ${(30 + 18 * bamCardFlash).toFixed(0)}px ${CEFR_THEME[activeBeat.level].glow}`,
            }}
          >
            {bamCardFlash > 0.01 && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `radial-gradient(circle at 50% 45%, rgba(255,255,255,${bamCardFlash.toFixed(
                    3
                  )}) 0%, ${CEFR_THEME[activeBeat.level].glow} 65%, rgba(255,255,255,0) 100%)`,
                  pointerEvents: "none",
                }}
              />
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 10,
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
              {activeBeat.ipa && (
                <span
                  style={{
                    background: "rgba(255, 255, 255, 0.10)",
                    border: "2px solid rgba(255, 255, 255, 0.24)",
                    color: "#D9E7FF",
                    borderRadius: 10,
                    padding: "3px 12px",
                    fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                    fontSize: 21,
                    fontWeight: 700,
                    letterSpacing: "0.01em",
                  }}
                >
                  {activeBeat.ipa}
                </span>
              )}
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
                opacity: glossRevealP,
                transform: `translateY(${((1 - glossRevealP) * 6).toFixed(1)}px)`,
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

        {/* 3A-BONUS. BONUS (IRL) MYSTERY / CLOZE TEASE CARD */}
        {showBonusMysteryCard && bonusCloze && (
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              marginTop: 6,
              transform: `scale(${(1 + 0.018 * bonusTeasePulse).toFixed(4)})`,
              background:
                "linear-gradient(160deg, rgba(26, 21, 34, 0.94) 0%, rgba(14, 16, 28, 0.95) 100%)",
              border: "4px solid rgba(255, 216, 90, 0.90)",
              borderRadius: 22,
              padding: "10px 26px 12px",
              minWidth: 580,
              maxWidth: 800,
              textAlign: "center",
              boxShadow:
                "0 8px 0 #0b0a0e, 0 14px 34px rgba(255, 200, 64, 0.36)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 10,
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  background: "rgba(245, 178, 56, 0.22)",
                  border: "2.5px solid #FFE47A",
                  color: "#FFE999",
                  borderRadius: 10,
                  padding: "2px 14px",
                  fontSize: 21,
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                }}
              >
                {bonusTier?.mysteryCard?.badge ?? `${bonusLabel} 🔒 • REAL LIFE`}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                alignItems: "center",
                gap: "6px 10px",
                fontFamily: '"Montserrat", "Inter", system-ui, sans-serif',
                fontSize: 32,
                fontWeight: 900,
                lineHeight: 1.28,
                color: "#FFF7E6",
                WebkitTextStroke: "2px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: "0 4px 0 #0b0a0e",
              }}
            >
              {bonusCloze.before && <span>{bonusCloze.before}</span>}
              <span style={{ display: "inline-flex", alignItems: "baseline", gap: 2 }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "2px 16px",
                    borderRadius: 12,
                    background: `linear-gradient(110deg, rgba(22, 20, 34, 0.94) ${Math.max(
                      0,
                      bonusShimmerPct - 24
                    ).toFixed(0)}%, rgba(255, 224, 118, 0.28) ${bonusShimmerPct.toFixed(
                      0
                    )}%, rgba(22, 20, 34, 0.94) ${Math.min(
                      100,
                      bonusShimmerPct + 24
                    ).toFixed(0)}%)`,
                    border: "2.5px solid #FFE47A",
                    color: "#FFE278",
                    letterSpacing: "0.08em",
                    WebkitTextStroke: "0px transparent",
                    textShadow: "0 0 14px rgba(255, 212, 74, 0.50)",
                    boxShadow: "0 4px 0 #0b0a0e, 0 0 18px rgba(255, 206, 72, 0.34)",
                  }}
                >
                  {bonusTier?.mysteryCard?.maskText ?? "[ ████████ ]"}
                </span>
                {bonusCloze.attachedPunct && <span>{bonusCloze.attachedPunct}</span>}
              </span>
              {bonusCloze.afterRest && <span>{bonusCloze.afterRest}</span>}
            </div>
          </div>
        )}

        {showBonusMysteryCard && !bonusCloze && bonusTier?.mysteryCard && (
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              marginTop: 6,
              transform: `scale(${(1 + 0.025 * bonusTeasePulse).toFixed(4)})`,
              background:
                "linear-gradient(160deg, rgba(26, 21, 34, 0.94) 0%, rgba(14, 16, 28, 0.95) 100%)",
              border: "4px solid rgba(255, 216, 90, 0.88)",
              borderRadius: 22,
              padding: "10px 24px 12px",
              minWidth: 540,
              maxWidth: 780,
              textAlign: "center",
              boxShadow:
                "0 8px 0 #0b0a0e, 0 14px 34px rgba(255, 200, 64, 0.34)",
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
                  background: "rgba(245, 178, 56, 0.22)",
                  border: "2.5px solid #FFE47A",
                  color: "#FFE999",
                  borderRadius: 10,
                  padding: "3px 14px",
                  fontSize: 22,
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                }}
              >
                {bonusTier.mysteryCard.badge ?? `${bonusLabel} 🔒 • GUESS`}
              </span>
            </div>
            <div
              style={{
                fontSize: 52,
                fontWeight: 900,
                color: "#FFE278",
                letterSpacing: "0.08em",
                lineHeight: 1.1,
                background: `linear-gradient(110deg, rgba(255, 216, 92, 0.08) ${Math.max(
                  0,
                  bonusShimmerPct - 24
                ).toFixed(0)}%, rgba(255, 228, 122, 0.24) ${bonusShimmerPct.toFixed(
                  0
                )}%, rgba(255, 216, 92, 0.08) ${Math.min(
                  100,
                  bonusShimmerPct + 24
                ).toFixed(0)}%)`,
                borderRadius: 12,
                padding: "2px 16px",
                display: "inline-block",
                textShadow: "0 0 16px rgba(255, 212, 74, 0.50)",
              }}
            >
              {bonusTier.mysteryCard.maskText ?? "[ ████████ ]"}
            </div>
            {bonusTier.mysteryCard.prompt && (
              <div
                style={{
                  marginTop: 6,
                  fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                  fontSize: 26,
                  fontWeight: 700,
                  color: "#F3E8D4",
                  letterSpacing: "0.01em",
                }}
              >
                {bonusTier.mysteryCard.prompt}
              </div>
            )}
            {bonusTeaseProgress !== undefined && (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 6,
                  background: "rgba(255, 216, 100, 0.16)",
                }}
              >
                <div
                  style={{
                    width: `${(bonusTeaseProgress * 100).toFixed(1)}%`,
                    height: "100%",
                    background: "linear-gradient(90deg, #cf621a 0%, #FFE47A 85%, #FFFFFF 100%)",
                    boxShadow: "0 0 12px rgba(255, 218, 92, 0.85)",
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* 3B. UNLOCKED BONUS (IRL) SPOTLIGHT CARD (Cloze Slot-In or Classic) */}
        {showBonusCard && bonusTier?.card && bonusCloze && (
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              marginTop: 6,
              opacity: bonusCardFadeOut,
              transform: `scale(${(bonusCardPop * (0.94 + 0.06 * bonusCardFadeOut)).toFixed(4)})`,
              background:
                "linear-gradient(160deg, rgba(28, 22, 34, 0.94) 0%, rgba(16, 17, 28, 0.95) 100%)",
              border: "4px solid #FFD85A",
              borderRadius: 22,
              padding: "10px 26px 12px",
              minWidth: 580,
              maxWidth: 800,
              textAlign: "center",
              boxShadow:
                "0 8px 0 #0b0a0e, 0 14px 34px rgba(255, 200, 64, 0.44)",
            }}
          >
            {bonusCardFlash > 0.01 && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `radial-gradient(circle at 50% 45%, rgba(255,252,230,${bonusCardFlash.toFixed(
                    3
                  )}) 0%, rgba(255, 212, 74, 0.25) 65%, rgba(255,255,255,0) 100%)`,
                  pointerEvents: "none",
                }}
              />
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 10,
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  background:
                    "linear-gradient(90deg, #cf621a 0%, #f09e24 100%)",
                  border: "2.5px solid #FFE47A",
                  color: "#FFFDF6",
                  borderRadius: 10,
                  padding: "2px 14px",
                  fontSize: 21,
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                }}
              >
                {bonusTier.card.badgeLabel ?? `${bonusLabel} • REAL LIFE`}
              </span>
              {bonusTier.card.ipa && (
                <span
                  style={{
                    background: "rgba(255, 224, 130, 0.14)",
                    border: "2px solid rgba(255, 224, 130, 0.34)",
                    color: "#FFEBB3",
                    borderRadius: 10,
                    padding: "2px 12px",
                    fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                    fontSize: 20,
                    fontWeight: 700,
                  }}
                >
                  {bonusTier.card.ipa}
                </span>
              )}
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                alignItems: "center",
                gap: "6px 10px",
                fontFamily: '"Montserrat", "Inter", system-ui, sans-serif',
                fontSize: 32,
                fontWeight: 900,
                lineHeight: 1.28,
                color: "#FFF7E6",
                WebkitTextStroke: "2px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: "0 4px 0 #0b0a0e",
              }}
            >
              {bonusCloze.before && <span>{bonusCloze.before}</span>}
              <span style={{ display: "inline-flex", alignItems: "baseline", gap: 2 }}>
                <span
                  style={{
                    display: "inline-block",
                    padding: "2px 15px",
                    borderRadius: 12,
                    background: "linear-gradient(90deg, #cf621a 0%, #f09e24 100%)",
                    border: `2.5px solid ${bonusCardFlash > 0.05 ? "#FFFFFF" : "#FFE47A"}`,
                    color: "#FFFDF6",
                    transform: `scale(${bonusSlotPop.toFixed(4)})`,
                    boxShadow: `0 4px 0 #0b0a0e, 0 0 ${(18 + 16 * bonusCardFlash).toFixed(0)}px rgba(255, 212, 74, 0.72)`,
                    letterSpacing: "0.015em",
                    WebkitTextStroke: "2px #0b0a0e",
                    paintOrder: "stroke fill",
                    textShadow: "0 3px 0 #0b0a0e",
                  }}
                >
                  {bonusTier.card.phrase}
                </span>
                {bonusCloze.attachedPunct && <span>{bonusCloze.attachedPunct}</span>}
              </span>
              {bonusCloze.afterRest && <span>{bonusCloze.afterRest}</span>}
            </div>
            {bonusTier.card.gloss && (
              <div
                style={{
                  marginTop: 6,
                  opacity: bonusGlossRevealP,
                  transform: `translateY(${((1 - bonusGlossRevealP) * 5).toFixed(1)}px)`,
                  fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                  fontSize: 22,
                  fontWeight: 700,
                  color: "#F3E8D4",
                  lineHeight: 1.2,
                  letterSpacing: "0.01em",
                }}
              >
                {bonusTier.card.gloss}
              </div>
            )}
          </div>
        )}

        {showBonusCard && bonusTier?.card && !bonusCloze && (
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              marginTop: 6,
              opacity: bonusCardFadeOut,
              transform: `scale(${(bonusCardPop * (0.94 + 0.06 * bonusCardFadeOut)).toFixed(4)})`,
              background:
                "linear-gradient(160deg, rgba(28, 22, 34, 0.94) 0%, rgba(16, 17, 28, 0.95) 100%)",
              border: "4px solid #FFD85A",
              borderRadius: 22,
              padding: "10px 24px 12px",
              minWidth: 540,
              maxWidth: 780,
              textAlign: "center",
              boxShadow:
                "0 8px 0 #0b0a0e, 0 14px 34px rgba(255, 200, 64, 0.42)",
            }}
          >
            {bonusCardFlash > 0.01 && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `radial-gradient(circle at 50% 45%, rgba(255,252,230,${bonusCardFlash.toFixed(
                    3
                  )}) 0%, rgba(255, 212, 74, 0.25) 65%, rgba(255,255,255,0) 100%)`,
                  pointerEvents: "none",
                }}
              />
            )}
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
                  background:
                    "linear-gradient(90deg, #cf621a 0%, #f09e24 100%)",
                  border: "2.5px solid #FFE47A",
                  color: "#FFFDF6",
                  borderRadius: 10,
                  padding: "3px 14px",
                  fontSize: 22,
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                }}
              >
                {bonusTier.card.badgeLabel ?? `${bonusLabel} • REAL LIFE`}
              </span>
            </div>
            <div
              style={{
                fontSize: bonusTier.card.phrase.length > 15 ? 48 : 56,
                fontWeight: 900,
                color: "#FFE24A",
                letterSpacing: "0.02em",
                lineHeight: 1.1,
                WebkitTextStroke: "3px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: "0 5px 0 #0b0a0e",
              }}
            >
              {bonusTier.card.phrase}
            </div>
            <div
              style={{
                marginTop: 6,
                fontFamily: '"Inter", "Helvetica Neue", system-ui, sans-serif',
                fontSize: 26,
                fontWeight: 700,
                color: "#F3E8D4",
                letterSpacing: "0.01em",
              }}
            >
              {bonusTier.card.gloss}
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

      {/* 5. SILENT SAFE-ZONE END PROMPT PILL (cleanly above 1-2 line subtitles, below character face) */}
      {showEndPrompt && endPrompt && (
        <div
          style={{
            position: "absolute",
            left: SAFE_ZONES.combined.left,
            right: SAFE_ZONES.combined.right,
            bottom: SAFE_ZONES.combined.bottom + 196,
            display: "flex",
            justifyContent: "center",
            opacity: endPromptOpacity,
            transform: `translateY(${((1 - endPromptFadeIn) * 12).toFixed(1)}px) scale(${(
              0.92 +
              0.08 * endPromptPop
            ).toFixed(4)})`,
          }}
        >
          <div
            style={{
              background:
                "linear-gradient(135deg, rgba(18, 22, 36, 0.92) 0%, rgba(12, 14, 26, 0.94) 100%)",
              border: "2.5px solid rgba(255, 224, 120, 0.85)",
              borderRadius: 999,
              padding: "9px 26px",
              boxShadow:
                "0 6px 0 #0b0a0e, 0 10px 26px rgba(0, 0, 0, 0.44), 0 0 18px rgba(255, 214, 92, 0.30)",
              fontFamily: '"Inter", "Montserrat", system-ui, sans-serif',
              fontSize: 24,
              fontWeight: 900,
              letterSpacing: "0.03em",
              color: "#FFF9E8",
              textShadow: "0 2px 0 rgba(11, 10, 14, 0.85)",
              whiteSpace: "nowrap",
            }}
          >
            {endPrompt.text}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
