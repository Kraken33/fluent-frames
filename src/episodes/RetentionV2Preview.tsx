import React, { useLayoutEffect, useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { getTopicById } from "../../config/topicReel";
import {
  drawModernChar,
  type ArmPose,
  type ModernCharConfig,
  type ModernExpr,
} from "../engine/modernChar";
import { SafeZones } from "../engine/SafeZones";
import { Subtitles } from "../engine/Subtitles";
import { TopicSlotHook } from "../engine/TopicSlotHook";
import type { EpisodeRenderProps, WordTiming } from "../engine/types";
import { VocabHud, type VocabBeat } from "../engine/VocabHud";

export const RETENTION_V2_PREVIEW_FRAMES = 1950; // 65.0s @ 30fps

const HUNGRY_TOPIC = getTopicById("hungry");

const ALEX_KITCHEN_CFG: ModernCharConfig = {
  skin: "#f5d0b5",
  hairColor: "#3d2518",
  hairStyle: "spiky_sweep",
  outfitStyle: "hoodie",
  topColor: "#2d7c8a",
  collarColor: "#f3e3c9",
  pantsColor: "#252b3b",
  accentColor: "#ef8a3c",
  stubble: "light",
  underEyes: false,
  sunglasses: false,
};

type BeatPhase = "hook" | "a1" | "a2" | "b1" | "pivot" | "b2" | "c1" | "tease" | "irl";

function getPhase(t: number): BeatPhase {
  if (t < 3.15) return "hook";
  if (t < 8.15) return "a1";
  if (t < 18.5) return "a2";
  if (t < 29.5) return "b1";
  if (t < 32.9) return "pivot";
  if (t < 44.0) return "b2";
  if (t < 55.0) return "c1";
  if (t < 58.5) return "tease";
  return "irl";
}

const VOCAB_BEATS: VocabBeat[] = [
  {
    level: "A1",
    phrase: "hungry",
    gloss: "Basic everyday word — everyone already knows it.",
    clockLabel: "11:30 AM",
    start: 3.15,
    end: 8.15,
  },
  {
    level: "A2",
    phrase: "starving",
    gloss: "Very hungry — common casual exaggeration.",
    clockLabel: "1:15 PM",
    start: 8.15,
    end: 18.5,
  },
  {
    level: "B1",
    phrase: "famished",
    gloss: "Noticeably weak or empty from skipping meals.",
    clockLabel: "3:40 PM",
    start: 18.5,
    end: 29.5,
  },
  {
    level: "B2",
    phrase: "ravenous",
    gloss: "Fiercely hungry — ready to devour anything.",
    clockLabel: "6:20 PM",
    start: 32.9,
    end: 44.0,
  },
  {
    level: "C1",
    phrase: "could eat a horse",
    gloss: "Classic native idiom for extreme hunger.",
    clockLabel: "8:05 PM",
    start: 44.0,
    end: 55.0,
  },
];

// Helper to synthesize crisp evenly-paced word timings for a preview phrase
function makeLine(
  startSec: number,
  endSec: number,
  text: string,
  accentWords: string[] = []
): WordTiming[] {
  const parts = text.split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const step = (endSec - startSec) / parts.length;
  const accentSet = new Set(accentWords.map((w) => w.toLowerCase()));
  return parts.map((w, i) => {
    const clean = w.toLowerCase().replace(/[^a-z0-9'-]/g, "");
    return {
      w,
      s: +(startSec + i * step).toFixed(2),
      e: +(startSec + (i + 1) * step - 0.02).toFixed(2),
      accent: accentSet.has(clean),
    };
  });
}

const PREVIEW_WORDS: WordTiming[] = [
  ...makeLine(0.05, 1.32, "Stop saying this word..."),
  ...makeLine(1.45, 3.05, "HUNGRY! Level 6 isn't even polite.", ["hungry"]),
  ...makeLine(3.2, 5.4, "Level A1: hungry.", ["hungry"]),
  ...makeLine(5.55, 8.0, "Eleven thirty — your stomach starts rumbling."),
  ...makeLine(8.25, 10.6, "Level A2: starving.", ["starving"]),
  ...makeLine(10.8, 14.4, "One fifteen, you skipped lunch for back-to-back calls."),
  ...makeLine(14.6, 18.2, "I'm starving — let's grab food now.", ["starving"]),
  ...makeLine(18.6, 21.0, "Level B1: famished.", ["famished"]),
  ...makeLine(21.2, 25.0, "Three forty, you smell fresh garlic bread down the hall."),
  ...makeLine(25.2, 29.2, "Honestly, I'm famished right now.", ["famished"]),
  ...makeLine(29.6, 32.8, "Polite hunger stops here — now you're losing patience."),
  ...makeLine(33.0, 35.4, "Level B2: ravenous.", ["ravenous"]),
  ...makeLine(35.6, 39.6, "Six twenty, the delivery driver makes three wrong turns."),
  ...makeLine(39.8, 43.7, "By dinner time, I was ravenous.", ["ravenous"]),
  ...makeLine(44.1, 47.0, "Level C1: could eat a horse.", ["could", "eat", "horse"]),
  ...makeLine(47.2, 51.0, "Eight o'clock, the fridge is completely empty."),
  ...makeLine(51.2, 54.7, "I'm so hungry I could eat a horse!", ["could", "eat", "horse"]),
  // 55.0 - 58.5s: Pre-reveal tease with redacted secret phrase
  ...makeLine(55.05, 56.65, "Real life? Guess this one:"),
  ...makeLine(56.7, 58.42, "I'm hangry."),
  // 58.5 - 65.0s: Unlocked IRL payoff + silent endPrompt (62-65s)
  ...makeLine(58.55, 60.4, "I'm hangry!", ["hangry"]),
  ...makeLine(60.55, 64.85, "So hungry you snap at everyone until the fries land.", ["hangry"]),
];

type RoomPalette = {
  wallTop: string;
  wallBot: string;
  windowSkyTop: string;
  windowSkyBot: string;
  sunGlow: string;
  counterTop: string;
  counterFront: string;
  floorColor: string;
};

const PALETTES: Record<BeatPhase, RoomPalette> = {
  hook: {
    wallTop: "#f7dfb6",
    wallBot: "#dfa97a",
    windowSkyTop: "#7ec8f2",
    windowSkyBot: "#ffe6b3",
    sunGlow: "rgba(255, 224, 150, 0.45)",
    counterTop: "#c98552",
    counterFront: "#7d492d",
    floorColor: "#533528",
  },
  a1: {
    wallTop: "#f8e2bd",
    wallBot: "#e0ac7c",
    windowSkyTop: "#7ac6f0",
    windowSkyBot: "#ffebbf",
    sunGlow: "rgba(255, 226, 152, 0.42)",
    counterTop: "#cb8754",
    counterFront: "#7e4a2e",
    floorColor: "#543528",
  },
  a2: {
    wallTop: "#f4ce97",
    wallBot: "#d99262",
    windowSkyTop: "#6db6e6",
    windowSkyBot: "#ffd29b",
    sunGlow: "rgba(255, 198, 118, 0.42)",
    counterTop: "#c17b49",
    counterFront: "#744228",
    floorColor: "#4b2f24",
  },
  b1: {
    wallTop: "#eba97b",
    wallBot: "#c76c52",
    windowSkyTop: "#8588c9",
    windowSkyBot: "#ffa477",
    sunGlow: "rgba(255, 158, 92, 0.42)",
    counterTop: "#ad6743",
    counterFront: "#663727",
    floorColor: "#402621",
  },
  pivot: {
    wallTop: "#c97468",
    wallBot: "#873e4c",
    windowSkyTop: "#544785",
    windowSkyBot: "#f28168",
    sunGlow: "rgba(255, 114, 78, 0.38)",
    counterTop: "#8c4a3c",
    counterFront: "#4e2726",
    floorColor: "#311c21",
  },
  b2: {
    wallTop: "#b85f5a",
    wallBot: "#743448",
    windowSkyTop: "#3d3970",
    windowSkyBot: "#e3725b",
    sunGlow: "rgba(255, 108, 72, 0.40)",
    counterTop: "#85453b",
    counterFront: "#4a2425",
    floorColor: "#2d1920",
  },
  c1: {
    wallTop: "#5d3b66",
    wallBot: "#322245",
    windowSkyTop: "#1a2042",
    windowSkyBot: "#6d4570",
    sunGlow: "rgba(255, 168, 96, 0.30)",
    counterTop: "#643a44",
    counterFront: "#381f2c",
    floorColor: "#221524",
  },
  tease: {
    wallTop: "#382c52",
    wallBot: "#1f1a33",
    windowSkyTop: "#121833",
    windowSkyBot: "#3c3461",
    sunGlow: "rgba(255, 212, 102, 0.28)",
    counterTop: "#553947",
    counterFront: "#2d1e2b",
    floorColor: "#1b1322",
  },
  irl: {
    wallTop: "#63384a",
    wallBot: "#392238",
    windowSkyTop: "#1e2245",
    windowSkyBot: "#945463",
    sunGlow: "rgba(255, 196, 86, 0.46)",
    counterTop: "#8f543d",
    counterFront: "#4f2b27",
    floorColor: "#2b1920",
  },
};

function getHeroActing(phase: BeatPhase, t: number): {
  expr: ModernExpr;
  armPose: ArmPose;
  sweat: boolean;
  headTilt: number;
  mouthOpen: number;
} {
  const talkPulse = 0.25 + 0.45 * Math.abs(Math.sin(t * 11.5));
  switch (phase) {
    case "hook":
      return { expr: "eager_grin", armPose: "hips", sweat: false, headTilt: 0.02, mouthOpen: talkPulse };
    case "a1":
      return { expr: "warm_smirk", armPose: "hips", sweat: false, headTilt: -0.03, mouthOpen: talkPulse };
    case "a2":
      return { expr: "eager_grin", armPose: "idle", sweat: false, headTilt: 0.04, mouthOpen: talkPulse };
    case "b1":
      return { expr: "nervous", armPose: "plead", sweat: true, headTilt: -0.05, mouthOpen: talkPulse };
    case "pivot":
      return { expr: "suspicious", armPose: "hips", sweat: false, headTilt: 0.07, mouthOpen: talkPulse };
    case "b2":
      return { expr: "angry_scowl", armPose: "hips", sweat: true, headTilt: 0.04, mouthOpen: talkPulse };
    case "c1":
      return { expr: "furious_shout", armPose: "raise_right", sweat: true, headTilt: -0.04, mouthOpen: 0.78 };
    case "tease":
      return { expr: "suspicious", armPose: "hold_phone", sweat: false, headTilt: 0.06, mouthOpen: 0.3 };
    case "irl":
      return { expr: "sinister_grin", armPose: "hips", sweat: false, headTilt: -0.04, mouthOpen: talkPulse };
  }
}

const HeroCanvasPortrait: React.FC<{ phase: BeatPhase; t: number }> = ({
  phase,
  t,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const acting = getHeroActing(phase, t);
    drawModernChar(ctx, ALEX_KITCHEN_CFG, {
      view: "three_quarter",
      cameraYaw: 0.24,
      expr: acting.expr,
      armPose: acting.armPose,
      sweat: acting.sweat,
      headTilt: acting.headTilt + Math.sin(t * 2.1) * 0.015,
      mouthOpen: acting.mouthOpen,
      breath: Math.sin(t * 2.4) * 0.35,
      liveTime: t,
      liveSeed: 4,
    });
  }, [phase, t]);

  return (
    <canvas
      ref={canvasRef}
      width={600}
      height={1000}
      style={{
        position: "absolute",
        left: 225,
        top: 560,
        width: 630,
        height: 1050,
        pointerEvents: "none",
        filter: "drop-shadow(0 18px 28px rgba(14, 10, 18, 0.38))",
      }}
    />
  );
};

/**
 * Fast-rendering 65-second visual showcase for the Retention V2 format (`HUNGRY`).
 * Demonstrates:
 *  - Editorial frosted-glass TopicSlotHook (0.00-1.95s) over a bright stylized warm kitchen
 *  - 6-tier VocabHud (A1->C1 + IRL 🔒 pulsing & unlocking at 58.5s)
 *  - Redacted `[ ████████ ]` subtitles during pre-reveal tease (55.0-58.5s)
 *  - Unlocked IRL spotlight card ("I'm hangry.", 58.5-65.0s)
 *  - Silent safe-zone endPrompt pill ("Your level? A1–IRL 👇", 62.0-65.0s)
 */
export const RetentionV2Preview: React.FC<EpisodeRenderProps> = ({
  safeZone = "off",
  subtitles = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const phase = getPhase(t);
  const pal = PALETTES[phase];

  const isIrlUnlocked = t >= 58.5;
  const isIrlTease = (t >= 1.65 && t < 3.15) || (t >= 55.0 && t < 58.5);
  const clockAngleMin = ((t / 65) * 360 * 3) % 360;
  const clockAngleHr = (330 + (t / 65) * 270) % 360;

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(180deg, ${pal.wallTop} 0%, ${pal.wallBot} 68%, ${pal.floorColor} 68%, #1e1418 100%)`,
        overflow: "hidden",
      }}
    >
      {/* Warm Klaus-2.5D Stylized Kitchen Backdrop (bright & recognizable behind TopicSlotHook on Frame 0) */}
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: "absolute", inset: 0 }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="winSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.windowSkyTop} />
            <stop offset="100%" stopColor={pal.windowSkyBot} />
          </linearGradient>
          <radialGradient id="sunWash" cx="50%" cy="35%" r="55%">
            <stop offset="0%" stopColor={pal.sunGlow} />
            <stop offset="100%" stopColor="rgba(255, 220, 150, 0)" />
          </radialGradient>
        </defs>

        {/* Soft architectural wall wainscot & subtle warm daylight wash */}
        <rect x="0" y="0" width="1080" height="1920" fill="url(#sunWash)" />
        <rect x="0" y="960" width="1080" height="24" fill="rgba(45, 24, 22, 0.22)" />

        {/* Oblique kitchen window showing time-of-day shift */}
        <g transform="translate(110, 410)">
          <rect
            x="0"
            y="0"
            width="360"
            height="430"
            rx="18"
            fill="#4c2f24"
            stroke="#22141a"
            strokeWidth="8"
          />
          <rect x="20" y="20" width="320" height="390" rx="10" fill="url(#winSky)" />
          {/* Soft stylized clouds / dusk horizon */}
          <ellipse cx="115" cy="145" rx="68" ry="24" fill="rgba(255,250,242,0.45)" />
          <ellipse cx="255" cy="195" rx="58" ry="20" fill="rgba(255,250,242,0.36)" />
          {/* Window mullions */}
          <rect x="174" y="20" width="12" height="390" fill="#4c2f24" />
          <rect x="20" y="210" width="320" height="12" fill="#4c2f24" />
          {/* Warm wooden sill */}
          <rect
            x="-16"
            y="424"
            width="392"
            height="24"
            rx="8"
            fill="#8c5438"
            stroke="#22141a"
            strokeWidth="6"
          />
        </g>

        {/* Wall Kitchen Clock ticking from 11:30 AM -> 8:30 PM */}
        <g transform="translate(835, 535)">
          <circle cx="0" cy="0" r="76" fill="#fff6e6" stroke="#2a1b24" strokeWidth="10" />
          <circle cx="0" cy="0" r="62" fill="none" stroke="rgba(42,27,36,0.18)" strokeWidth="3" />
          <line
            x1="0"
            y1="0"
            x2={Math.sin((clockAngleHr * Math.PI) / 180) * 34}
            y2={-Math.cos((clockAngleHr * Math.PI) / 180) * 34}
            stroke="#2a1b24"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <line
            x1="0"
            y1="0"
            x2={Math.sin((clockAngleMin * Math.PI) / 180) * 48}
            y2={-Math.cos((clockAngleMin * Math.PI) / 180) * 48}
            stroke="#d95b38"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="0" cy="0" r="6" fill="#2a1b24" />
        </g>

        {/* Hanging Warm Pendant Lamp */}
        <line x1="540" y1="0" x2="540" y2="330" stroke="#231620" strokeWidth="6" />
        <path
          d="M465 390 C465 335, 615 335, 615 390 Z"
          fill="#d97b38"
          stroke="#231620"
          strokeWidth="7"
        />
        <ellipse cx="540" cy="390" rx="68" ry="12" fill="#ffe4a1" />

        {/* Kitchen Counter & Empty Dinner Plate Prop */}
        <rect
          x="0"
          y="1240"
          width="1080"
          height="52"
          fill={pal.counterTop}
          stroke="#22141a"
          strokeWidth="7"
        />
        <rect x="0" y="1292" width="1080" height="628" fill={pal.counterFront} />

        {/* Empty ceramic plate on counter */}
        <ellipse cx="220" cy="1264" rx="108" ry="22" fill="#fff7ec" stroke="#22141a" strokeWidth="6" />
        <ellipse cx="220" cy="1264" rx="70" ry="13" fill="none" stroke="rgba(42,27,36,0.2)" strokeWidth="4" />
      </svg>

      {/* Expressive Hero in Center Portrait Zone (y ~ 34%..68%) */}
      <HeroCanvasPortrait phase={phase} t={t} />

      {/* 1. Inline Subtitle-Zone Word Spinner Hook (0.00 - 1.95s) */}
      <TopicSlotHook
        targetId="hungry"
        heroCfg={ALEX_KITCHEN_CFG}
        leadInText="STOP SAYING THIS WORD..."
        exitStart={1.82}
        exitDur={0.14}
      />

      {/* 2. 6-Tier VocabHud (A1->C1 + IRL 🔒) + Unlocked IRL Card + Silent End Prompt */}
      <VocabHud
        episodeCode="EP. 04"
        packCode="PACK #04"
        baseWord={HUNGRY_TOPIC.word}
        hookEnd={3.15}
        outroStart={999}
        hideHookBanner
        beats={VOCAB_BEATS}
        bonusTier={{
          label: "IRL",
          lockedLabel: "IRL 🔒",
          teaseActive: isIrlTease,
          unlocked: isIrlUnlocked,
          card: {
            phrase: HUNGRY_TOPIC.irl,
            gloss: "So hungry you get genuinely irritated.",
            badgeLabel: "IRL • REAL LIFE",
            startSec: 58.5,
          },
        }}
        endPrompt={{
          text: "Your level? A1–IRL 👇",
          startSec: 62.0,
          endSec: 65.0,
        }}
      />

      {/* 3. Kinetic Subtitles with Redacted [ ████████ ] Pre-Reveal Tease (55.0 - 58.5s) */}
      {subtitles && (
        <Subtitles
          words={PREVIEW_WORDS}
          position="bottom"
          maxWordsPerLine={4}
          startAfterSec={1.92}
          maskRanges={[
            {
              startSec: 55.0,
              endSec: 58.5,
              label: "[ ████████ ]",
            },
          ]}
        />
      )}

      <SafeZones mode={safeZone} />
    </AbsoluteFill>
  );
};
