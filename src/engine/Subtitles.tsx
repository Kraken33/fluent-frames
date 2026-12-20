import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE_ZONES } from "../../config/channel";
import type { WordTiming } from "./types";

export type SubtitleMaskStyle = "irl-gold" | "guess-tier";

export type SubtitleMaskRange = {
  startSec: number;
  endSec: number;
  /** Optional custom redacted block text (defaults to "████████" for irl-gold, "[ ??? ]" for guess-tier) */
  label?: string;
  /** Visual mask style: "irl-gold" (default, exclusive to IRL tease) or "guess-tier" (cool indigo blank) */
  style?: SubtitleMaskStyle;
  /** Optional inner left-to-right progress charge fill across `[startSec, endSec]` */
  showProgress?: boolean;
};

export type SubtitleHideRange = {
  startSec: number;
  endSec: number;
};

type Props = {
  words: WordTiming[];
  maxWordsPerLine?: number;
  maxChars?: number;
  position?: "bottom" | "top" | "center";
  uppercase?: boolean;
  fontSize?: number;
  /** Optional time ranges that replace overlapping words with an animated redacted block */
  maskRanges?: SubtitleMaskRange[];
  /** Optional timestamp (seconds) before which subtitles stay hidden (clean handoff from inline TopicSlotHook) */
  startAfterSec?: number;
  /** Optional time ranges during which subtitles stay completely hidden */
  hideRanges?: SubtitleHideRange[];
  /**
   * Optional Retention v3 choreography flag: flushes `accent` / `role: "reveal" | "bam"` words into
   * their own isolated punchy chunk with a damped BAM pop spring (default: false for legacy compatibility).
   */
  isolateAccent?: boolean;
};

type Chunk = {
  words: WordTiming[];
  start: number;
  end: number;
};

function isHighlightWord(w: WordTiming): boolean {
  return Boolean(w.accent) || w.role === "reveal" || w.role === "bam";
}

function groupWords(
  words: WordTiming[],
  maxWords: number,
  maxChars: number,
  isolateAccent = false
): Chunk[] {
  const chunks: Chunk[] = [];
  let cur: WordTiming[] = [];
  let charCount = 0;

  const flush = () => {
    if (!cur.length) return;
    chunks.push({
      words: cur,
      start: cur[0].s,
      end: cur[cur.length - 1].e,
    });
    cur = [];
    charCount = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const gap = cur.length > 0 ? w.s - cur[cur.length - 1].e : 0;
    const nextChars = charCount + (cur.length ? 1 : 0) + w.w.length;
    const prevEndedSentence =
      cur.length > 0 && /[.!?…:]$/.test(cur[cur.length - 1].w);
    const accentBoundary =
      isolateAccent &&
      cur.length > 0 &&
      isHighlightWord(cur[cur.length - 1]) !== isHighlightWord(w);

    if (
      cur.length >= maxWords ||
      (cur.length > 0 && nextChars > maxChars) ||
      gap > 0.42 ||
      prevEndedSentence ||
      accentBoundary
    ) {
      flush();
    }

    cur.push(w);
    charCount += (cur.length > 1 ? 1 : 0) + w.w.length;
  }
  flush();
  return chunks;
}

/**
 * High-contrast English learner kinetic captions.
 * Target vocabulary words (`word.accent === true`) get a golden-amber highlight badge
 * so learners immediately lock onto each target phrase inside natural speech.
 */
export const Subtitles: React.FC<Props> = ({
  words,
  maxWordsPerLine,
  maxChars,
  position = "bottom",
  uppercase,
  fontSize,
  maskRanges,
  startAfterSec,
  hideRanges,
  isolateAccent = false,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const isLandscape = width > height;

  const effMaxWords = maxWordsPerLine ?? (isLandscape ? 8 : 4);
  const effMaxChars = maxChars ?? (isLandscape ? 58 : 26);
  const effUppercase = uppercase ?? !isLandscape;
  const effFontSize = fontSize ?? (isLandscape ? 42 : 58);

  const visibleWords = useMemo(
    () =>
      startAfterSec !== undefined
        ? words.filter((w) => w.s >= startAfterSec - 0.08)
        : words,
    [words, startAfterSec]
  );

  const chunks = useMemo(
    () => groupWords(visibleWords, effMaxWords, effMaxChars, isolateAccent),
    [visibleWords, effMaxWords, effMaxChars, isolateAccent]
  );

  if (startAfterSec !== undefined && t < startAfterSec) return null;
  if (hideRanges?.some((r) => t >= r.startSec && t < r.endSec)) return null;

  // Prefer a chunk that has already started over an earlier finished chunk's +0.14s hang tail
  const activeChunk =
    chunks.find((c) => t >= c.start - 0.04 && t <= c.end) ??
    chunks.find((c) => t >= c.start - 0.04 && t <= c.end + 0.14);
  const activeMaskRange =
    maskRanges?.find((r) => t >= r.startSec && t <= r.endSec) ?? null;

  if (!activeChunk && !activeMaskRange) return null;

  const popStart = activeChunk
    ? activeChunk.start
    : activeMaskRange?.startSec ?? t;
  const popProgress = Math.min(1, Math.max(0, (t - popStart) / 0.08));
  const scale = isLandscape ? 1 : 0.94 + 0.06 * popProgress;

  // Collapse consecutive words overlapping the same maskRange into a single sleek redacted block
  type RenderToken =
    | { kind: "word"; item: WordTiming; key: string }
    | { kind: "mask"; range: SubtitleMaskRange; label: string; key: string };

  const tokens: RenderToken[] = [];
  if (activeChunk) {
    let lastMaskRef: SubtitleMaskRange | null = null;
    for (let i = 0; i < activeChunk.words.length; i++) {
      const item = activeChunk.words[i];
      const matchedMask =
        maskRanges?.find(
          (r) => item.e > r.startSec && item.s < r.endSec
        ) ?? null;
      if (matchedMask) {
        if (matchedMask !== lastMaskRef) {
          const style = matchedMask.style ?? "irl-gold";
          tokens.push({
            kind: "mask",
            range: matchedMask,
            label:
              matchedMask.label ??
              (style === "guess-tier" ? "[ ??? ]" : "████████"),
            key: `mask-${matchedMask.startSec}-${i}`,
          });
          lastMaskRef = matchedMask;
        }
      } else {
        lastMaskRef = null;
        tokens.push({ kind: "word", item, key: `${item.s}-${i}` });
      }
    }
  } else if (activeMaskRange) {
    const style = activeMaskRange.style ?? "irl-gold";
    tokens.push({
      kind: "mask",
      range: activeMaskRange,
      label:
        activeMaskRange.label ??
        (style === "guess-tier" ? "[ ??? ]" : "████████"),
      key: `mask-solo-${activeMaskRange.startSec}`,
    });
  }

  const redactPulse = 0.5 + 0.5 * Math.sin(t * 7.5);
  const redactShimmerPct = ((t * 95) % 160) - 30;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        justifyContent:
          position === "bottom"
            ? "flex-end"
            : position === "top"
            ? "flex-start"
            : "center",
        alignItems: "center",
        paddingTop:
          position === "top"
            ? isLandscape
              ? 48
              : SAFE_ZONES.combined.top + 24
            : position === "center"
            ? 84
            : 0,
        paddingBottom:
          position === "bottom"
            ? isLandscape
              ? 56
              : SAFE_ZONES.combined.bottom + 24
            : 0,
        paddingLeft: isLandscape ? 140 : SAFE_ZONES.combined.left + 8,
        paddingRight: isLandscape ? 140 : SAFE_ZONES.combined.right + 8,
      }}
    >
      <div
        style={{
          maxWidth: isLandscape ? 1520 : 860,
          textAlign: "center",
          transform: `scale(${scale.toFixed(4)})`,
          lineHeight: 1.2,
          fontFamily: '"Arial Black", "Montserrat", "Inter", system-ui, sans-serif',
          fontWeight: 900,
          fontSize: effFontSize,
          letterSpacing: "0.01em",
          textTransform: effUppercase ? "uppercase" : "none",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: isLandscape ? "2px 12px" : "6px 12px",
        }}
      >
        {tokens.map((tok) => {
          if (tok.kind === "mask") {
            const maskStyle = tok.range.style ?? "irl-gold";
            const isGuessMask = maskStyle === "guess-tier";
            const rangeDur = Math.max(0.1, tok.range.endSec - tok.range.startSec);
            const maskProgress = Math.max(
              0,
              Math.min(1, (t - tok.range.startSec) / rangeDur)
            );
            const timeLeft = tok.range.endSec - t;
            const tremorX =
              !isGuessMask && tok.range.showProgress && timeLeft >= 0 && timeLeft < 0.30
                ? Math.sin(t * 72.0) * 2.0 * (1 - timeLeft / 0.30)
                : 0;

            return (
              <span
                key={tok.key}
                style={{
                  position: "relative",
                  overflow: "hidden",
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "4px 20px",
                  borderRadius: 14,
                  background: isGuessMask
                    ? `linear-gradient(110deg, rgba(18, 25, 48, 0.94) ${Math.max(
                        0,
                        redactShimmerPct - 24
                      ).toFixed(0)}%, rgba(124, 196, 255, 0.24) ${redactShimmerPct.toFixed(
                        0
                      )}%, rgba(18, 25, 48, 0.94) ${Math.min(
                        100,
                        redactShimmerPct + 24
                      ).toFixed(0)}%)`
                    : `linear-gradient(110deg, rgba(16, 20, 34, 0.94) ${Math.max(
                        0,
                        redactShimmerPct - 24
                      ).toFixed(0)}%, rgba(255, 212, 92, 0.24) ${redactShimmerPct.toFixed(
                        0
                      )}%, rgba(16, 20, 34, 0.94) ${Math.min(
                        100,
                        redactShimmerPct + 24
                      ).toFixed(0)}%)`,
                  border: isGuessMask
                    ? "2.5px solid rgba(124, 196, 255, 0.88)"
                    : "2.5px solid rgba(255, 216, 92, 0.88)",
                  color: isGuessMask
                    ? `rgba(208, 236, 255, ${(0.86 + 0.14 * redactPulse).toFixed(3)})`
                    : `rgba(255, 224, 118, ${(0.84 + 0.16 * redactPulse).toFixed(3)})`,
                  letterSpacing: "0.08em",
                  transform: `translateX(${tremorX.toFixed(2)}px) scale(${(
                    1 +
                    0.025 * redactPulse
                  ).toFixed(4)})`,
                  WebkitTextStroke: "0px transparent",
                  textShadow: isGuessMask
                    ? "0 0 14px rgba(108, 188, 255, 0.45)"
                    : "0 0 14px rgba(255, 212, 74, 0.45)",
                  boxShadow: isGuessMask
                    ? "0 6px 0 #0b0a0e, 0 0 20px rgba(92, 176, 255, 0.34)"
                    : "0 6px 0 #0b0a0e, 0 0 22px rgba(255, 206, 72, 0.35)",
                }}
              >
                {tok.range.showProgress && (
                  <span
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: `${(maskProgress * 100).toFixed(1)}%`,
                      background: isGuessMask
                        ? "rgba(124, 196, 255, 0.20)"
                        : "rgba(255, 212, 74, 0.22)",
                      pointerEvents: "none",
                    }}
                  />
                )}
                <span style={{ position: "relative", zIndex: 1 }}>{tok.label}</span>
              </span>
            );
          }

          const { item } = tok;
          const isSpoken = t >= item.s - 0.02 && t <= item.e + 0.06;
          const isVocab = isHighlightWord(item);
          const useBamSpring =
            isVocab && (isolateAccent || item.role === "reveal" || item.role === "bam");
          const wordAge = t - item.s;
          const bamSpringScale =
            useBamSpring && wordAge >= -0.02
              ? 1 + 0.18 * Math.exp(-Math.max(0, wordAge) * 13.0) * Math.cos(Math.max(0, wordAge) * 24.0)
              : isVocab && isSpoken
              ? 1.07
              : 1;
          const bamRingFlash =
            useBamSpring && wordAge >= 0 && wordAge < 0.14 ? 1 - wordAge / 0.14 : 0;

          const color = isVocab
            ? "#FFE24A"
            : isSpoken
            ? item.role === "clue"
              ? "#A8EEFF"
              : "#8BE9FF"
            : "#FFFFFF";
          return (
            <span
              key={tok.key}
              style={{
                color,
                display: "inline-block",
                padding: isVocab ? "2px 12px" : "0px 2px",
                borderRadius: isVocab ? 12 : 0,
                background: isVocab
                  ? `rgba(255, 145, 0, ${(0.28 + 0.22 * bamRingFlash).toFixed(3)})`
                  : "transparent",
                border: isVocab
                  ? `2.5px solid ${
                      bamRingFlash > 0.05
                        ? "#FFFFFF"
                        : "rgba(255, 224, 71, 0.85)"
                    }`
                  : "none",
                transform: `scale(${bamSpringScale.toFixed(4)})`,
                WebkitTextStroke: isLandscape ? "2.4px #0b0a0e" : "4px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: isVocab
                  ? `0 5px 0 #0b0a0e, 0 0 ${(18 + 14 * bamRingFlash).toFixed(0)}px rgba(255, 212, 42, 0.78)`
                  : "0 6px 0 #0b0a0e, 0 10px 22px rgba(0, 0, 0, 0.72)",
              }}
            >
              {item.w}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
