import React, { useEffect, useMemo, useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { DrawCharOpts, ModernCharConfig, ModernExpr } from "../../engine/modernChar";
import { NPC_CAST } from "../../engine/npcCast";
import { sampleLipSync } from "../../engine/lipSync";
import { TopicSlotHook } from "../../engine/TopicSlotHook";
import { SafeZones } from "../../engine/SafeZones";
import type { VocabBeat } from "../../engine/VocabHud";
import type { EpisodeRenderProps, WordTiming } from "../../engine/types";
import type { Cam2DState } from "../../engine/world2d/types";
import { HildaVocabHud } from "../../engine/world2d/HildaVocabHud";
import {
  renderEp05GameStagesFrame,
  type StageId,
} from "./hungryStagesRenderer";
import wordsData from "../../../episodes/ep05-hungry-walk/voice/words.json";
import timelineData from "../../../episodes/ep05-hungry-walk/voice/timeline.json";
import mouthData from "../../../episodes/ep05-hungry-walk/voice/mouth.json";

const WORDS = wordsData as WordTiming[];
const MOUTH = mouthData as { fps: number; open: number[]; speaking: number[] };
const T = timelineData;

export const EP05_HUNGRY_WALK_FRAMES = T.total_frames;

const ALEX_CFG: ModernCharConfig = {
  skin: "#f2cba9",
  hairColor: "#4a2f2a",
  hairStyle: "spiky_sweep",
  outfitStyle: "hoodie",
  topColor: "#367367",
  collarColor: "#f7ead4",
  pantsColor: "#3d3b4d",
  accentColor: "#e39b56",
  stubble: "light",
  underEyes: false,
  sunglasses: false,
};

const BESTIE_CFG: ModernCharConfig = {
  ...NPC_CAST.bestie,
  topColor: "#c9624b",
  collarColor: "#fae8cc",
  pantsColor: "#423a52",
  accentColor: "#f0b84d",
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (p: number) => {
  const c = clamp01(p);
  return c * c * (3 - 2 * c);
};
const rangeP = (t: number, a: number, b: number) =>
  clamp01((t - a) / Math.max(0.001, b - a));

type Keyframe = { t: number; x: number; face?: 1 | -1 };

function sampleTrack(keys: Keyframe[], t: number): { x: number; vx: number; face: 1 | -1 } {
  const evalX = (ts: number): { x: number; face: 1 | -1 } => {
    if (ts <= keys[0].t) return { x: keys[0].x, face: keys[0].face ?? 1 };
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (ts >= a.t && ts <= b.t) {
        const u = smoothstep((ts - a.t) / Math.max(0.001, b.t - a.t));
        const x = a.x + (b.x - a.x) * u;
        const dx = b.x - a.x;
        const autoFace: 1 | -1 = Math.abs(dx) > 12 ? (dx >= 0 ? 1 : -1) : b.face ?? a.face ?? 1;
        return { x, face: b.face ?? autoFace };
      }
    }
    const last = keys[keys.length - 1];
    return { x: last.x, face: last.face ?? 1 };
  };

  const dt = 1 / 30;
  const cur = evalX(t);
  const prev = evalX(Math.max(keys[0].t, t - dt));
  const vx = (cur.x - prev.x) / dt;
  return { x: cur.x, vx, face: cur.face };
}

/**
 * Integrates exact floor distance travelled inside a stage (`210 px = 1 full 2-step cycle`)
 * so Alex's planted sneaker NEVER slides or moonwalks!
 */
function evalDistanceLockedWalk(
  keys: Keyframe[],
  t: number,
  stridePxPerCycle = 210,
  freezeStart?: number,
  freezeDur = 0.16
): { x: number; vx: number; face: 1 | -1; walkPhase: number; walkBlend: number } {
  const t0 = keys[0].t;
  const dt = 1 / 30;
  const steps = Math.max(1, Math.min(900, Math.round(Math.max(0, t - t0) / dt)));
  let dist = 0;
  let prevX = sampleTrack(keys, t0).x;

  for (let i = 1; i <= steps; i++) {
    const ct = Math.min(t, t0 + i * dt);
    const inFreeze =
      freezeStart !== undefined && ct >= freezeStart && ct <= freezeStart + freezeDur;
    const curX = sampleTrack(keys, ct).x;
    if (!inFreeze) {
      dist += Math.abs(curX - prevX);
    }
    prevX = curX;
  }

  const now = sampleTrack(keys, t);
  const inFreezeNow =
    freezeStart !== undefined && t >= freezeStart && t <= freezeStart + freezeDur;
  const speed = inFreezeNow ? 0 : Math.abs(now.vx);
  const walkBlend = smoothstep(speed / 92);
  return {
    x: now.x,
    vx: inFreezeNow ? 0 : now.vx,
    face: now.face,
    walkPhase: dist / stridePxPerCycle,
    walkBlend,
  };
}

function evalRainTime(t: number, pivFreeze: number): { rainTime: number; inHitStop: boolean } {
  const dur = 0.16;
  if (t < pivFreeze) return { rainTime: t, inHitStop: false };
  if (t <= pivFreeze + dur) return { rainTime: pivFreeze, inHitStop: true };
  return { rainTime: t - dur, inHitStop: false };
}

/** Crisp parabolic mini-hop (`0 -> peakPx -> 0`) on reactions/stomp/joy! */
function miniHop(t: number, start: number, dur: number, peakPx: number): number {
  if (t < start || t > start + dur) return 0;
  const u = (t - start) / dur;
  return Math.sin(u * Math.PI) * peakPx;
}

export const Ep05HungryWalk: React.FC<EpisodeRenderProps> = ({
  safeZone = "off",
  subtitles = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const t = frame / fps;

  const beats = useMemo<VocabBeat[]>(
    () => [
      {
        level: "A2",
        phrase: "starving",
        ipa: "/ˈstɑːr.vɪŋ/",
        gloss: "very hungry, needing food soon",
        sentenceTemplate: "I'm {word} right now.",
        start: T.a2_start,
        end: T.b1_start,
        revealSec: T.a2_reveal_t,
      },
      {
        level: "B1",
        phrase: "famished",
        ipa: "/ˈfæm.ɪʃt/",
        gloss: "extremely hungry, weak and drained",
        sentenceTemplate: "I was totally {word}.",
        start: T.b1_start,
        end: T.pivot_start,
        revealSec: T.b1_reveal_t,
      },
      {
        level: "B2",
        phrase: "ravenous",
        ipa: "/ˈræv.ə.nəs/",
        gloss: "wildly hungry, ready to eat anything",
        sentenceTemplate: "I felt completely {word}.",
        start: T.b2_start,
        end: T.c1_start,
        revealSec: T.b2_reveal_t,
      },
      {
        level: "C1",
        phrase: "could eat a horse",
        ipa: "/kʊd iːt ə hɔːrs/",
        gloss: "dramatically hungry (huge appetite)",
        sentenceTemplate: "I {word}!",
        start: T.c1_start,
        end: T.tease_start,
        revealSec: T.c1_reveal_t,
      },
    ],
    []
  );

  // Per-stage living movement keyframe tracks (Alex actively walks, explores & acts — NEVER frozen!)
  const stageTracks = useMemo<Record<StageId, Keyframe[]>>(() => {
    const ripPre = 0.12;
    const ripPost = 0.34;
    const wOut = 0.95;

    const a2Enter = T.tear_a2_t + ripPost - 0.15;
    const b1Enter = T.tear_b1_t + ripPost - 0.15;
    const b2Enter = T.tear_b2_t + ripPost - 0.15;
    const c1Enter = T.tear_c1_t + ripPost - 0.15;
    const irlEnter = T.tear_irl_t + ripPost - 0.15;
    const snackT = T.irl_reveal_t + 1.75;

    return {
      // Stage 0 (A1): stroll in -> walk over to inspect empty plate -> recoil on SKIPPED -> walk briskly to cliff!
      0: [
        { t: 0.0, x: 240, face: 1 },
        { t: 2.3, x: 440, face: 1 },
        { t: 3.6, x: 590, face: 1 },
        { t: 4.9, x: 560, face: 1 },
        { t: 6.4, x: 470, face: 1 },
        { t: T.tear_a2_t - ripPre - wOut, x: 495, face: 1 },
        { t: T.tear_a2_t - ripPre, x: 910, face: 1 },
      ],
      // Stage 1 (A2 Midnight Kitchen): stroll to fridge -> pull door open -> step back in shock -> pace anxiously with growling stomach -> exit right!
      1: [
        { t: a2Enter, x: 115, face: 1 },
        { t: T.a2_fridge_t - 0.15, x: 545, face: 1 },
        { t: T.a2_fridge_t + 0.55, x: 565, face: 1 },
        { t: T.a2_mustard_t + 0.3, x: 430, face: 1 },
        { t: T.a2_growl_t + 0.1, x: 345, face: 1 },
        { t: T.a2_reveal_t + 0.2, x: 455, face: 1 },
        { t: T.tear_b1_t - ripPre - wOut, x: 485, face: 1 },
        { t: T.tear_b1_t - ripPre, x: 910, face: 1 },
      ],
      // Stage 2 (B1 Rainy Diner + Pivot): walk eagerly along wet sidewalk to diner window -> neon CLOSED -> slump & shuffle slowly -> freeze -> march right!
      2: [
        { t: b1Enter, x: 115, face: 1 },
        { t: T.b1_closed_t - 0.15, x: 520, face: 1 },
        { t: T.b1_closed_t + 0.7, x: 485, face: 1 },
        { t: T.b1_reveal_t + 0.4, x: 365, face: 1 },
        { t: T.pivot_start + 0.3, x: 385, face: 1 },
        { t: T.tear_b2_t - ripPre - wOut, x: 505, face: 1 },
        { t: T.tear_b2_t - ripPre, x: 910, face: 1 },
      ],
      // Stage 3 (B2 Night Market): stroll excitedly admiring lanterns -> pizza slams -> quick eager step right up to counter -> bounce -> dash right!
      3: [
        { t: b2Enter, x: 115, face: 1 },
        { t: T.b2_pizza_t - 0.2, x: 365, face: 1 },
        { t: T.b2_pizza_t + 0.65, x: 435, face: 1 },
        { t: T.b2_lunge_t + 0.5, x: 465, face: 1 },
        { t: T.b2_reveal_t + 0.4, x: 395, face: 1 },
        { t: T.tear_c1_t - ripPre - wOut, x: 460, face: 1 },
        { t: T.tear_c1_t - ripPre, x: 910, face: 1 },
      ],
      // Stage 4 (C1 Royal Banquet): march into banquet hall -> rock & lean eagerly waving giant fork/knife at horse -> exit right!
      4: [
        { t: c1Enter, x: 115, face: 1 },
        { t: c1Enter + 1.4, x: 310, face: 1 },
        { t: T.c1_horse_t, x: 345, face: 1 },
        { t: T.c1_reveal_t, x: 315, face: 1 },
        { t: T.tear_irl_t - ripPre - wOut, x: 365, face: 1 },
        { t: T.tear_irl_t - ripPre, x: 910, face: 1 },
      ],
      // Stage 5 (IRL Café): stroll up to café table -> stomp aggressively forward during hangry burst -> joyful relieved step back under golden halo!
      5: [
        { t: irlEnter, x: 115, face: 1 },
        { t: irlEnter + 1.5, x: 325, face: 1 },
        { t: T.irl_reveal_t - 0.15, x: 330, face: 1 },
        { t: T.irl_reveal_t + 0.45, x: 385, face: 1 },
        { t: snackT + 0.45, x: 375, face: 1 },
        { t: snackT + 1.15, x: 335, face: 1 },
        { t: T.total_s + 1, x: 345, face: 1 },
      ],
    };
  }, []);

  const bestieTrack = useMemo<Keyframe[]>(() => {
    const irlEnter = T.tear_irl_t + 0.19;
    const snackT = T.irl_reveal_t + 1.75;
    return [
      { t: irlEnter, x: 910, face: -1 },
      { t: irlEnter + 1.45, x: 755, face: -1 },
      { t: T.irl_reveal_t - 0.05, x: 755, face: -1 },
      { t: T.irl_reveal_t + 0.35, x: 830, face: -1 },
      { t: snackT - 0.1, x: 825, face: -1 },
      { t: snackT + 0.65, x: 745, face: -1 },
      { t: T.total_s + 1, x: 750, face: -1 },
    ];
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const tears: Array<{ from: StageId; to: StageId; tCenter: number; seed: number }> = [
      { from: 0, to: 1, tCenter: T.tear_a2_t, seed: 11 },
      { from: 1, to: 2, tCenter: T.tear_b1_t, seed: 23 },
      { from: 2, to: 3, tCenter: T.tear_b2_t, seed: 37 },
      { from: 3, to: 4, tCenter: T.tear_c1_t, seed: 53 },
      { from: 4, to: 5, tCenter: T.tear_irl_t, seed: 71 },
    ];

    const ripPre = 0.12;
    const ripPost = 0.34;
    const walkOutDur = 0.95;
    const walkInDur = 1.1;

    let stageId: StageId = 0;
    let tearTransition: { from: StageId; to: StageId; progress: number; seed: number } | null = null;
    let exitWalkP = 0;
    let enterWalkP = 1;

    for (const tr of tears) {
      if (t >= tr.tCenter + ripPost) {
        stageId = tr.to;
      }
      if (t >= tr.tCenter - ripPre && t <= tr.tCenter + ripPost) {
        const progress = clamp01((t - (tr.tCenter - ripPre)) / (ripPre + ripPost));
        tearTransition = { from: tr.from, to: tr.to, progress, seed: tr.seed };
        stageId = tr.from;
      }
    }

    const nextTear = tears.find((tr) => tr.from === stageId);
    if (!tearTransition && nextTear) {
      const walkStart = nextTear.tCenter - ripPre - walkOutDur;
      if (t >= walkStart) {
        exitWalkP = smoothstep((t - walkStart) / walkOutDur);
      }
    }
    const prevTear = tears.find((tr) => tr.to === stageId);
    if (!tearTransition && prevTear) {
      const enterStart = prevTear.tCenter + ripPost - 0.15;
      enterWalkP = smoothstep((t - enterStart) / walkInDur);
    }

    // Mid-Pivot rain freeze
    const pivFreeze = T.pivot_freeze_t ?? T.pivot_start + 0.1;
    const { rainTime, inHitStop } = evalRainTime(t, pivFreeze);
    const pivotFreezeFlash =
      t >= pivFreeze && t <= pivFreeze + 0.38
        ? Math.sin(clamp01((t - pivFreeze) / 0.38) * Math.PI)
        : 0;

    // Evaluate distance-locked realistic 4-phase walk for Alex & Bestie! (266px = exact 2-step cycle at strideAmp=94!)
    const alexMove = evalDistanceLockedWalk(
      stageTracks[stageId],
      t,
      266,
      stageId === 2 ? pivFreeze : undefined
    );
    const bestieMove =
      stageId === 5
        ? evalDistanceLockedWalk(bestieTrack, t, 260)
        : { x: 760, vx: 0, face: -1 as const, walkPhase: 0, walkBlend: 0 };

    // Stage-specific animated cues
    const a1SkipP = rangeP(t, T.a1_skip_t ?? 2.8, (T.a1_skip_t ?? 2.8) + 0.45);
    const a2FridgeP = rangeP(t, T.a2_fridge_t ?? T.a2_start + 1.8, (T.a2_fridge_t ?? T.a2_start + 1.8) + 0.5);
    const a2MustardP = rangeP(t, T.a2_mustard_t ?? T.a2_start + 4.4, (T.a2_mustard_t ?? T.a2_start + 4.4) + 0.45);
    const a2GrowlP = rangeP(t, T.a2_growl_t ?? T.a2_start + 6.0, (T.a2_growl_t ?? T.a2_start + 6.0) + 0.5);

    const b1ClosedP = rangeP(t, T.b1_closed_t ?? T.b1_start + 5.2, (T.b1_closed_t ?? T.b1_start + 5.2) + 1.1);
    const b1LightsOff = t >= (T.b1_closed_t ?? T.b1_start + 5.2);

    const b2PizzaP = rangeP(t, T.b2_pizza_t ?? T.b2_start + 3.2, (T.b2_pizza_t ?? T.b2_start + 3.2) + 0.7);
    const b2LungeP = rangeP(t, T.b2_lunge_t ?? T.b2_start + 6.2, (T.b2_lunge_t ?? T.b2_start + 6.2) + 0.5);

    const c1CarrotP = rangeP(t, T.c1_carrot_t ?? T.c1_start + 2.8, (T.c1_carrot_t ?? T.c1_start + 2.8) + 0.5);

    const irlQuestionP = rangeP(t, T.tease_bestie_t ?? T.tease_start + 1.8, (T.tease_bestie_t ?? T.tease_start + 1.8) + 0.45);
    const irlHangryP = rangeP(t, T.irl_reveal_t, T.irl_reveal_t + 0.28);
    const snackT = T.irl_reveal_t + 1.75;
    const irlBurgerSlideP = rangeP(t, snackT, snackT + 0.65);
    const irlReliefP = rangeP(t, snackT + 0.45, snackT + 0.85);

    // Expressive reactive mini-hops!
    const alexHopY =
      miniHop(t, T.a1_skip_t ?? 2.8, 0.34, 24) +
      miniHop(t, T.a2_mustard_t ?? T.a2_start + 4.4, 0.32, 22) +
      miniHop(t, T.b2_pizza_t ?? T.b2_start + 3.2, 0.36, 32) +
      miniHop(t, T.irl_reveal_t, 0.32, 28) +
      miniHop(t, snackT + 0.52, 0.42, 34);

    // Live 2D virtual camera
    const revealEvents = [
      T.a2_reveal_t,
      T.b1_reveal_t,
      T.b2_reveal_t,
      T.c1_reveal_t,
      T.irl_reveal_t,
    ];
    let camPunch = 0;
    let camShake = 0;
    for (const rt of revealEvents) {
      if (t >= rt - 0.22 && t <= rt + 2.1) {
        const up = smoothstep((t - (rt - 0.22)) / 0.42);
        const dn = 1 - smoothstep((t - (rt + 1.35)) / 0.75);
        camPunch = Math.max(camPunch, up * dn);
      }
      if (t >= rt && t <= rt + 0.4) {
        camShake = Math.max(camShake, Math.pow(1 - (t - rt) / 0.4, 2));
      }
    }
    if (b2PizzaP > 0.05 && b2PizzaP < 0.45) {
      camShake = Math.max(camShake, (1 - b2PizzaP / 0.45) * 0.85);
    }
    if (irlHangryP > 0.2 && irlReliefP < 0.5) {
      camShake = Math.max(camShake, 0.55);
    }
    if (tearTransition) {
      camShake = Math.max(camShake, Math.sin(tearTransition.progress * Math.PI) * 0.75);
    }

    const cam: Cam2DState = {
      zoom: 1.0 + camPunch * 0.11 + (irlHangryP > 0.2 && irlReliefP < 0.5 ? 0.05 : 0),
      panX: -camPunch * 14,
      panY: -camPunch * 8,
      shakeX: inHitStop ? 0 : Math.sin(t * 62) * 8 * camShake,
      shakeY: inHitStop ? 0 : Math.cos(t * 54) * 5 * camShake,
      rollDeg: Math.sin(t * 1.4) * 0.28 - camPunch * 0.5,
    };

    const rawOpen = MOUTH.open[Math.min(MOUTH.open.length - 1, frame)] ?? 0;
    const isSpeaking =
      (MOUTH.speaking[Math.min(MOUTH.speaking.length - 1, frame)] ?? 0) > 0;

    let moodVal = 0.1;
    let baseExpr: ModernExpr = "warm_smirk";
    let armPose: DrawCharOpts["armPose"] = "idle";
    let sweat = false;
    let tremble = 0;
    let bodyLean = 0.02;
    let headTilt = Math.sin(t * 2.2) * 0.04;
    let squash = 0;

    if (stageId === 0) {
      baseExpr = t >= T.hook_lock ? "eager_grin" : "warm_smirk";
      armPose = t >= T.a1_skip_t ? "point" : t >= 2.8 ? "reach_down" : "wave";
      bodyLean = t >= 2.8 && t < 5.0 ? 0.12 : 0.03;
      moodVal = 0.45;
    } else if (stageId === 1) {
      if (t >= T.a2_growl_t) {
        baseExpr = "sad_plead";
        armPose = "plead";
        bodyLean = 0.11 + Math.sin(t * 6) * 0.04;
        tremble = 0.22;
        moodVal = -0.35;
      } else if (t >= T.a2_mustard_t) {
        baseExpr = "shock";
        armPose = "raise_right";
        sweat = true;
        bodyLean = -0.05;
        moodVal = -0.25;
      } else if (t >= T.a2_fridge_t - 0.2) {
        baseExpr = "eager_grin";
        armPose = "reach_button";
        bodyLean = 0.12;
        moodVal = 0.35;
      } else {
        baseExpr = "warm_smirk";
        armPose = "idle";
        moodVal = 0.2;
      }
    } else if (stageId === 2) {
      if (t >= T.pivot_start) {
        baseExpr = "warm_smirk";
        armPose = "point";
        bodyLean = 0.05;
        moodVal = 0.35;
      } else if (b1LightsOff) {
        baseExpr = "deadpan";
        armPose = "idle";
        sweat = true;
        bodyLean = 0.15;
        headTilt = -0.12;
        squash = -0.08;
        moodVal = -0.65;
      } else {
        baseExpr = "eager_grin";
        armPose = "idle";
        bodyLean = 0.06;
        moodVal = 0.25;
      }
    } else if (stageId === 3) {
      if (b2LungeP > 0.1) {
        baseExpr = "awe_gasp";
        armPose = "plead";
        bodyLean = 0.2 + Math.sin(t * 9) * 0.04;
        tremble = 0.35;
        moodVal = 0.5;
      } else if (b2PizzaP > 0.1) {
        baseExpr = "eager_grin";
        armPose = "reach_button";
        bodyLean = 0.13;
        moodVal = 0.45;
      } else {
        baseExpr = "eager_grin";
        armPose = "idle";
        moodVal = 0.4;
      }
    } else if (stageId === 4) {
      baseExpr = "angry_panic";
      armPose = "hold_both";
      tremble = t >= T.c1_reveal_t ? 0.35 : 0.16;
      bodyLean = 0.1 + Math.sin(t * 5.5) * 0.05;
      moodVal = -0.3;
    } else {
      if (irlReliefP >= 0.45) {
        baseExpr = "happy_relief";
        armPose = "hold_both";
        bodyLean = Math.sin(t * 4) * 0.03;
        squash = Math.sin(t * 8) * 0.04;
        moodVal = 0.9;
      } else if (irlHangryP >= 0.15) {
        baseExpr = "angry_scowl";
        armPose = "hips";
        tremble = 0.55;
        bodyLean = 0.14;
        moodVal = -0.8;
      } else {
        baseExpr = "suspicious";
        armPose = "hips";
        bodyLean = 0.03;
        moodVal = -0.3;
      }
    }

    const lip = sampleLipSync(WORDS, t, moodVal);

    // When Alex is walking briskly (>65% walkBlend), let his arms swing naturally in idle walk gait!
    const useWalkingArms = alexMove.walkBlend > 0.65 || exitWalkP > 0.05;

    const alexOpts: DrawCharOpts = {
      view: "three_quarter",
      facing: alexMove.face,
      expr: lip.speaking || isSpeaking ? "talking" : baseExpr,
      armPose: useWalkingArms ? "idle" : armPose,
      walkPhase: alexMove.walkPhase,
      walkBlend: alexMove.walkBlend,
      mouthOpen: Math.max(lip.mouthOpen, rawOpen * 0.45),
      mouthShape: lip.mouthShape,
      lookX: 0.35,
      lookY: stageId === 2 && b1LightsOff && t < T.pivot_start ? 0.12 : 0,
      headTilt,
      bodyLean: useWalkingArms ? 0.08 * alexMove.walkBlend : bodyLean,
      squash: alexHopY > 5 ? 0.08 : squash,
      sweat,
      tremble: inHitStop ? 0 : tremble,
      liveTime: rainTime,
      liveSeed: 5,
    };

    const bestieOpts: DrawCharOpts = {
      view: "three_quarter",
      facing: -1,
      expr:
        irlReliefP > 0.2
          ? "happy_relief"
          : irlHangryP > 0.2
            ? "shock"
            : "warm_smirk",
      armPose:
        bestieMove.walkBlend > 0.65
          ? "idle"
          : irlBurgerSlideP > 0.05
            ? "hold_both"
            : irlHangryP > 0.2
              ? "tumble_back"
              : "wave",
      walkPhase: bestieMove.walkPhase,
      walkBlend: bestieMove.walkBlend,
      sweat: irlHangryP > 0.2 && irlReliefP < 0.4,
      lookX: -0.38,
      liveTime: rainTime,
      liveSeed: 9,
    };

    renderEp05GameStagesFrame(ctx, {
      t,
      rainTime,
      stageId,
      tearTransition,
      exitWalkP,
      enterWalkP,
      alexX: alexMove.x,
      bestieX: bestieMove.x,
      alexHopY,
      a1SkipP,
      a2FridgeP,
      a2MustardP,
      a2GrowlP,
      b1ClosedP,
      b1LightsOff,
      pivotFreezeFlash,
      b2PizzaP,
      b2LungeP,
      c1CarrotP,
      irlQuestionP,
      irlHangryP,
      irlBurgerSlideP,
      irlReliefP,
      alexCfg: ALEX_CFG,
      alexOpts,
      bestieCfg: BESTIE_CFG,
      bestieOpts,
      cam,
    });
  }, [frame, t, stageTracks, bestieTrack]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#241926" }}>
      <canvas
        ref={canvasRef}
        width={1080}
        height={1920}
        style={{ width: 1080, height: 1920, display: "block" }}
      />

      {/* 0 - 2.65s Vertical Word Picker Hook */}
      <TopicSlotHook
        targetId="hungry"
        leadInText="STOP SAYING..."
        wordPrefix="I'M "
        lockedSuffix="!"
        exitStart={2.45}
        exitDur={0.25}
      />

      {/* Full Hilda-Styled Retention v3 HUD + Paper Subtitles */}
      <HildaVocabHud
        beats={beats}
        words={WORDS}
        a1SkipSec={T.a1_skip_t ?? 2.8}
        ladderSweepSec={T.ladder_sweep_t ?? 7.2}
        pivotTeaseStart={T.pivot_irl_tease_t ?? T.pivot_start + 1.8}
        pivotTeaseEnd={T.b2_start - 0.15}
        teaseStartSec={T.tease_start}
        teaseTemplate="Sorry, {word}!"
        irlRevealSec={T.irl_reveal_t}
        irlPhrase="I'm hangry"
        irlIpa="/aɪm ˈhæŋ.ɡri/"
        irlGloss="angry because you need food"
        irlTemplate="Sorry, {word}!"
        subtitlesStartAfterSec={2.65}
        endPromptText="Which level is you? 👇"
        endPromptStartSec={T.total_s - 3.2}
        showSubtitles={subtitles}
      />

      {safeZone !== "off" && <SafeZones mode={safeZone} />}
    </AbsoluteFill>
  );
};
