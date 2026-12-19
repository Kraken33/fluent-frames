import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE_ZONES } from "../../config/channel";
import type { WordTiming } from "./types";

type Props = {
  words: WordTiming[];
  maxWordsPerLine?: number;
  maxChars?: number;
  position?: "bottom" | "top" | "center";
  uppercase?: boolean;
  fontSize?: number;
};

type Chunk = {
  words: WordTiming[];
  start: number;
  end: number;
};

function groupWords(words: WordTiming[], maxWords: number, maxChars: number): Chunk[] {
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

    if (
      cur.length >= maxWords ||
      (cur.length > 0 && nextChars > maxChars) ||
      gap > 0.42 ||
      prevEndedSentence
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
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const isLandscape = width > height;

  const effMaxWords = maxWordsPerLine ?? (isLandscape ? 8 : 4);
  const effMaxChars = maxChars ?? (isLandscape ? 58 : 26);
  const effUppercase = uppercase ?? !isLandscape;
  const effFontSize = fontSize ?? (isLandscape ? 42 : 58);

  const chunks = useMemo(
    () => groupWords(words, effMaxWords, effMaxChars),
    [words, effMaxWords, effMaxChars]
  );

  const activeChunk = chunks.find((c) => t >= c.start - 0.04 && t <= c.end + 0.14);
  if (!activeChunk) return null;

  const popProgress = Math.min(1, Math.max(0, (t - activeChunk.start) / 0.08));
  const scale = isLandscape ? 1 : 0.94 + 0.06 * popProgress;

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
        {activeChunk.words.map((item, idx) => {
          const isSpoken = t >= item.s - 0.02 && t <= item.e + 0.06;
          const isVocab = Boolean(item.accent);
          const color = isVocab
            ? "#FFE24A"
            : isSpoken
            ? "#8BE9FF"
            : "#FFFFFF";
          return (
            <span
              key={`${item.s}-${idx}`}
              style={{
                color,
                display: "inline-block",
                padding: isVocab ? "2px 12px" : "0px 2px",
                borderRadius: isVocab ? 12 : 0,
                background: isVocab
                  ? "rgba(255, 145, 0, 0.28)"
                  : "transparent",
                border: isVocab
                  ? "2.5px solid rgba(255, 224, 71, 0.85)"
                  : "none",
                transform: isVocab && isSpoken ? "scale(1.07)" : "scale(1)",
                WebkitTextStroke: isLandscape ? "2.4px #0b0a0e" : "4px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: isVocab
                  ? "0 5px 0 #0b0a0e, 0 0 18px rgba(255, 212, 42, 0.72)"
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
