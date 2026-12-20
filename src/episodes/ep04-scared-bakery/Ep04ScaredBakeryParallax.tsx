import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { useThree } from "@react-three/fiber";
import { Subtitles } from "../../engine/Subtitles";
import { SafeZones } from "../../engine/SafeZones";
import { PostStack } from "../../engine/PostStack";
import { VocabHud, type VocabBeat } from "../../engine/VocabHud";
import { NOINK } from "../../engine/ink";
import { createLiveCharCard } from "../../engine/liveChar";
import type {
  ArmPose,
  CharPosture,
  DrawCharOpts,
  ModernCharConfig,
  ModernExpr,
  MouthShape,
} from "../../engine/modernChar";
import { NPC_CAST, computeActorCardTransform } from "../../engine/npcCast";
import { sampleLipSync } from "../../engine/lipSync";
import { blendKlausMood, setKlausMood, type KlausMood } from "../../engine/klausShade";
import {
  applyCamOffset,
  applyCamPose,
  evalShotList,
  guessRevealCamOffset,
  hitStopClock,
  type SkitShot,
} from "../../engine/camCraft";
import {
  beatBreathHold,
  beatDoubleBlink,
  beatDoubleTake,
  beatHeadShake,
  beatLeanIn,
  beatNod,
  beatPointGesture,
  beatStartle,
  composeCharMotion,
  idlePersonality,
} from "../../engine/charMotion";
import type { EpisodeRenderProps, WordTiming } from "../../engine/types";
import wordsData from "../../../episodes/ep04-scared-bakery/voice/words.json";
import timelineData from "../../../episodes/ep04-scared-bakery/voice/timeline.json";
import mouthData from "../../../episodes/ep04-scared-bakery/voice/mouth.json";
import {
  BAKERY_STAGE,
  type BakerySkyMood,
} from "./BakeryWorld";
import {
  BakeryParallaxWorld,
  type BakeryParallaxStageConfig,
} from "./BakeryParallaxWorld";
import { validateParallaxShots } from "../../engine/parallaxStage";

export const EP04_SCARED_BAKERY_PARALLAX_FRAMES = timelineData.total_frames;

const WORDS = wordsData as WordTiming[];
const T = timelineData as typeof timelineData & {
  ladder_sweep_t?: number;
  hook_im_t?: number;
  hook_scare_t?: number;
  loop_tail_t?: number;
};
const HOOK_IM_T = T.hook_im_t ?? 1.87;
const HOOK_SCARE_T = T.hook_scare_t ?? T.hook_phrase;
const MOUTH = mouthData as { fps: number; open: number[]; speaking: number[] };

const MOUTH_KERNEL = [0.12, 0.22, 0.32, 0.22, 0.12] as const;

type Ep04Phase = "hook" | "a2" | "b1" | "pivot" | "b2" | "c1" | "tease" | "irl";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (p: number) => {
  const c = clamp01(p);
  return c * c * (3 - 2 * c);
};
const easeOutBack = (p: number) => {
  const c = clamp01(p);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};
const rangeP = (t: number, a: number, b: number) =>
  clamp01((t - a) / Math.max(0.001, b - a));

/**
 * Recurring channel host Alex — Pastel Candy Bakery Edition.
 * Deep teal-emerald hoodie contrasts crisply against warm blush/cream bakery backdrops.
 */
const ALEX_BAKERY_CFG: ModernCharConfig = {
  skin: "#f5d0b5",
  hairColor: "#3d2518",
  hairStyle: "spiky_sweep",
  outfitStyle: "hoodie",
  topColor: "#246e68",
  collarColor: "#fff4e2",
  pantsColor: "#283347",
  accentColor: "#f7b267",
  stubble: "light",
  underEyes: false,
  sunglasses: false,
};

/**
 * Translucent glowing cyan "Ghost-Alex" floating upward during the IRL payoff
 * ("My soul left my body!"). Rendered with supersample = 2 only when visible.
 */
const ALEX_GHOST_CFG: ModernCharConfig = {
  skin: "#b8fbff",
  hairColor: "#2aa4c4",
  hairStyle: "spiky_sweep",
  outfitStyle: "hoodie",
  topColor: "#54e6ff",
  collarColor: "#ebffff",
  pantsColor: "#2d92b5",
  accentColor: "#ffffff",
  stubble: "none",
  underEyes: false,
  sunglasses: false,
};

function sampleCalmMouth(frame: number): { open: number; speaking: boolean } {
  const len = MOUTH.open.length;
  if (len === 0) return { open: 0, speaking: false };
  const f = Math.max(0, Math.min(len - 1, frame));

  let silentRun = 0;
  if ((MOUTH.speaking[f] ?? 0) === 0) {
    silentRun = 1;
    for (let i = f - 1; i >= 0 && (MOUTH.speaking[i] ?? 0) === 0 && silentRun < 4; i--) {
      silentRun++;
    }
    for (let i = f + 1; i < len && (MOUTH.speaking[i] ?? 0) === 0 && silentRun < 4; i++) {
      silentRun++;
    }
  }
  if (silentRun >= 4) {
    return { open: 0, speaking: false };
  }

  let smoothRaw = 0;
  for (let k = -2; k <= 2; k++) {
    const idx = Math.max(0, Math.min(len - 1, f + k));
    smoothRaw += (MOUTH.open[idx] ?? 0) * MOUTH_KERNEL[k + 2];
  }
  const compressed = Math.min(
    0.62,
    Math.pow(Math.max(0, Math.min(1, smoothRaw)), 0.85) * 0.58
  );
  return { open: compressed, speaking: compressed > 0.06 };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
  g.addColorStop(0, "rgba(42, 26, 36, 0.64)");
  g.addColorStop(0.55, "rgba(42, 26, 36, 0.26)");
  g.addColorStop(1, "rgba(42, 26, 36, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getPhase(t: number): Ep04Phase {
  if (t < T.a2_start) return "hook";
  if (t < T.b1_start) return "a2";
  if (t < T.pivot_start) return "b1";
  if (t < T.b2_start) return "pivot";
  if (t < T.c1_start) return "b2";
  if (t < T.tease_start) return "c1";
  if (t < T.irl_start) return "tease";
  return "irl";
}

const A2_PRE_REVEAL = T.a2_reveal_t - 0.45;
const B1_PRE_REVEAL = T.b1_reveal_t - 0.50;
const B2_PRE_REVEAL = T.b2_reveal_t - 0.55;
const C1_PRE_REVEAL = T.c1_reveal_t - 0.60;
const TEASE_SNEAK_PEAK = T.irl_start - 0.45;
const LOOP_WRAP_START = T.loop_tail_t ?? Math.max(T.irl_ghost_t + 2.4, T.total_s - 0.85);
const LOOP_WRAP_MID = LOOP_WRAP_START + (T.total_s - LOOP_WRAP_START) * 0.42;

const FRAME0_CAM = {
  pos: [1.04, 1.46, 2.66] as [number, number, number],
  look: [-0.44, 1.40, -0.44] as [number, number, number],
  fov: 46,
};
const LOOP_MID_CAM = {
  pos: [0.34, 1.48, 1.64] as [number, number, number],
  look: [0.05, 1.48, 0.0] as [number, number, number],
  fov: 45,
};

/**
 * 24-shot dynamic Tier-1 mini-skit camera plan derived 100% from `timeline.json`.
 * Every camera stays strictly inside BakeryWorld's safe front arc:
 *   azimuth ∈ [-52°, +52°], z ∈ [1.45, 3.35], y ∈ [1.05, 1.95] -> zero empty-void leaks!
 */
const SKIT_SHOTS: SkitShot[] = [
  // 0. ROLE-REVERSAL HOOK (Alex scares Bestie -> Bestie stays at café table plotting revenge!)
  {
    id: "hook-sneak-setup",
    start: 0,
    end: HOOK_SCARE_T - 0.02,
    from: FRAME0_CAM,
    to: { pos: [0.98, 1.46, 2.56], look: [-0.42, 1.40, -0.42], fov: 46 },
    focusTarget: [-0.16, 1.48, -0.18],
    handheldAmp: 0.005,
    curve: "drift",
  },
  {
    id: "hook-scare-hit",
    start: HOOK_SCARE_T - 0.02,
    end: T.a1_skip_t - 0.14,
    from: { pos: [1.06, 1.44, 2.70], look: [-0.52, 1.39, -0.44], fov: 47, roll: 0.020 },
    to: { pos: [0.98, 1.46, 2.60], look: [-0.46, 1.40, -0.42], fov: 46, roll: 0.0 },
    focusTarget: [-0.22, 1.46, -0.22],
    handheldAmp: 0.010,
    curve: "drift",
  },
  {
    id: "hook-skip-a1",
    start: T.a1_skip_t - 0.14,
    end: T.a2_start,
    from: { pos: [0.94, 1.46, 2.66], look: [-0.38, 1.42, -0.38], fov: 46 },
    to: { pos: [0.64, 1.48, 2.58], look: [-0.32, 1.42, -0.26], fov: 46 },
    focusTarget: [-0.08, 1.48, -0.12],
    curve: "land",
  },

  // 1. A2 MINI-SKIT — NERVOUS (Typing Dots, 4 cuts)
  {
    id: "a2-wide-text",
    start: T.a2_start,
    end: T.a2_typing_t,
    from: { pos: [0.46, 1.50, 2.86], look: [-0.30, 1.42, -0.18], fov: 47 },
    to: { pos: [0.28, 1.48, 2.66], look: [-0.26, 1.42, -0.15], fov: 46 },
    focusTarget: [-0.10, 1.48, -0.08],
    curve: "drift",
  },
  {
    id: "a2-bubble-cu",
    start: T.a2_typing_t,
    end: Math.max(T.a2_typing_t + 1.0, A2_PRE_REVEAL - 1.1),
    from: { pos: [0.58, 1.52, 2.35], look: [0.16, 1.48, -0.06], fov: 46 },
    to: { pos: [0.48, 1.52, 2.18], look: [0.16, 1.50, -0.06], fov: 45 },
    focusTarget: [...BAKERY_STAGE.propAnchors.a2ChatBubble],
    curve: "reveal",
  },
  {
    id: "a2-react-cu",
    start: Math.max(T.a2_typing_t + 1.0, A2_PRE_REVEAL - 1.1),
    end: T.a2_reveal_t,
    from: { pos: [-0.30, 1.52, 1.96], look: [0.08, 1.48, 0.0], fov: 45 },
    to: { pos: [-0.16, 1.50, 1.76], look: [0.06, 1.48, 0.0], fov: 44 },
    focusTarget: [0.0, 1.50, 0.0],
    curve: "wind",
  },
  {
    id: "a2-bam",
    start: T.a2_reveal_t,
    end: T.a2_end,
    from: { pos: [0.34, 1.48, 2.34], look: [0.14, 1.46, -0.04], fov: 46 },
    to: { pos: [0.18, 1.46, 2.20], look: [0.12, 1.46, -0.04], fov: 46 },
    focusTarget: [0.0, 1.50, 0.0],
    curve: "land",
  },

  // 2. B1 MINI-SKIT — TERRIFIED (3:00 AM Plate Crash, 4 cuts)
  {
    id: "b1-clock-3am",
    start: T.b1_start,
    end: T.b1_crash_t - 0.15,
    from: { pos: [-0.76, 1.54, 2.52], look: [-0.24, 1.54, -0.18], fov: 46 },
    to: { pos: [-0.60, 1.56, 2.30], look: [-0.22, 1.54, -0.16], fov: 45 },
    focusTarget: [-0.25, 1.56, -0.15],
    curve: "heavy",
  },
  {
    id: "b1-plate-shatter",
    start: T.b1_crash_t - 0.15,
    end: Math.max(T.b1_crash_t + 1.0, B1_PRE_REVEAL - 1.0),
    from: { pos: [0.88, 1.24, 2.16], look: [0.28, 1.42, -0.14], fov: 46 },
    to: { pos: [0.70, 1.32, 1.98], look: [0.26, 1.44, -0.12], fov: 45 },
    focusTarget: [0.32, 1.44, -0.14],
    handheldAmp: 0.011,
    curve: "whip",
  },
  {
    id: "b1-react-cu",
    start: Math.max(T.b1_crash_t + 1.0, B1_PRE_REVEAL - 1.0),
    end: T.b1_reveal_t,
    from: { pos: [-0.24, 1.48, 1.90], look: [0.02, 1.48, 0.0], fov: 45 },
    to: { pos: [-0.10, 1.48, 1.70], look: [0.02, 1.48, 0.0], fov: 44 },
    focusTarget: [0.0, 1.50, 0.0],
    curve: "wind",
  },
  {
    id: "b1-bam",
    start: T.b1_reveal_t,
    end: T.b1_end,
    from: { pos: [0.46, 1.40, 2.46], look: [0.08, 1.44, -0.10], fov: 46 },
    to: { pos: [0.28, 1.44, 2.28], look: [0.06, 1.44, -0.08], fov: 46 },
    focusTarget: [0.0, 1.50, 0.0],
    curve: "land",
  },

  // 3. MID-VIDEO STAKES PIVOT (Sprinkles Hit-Stop Freeze, 2 cuts)
  {
    id: "pivot-shift",
    start: T.pivot_start,
    end: T.pivot_freeze_t,
    from: { pos: [-0.58, 1.54, 2.68], look: [0.0, 1.46, -0.10], fov: 46 },
    to: { pos: [-0.30, 1.50, 2.28], look: [0.0, 1.46, -0.06], fov: 44 },
    focusTarget: [0.0, 1.50, 0.0],
    curve: "heavy",
  },
  {
    id: "pivot-freeze-orbit",
    start: T.pivot_freeze_t,
    end: T.pivot_end,
    from: { pos: [-0.30, 1.50, 2.28], look: [0.0, 1.46, -0.06], fov: 44 },
    to: { pos: [0.34, 1.48, 2.20], look: [0.0, 1.46, -0.05], fov: 44 },
    focusTarget: [0.0, 1.50, 0.0],
    handheldAmp: 0.008,
    curve: "drift",
  },

  // 4. B2 MINI-SKIT — PETRIFIED (Minibus Leaves & Phone Gone, 4 cuts)
  {
    id: "b2-bus-window",
    start: T.b2_start,
    end: T.b2_gone_t,
    from: { pos: [-0.48, 1.52, 2.94], look: [0.0, 1.52, -0.85], fov: 47 },
    to: { pos: [-0.14, 1.50, 2.74], look: [0.0, 1.52, -0.75], fov: 46 },
    focusTarget: [0.0, 1.52, -0.10],
    curve: "drift",
  },
  {
    id: "b2-pocket-insert",
    start: T.b2_gone_t,
    end: Math.max(T.b2_gone_t + 1.0, B2_PRE_REVEAL - 1.0),
    from: { pos: [0.84, 1.46, 1.92], look: [0.30, 1.46, -0.04], fov: 45 },
    to: { pos: [0.68, 1.48, 1.76], look: [0.32, 1.46, -0.04], fov: 44 },
    focusTarget: [0.34, 1.48, -0.04],
    curve: "reveal",
  },
  {
    id: "b2-stone-react",
    start: Math.max(T.b2_gone_t + 1.0, B2_PRE_REVEAL - 1.0),
    end: T.b2_reveal_t,
    from: { pos: [0.16, 1.50, 1.94], look: [0.0, 1.48, 0.0], fov: 45 },
    to: { pos: [0.04, 1.50, 1.72], look: [0.0, 1.48, 0.0], fov: 43 },
    focusTarget: [0.0, 1.50, 0.0],
    curve: "wind",
  },
  {
    id: "b2-bam",
    start: T.b2_reveal_t,
    end: T.b2_end,
    from: { pos: [-0.44, 1.34, 2.40], look: [0.10, 1.46, -0.04], fov: 46 },
    to: { pos: [-0.24, 1.38, 2.24], look: [0.08, 1.46, -0.04], fov: 46 },
    focusTarget: [0.0, 1.50, 0.0],
    curve: "land",
  },

  // 5. C1 MINI-SKIT — SCARED OUT OF MY WITS (Giant Flying Bug, 4 cuts)
  {
    id: "c1-bug-spot",
    start: T.c1_start,
    end: T.c1_bug_dive_t - 0.15,
    from: { pos: [-0.68, 1.46, 2.74], look: [0.22, 1.60, -1.10], fov: 47 },
    to: { pos: [-0.42, 1.54, 2.48], look: [0.24, 1.62, -1.20], fov: 46 },
    focusTarget: [0.15, 1.56, -0.35],
    curve: "heavy",
  },
  {
    id: "c1-bug-dive",
    start: T.c1_bug_dive_t - 0.15,
    end: Math.max(T.c1_bug_dive_t + 1.0, C1_PRE_REVEAL - 1.0),
    from: { pos: [0.72, 1.32, 2.24], look: [0.18, 1.50, 0.05], fov: 46, roll: -0.035 },
    to: { pos: [0.52, 1.36, 1.98], look: [0.16, 1.50, 0.06], fov: 45, roll: -0.025 },
    focusTarget: [0.16, 1.52, 0.06],
    handheldAmp: 0.014,
    curve: "whip",
  },
  {
    id: "c1-chaos-cu",
    start: Math.max(T.c1_bug_dive_t + 1.0, C1_PRE_REVEAL - 1.0),
    end: T.c1_reveal_t,
    from: { pos: [-0.26, 1.46, 1.90], look: [0.08, 1.48, 0.05], fov: 45, roll: 0.028 },
    to: { pos: [-0.12, 1.48, 1.68], look: [0.08, 1.48, 0.05], fov: 44, roll: 0.022 },
    focusTarget: [0.04, 1.50, 0.04],
    handheldAmp: 0.011,
    curve: "wind",
  },
  {
    id: "c1-bam-peak",
    start: T.c1_reveal_t,
    end: T.c1_end,
    from: { pos: [0.54, 1.38, 2.52], look: [0.08, 1.48, 0.0], fov: 48, roll: -0.024 },
    to: { pos: [-0.46, 1.44, 2.38], look: [0.06, 1.48, 0.0], fov: 47, roll: 0.018 },
    focusTarget: [0.0, 1.50, 0.0],
    handheldAmp: 0.010,
    curve: "drift",
  },

  // 6. REDACTED TEASE -> IRL PAYOFF -> MAGIC LOOP: ONE continuous unbroken camera path on +X side!
  //    (ZERO hard cuts, ZERO midline x=0 crossings, ZERO 2D character flip pops across the entire finale!)
  {
    id: "tease-continuous-sneak",
    start: T.tease_start,
    end: T.irl_start,
    from: { pos: [0.28, 1.48, 2.84], look: [0.24, 1.46, -0.24], fov: 46 },
    to: { pos: [0.24, 1.46, 2.56], look: [0.22, 1.46, -0.26], fov: 46 },
    focusTarget: [0.14, 1.48, -0.14],
    handheldAmp: 0.004,
    curve: "drift",
  },
  {
    id: "irl-scare-pullback",
    start: T.irl_start,
    end: T.irl_ghost_t + 0.55,
    from: { pos: [0.24, 1.46, 2.56], look: [0.22, 1.46, -0.26], fov: 46 },
    to: { pos: [0.26, 1.28, 3.24], look: [0.18, 1.52, -0.18], fov: 49 },
    focusTarget: [0.0, 1.54, 0.0],
    curve: "reveal",
  },
  {
    id: "irl-ghost-ascend",
    start: T.irl_ghost_t + 0.55,
    end: LOOP_WRAP_START,
    from: { pos: [0.26, 1.28, 3.24], look: [0.18, 1.52, -0.18], fov: 49 },
    to: { pos: [0.22, 1.28, 3.12], look: [0.14, 1.50, -0.20], fov: 48 },
    focusTarget: [0.0, 1.56, 0.0],
    handheldAmp: 0.004,
    curve: "drift",
  },
  {
    id: "irl-loop-push",
    start: LOOP_WRAP_START,
    end: LOOP_WRAP_MID,
    from: { pos: [0.22, 1.28, 3.12], look: [0.14, 1.50, -0.20], fov: 48 },
    to: LOOP_MID_CAM,
    focusTarget: [0.0, 1.50, 0.0],
    curve: "reveal",
  },
  {
    id: "irl-loop-return",
    start: LOOP_WRAP_MID,
    end: T.total_s,
    from: LOOP_MID_CAM,
    to: FRAME0_CAM,
    focusTarget: [-0.16, 1.48, -0.18],
    curve: "land",
  },
];

// Dev-mode safety check against PARALLAX_STAGE_BOUNDS
if (typeof process !== "undefined" && process.env?.NODE_ENV !== "production") {
  const violations = validateParallaxShots(SKIT_SHOTS);
  if (violations.length > 0) {
    console.warn("[ParallaxStage] Shot bounds violations:", violations);
  }
}

const SceneContent: React.FC<{
  frame: number;
  fps: number;
  stageConfig?: BakeryParallaxStageConfig;
}> = ({ frame, fps, stageConfig }) => {
  const t = frame / fps;
  const { camera, scene } = useThree();
  const phase = getPhase(t);

  // Dual-stage hitStopClock:
  //   1) 4-frame global freeze on Mid-Pivot sprinkles stop
  //   2) 2-frame crisp micro-freeze on B1 / B2 / C1 / IRL BAM reveals
  const hsPivot = hitStopClock(frame, [Math.round(T.pivot_freeze_t * fps)], 4);
  const hsBam = hitStopClock(
    hsPivot.worldFrame,
    [
      Math.round(T.b1_reveal_t * fps),
      Math.round(T.b2_reveal_t * fps),
      Math.round(T.c1_reveal_t * fps),
    ],
    2
  );
  const worldT = hsBam.worldFrame / fps;

  // Hero card (supersample = 3) + Secondary NPC & Ghost-Alex cards (supersample = 2 -> ~55% faster)
  const alexCard = useMemo(() => createLiveCharCard(ALEX_BAKERY_CFG, 0.10, false, 3), []);
  const bestieCard = useMemo(() => createLiveCharCard(NPC_CAST.bestie, 0.10, false, 2), []);
  const ghostCard = useMemo(() => {
    const card = createLiveCharCard(ALEX_GHOST_CFG, 0.58, false, 2);
    card.mat.transparent = true;
    card.mat.opacity = 0.0;
    card.mat.depthWrite = false;
    return card;
  }, []);

  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      alexCard.dispose();
      bestieCard.dispose();
      ghostCard.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
    };
  }, [alexCard, bestieCard, ghostCard, shadowMat]);

  // Brief gothic lighting flash STRICTLY on "scared!" with silky-smooth fade-in (0.22s) & fade-out (0.42s)!
  const isHookScare = phase === "hook" && t >= HOOK_SCARE_T - 0.02 && t < T.a1_skip_t - 0.16;
  const gothicFadeIn = smoothstep(rangeP(t, HOOK_SCARE_T - 0.05, HOOK_SCARE_T + 0.17));
  const gothicFadeOut = 1 - smoothstep(rangeP(t, T.a1_skip_t - 0.44, T.a1_skip_t - 0.02));
  const gothicBlend = phase === "hook" ? gothicFadeIn * gothicFadeOut : 0;

  // Seamless visual loop progress in final 0.68s (snaps Ghost back into Alex & returns actors to exact Frame 0!)
  const loopWrapP = phase === "irl" ? smoothstep(rangeP(t, LOOP_WRAP_START, T.total_s - 0.04)) : 0;

  // Klaus painterly shader mood + sky/fog progression across the ironic Pastel Candy Bakery
  const klausMoodMap: Record<Ep04Phase, KlausMood> = {
    hook: "day_yard",
    a2: "golden_street",
    b1: "pipe_dark",
    pivot: "snow_dusk",
    b2: "snow_dusk",
    c1: "pipe_dark",
    tease: "day_yard",
    irl: "golden_miracle",
  };
  if (gothicBlend > 0.001) {
    blendKlausMood(klausMoodMap[phase], "pipe_dark", gothicBlend);
  } else if (loopWrapP > 0.001) {
    blendKlausMood("golden_miracle", "day_yard", loopWrapP);
  } else {
    setKlausMood(klausMoodMap[phase]);
  }

  const skyMood: BakerySkyMood =
    phase === "hook" || phase === "a2"
      ? "sunny"
      : phase === "b1" || phase === "c1"
      ? "midnight"
      : phase === "pivot" || phase === "b2"
      ? "twilight"
      : "calm";

  const fogHexMap: Record<BakerySkyMood, string> = {
    sunny: "#ffe7ef",
    gothic: "#261238",
    midnight: "#162044",
    twilight: "#4a325e",
    calm: "#fff0e2",
  };
  const baseFogCol = new THREE.Color(fogHexMap[skyMood]);
  const finalFogCol =
    gothicBlend > 0.001
      ? baseFogCol.clone().lerp(new THREE.Color(fogHexMap.gothic), gothicBlend)
      : baseFogCol;
  const baseFogDensity = skyMood === "midnight" ? 0.013 : 0.007;
  const finalFogDensity = baseFogDensity + (0.013 - baseFogDensity) * gothicBlend;
  scene.background = finalFogCol;
  scene.fog = new THREE.FogExp2(finalFogCol, finalFogDensity);

  // Evaluate hard-cut skit shot list + compose additive Guess-Before-Reveal anticipation/BAM punch
  const shotEval = evalShotList(t, SKIT_SHOTS);

  const revealTargets: Array<{ revealSec: number; anticipationDur: number; tierIdx: number }> = [
    { revealSec: HOOK_SCARE_T, anticipationDur: 0.10, tierIdx: 2 },
    { revealSec: T.a2_reveal_t, anticipationDur: 0.32, tierIdx: 1 },
    { revealSec: T.b1_reveal_t, anticipationDur: 0.34, tierIdx: 2 },
    { revealSec: T.b2_reveal_t, anticipationDur: 0.36, tierIdx: 3 },
    { revealSec: T.c1_reveal_t, anticipationDur: 0.38, tierIdx: 4 },
    { revealSec: T.irl_start, anticipationDur: 0.12, tierIdx: 2 },
  ];
  const activeReveal = revealTargets.find(
    (r) => t >= r.revealSec - r.anticipationDur && t <= r.revealSec + 1.15
  );
  const revealDelta = activeReveal
    ? guessRevealCamOffset(t, activeReveal.revealSec, {
        anticipationDur: activeReveal.anticipationDur,
        tierIdx: activeReveal.tierIdx,
        windupPull: activeReveal.tierIdx >= 3,
      })
    : { distMul: 1, fovDelta: 0, shake: [0, 0] as [number, number], rollDelta: 0, impactFlash: 0 };

  const finalCamPose = applyCamOffset(shotEval.pose, revealDelta);
  applyCamPose(camera as THREE.PerspectiveCamera, finalCamPose);
  const camPos = finalCamPose.pos;

  // Hero Alex positioning & orientation (grounded at y = 0, continuous signedCameraYaw)
  // Opening Hook: subtle coil anticipation right before "SCARED!" -> explosive spring lunge left toward Bestie!
  const hookWindStart = Math.max(HOOK_IM_T + 0.12, HOOK_SCARE_T - 0.34);
  const hookWindP =
    phase === "hook" && t >= hookWindStart && t < HOOK_SCARE_T - 0.02
      ? smoothstep(rangeP(t, hookWindStart, HOOK_SCARE_T - 0.02))
      : 0;
  const hookLungeIn = phase === "hook" ? easeOutBack(rangeP(t, HOOK_SCARE_T - 0.03, HOOK_SCARE_T + 0.22)) : 0;
  const hookLungeBack = phase === "hook" ? smoothstep(rangeP(t, T.a1_skip_t - 0.36, T.a1_skip_t - 0.04)) : 0;
  const hookLungeAmt = phase === "hook" && t >= HOOK_SCARE_T - 0.03 ? hookLungeIn * (1 - hookLungeBack) : 0;
  const hookLungeHop =
    phase === "hook" && t >= HOOK_SCARE_T - 0.03 && t < HOOK_SCARE_T + 0.28
      ? Math.sin(rangeP(t, HOOK_SCARE_T - 0.03, HOOK_SCARE_T + 0.28) * Math.PI) * 0.08
      : 0;
  // IRL Payoff: crisp startled chair-jump right when Bestie yells "BOO!"
  const irlJumpRaw = phase === "irl" ? rangeP(t, T.irl_start, T.irl_start + 0.38) : 0;
  const irlJumpHop =
    phase === "irl" && irlJumpRaw > 0 && irlJumpRaw < 1
      ? Math.sin(irlJumpRaw * Math.PI) * 0.095
      : 0;

  const heroPos: [number, number, number] = [
    BAKERY_STAGE.alexDefaultPos[0] + 0.055 * hookWindP - 0.26 * hookLungeAmt,
    BAKERY_STAGE.alexDefaultPos[1] + hookLungeHop + irlJumpHop,
    BAKERY_STAGE.alexDefaultPos[2] - 0.11 * hookLungeAmt,
  ];
  const hookTurnTowardBestie =
    phase === "hook" && t >= HOOK_IM_T - 0.25 && t < HOOK_SCARE_T - 0.03
      ? smoothstep(rangeP(t, HOOK_IM_T - 0.25, HOOK_SCARE_T - 0.03)) * -0.18
      : 0;
  const heroFacingYaw =
    phase === "hook"
      ? t < HOOK_IM_T - 0.25
        ? 0.34 // Straight front eye contact with camera while shushing!
        : hookLungeAmt > 0.01
        ? 0.34 + (-0.18 - 0.34) * hookLungeAmt // Crisp front-3/4 lunge toward Bestie (face stays 100% readable!)
        : 0.34 * (1 - smoothstep(rangeP(t, T.a1_skip_t - 0.25, T.a1_skip_t + 0.15))) + hookTurnTowardBestie
      : phase === "irl" && loopWrapP > 0.01
      ? 0.34 * loopWrapP
      : phase === "a2" && t < T.a2_reveal_t
      ? 0.24
      : phase === "b1" && t >= T.b1_crash_t && t < T.b1_reveal_t
      ? 0.32
      : phase === "c1" && t >= T.c1_bug_dive_t
      ? 0.18
      : 0;
  const heroXform = computeActorCardTransform(heroPos, heroFacingYaw, camPos, 1.0);

  // Calm lip-sync from 30fps vocal-formant mouth envelope
  const speechMood =
    phase === "hook" || phase === "tease"
      ? 0.45
      : phase === "a2"
      ? -0.15
      : phase === "b1"
      ? -0.60
      : phase === "pivot"
      ? -0.25
      : phase === "b2"
      ? -0.55
      : phase === "c1"
      ? -0.78
      : 0.20;
  const lip = sampleLipSync(WORDS, t, speechMood);
  const calmMouth = sampleCalmMouth(frame);

  // Per-beat Alex acting: expressions, arm poses, posture, sweat, tremble
  let expr: ModernExpr = "warm_smirk";
  let armPose: ArmPose = "hips";
  let posture: CharPosture = "standing";
  let actionPhase = 0.5;
  let sweat = false;
  let tremble = 0;
  let allowLipSync = true;

  if (phase === "hook") {
    if (isHookScare) {
      // Role-Reversal Hook: ALEX is the prankster scaring Bestie on "scared!"
      expr = t < HOOK_SCARE_T + 0.45 ? "sinister_grin" : "eager_grin";
      armPose = "shove_both";
      actionPhase = Math.min(1, rangeP(t, HOOK_SCARE_T - 0.03, HOOK_SCARE_T + 0.24) * 1.25);
    } else if (t >= T.a1_skip_t - 0.16) {
      expr = "warm_smirk";
      armPose = t < T.a1_skip_t + 1.45 ? "point" : "hips";
      actionPhase = rangeP(t, T.a1_skip_t, T.a1_skip_t + 1.45);
    } else if (t < HOOK_IM_T - 0.16) {
      // Frame 0..("Stop saying..."): Alex grins mischievously at the viewer with "SHHH!" finger over lips!
      expr = "sinister_grin";
      armPose = "shush";
      actionPhase = (t * 0.85) % 1;
    } else {
      // Short pause + normal "I'm": lowers finger, coiling subtly to jump at Bestie!
      expr = "warm_smirk";
      armPose = "hips";
    }
  } else if (phase === "a2") {
    const isPreReveal = t >= A2_PRE_REVEAL - 0.3 && t < T.a2_reveal_t;
    const isBam = t >= T.a2_reveal_t;
    expr = isBam ? "nervous" : isPreReveal ? "suspicious" : "nervous";
    armPose = isBam ? "plead" : "hold_phone";
    sweat = t >= T.a2_typing_t;
    tremble = isBam ? 0.16 : isPreReveal ? 0.08 : 0;
  } else if (phase === "b1") {
    const postCrash = t >= T.b1_crash_t;
    const isPreReveal = t >= B1_PRE_REVEAL - 0.2 && t < T.b1_reveal_t;
    const isBam = t >= T.b1_reveal_t;
    if (postCrash && t < T.b1_crash_t + 0.9) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      tremble = 0.30;
      allowLipSync = false;
    } else if (isBam) {
      expr = "furious_shout";
      armPose = "plead";
      sweat = true;
      tremble = 0.25;
    } else if (isPreReveal) {
      expr = "shock";
      armPose = "yank_back";
      sweat = true;
      tremble = 0.18;
    } else {
      expr = "nervous";
      armPose = "idle";
      sweat = postCrash;
    }
  } else if (phase === "pivot") {
    expr = "suspicious";
    armPose = t >= T.pivot_freeze_t ? "point" : "hips";
  } else if (phase === "b2") {
    const phoneGone = t >= T.b2_gone_t;
    const isBam = t >= T.b2_reveal_t;
    if (isBam) {
      expr = "awe_gasp";
      armPose = "idle";
      sweat = true;
      tremble = 0.04;
    } else if (phoneGone) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      tremble = 0.06;
    } else {
      expr = "neutral";
      armPose = "idle";
    }
  } else if (phase === "c1") {
    const bugDive = t >= T.c1_bug_dive_t;
    const isBam = t >= T.c1_reveal_t;
    if (isBam) {
      expr = "angry_panic";
      armPose = "shove_both";
      sweat = true;
      tremble = 0.45;
    } else if (bugDive) {
      expr = "shock";
      armPose = "yank_back";
      sweat = true;
      tremble = 0.36;
    } else {
      expr = "suspicious";
      armPose = "hips";
      sweat = t >= T.c1_bug_perch_t;
    }
  } else if (phase === "tease") {
    expr = "happy_relief";
    armPose = "hold_coffee";
    posture = "seated";
    actionPhase = (worldT * 0.65) % 1;
  } else {
    // IRL Payoff -> Seamless Visual Loop back into exact Frame 0!
    // Right at LOOP_WRAP_MID (camera tight on Alex as Ghost-Alex zips back into his body), Alex snaps alive into Frame 0!
    if (t >= LOOP_WRAP_MID) {
      posture = "standing";
      expr = "sinister_grin";
      armPose = "shush";
      actionPhase = 0;
      sweat = false;
      tremble = 0;
    } else {
      posture = "seated";
      expr = t < T.irl_ghost_t + 0.55 ? "shock" : "awe_gasp";
      armPose = t < T.irl_start + 0.45 ? "tumble_back" : t < T.irl_ghost_t + 0.60 ? "plead" : "idle";
      sweat = true;
      tremble = t < T.irl_ghost_t + 0.7 ? 0.36 : 0.10 * (1 - loopWrapP * 2);
    }
  }

  let activeMouthShape: MouthShape | undefined;
  let mouthOpen = 0;
  if (allowLipSync && calmMouth.speaking && calmMouth.open > 0.06) {
    mouthOpen = calmMouth.open;
    const base = lip.mouthShape;
    const vW = base?.width ?? 1.0;
    const vR = base?.round ?? 0.24;
    const vT = base?.teeth ?? 0.32;
    activeMouthShape = {
      open: calmMouth.open,
      width: 0.96 * 0.65 + Math.max(0.76, Math.min(1.14, vW)) * 0.35,
      round: 0.28 * 0.65 + Math.max(0.10, Math.min(0.68, vR)) * 0.35,
      teeth: Math.min(0.52, (0.28 * 0.65 + vT * 0.35) * Math.min(1, calmMouth.open / 0.28)),
      fvBite: 0,
      mood: Math.max(-0.42, Math.min(0.42, speechMood * 0.60)),
    };
  }

  const idlePreset =
    phase === "a2" || phase === "b1" || phase === "c1"
      ? "nervous"
      : phase === "hook" || phase === "tease"
      ? "confident"
      : "calm";

  const motion = composeCharMotion(
    idlePersonality(worldT, idlePreset, 73),
    beatNod(t - T.a1_skip_t, 1, 0.65, 0.55),
    beatLeanIn(t - (A2_PRE_REVEAL - 0.35), 0.95, 1, 0.42),
    beatBreathHold(t - A2_PRE_REVEAL, 0.40, 0.65),
    beatStartle(t - T.b1_crash_t, 0.85, 0.92),
    beatStartle(t - T.b1_reveal_t, 0.65, 0.70),
    beatPointGesture(t - T.pivot_freeze_t, 1, 1.35, 0.70),
    beatDoubleTake(t - T.b2_gone_t, 1, 1.25, 0.85),
    beatBreathHold(t - B2_PRE_REVEAL, 0.50, 0.80),
    beatDoubleBlink(t - T.c1_bug_perch_t),
    beatStartle(t - T.c1_bug_dive_t, 0.90, 0.95),
    beatHeadShake(t - T.c1_reveal_t, 1.25, 0.72),
    beatStartle(t - T.irl_start, 0.95, 1.0),
    isHookScare
      ? {
          bodyLean: -0.18 * hookLungeAmt,
          headTilt: -0.07 * hookLungeAmt,
          squash: hookLungeHop > 0.01 ? 0.07 : -0.03 * hookLungeAmt,
          lookX: -0.38,
        }
      : hookWindP > 0.01
      ? {
          bodyLean: 0.09 * hookWindP,
          headTilt: 0.05 * hookWindP,
          kneeBend: 0.16 * hookWindP,
          squash: -0.06 * hookWindP,
          lookX: -0.34,
        }
      : phase === "hook" && t >= HOOK_IM_T - 0.20 && t < HOOK_SCARE_T - 0.03
      ? { lookX: -0.28, headTilt: -0.04 }
      : {}
  );

  // Expressive eyes visible right from Frame 0 so close-up -> scare reaction hits with maximum clarity!
  const activeHeroCard = alexCard;
  activeHeroCard.update({
    expr,
    armPose,
    actionPhase,
    posture,
    walkPhase: 0,
    sweat,
    tremble,
    mouthOpen,
    mouthShape: activeMouthShape,
    ...heroXform.drawOrientation,
    ...motion,
  } satisfies DrawCharOpts);

  // Secondary NPC (`NPC_CAST.bestie`): stays seated at café table through Hook -> A2 (zero awkward exit!),
  // then returns in Tease & IRL to get her sweet revenge on Alex!
  const showHookBestie = phase === "hook";
  const showBestie = showHookBestie || phase === "a2" || phase === "tease" || phase === "irl";
  let bestieXform: ReturnType<typeof computeActorCardTransform> | null = null;
  if (showBestie) {
    let bestiePos: [number, number, number] = [-1.32, 0, -0.45];
    let bestieYaw = 0.55;
    let bestieWalk = 0;
    let bestieExpr: ModernExpr = "warm_smirk";
    let bestieArm: ArmPose = "hold_phone";
    let bestieActionPhase = 0.5;
    let bestiePosture: CharPosture = "standing";
    let bestieMouthOpen = 0;
    let bestieMouthShape: MouthShape | undefined;
    let bestieBodyLean = 0;
    let bestieHeadTilt = 0;
    let bestieLookX = 0;
    let bestieLookY = 0;
    let bestieSweat = false;
    let bestieKneeBend = 0;
    let bestieSquash = 0;
    let bestieTremble = 0;

    if (showHookBestie) {
      // Role-Reversal Opening Hook (Hero-Level Expressive Acting for Bestie!):
      //   Beat A (0.00..1.85s, "Stop saying..." + pause + normal "I'm"): Bestie sits peacefully sipping coffee, gentle happy head-bob!
      //   Beat B (1.85..2.74s, "scared!"): Explosive comic shock — jumps UP off seat, arms fly up (`tumble_back`), wide "O" gasp mouth,
      //                                     squash-and-stretch landing into trembling `plead`!
      //   Beat C (2.74..9.08s, "Skip A1..."): Catches breath -> sharp double-take glare (`suspicious`) -> scheming `sinister_grin` nod -> A2!
      const scareHit = HOOK_SCARE_T - 0.02;
      const toA2P = smoothstep(rangeP(t, T.a2_start - 1.2, T.a2_start));
      const baseX = -1.00 + (-1.32 - -1.00) * toA2P;
      const baseZ = -0.58 + (-0.45 - -0.58) * toA2P;
      bestiePosture = "seated";

      if (t < scareHit) {
        bestiePos = [baseX, 0, baseZ];
        bestieYaw = 0.45;
        bestieExpr = "happy_relief";
        bestieArm = "hold_coffee";
        bestieActionPhase = (worldT * 0.65) % 1;
        bestieHeadTilt = Math.sin(worldT * 2.4) * 0.045;
      } else if (t < T.a1_skip_t - 0.14) {
        const jumpRaw = rangeP(t, scareHit, scareHit + 0.38);
        const jumpArc = jumpRaw > 0 && jumpRaw < 1 ? Math.sin(jumpRaw * Math.PI) : 0;
        const jumpHop = jumpArc * 0.13;
        const landSquash =
          t >= scareHit + 0.34 && t < scareHit + 0.56
            ? -0.10 * Math.sin(rangeP(t, scareHit + 0.34, scareHit + 0.56) * Math.PI)
            : jumpArc * 0.09;
        const isPeakShock = t < HOOK_SCARE_T + 0.42;

        bestiePos = [baseX, jumpHop, baseZ];
        bestieYaw = 0.88; // Snaps straight toward Alex in total comic terror!
        bestieExpr = isPeakShock ? "shock" : "nervous";
        bestieArm = isPeakShock ? "tumble_back" : "plead";
        bestieSweat = true;
        bestieTremble = isPeakShock ? 0.42 : 0.24;
        bestieSquash = landSquash;
        bestieBodyLean = isPeakShock ? -0.08 * (0.4 + 0.6 * jumpArc) : -0.04;
        bestieHeadTilt = isPeakShock ? -0.10 * (0.4 + 0.6 * jumpArc) : -0.04;
        bestieLookX = 0.48;
        bestieLookY = isPeakShock ? 0.06 : 0;
        bestieMouthOpen = isPeakShock ? 0.90 : 0.38 * (0.5 + 0.5 * Math.sin(worldT * 18));
        bestieMouthShape = isPeakShock
          ? { open: 0.90, width: 0.84, round: 0.74, teeth: 0.32, fvBite: 0, mood: -0.58 }
          : { open: bestieMouthOpen, width: 0.88, round: 0.42, teeth: 0.22, fvBite: 0, mood: -0.45 };
      } else {
        // Stays right there at the café table: catches breath -> sharp revenge glare -> wicked scheming nod -> pulls phone for A2!
        bestiePos = [baseX, 0, baseZ];
        bestieYaw = 0.74 + (0.62 - 0.74) * toA2P;
        bestieSweat = t < T.a1_skip_t + 0.80;
        if (t < T.a1_skip_t + 0.80) {
          bestieExpr = "nervous";
          bestieArm = "hips";
          bestieLookX = 0.44;
          bestieBodyLean = -0.04;
        } else if (t < T.a1_skip_t + 3.10) {
          bestieExpr = "suspicious";
          bestieArm = "hips";
          bestieHeadTilt = 0.09;
          bestieBodyLean = 0.06;
          bestieLookX = 0.48;
        } else {
          bestieExpr = "sinister_grin";
          bestieArm = t >= T.a2_start - 0.85 ? "hold_phone" : "hips";
          bestieHeadTilt = 0.06;
          bestieBodyLean = 0.05;
          bestieLookX = 0.42;
        }
      }
    } else if (phase === "a2") {
      // Bestie sits across left café side mischievously texting Alex (ΔX = -1.32m, ΔZ = -0.45m)
      bestiePos = [-1.32, 0, -0.45];
      bestieYaw = 0.62;
      bestieExpr = t >= T.a2_reveal_t ? "eager_grin" : "warm_smirk";
      bestieArm = "hold_phone";
      bestiePosture = "seated";
    } else if (phase === "tease") {
      // Beat A — Expressive Stealth Sneak (`tease_start -> irl_start`):
      //   Creeps in from right-back with a suspenseful mid-sneak freeze beat, then coils LOW right before "BOO!"
      const sneakDur = Math.max(0.5, T.irl_start - 0.22 - (T.tease_start + 0.16));
      const u = clamp01((t - (T.tease_start + 0.16)) / sneakDur);
      // Stepped cartoon stealth curve: creep 0..0.42 -> hold breath freeze 0.42..0.56 -> fast final creep 0.56..1.0!
      const stealthP =
        u < 0.42
          ? smoothstep(u / 0.42) * 0.54
          : u < 0.56
          ? 0.54
          : 0.54 + smoothstep((u - 0.56) / 0.44) * 0.46;
      const isFreezing = u >= 0.42 && u < 0.56;
      const coilP = smoothstep(rangeP(t, T.irl_start - 0.24, T.irl_start));
      const tiptoeBob =
        !isFreezing && u > 0.02 && u < 0.98 && coilP < 0.1
          ? Math.abs(Math.sin(stealthP * Math.PI * 3.5)) * 0.062
          : 0;

      bestiePos = [
        1.28 + (0.60 - 1.28) * stealthP + 0.09 * coilP,
        tiptoeBob,
        -0.98 + (-0.58 - -0.98) * stealthP - 0.05 * coilP,
      ];
      bestieYaw = -0.44; // Crisp front-3/4 aimed directly at Alex's back!
      bestieWalk = !isFreezing && coilP < 0.1 ? stealthP * 1.8 : 0;
      bestieExpr = "sinister_grin";
      bestieArm = coilP > 0.08 ? "yank_back" : stealthP > 0.65 ? "raise_right" : "idle";
      bestieActionPhase = coilP > 0.08 ? coilP : (stealthP * 2) % 1;
      // Positive bodyLean tilts gently FORWARD in facing direction (mirrored left-facing card -> upright natural sneak!)
      bestieBodyLean = isFreezing ? 0.0 : 0.04 + 0.03 * coilP;
      bestieHeadTilt = isFreezing ? 0.0 : 0.04;
      bestieKneeBend = isFreezing ? 0.04 : 0.08 + 0.06 * coilP;
      bestieSquash = -0.05 * coilP;
      bestieLookX = -0.45;
    } else if (t < T.irl_ghost_t + 0.72) {
      // Beat B — Explosive "BOO!" Scare Lunge (`irl_start -> irl_ghost_t + 0.72s`):
      //   Springs forward upright from crouch with full-thrust arms & wide screaming "BOO!" mouth!
      const lungeRaw = rangeP(t, T.irl_start, T.irl_start + 0.26);
      const lungeP = easeOutBack(lungeRaw);
      const lungeArc = lungeRaw > 0 && lungeRaw < 1 ? Math.sin(lungeRaw * Math.PI) : 0;
      const lungeHop = lungeArc * 0.10;
      bestiePos = [
        0.69 + (0.44 - 0.69) * lungeP,
        lungeHop,
        -0.63 + (-0.30 - -0.63) * lungeP,
      ];
      bestieYaw = -0.40;
      bestieExpr = "eager_grin";
      bestieArm = "shove_both";
      bestieActionPhase = Math.min(1, lungeRaw * 1.4);
      bestieMouthOpen = 0.94;
      bestieMouthShape = { open: 0.94, width: 1.08, round: 0.56, teeth: 0.45, fvBite: 0, mood: 0.42 };
      bestieBodyLean = 0.09; // Natural slight forward lean into the "BOO!" lunge
      bestieHeadTilt = 0.04;
      bestieSquash = lungeArc * 0.07;
      bestieLookX = -0.45;
    } else if (t >= LOOP_WRAP_MID) {
      // Seamless Loop Return: swapped while camera is tightly pushed in on Alex (both left & right edges off-screen!),
      // so Bestie is ALREADY peacefully seated at the café table from the very first pixel it pulls back into view!
      bestiePos = [-1.00, 0, -0.58];
      bestieYaw = 0.45;
      bestiePosture = "seated";
      bestieExpr = "happy_relief";
      bestieArm = "hold_coffee";
      bestieActionPhase = 0;
      bestieSweat = false;
    } else {
      // Beat C — Double-Take & Terrified Recoil at Ghost-Alex (`irl_ghost_t + 0.72s -> LOOP_WRAP_MID`):
      //   Jumps back wide-eyed & open-mouthed watching Ghost-Alex ascend; pushes cleanly off right edge during tight push-in!
      const recoilRaw = rangeP(t, T.irl_ghost_t + 0.72, T.irl_ghost_t + 1.38);
      const recoilP = smoothstep(recoilRaw);
      const recoilArc = recoilRaw > 0 && recoilRaw < 1 ? Math.sin(recoilRaw * Math.PI) : 0;
      const recoilHop = recoilArc * 0.095;
      const slipRightP = smoothstep(rangeP(t, LOOP_WRAP_START, LOOP_WRAP_MID));

      bestiePos = [
        0.44 + (0.80 - 0.44) * recoilP + 0.55 * slipRightP,
        recoilHop,
        -0.30 + (-0.74 - -0.30) * recoilP,
      ];
      bestieYaw = -0.26;
      bestieExpr = "shock";
      bestieArm = recoilRaw < 0.65 ? "tumble_back" : "plead";
      bestieBodyLean = -0.07 * recoilP; // Subtle natural lean back away from Ghost-Alex
      bestieHeadTilt = -0.06 * recoilP;
      bestieSquash = recoilArc * 0.06;
      bestieLookX = -0.45;
      bestieLookY = 0.62;
      bestieSweat = true;
      bestieTremble = 0.28;
      bestieMouthOpen = 0.80;
      bestieMouthShape = { open: 0.80, width: 0.82, round: 0.74, teeth: 0.26, fvBite: 0, mood: -0.55 };
    }

    bestieXform = computeActorCardTransform(bestiePos, bestieYaw, camPos, 0.95);
    const bestieIdlePreset =
      phase === "hook" && t >= HOOK_SCARE_T && t < T.a1_skip_t + 0.8
        ? "nervous"
        : phase === "irl" && t < LOOP_WRAP_MID
        ? "nervous"
        : "calm";
    const bestieMotion = composeCharMotion(
      idlePersonality(worldT, bestieIdlePreset, 19),
      phase === "hook" ? beatStartle(t - HOOK_SCARE_T, 0.95, 1.0) : {},
      phase === "hook" ? beatDoubleTake(t - (T.a1_skip_t + 0.85), 1, 0.95, 0.75) : {},
      phase === "hook" ? beatNod(t - (T.a1_skip_t + 3.25), 1, 0.60, 0.55) : {},
      phase === "irl" && t < LOOP_WRAP_MID ? beatStartle(t - (T.irl_ghost_t + 0.72), 0.90, 1.0) : {},
      {
        bodyLean: bestieBodyLean,
        headTilt: bestieHeadTilt,
        lookX: bestieLookX,
        lookY: bestieLookY,
        kneeBend: bestieKneeBend,
        squash: bestieSquash,
      }
    );
    bestieCard.update({
      expr: bestieExpr,
      armPose: bestieArm,
      actionPhase: bestieActionPhase,
      posture: bestiePosture,
      walkPhase: bestieWalk,
      mouthOpen: bestieMouthOpen,
      mouthShape: bestieMouthShape,
      sweat: bestieSweat,
      tremble: bestieTremble,
      ...bestieXform.drawOrientation,
      ...bestieMotion,
    } satisfies DrawCharOpts);
  }

  // Translucent Cyan Ghost-Alex: ONLY updated & rendered during IRL payoff ("My soul left my body!")
  // Zips smoothly back down into Alex's body during `irl-loop-push` right before LOOP_WRAP_MID!
  const showGhost = phase === "irl" && t >= T.irl_ghost_t - 0.10 && t < LOOP_WRAP_MID;
  const ghostRiseP = showGhost ? smoothstep(rangeP(t, T.irl_ghost_t, T.irl_ghost_t + 3.0)) : 0;
  const ghostReturnMul = 1 - smoothstep(rangeP(t, LOOP_WRAP_START, LOOP_WRAP_MID));
  const ghostP = ghostRiseP * ghostReturnMul;
  const ghostLiftY = ghostP * 0.56 + Math.sin(worldT * 3.8) * 0.035 * ghostP;
  const ghostSwayX = -0.14 * ghostP + Math.sin(worldT * 2.5) * 0.045 * ghostP;
  const ghostPos: [number, number, number] = [heroPos[0] + ghostSwayX, ghostLiftY, heroPos[2] - 0.06];
  let ghostXform: ReturnType<typeof computeActorCardTransform> | null = null;
  if (showGhost && ghostP > 0.01) {
    ghostCard.mat.opacity = 0.72 * Math.min(1, ghostP * 2.4);
    ghostXform = computeActorCardTransform(ghostPos, 0, camPos, 0.80);
    ghostCard.update({
      expr: "awe_gasp",
      armPose: "plead",
      posture: "standing",
      walkPhase: 0,
      bodyLean: Math.sin(worldT * 3.0) * 0.07,
      headTilt: Math.cos(worldT * 2.6) * 0.08,
      ...ghostXform.drawOrientation,
    } satisfies DrawCharOpts);
  }

  // Beat-synced 3D storytelling hero prop phases for BakeryWorld
  const a2TypingPhase =
    phase === "a2" ? smoothstep(rangeP(t, T.a2_typing_t - 0.25, T.a2_reveal_t + 0.2)) : 0;
  const a2RevealPhase =
    phase === "a2" && t >= T.a2_reveal_t
      ? smoothstep(rangeP(t, T.a2_reveal_t, T.a2_reveal_t + 0.55))
      : 0;
  const b1CrashPhase =
    phase === "b1"
      ? 0.28 * smoothstep(rangeP(t, T.b1_clock_t - 0.2, T.b1_crash_t - 0.08)) +
        0.72 * rangeP(t, T.b1_crash_t - 0.05, T.b1_crash_t + 1.45)
      : 0;
  const pivotSprinklesPhase =
    phase === "pivot" ? smoothstep(rangeP(t, T.pivot_start + 0.2, T.pivot_freeze_t + 0.4)) : 0;
  const b2BusPhase =
    phase === "b2"
      ? 0.38 * smoothstep(rangeP(t, T.b2_bus_t - 0.15, T.b2_gone_t)) +
        0.62 * rangeP(t, T.b2_gone_t, T.b2_reveal_t + 0.6)
      : 0;
  const c1BugPhase =
    phase === "c1"
      ? 0.44 * smoothstep(rangeP(t, T.c1_bug_perch_t - 0.25, T.c1_bug_dive_t - 0.06)) +
        0.56 * rangeP(t, T.c1_bug_dive_t - 0.05, T.c1_reveal_t + 0.65)
      : 0;
  const irlPayoffPhase =
    phase === "irl" ? rangeP(t, T.irl_start, T.irl_ghost_t + 1.8) * (1 - loopWrapP) : 0;

  const baseBloom =
    gothicBlend > 0.001
      ? 0.13 + 0.08 * gothicBlend
      : skyMood === "midnight"
      ? 0.18
      : phase === "irl"
      ? 0.20
      : 0.13;

  return (
    <>
      {/* Hybrid AI Parallax Stage Bakery World + Real 3D Floor + GPU-Safe Lighting + 5 Hero Props */}
      <BakeryParallaxWorld
        t={worldT}
        skyMood={skyMood}
        gothicBlend={gothicBlend}
        a2TypingPhase={a2TypingPhase}
        a2RevealPhase={a2RevealPhase}
        b1CrashPhase={b1CrashPhase}
        pivotSprinklesPhase={pivotSprinklesPhase}
        b2BusPhase={b2BusPhase}
        c1BugPhase={c1BugPhase}
        irlPayoffPhase={irlPayoffPhase}
        includeLights
        stageConfig={stageConfig}
      />

      {/* Hero Alex (2D Bézier Card, castShadow OFF + soft contact shadow blob) */}
      <group position={heroXform.groupPos}>
        <mesh
          position={heroXform.cardLocalPos}
          rotation={[0, heroXform.cardYawY, 0]}
          material={activeHeroCard.mat}
          layers={NOINK}
        >
          <planeGeometry args={heroXform.planeArgs} />
        </mesh>
        <mesh
          position={[0, 0.014 - heroXform.groupPos[1], 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={shadowMat}
          layers={NOINK}
        >
          <planeGeometry args={heroXform.shadowArgs} />
        </mesh>
      </group>

      {/* Secondary NPC Bestie (rendered ONLY on A2, Tease & IRL mini-skits) */}
      {showBestie && bestieXform && (
        <group position={bestieXform.groupPos}>
          <mesh
            position={bestieXform.cardLocalPos}
            rotation={[0, bestieXform.cardYawY, 0]}
            material={bestieCard.mat}
            layers={NOINK}
          >
            <planeGeometry args={bestieXform.planeArgs} />
          </mesh>
          <mesh
            position={[0, 0.014 - bestieXform.groupPos[1], 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={shadowMat}
            layers={NOINK}
          >
            <planeGeometry args={bestieXform.shadowArgs} />
          </mesh>
        </group>
      )}

      {/* Translucent Cyan Ghost-Alex rising upward during IRL payoff */}
      {showGhost && ghostXform && ghostP > 0.01 && (
        <group position={ghostXform.groupPos}>
          <mesh
            position={ghostXform.cardLocalPos}
            rotation={[0, ghostXform.cardYawY, 0]}
            material={ghostCard.mat}
            layers={NOINK}
          >
            <planeGeometry args={ghostXform.planeArgs} />
          </mesh>
        </group>
      )}

      {/* Shot-locked autofocus DOF + subtle BAM bloom pulse */}
      <PostStack
        focus={shotEval.focusDist}
        cInf={2.2}
        bloomIntensity={baseBloom + revealDelta.impactFlash * 0.05}
        grainSeed={frame}
      />
    </>
  );
};

const VOCAB_BEATS: VocabBeat[] = [
  {
    level: "A2",
    phrase: "nervous",
    sentenceTemplate: "I get so {word} waiting for a reply.",
    gloss: "Worried and jumpy while waiting for something",
    ipa: "/ˈnɜːrvəs/",
    start: T.a2_start,
    end: T.a2_end,
    cardStart: T.a2_start + 0.15,
    revealSec: T.a2_reveal_t,
  },
  {
    level: "B1",
    phrase: "terrified",
    sentenceTemplate: "I was {word} to check the kitchen.",
    gloss: "Very scared — big, screaming fear",
    ipa: "/ˈterɪfaɪd/",
    start: T.b1_start,
    end: T.b1_end,
    cardStart: T.b1_start + 0.15,
    revealSec: T.b1_reveal_t,
  },
  {
    level: "B2",
    phrase: "petrified",
    sentenceTemplate: "I just stood there, totally {word}.",
    gloss: "So scared you freeze like stone and cannot move",
    ipa: "/ˈpetrɪfaɪd/",
    start: T.b2_start,
    end: T.b2_end,
    cardStart: T.b2_start + 0.15,
    revealSec: T.b2_reveal_t,
  },
  {
    level: "C1",
    phrase: "scared out of my wits",
    sentenceTemplate: "I was {word}!",
    gloss: "Wild, crazy panic when you cannot even think",
    ipa: "/skerd aʊt əv maɪ wɪts/",
    start: T.c1_start,
    end: T.c1_end,
    cardStart: T.c1_start + 0.15,
    revealSec: T.c1_reveal_t,
  },
];

export type Ep04ScaredBakeryParallaxProps = EpisodeRenderProps & {
  stageConfig?: BakeryParallaxStageConfig;
};

export const Ep04ScaredBakeryParallax: React.FC<Ep04ScaredBakeryParallaxProps> = ({
  safeZone = "off",
  subtitles = true,
  stageConfig,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const t = frame / fps;

  const isLoopReset = t >= T.total_s - 0.14;
  const isIrlUnlocked = t >= T.irl_reveal_t && !isLoopReset;
  const isTeaseWindow = t >= T.tease_start && t < T.irl_reveal_t;
  const isPivotBonusHighlight = t >= T.pivot_irl_tease_t && t < T.pivot_end;
  const isIrlTease = isPivotBonusHighlight || isTeaseWindow;

  return (
    <AbsoluteFill style={{ backgroundColor: "#ffe7ef" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        camera={{ fov: 46, near: 0.1, far: 60, position: [1.04, 1.46, 2.66] }}
      >
        <SceneContent frame={frame} fps={fps} stageConfig={stageConfig} />
      </ThreeCanvas>

      {/* Retention v3 Skip-A1 + Cloze-Sentence Slot-In CEFR Ladder & Spotlight Cards */}
      <VocabHud
        episodeCode="EP. 04"
        packCode="PACK #04"
        baseWord="SCARED"
        hookEnd={T.hook_end}
        outroStart={999}
        hideHookBanner
        loopReset={isLoopReset}
        skippedLevels={t >= T.a1_skip_t && !isLoopReset ? ["A1"] : undefined}
        ladderSweepStartSec={T.ladder_sweep_t ?? T.a1_skip_t + 1.8}
        ladderSweepDurSec={0.58}
        beats={VOCAB_BEATS}
        bonusTier={{
          label: "IRL",
          lockedLabel: "IRL 🔒",
          teaseActive: isIrlTease,
          teaseTag: isPivotBonusHighlight ? "REAL-LIFE BONUS" : undefined,
          mysteryCard:
            t >= T.tease_start
              ? {
                  badge: "IRL 🔒 • REAL LIFE",
                  sentenceTemplate: "Bro, {word}!",
                  maskText: "[ ████████ ]",
                }
              : undefined,
          unlocked: isIrlUnlocked,
          card: {
            phrase: "my soul left my body",
            sentenceTemplate: "Bro, {word}!",
            gloss: "Scared so bad you feel like a ghost",
            ipa: "/maɪ soʊl left maɪ ˈbɑːdi/",
            badgeLabel: "IRL • REAL LIFE",
            startSec: T.irl_reveal_t,
            endSec: T.total_s - 0.14,
          },
        }}
        endPrompt={{
          text: "New episode every day ✨",
          startSec: T.irl_reveal_t + 0.50,
          endSec: T.total_s - 0.42,
        }}
      />

      {/* Kinetic Subtitles right from Frame 0 ("STOP SAYING..." -> BAM "I'M SCARED!" -> "SKIP A1") */}
      {subtitles && (
        <Subtitles
          words={WORDS}
          position="bottom"
          maxWordsPerLine={4}
          isolateAccent
        />
      )}

      <SafeZones mode={safeZone} />
    </AbsoluteFill>
  );
};
