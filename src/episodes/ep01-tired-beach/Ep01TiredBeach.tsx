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
import { autoViewFromCamera, createLiveCharCard } from "../../engine/liveChar";
import type { ArmPose, DrawCharOpts, ModernExpr } from "../../engine/modernChar";
import { sampleLipSync } from "../../engine/lipSync";
import { setKlausMood, type KlausMood } from "../../engine/klausShade";
import { applyCamPose, type CamPose } from "../../engine/camCraft";
import {
  beatDoubleBlink,
  beatHeadShake,
  beatLeanIn,
  beatNod,
  beatSigh,
  beatStartle,
  composeCharMotion,
  idlePersonality,
} from "../../engine/charMotion";
import type { EpisodeRenderProps, WordTiming } from "../../engine/types";
import wordsData from "../../../episodes/ep01-tired-beach/voice/words.json";
import timelineData from "../../../episodes/ep01-tired-beach/voice/timeline.json";
import {
  ALEX_BEACH_CFG,
  ALEX_BEACH_SHADES_CFG,
  ALEX_BEACH_TIRED_CFG,
} from "./cast";
import { BeachWorld, type BeachPhase } from "./BeachWorld";

export const EP01_TIRED_BEACH_FRAMES = timelineData.total_frames;
const WORDS = wordsData as WordTiming[];
const T = timelineData;
// Opening front-camera selfie close-up holds for 1.90s ("Stop saying, 'I'm tired.'"),
// then smoothly zooms/pulls back (1.90s..2.95s) into the wide tropical beach reveal!
const HOOK_ZOOM_START = 1.90;
const HOOK_ZOOM_END = 2.95;

const lerp = (a: number, b: number, p: number) =>
  a + (b - a) * Math.max(0, Math.min(1, p));
const smoothstep = (p: number) => {
  const c = Math.max(0, Math.min(1, p));
  return c * c * (3 - 2 * c);
};
const rangeP = (t: number, a: number, b: number) =>
  Math.max(0, Math.min(1, (t - a) / Math.max(0.001, b - a)));

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
  g.addColorStop(0, "rgba(42, 26, 18, 0.72)");
  g.addColorStop(0.55, "rgba(42, 26, 18, 0.34)");
  g.addColorStop(1, "rgba(42, 26, 18, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getPhase(t: number): BeachPhase {
  if (t < T.a1_start) return "hook";
  if (t < T.a2_start) return "a1";
  if (t < T.b1_start) return "a2";
  if (t < T.b2_start) return "b1";
  if (t < T.c1_start) return "b2";
  if (t < T.quiz_q_start) return "c1";
  return "outro";
}

function getCamPose(t: number, phase: BeachPhase): CamPose {
  // HOOK (0..8.21s):
  //  - 0.00..1.70s: Tight front-cam selfie close-up ("Stop saying, 'I'm tired.'")
  //  - 1.70..2.75s: Smooth cinematic zoom-out / pull-back revealing the full tropical beach!
  //  - 2.75..8.21s: Gentle establishing push-in across the beach into A1.
  if (phase === "hook") {
    const rawZ = rangeP(t, HOOK_ZOOM_START, HOOK_ZOOM_END);
    // Smooth ease-in-out cubic for a buttery cinematic pull-back
    const zoomP =
      rawZ < 0.5 ? 4 * rawZ * rawZ * rawZ : 1 - Math.pow(-2 * rawZ + 2, 3) / 2;
    const swayFade = 1 - zoomP;
    const swayX = Math.sin(t * 2.4) * 0.03 * swayFade;
    const swayY = Math.cos(t * 1.9) * 0.015 * swayFade;

    const driftP = smoothstep(rangeP(t, HOOK_ZOOM_END, T.a1_start));
    const widePos: [number, number, number] = [
      lerp(-0.84, -0.50, driftP),
      lerp(1.58, 1.50, driftP),
      lerp(2.96, 2.48, driftP),
    ];
    const wideLook: [number, number, number] = [lerp(0.05, 0.02, driftP), 1.48, -0.28];

    return {
      pos: [
        lerp(0.06 + swayX, widePos[0], zoomP),
        lerp(1.54 + swayY, widePos[1], zoomP),
        lerp(0.88, widePos[2], zoomP),
      ],
      look: [
        lerp(0.0, wideLook[0], zoomP),
        lerp(1.46, wideLook[1], zoomP),
        lerp(-0.38, wideLook[2], zoomP),
      ],
      fov: lerp(52, 46, zoomP),
    };
  }
  if (phase === "a1") {
    const sp = smoothstep(rangeP(t, T.a1_start, T.a2_start));
    // Oblique right-3/4 showcasing the left tropical palm tree & foreground cocktail glass!
    return {
      pos: [lerp(0.76, 0.48, sp), lerp(1.52, 1.46, sp), lerp(2.58, 2.34, sp)],
      look: [-0.08, 1.46, -0.28],
      fov: 45,
    };
  }
  if (phase === "a2") {
    const sp = smoothstep(rangeP(t, T.a2_start, T.b1_start));
    // Oblique left-3/4 showcasing the red striped beach umbrella & ocean waves!
    return {
      pos: [lerp(-0.74, -0.44, sp), lerp(1.54, 1.48, sp), lerp(2.54, 2.28, sp)],
      look: [0.06, 1.48, -0.28],
      fov: 45,
    };
  }
  if (phase === "b1") {
    const sp = smoothstep(rangeP(t, T.b1_start, T.b2_start));
    // Golden hour oblique right-3/4 framing the draining cocktail glass + scuttling beach crab!
    return {
      pos: [lerp(0.82, 0.50, sp), lerp(1.58, 1.46, sp), lerp(2.68, 2.36, sp)],
      look: [lerp(-0.14, -0.08, sp), 1.42, -0.24],
      fov: 46,
    };
  }
  if (phase === "b2") {
    const sp = smoothstep(rangeP(t, T.b2_start, T.c1_start));
    // Twilight slightly wider oblique shot framing Alex + 7 mugs + EMPTY Fuel Gauge + glowing Tiki Torch!
    return {
      pos: [lerp(-0.56, -0.34, sp), lerp(1.52, 1.46, sp), lerp(2.74, 2.48, sp)],
      look: [lerp(-0.04, -0.02, sp), 1.44, -0.26],
      fov: 46,
    };
  }
  if (phase === "c1") {
    const bossPingT = T.c1_ping_t;
    const bossCutEnd = Math.min(T.quiz_q_start - 0.15, T.c1_ping_t + 3.6);
    if (t >= bossPingT && t < bossCutEnd) {
      // Dramatic oblique left punch-in framing BOTH the full glowing RED beach phone AND shocked Alex!
      const sp = smoothstep(rangeP(t, bossPingT, bossCutEnd));
      return {
        pos: [lerp(-0.62, -0.44, sp), lerp(1.44, 1.38, sp), lerp(2.56, 2.34, sp)],
        look: [lerp(0.16, 0.18, sp), lerp(1.36, 1.34, sp), -0.18],
        fov: 45,
      };
    }
    const sp = smoothstep(rangeP(t, T.c1_start, T.quiz_q_start));
    return {
      pos: [lerp(0.56, 0.34, sp), lerp(1.50, 1.46, sp), lerp(2.72, 2.46, sp)],
      look: [-0.04, 1.46, -0.26],
      fov: 46,
    };
  }
  // Outro:
  // 1) Recall Quiz (quiz_q_start..cta_start): sunny golden sunrise hero shot.
  // 2) Follow & Like CTA (cta_start..end): smoothly glides to left-framed 3/4 so Alex turns right
  //    and points straight toward the TikTok/Shorts Follow & Like rail on the right edge!
  const ctaBlend = smoothstep(rangeP(t, T.cta_start - 0.34, T.cta_start + 0.16));
  const quizSp = smoothstep(rangeP(t, T.quiz_q_start, T.cta_start));
  const ctaSp = smoothstep(rangeP(t, T.cta_start, T.total_dur));
  const quizPos: [number, number, number] = [
    lerp(0.62, 0.42, quizSp),
    lerp(1.56, 1.50, quizSp),
    lerp(2.68, 2.48, quizSp),
  ];
  const ctaPos: [number, number, number] = [
    lerp(-0.66, -0.58, ctaSp),
    lerp(1.48, 1.46, ctaSp),
    lerp(2.68, 2.54, ctaSp),
  ];
  return {
    pos: [
      lerp(quizPos[0], ctaPos[0], ctaBlend),
      lerp(quizPos[1], ctaPos[1], ctaBlend),
      lerp(quizPos[2], ctaPos[2], ctaBlend),
    ],
    look: [
      lerp(0.0, lerp(0.42, 0.38, ctaSp), ctaBlend),
      lerp(1.52, 1.44, ctaBlend),
      lerp(-0.28, -0.32, ctaBlend),
    ],
    fov: 45,
  };
}

const SceneContent: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const t = frame / fps;
  const { camera, scene } = useThree();

  const phase = getPhase(t);

  // Three crisp 2D Bézier character cards: Sunglasses Vacation Alex -> Open-Eye Beach Alex -> Late-Night Tired Alex
  const shadesCard = useMemo(() => createLiveCharCard(ALEX_BEACH_SHADES_CFG, 0.10, false), []);
  const beachCard = useMemo(() => createLiveCharCard(ALEX_BEACH_CFG, 0.10, false), []);
  const tiredCard = useMemo(() => createLiveCharCard(ALEX_BEACH_TIRED_CFG, 0.10, false), []);
  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      shadesCard.dispose();
      beachCard.dispose();
      tiredCard.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
    };
  }, [shadesCard, beachCard, tiredCard, shadowMat]);

  const moodMap: Record<BeachPhase, KlausMood> = {
    hook: "day_yard",
    a1: "day_yard",
    a2: "golden_street",
    b1: "cozy_cafe",
    b2: "snow_dusk",
    c1: "pipe_dark",
    outro: "golden_miracle",
  };
  setKlausMood(moodMap[phase]);

  const fogHexMap: Record<BeachPhase, string> = {
    hook: "#6ac8f2",
    a1: "#6ac8f2",
    a2: "#7ed4f5",
    b1: "#d67a63",
    b2: "#2c2557",
    c1: "#0c1430",
    outro: "#86c8eb",
  };
  const fogHex = fogHexMap[phase];
  scene.background = new THREE.Color(fogHex);
  scene.fog = new THREE.FogExp2(fogHex, phase === "c1" || phase === "b2" ? 0.018 : 0.008);

  const camPose = getCamPose(t, phase);
  applyCamPose(camera as THREE.PerspectiveCamera, camPose);
  const camPos: [number, number, number] = camPose.pos;

  // Hero standing casually in front of the beach lounge chair (chair at z = -0.82 -> 0.44m clean clearance!)
  const heroPos: [number, number, number] = [0.0, 0.0, -0.38];
  // During the Follow & Like CTA, Alex turns slightly right (+0.32 rad) so autoViewFromCamera locks
  // facing = +1 (rightward) and his pointing arm aims directly at the TikTok/Shorts Follow & Like rail!
  const ctaTurnP =
    phase === "outro" ? smoothstep(rangeP(t, T.cta_start - 0.16, T.cta_start + 0.12)) : 0;
  const heroFacingYaw = lerp(0, 0.34, ctaTurnP);
  const heroView = autoViewFromCamera(heroPos, heroFacingYaw, camPos);
  const cardYawY = Math.atan2(camPos[0] - heroPos[0], camPos[2] - heroPos[2]);

  // Exact live camera-to-hero focus distance along view axis -> 100% razor-sharp character on EVERY frame!
  const ldx = camPose.look[0] - camPos[0];
  const ldy = camPose.look[1] - camPos[1];
  const ldz = camPose.look[2] - camPos[2];
  const lLen = Math.max(1e-4, Math.hypot(ldx, ldy, ldz));
  const heroFocusDist = Math.max(
    0.4,
    ((heroPos[0] - camPos[0]) * ldx +
      (1.56 - camPos[1]) * ldy +
      (heroPos[2] - camPos[2]) * ldz) /
      lLen
  );

  // Playful ironic mood curve: calm chill vacation host -> wry amusement -> brief shock at 3 AM boss call -> chill sunrise outro!
  const speechMood =
    phase === "hook"
      ? 0.45
      : phase === "a1"
      ? 0.35
      : phase === "a2"
      ? 0.05
      : phase === "b1"
      ? -0.35
      : phase === "b2"
      ? -0.45
      : phase === "c1"
      ? -0.70
      : 0.65;
  const lip = sampleLipSync(WORDS, t, speechMood);

  let expr: ModernExpr = "warm_smirk";
  let armPose: ArmPose = "hips";
  let actionPhase = 0.5;
  let sweat = false;
  let tremble = 0;
  let allowLipSync = true;

  if (phase === "hook") {
    // 0..1.70s: tight selfie close-up; 1.70..8.21s: zooms out to wide beach reveal!
    expr = t >= HOOK_ZOOM_START + 0.35 && t < 5.2 ? "eager_grin" : "warm_smirk";
    armPose = t >= HOOK_ZOOM_START + 0.55 && t < 6.0 ? "point" : "hips";
  } else if (phase === "a1") {
    expr = "warm_smirk";
    armPose = t > T.a1_start + 3.0 ? "point" : "hips";
  } else if (phase === "a2") {
    expr = "deadpan";
    armPose = "idle";
  } else if (phase === "b1") {
    const emptyHit = T.b1_drop_t;
    if (t >= emptyHit && t < emptyHit + 0.85) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      allowLipSync = false;
    } else if (t >= emptyHit + 0.85 && t < emptyHit + 3.4) {
      expr = "sad_plead";
      armPose = "plead";
    } else {
      expr = "deadpan";
      armPose = "hips";
    }
  } else if (phase === "b2") {
    sweat = true;
    tremble = 0.24;
    expr = "nervous";
    armPose = t > T.b2_start + 3.5 ? "plead" : "idle";
  } else if (phase === "c1") {
    const bossPingT = T.c1_ping_t;
    sweat = true;
    tremble = 0.38;
    if (t < bossPingT) {
      expr = "sad_plead";
      armPose = "idle";
    } else if (t < bossPingT + 1.4) {
      expr = "shock";
      armPose = "plead";
      allowLipSync = false;
    } else {
      expr = "angry_panic";
      armPose = "shove_both";
    }
  } else {
    const revealed = t >= T.quiz_a_start;
    const isCta = t >= T.cta_start - 0.05;
    expr = revealed ? "eager_grin" : "warm_smirk";
    if (isCta) {
      armPose = "point_like";
      // Rhythmic energetic pointing pulse synced to "Follow and hit like right here..."
      actionPhase = ((Math.max(0, t - T.cta_start) * 1.55) % 1 + 1) % 1;
    } else {
      armPose = revealed ? "point" : "hips";
    }
  }

  const activeMouthShape = allowLipSync && lip.speaking ? lip.mouthShape : undefined;
  const mouthOpen = allowLipSync && lip.speaking ? lip.mouthOpen : 0;

  const idlePreset =
    phase === "b2" || phase === "c1"
      ? "nervous"
      : phase === "hook" || phase === "a1" || phase === "outro"
      ? "confident"
      : "calm";

  const motion = composeCharMotion(
    idlePersonality(t, idlePreset, 31),
    beatNod(t - 1.5, 1, 0.8, 0.6),
    beatSigh(t - (T.a2_start + 4.55), 1.2, 0.75),
    beatStartle(t - T.b1_drop_t, 0.8, 0.82),
    beatHeadShake(t - (T.b1_drop_t + 1.6), 1.2, 0.6),
    beatDoubleBlink(t - (T.b2_start + 2.4)),
    beatStartle(t - (T.c1_ping_t + 0.03), 0.85, 0.92),
    beatLeanIn(t - (T.c1_ping_t + 1.6), 1.4, 1, 0.68),
    beatNod(t - (T.quiz_a_start + 0.1), 1, 0.8, 0.75),
    beatNod(t - (T.cta_start + 0.15), 2, 1.35, 0.62)
  );

  // Sunglasses on during chill Hook, A1 & Outro; open eyes during A2/B1; tired under-eyes at B2/C1!
  const activeCard =
    phase === "hook" || phase === "a1" || phase === "outro"
      ? shadesCard
      : phase === "b2" || phase === "c1"
      ? tiredCard
      : beachCard;

  // Extra wobbling/wilting knee-bend & body-sway in C1 pre-ping ("barely sit upright / dead on my feet"!)
  const isWiltingC1 = phase === "c1" && t < T.c1_ping_t;
  const wiltLean = isWiltingC1 ? Math.sin(t * 2.5) * 0.13 : 0;
  const wiltKnee = isWiltingC1 ? 0.14 + 0.05 * Math.sin(t * 2.5) : 0;

  activeCard.update({
    expr,
    armPose,
    actionPhase,
    posture: "standing",
    view: heroView.view,
    facing: heroView.facing,
    walkPhase: 0,
    sweat,
    tremble,
    mouthOpen,
    mouthShape: activeMouthShape,
    cameraYaw: heroView.cameraYaw,
    cameraPitch: heroView.cameraPitch,
    ...motion,
    bodyLean: (motion.bodyLean ?? 0) + wiltLean,
    kneeBend: (motion.kneeBend ?? 0) + wiltKnee,
  } satisfies DrawCharOpts);

  // Word-connected mnemonic props: ONLY shown in sections where those items are spoken!
  // A1 ("first coffee") = 1 mug, A2 ("three coffees") = 3 mugs, B2 ("seven empty mugs") = 7 mugs; all others = 0 mugs!
  const mugCount =
    phase === "a1" ? 1 : phase === "a2" ? 3 : phase === "b2" ? 7 : 0;

  // B1 ONLY ("manager drops another stack of files") -> clean table in all other phases!
  const folderDropP =
    phase === "b1"
      ? rangeP(t, T.b1_drop_t - 0.39, T.b1_drop_t + 0.07)
      : 0;

  const fuelGaugeP =
    phase === "b2"
      ? smoothstep(rangeP(t, T.b2_start + 0.20, T.b2_start + 0.65))
      : 0;

  const deadBatteryP =
    phase === "c1" && t < T.c1_ping_t - 0.05
      ? smoothstep(rangeP(t, T.c1_start + 0.20, T.c1_start + 0.65))
      : 0;

  const showZzz = phase === "c1" && t < T.c1_ping_t - 0.05;
  // Keep the beach phone on the cooler stand throughout so it glides naturally into frame during the zoom-out (zero pop-in!)
  const showTablePhone = true;

  // Diegetic beach prop evolutions synced with audio
  const cocktailLevel =
    phase === "hook" || phase === "a1"
      ? 0.92
      : phase === "a2"
      ? 0.48
      : phase === "b1"
      ? lerp(0.45, 0.0, smoothstep(rangeP(t, T.b1_drop_t - 1.30, T.b1_drop_t + 0.04)))
      : phase === "b2" || phase === "c1"
      ? 0.0
      : 0.95; // Fresh celebratory sunrise cocktail in Outro!

  const slurpShake =
    phase === "b1" && t >= T.b1_drop_t && t < T.b1_drop_t + 0.70
      ? 1.0 - rangeP(t, T.b1_drop_t, T.b1_drop_t + 0.70)
      : 0;

  const bossPingP =
    phase === "c1" ? rangeP(t, T.c1_ping_t, T.c1_ping_t + 0.35) : 0;
  const torchLit = phase === "b2" || phase === "c1";
  const showCoconut = phase === "b2" || phase === "c1" || phase === "outro";
  const crabP =
    phase === "b1"
      ? rangeP(t, T.b1_start + 1.8, T.b1_start + 9.2)
      : phase === "b2"
      ? 1 - rangeP(t, T.b2_start + 2.5, T.b2_start + 10.0)
      : 0;

  // Tropical sun-to-sunset-to-starlight-to-sunrise lighting!
  const keyColor =
    phase === "hook" || phase === "a1"
      ? "#fff7de"
      : phase === "a2"
      ? "#fff0cc"
      : phase === "b1"
      ? "#ff9854"
      : phase === "b2"
      ? "#8072d9"
      : phase === "c1"
      ? "#3d5ec2"
      : "#ffe4a8";
  const keyInt =
    phase === "hook" || phase === "a1"
      ? 2.75
      : phase === "a2"
      ? 2.55
      : phase === "b1"
      ? 2.05
      : phase === "b2"
      ? 0.85
      : phase === "c1"
      ? 0.56
      : 2.45;

  const torchFlicker = torchLit ? 3.8 + Math.sin(t * 16) * 0.45 : 0;

  return (
    <>
      {/* Single 2048x2048 shadow-casting directional sun/moon key light (GPU-SAFE!) */}
      <directionalLight
        position={[-4.2, 6.8, 4.5]}
        intensity={keyInt}
        color={keyColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-5.5}
        shadow-camera-right={5.5}
        shadow-camera-top={5.5}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={20}
      />

      {/* Tropical sky & warm sand hemisphere fill */}
      <hemisphereLight
        args={[
          phase === "c1" ? "#2d4c9e" : phase === "b2" ? "#5b4e9c" : "#9ce2ff",
          phase === "c1" ? "#1e1a2e" : "#d9a96c",
          phase === "c1" ? 0.36 : phase === "b2" ? 0.55 : 1.02,
        ]}
      />

      {/* Non-shadow warm flickering Bamboo Tiki Torch light (B2 twilight & C1 3 AM night) */}
      <pointLight
        position={[0.74, 1.70, -0.72]}
        color="#ff9b3d"
        intensity={torchFlicker}
        distance={5.2}
        decay={2}
      />

      {/* Non-shadow vivid RED 3 AM Boss Ping light from beach cooler phone (calibrated for crisp character!) */}
      <pointLight
        position={[0.38, 1.05, 0.38]}
        color={phase === "c1" && bossPingP > 0.15 ? "#ff3636" : "#4cd9e6"}
        intensity={
          phase === "c1" && bossPingP > 0.15
            ? 3.2
            : phase === "b2" || phase === "c1"
            ? 0.9
            : 0.3
        }
        distance={4.5}
        decay={2}
      />

      {/* Stylized 2.5D Klaus Tropical Beach Diorama + Word-Connected Mnemonic Props */}
      <BeachWorld
        t={t}
        phase={phase}
        cocktailLevel={cocktailLevel}
        slurpShake={slurpShake}
        mugCount={mugCount}
        folderDropP={folderDropP}
        fuelGaugeP={fuelGaugeP}
        deadBatteryP={deadBatteryP}
        showZzz={showZzz}
        showTablePhone={showTablePhone}
        bossPingP={bossPingP}
        torchLit={torchLit}
        crabP={crabP}
        showCoconut={showCoconut}
      />

      {/* 2D Bézier Hero Card (Y-axis billboard PlaneGeometry, castShadow OFF + soft sand contact shadow) */}
      <group position={heroPos}>
        <mesh
          position={[0, 1.06, 0]}
          rotation={[0, cardYawY, 0]}
          material={activeCard.mat}
          layers={NOINK}
        >
          <planeGeometry args={[1.30, 2.16]} />
        </mesh>
        <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} material={shadowMat}>
          <planeGeometry args={[1.05, 0.65]} />
        </mesh>
      </group>

      {/* Dynamic hero-locked DOF focus -> 100% razor-sharp character + subtle ocean depth! */}
      <PostStack
        focus={heroFocusDist}
        cInf={2.0}
        bloomIntensity={phase === "c1" && bossPingP > 0.15 ? 0.16 : 0.14}
        grainSeed={frame}
      />
    </>
  );
};

const VOCAB_BEATS: VocabBeat[] = [
  {
    level: "A1",
    phrase: "TIRED",
    gloss: "needing rest or sleep",
    clockLabel: "9:00 AM",
    start: T.a1_start,
    end: T.a2_start,
    cardStart: T.a1_start + 0.15,
  },
  {
    level: "A2",
    phrase: "EXHAUSTED",
    gloss: "extremely tired — energy almost gone",
    clockLabel: "2:00 PM",
    start: T.a2_start,
    end: T.b1_start,
    cardStart: T.a2_start + 0.15,
  },
  {
    level: "B1",
    phrase: "DRAINED",
    gloss: "mentally or emotionally emptied",
    clockLabel: "6:00 PM",
    start: T.b1_start,
    end: T.b2_start,
    cardStart: T.b1_start + 0.15,
  },
  {
    level: "B2",
    phrase: "RUNNING ON FUMES",
    gloss: "barely keeping going on zero fuel",
    clockLabel: "11:00 PM",
    start: T.b2_start,
    end: T.c1_start,
    cardStart: T.b2_start + 0.15,
  },
  {
    level: "C1",
    phrase: "DEAD ON MY FEET",
    gloss: "so exhausted you can barely stay upright",
    clockLabel: "3:00 AM",
    start: T.c1_start,
    end: T.quiz_q_start,
    cardStart: T.c1_start + 0.15,
  },
];

const SelfieViewfinder: React.FC<{ t: number }> = ({ t }) => {
  // Authentic front-facing phone camera recording overlay during the opening 1.70s close-up,
  // smoothly expanding & dissolving away as the camera zooms out to the beach!
  const fadeEnd = HOOK_ZOOM_START + 0.45;
  if (t >= fadeEnd) return null;
  const outP = smoothstep(rangeP(t, HOOK_ZOOM_START, fadeEnd));
  const fadeOut = 1 - outP;
  const expandScale = 1 + outP * 0.14;
  const sec = Math.floor(t);
  const cs = Math.floor((t - sec) * 30);
  const recBlink = Math.sin(t * 7.5) > -0.25 ? 1 : 0.25;
  const corner = (pos: React.CSSProperties, borders: React.CSSProperties): React.CSSProperties => ({
    position: "absolute",
    width: 44,
    height: 44,
    borderColor: "rgba(255, 255, 255, 0.80)",
    borderStyle: "solid",
    borderWidth: 0,
    ...pos,
    ...borders,
  });

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: fadeOut,
        transform: `scale(${expandScale.toFixed(4)})`,
      }}
    >
      {/* Clean phone camera viewfinder brackets framing the full-screen selfie cleanly below VocabHud */}
      <div style={corner({ top: 530, left: 48 }, { borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 10 })} />
      <div style={corner({ top: 530, right: 48 }, { borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 10 })} />
      <div style={corner({ bottom: 260, left: 48 }, { borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 10 })} />
      <div style={corner({ bottom: 260, right: 48 }, { borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 10 })} />

      {/* Live REC timer pill top-left */}
      <div
        style={{
          position: "absolute",
          top: 550,
          left: 72,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "7px 16px",
          borderRadius: 999,
          backgroundColor: "rgba(12, 18, 30, 0.65)",
          border: "1.5px solid rgba(255,255,255,0.28)",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontWeight: 800,
          fontSize: 22,
          letterSpacing: "0.08em",
          color: "#ffffff",
        }}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: "50%",
            backgroundColor: "#ef4444",
            boxShadow: "0 0 12px #ef4444",
            opacity: recBlink,
            display: "inline-block",
          }}
        />
        <span>REC 00:0{sec}:{String(cs).padStart(2, "0")}</span>
      </div>

      {/* Front-cam badge top-right */}
      <div
        style={{
          position: "absolute",
          top: 550,
          right: 72,
          padding: "7px 14px",
          borderRadius: 999,
          backgroundColor: "rgba(12, 18, 30, 0.55)",
          border: "1.5px solid rgba(255,255,255,0.25)",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontWeight: 800,
          fontSize: 20,
          color: "#ffe24a",
        }}
      >
        FRONT CAM • 1x
      </div>
    </div>
  );
};

function springPop(age: number): number {
  if (age <= 0) return 0;
  if (age >= 0.42) return 1;
  const p = age / 0.42;
  return 1 - Math.exp(-8.5 * p) * Math.cos(p * Math.PI * 2.4);
}

/**
 * Animated bold-ink Follow & Like callout positioned right beside the TikTok / YouTube Shorts
 * right-edge action rail (x = 895..1080px), synced to Alex's pointing gesture and speech:
 *   - "Follow" (76.20s): pops the FOLLOW + pill with cascading rightward chevrons
 *   - "like"   (76.99s): pops the LIKE ❤️ pill with a beating comic heart, expanding shockwave,
 *                        and celebratory floating mini-hearts & gold sparkles!
 */
const FollowLikePointer: React.FC<{
  t: number;
  ctaStart: number;
  likeTime: number;
}> = ({ t, ctaStart, likeTime }) => {
  if (t < ctaStart - 0.06) return null;

  const followAge = Math.max(0, t - ctaStart);
  const likeAge = Math.max(0, t - likeTime);

  const followScale = springPop(followAge);
  const likeScale = springPop(likeAge);

  // Rhythmic double-beat pulse on the Follow "+" badge and the Like Heart ❤️
  const plusBeat = 1 + 0.14 * Math.pow(Math.max(0, Math.sin(followAge * Math.PI * 3.1)), 3);
  const heartBeat =
    likeAge > 0
      ? 1 +
        0.18 * Math.pow(Math.max(0, Math.sin(likeAge * Math.PI * 3.4)), 4) +
        0.09 * Math.pow(Math.max(0, Math.sin(likeAge * Math.PI * 3.4 - 0.7)), 4)
      : 1;

  // Shockwave rings that fire on entry + repeat softly every 1.9s
  const followRingP = (followAge % 1.9) / 0.65;
  const likeRingP = likeAge > 0 ? (likeAge % 1.85) / 0.72 : 2;

  // Cascading animated right-arrow chevrons (`› › ›`) traveling left -> right toward TikTok rail
  const renderChevrons = (age: number, color: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 2, marginLeft: 4 }}>
      {[0, 1, 2].map((i) => {
        const wave = 0.5 + 0.5 * Math.sin(age * 9.5 - i * 1.15);
        const opacity = 0.35 + 0.65 * wave;
        const dx = wave * 5;
        return (
          <svg
            key={i}
            width="16"
            height="24"
            viewBox="0 0 16 24"
            style={{
              opacity,
              transform: `translateX(${dx.toFixed(1)}px)`,
              filter: "drop-shadow(0 2px 0 #0b0a0e)",
            }}
          >
            <path
              d="M3 3 L12 12 L3 21"
              fill="none"
              stroke="#0b0a0e"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3 3 L12 12 L3 21"
              fill="none"
              stroke={color}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </div>
  );

  // Sparkle + mini-heart burst particles radiating from the LIKE heart on "like" (and repeating every 1.85s)
  const burstPhase = likeAge > 0 ? (likeAge % 1.85) / 0.85 : 2;
  const burstParticles = [
    { ang: -2.4, dist: 82, kind: "heart", color: "#ff3b6b", size: 24 },
    { ang: -1.6, dist: 92, kind: "star", color: "#ffe24a", size: 22 },
    { ang: -0.75, dist: 84, kind: "heart", color: "#ff7597", size: 21 },
    { ang: 0.25, dist: 74, kind: "star", color: "#ffffff", size: 19 },
    { ang: 1.05, dist: 86, kind: "heart", color: "#ff2e63", size: 22 },
    { ang: 2.05, dist: 80, kind: "star", color: "#ffe24a", size: 21 },
    { ang: 2.85, dist: 72, kind: "star", color: "#8be9ff", size: 18 },
  ];

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        fontFamily: '"Arial Black", "Montserrat", "Inter", system-ui, sans-serif',
      }}
    >
      {/* ROW 1: FOLLOW + pill aligned horizontally with TikTok's right-rail Avatar Follow button */}
      {followScale > 0.01 && (
        <div
          style={{
            position: "absolute",
            right: 176,
            top: 964,
            transformOrigin: "right center",
            transform: `scale(${followScale.toFixed(4)}) rotate(-2deg)`,
            display: "flex",
            alignItems: "center",
          }}
        >
          {/* Expanding ring shockwave */}
          {followRingP >= 0 && followRingP < 1 && (
            <div
              style={{
                position: "absolute",
                left: 6,
                top: "50%",
                width: 52,
                height: 52,
                borderRadius: "50%",
                border: "4px solid #FFE24A",
                transform: `translate(-10%, -50%) scale(${(0.85 + followRingP * 1.45).toFixed(3)})`,
                opacity: (1 - followRingP) * 0.9,
              }}
            />
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 14px 10px 12px",
              borderRadius: 999,
              background: "linear-gradient(135deg, #ff7a18 0%, #ff2e63 100%)",
              border: "4px solid #0b0a0e",
              boxShadow: "0 7px 0 #0b0a0e, 0 12px 26px rgba(255, 65, 90, 0.45)",
            }}
          >
            {/* Bouncing white + badge */}
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: "#ffffff",
                border: "3.5px solid #0b0a0e",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transform: `scale(${plusBeat.toFixed(4)})`,
                boxShadow: "0 3px 0 #0b0a0e",
                flexShrink: 0,
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24">
                <path
                  d="M12 4 V20 M4 12 H20"
                  stroke="#ff2e63"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <span
              style={{
                fontSize: 30,
                fontWeight: 900,
                color: "#FFFFFF",
                letterSpacing: "0.03em",
                WebkitTextStroke: "2.5px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: "0 3px 0 #0b0a0e",
              }}
            >
              FOLLOW
            </span>

            {renderChevrons(followAge, "#FFE24A")}
          </div>
        </div>
      )}

      {/* ROW 2: LIKE ❤️ pill aligned horizontally with TikTok's right-rail Heart button */}
      {likeScale > 0.01 && (
        <div
          style={{
            position: "absolute",
            right: 176,
            top: 1104,
            transformOrigin: "right center",
            transform: `scale(${likeScale.toFixed(4)}) rotate(2deg)`,
            display: "flex",
            alignItems: "center",
          }}
        >
          {/* Bursting mini-hearts & comic sparkles anchored around the main Heart icon */}
          {burstPhase >= 0 && burstPhase < 1 && (
            <div
              style={{
                position: "absolute",
                left: 36,
                top: "50%",
                width: 0,
                height: 0,
              }}
            >
              {burstParticles.map((p, idx) => {
                const ease = 1 - Math.pow(1 - burstPhase, 2.4);
                const px = Math.cos(p.ang) * p.dist * ease;
                const py = Math.sin(p.ang) * p.dist * ease - burstPhase * 16;
                const op = burstPhase < 0.2 ? burstPhase / 0.2 : Math.max(0, 1 - (burstPhase - 0.2) / 0.8);
                const sc = 0.65 + 0.55 * (1 - burstPhase);
                return (
                  <div
                    key={idx}
                    style={{
                      position: "absolute",
                      left: px,
                      top: py,
                      opacity: op,
                      transform: `translate(-50%, -50%) scale(${sc.toFixed(3)}) rotate(${(burstPhase * 45 * (idx % 2 ? 1 : -1)).toFixed(1)}deg)`,
                    }}
                  >
                    {p.kind === "heart" ? (
                      <svg width={p.size} height={p.size} viewBox="0 0 24 24">
                        <path
                          d="M12 21s-7.5-4.7-9.6-9.2C.9 8.4 2.8 4.5 6.6 4.5c2.2 0 4 1.2 5.4 3 1.4-1.8 3.2-3 5.4-3 3.8 0 5.7 3.9 4.2 7.3C19.5 16.3 12 21 12 21z"
                          fill={p.color}
                          stroke="#0b0a0e"
                          strokeWidth="2.4"
                        />
                      </svg>
                    ) : (
                      <svg width={p.size} height={p.size} viewBox="0 0 24 24">
                        <path
                          d="M12 1 L14.8 9.2 L23 12 L14.8 14.8 L12 23 L9.2 14.8 L1 12 L9.2 9.2 Z"
                          fill={p.color}
                          stroke="#0b0a0e"
                          strokeWidth="2.2"
                        />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Expanding glow shockwave around Heart */}
          {likeRingP >= 0 && likeRingP < 1 && (
            <div
              style={{
                position: "absolute",
                left: 8,
                top: "50%",
                width: 56,
                height: 56,
                borderRadius: "50%",
                border: "4.5px solid #ff5c8a",
                boxShadow: "0 0 18px rgba(255, 60, 110, 0.8)",
                transform: `translate(-6%, -50%) scale(${(0.8 + likeRingP * 1.65).toFixed(3)})`,
                opacity: (1 - likeRingP) * 0.95,
              }}
            />
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 14px 10px 14px",
              borderRadius: 999,
              background: "linear-gradient(135deg, #1b1730 0%, #3b1332 100%)",
              border: "4px solid #ff2e63",
              boxShadow: "0 7px 0 #0b0a0e, 0 14px 30px rgba(255, 30, 86, 0.55)",
            }}
          >
            {/* Beating bold-ink comic Heart ❤️ */}
            <svg
              width="48"
              height="48"
              viewBox="0 0 36 36"
              style={{
                transform: `scale(${heartBeat.toFixed(4)})`,
                filter: "drop-shadow(0 3px 0 #0b0a0e)",
                flexShrink: 0,
              }}
            >
              <path
                d="M18 31.5 C18 31.5 5 23.2 2.8 15.2 C1.2 9.4 5.2 4.2 10.8 4.2 C14.1 4.2 16.7 6.0 18 8.6 C19.3 6.0 21.9 4.2 25.2 4.2 C30.8 4.2 34.8 9.4 33.2 15.2 C31 23.2 18 31.5 18 31.5 Z"
                fill="#ff2457"
                stroke="#0b0a0e"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              {/* Glossy comic highlight */}
              <path
                d="M8.6 10.2 C9.4 8.0 11.4 7.4 13.0 8.2"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>

            <span
              style={{
                fontSize: 32,
                fontWeight: 900,
                color: "#FFE24A",
                letterSpacing: "0.04em",
                WebkitTextStroke: "2.8px #0b0a0e",
                paintOrder: "stroke fill",
                textShadow: "0 3px 0 #0b0a0e",
              }}
            >
              LIKE
            </span>

            {renderChevrons(likeAge + 0.35, "#ff5c8a")}
          </div>
        </div>
      )}
    </div>
  );
};

export const Ep01TiredBeach: React.FC<EpisodeRenderProps> = ({
  safeZone = "off",
  subtitles = true,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const t = frame / fps;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0e1c36" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        camera={{ fov: 45, near: 0.1, far: 60, position: [0.85, 1.56, 2.75] }}
      >
        <SceneContent frame={frame} fps={fps} />
      </ThreeCanvas>

      {/* Selfie-Vlog Recording Viewfinder (opening 2.05s selfie POV only) */}
      <SelfieViewfinder t={t} />

      {/* Animated Follow & Like Callout aligned with TikTok/Shorts right rail */}
      <FollowLikePointer t={t} ctaStart={T.cta_start} likeTime={T.cta_like_t} />

      {/* Reusable English A1->C1 Ladder + Spotlight Phrase Card + Recall Quiz HUD */}
      <VocabHud
        episodeCode="EP. 01 • V2"
        packCode="PACK #01"
        baseWord="TIRED"
        hookEnd={T.a1_start}
        outroStart={T.quiz_q_start}
        quizRevealTime={T.quiz_a_start}
        quizQuestion="Which B2 phrase means barely surviving on zero fuel?"
        quizAnswer="RUNNING ON FUMES!"
        quizAnswerLevel="B2"
        outroCtaLabel="FOLLOW & LIKE FOR MORE VIDEOS!"
        beats={VOCAB_BEATS}
      />

      {subtitles && <Subtitles words={WORDS} position="bottom" maxWordsPerLine={4} />}
      <SafeZones mode={safeZone} />
    </AbsoluteFill>
  );
};
