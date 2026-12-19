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
  beatLeanIn,
  beatNod,
  beatStartle,
  composeCharMotion,
  idlePersonality,
} from "../../engine/charMotion";
import type { EpisodeRenderProps, WordTiming } from "../../engine/types";
import wordsData from "../../../episodes/ep03-happy-rain/voice/words.json";
import timelineData from "../../../episodes/ep03-happy-rain/voice/timeline.json";
import { ALEX_RAIN_CFG, ALEX_RAIN_SHADES_CFG } from "./cast";
import { RainBusStopWorld, type RainPhase } from "./RainBusStopWorld";

export const EP03_HAPPY_RAIN_FRAMES = timelineData.total_frames;
const WORDS = wordsData as WordTiming[];
const T = timelineData;

// Opening ~2s front-camera selfie close-up ("Stop saying, 'I'm happy.'"),
// then smooth cinematic zoom-out revealing the pouring-rain noir bus stop!
const HOOK_ZOOM_START = T.hook_zoom_start ?? 1.90;
const HOOK_ZOOM_END = HOOK_ZOOM_START + 1.05;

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
  g.addColorStop(0, "rgba(10, 16, 28, 0.78)");
  g.addColorStop(0.55, "rgba(10, 16, 28, 0.34)");
  g.addColorStop(1, "rgba(10, 16, 28, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getPhase(t: number): RainPhase {
  if (t < T.a1_start) return "hook";
  if (t < T.a2_start) return "a1";
  if (t < T.b1_start) return "a2";
  if (t < T.b2_start) return "b1";
  if (t < T.c1_start) return "b2";
  if (t < T.quiz_q_start) return "c1";
  return "outro";
}

function getCamPose(t: number, phase: RainPhase): CamPose {
  if (phase === "hook") {
    const rawZ = rangeP(t, HOOK_ZOOM_START, HOOK_ZOOM_END);
    const zoomP =
      rawZ < 0.5 ? 4 * rawZ * rawZ * rawZ : 1 - Math.pow(-2 * rawZ + 2, 3) / 2;
    const swayFade = 1 - zoomP;
    const swayX = Math.sin(t * 2.4) * 0.03 * swayFade;
    const swayY = Math.cos(t * 1.9) * 0.015 * swayFade;

    const driftP = smoothstep(rangeP(t, HOOK_ZOOM_END, T.a1_start));
    const widePos: [number, number, number] = [
      lerp(-0.82, -0.48, driftP),
      lerp(1.56, 1.48, driftP),
      lerp(2.96, 2.54, driftP),
    ];
    const wideLook: [number, number, number] = [lerp(0.04, 0.02, driftP), 1.46, -0.28];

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
    return {
      pos: [lerp(0.66, 0.42, sp), lerp(1.52, 1.46, sp), lerp(2.76, 2.52, sp)],
      look: [-0.14, 1.42, -0.24],
      fov: 46,
    };
  }
  if (phase === "a2") {
    const sp = smoothstep(rangeP(t, T.a2_start, T.b1_start));
    return {
      pos: [lerp(0.58, 0.36, sp), lerp(1.50, 1.44, sp), lerp(2.76, 2.52, sp)],
      look: [-0.14, 1.40, -0.24],
      fov: 46,
    };
  }
  if (phase === "b1") {
    const sp = smoothstep(rangeP(t, T.b1_start, T.b2_start));
    return {
      pos: [lerp(0.64, 0.40, sp), lerp(1.52, 1.46, sp), lerp(2.78, 2.54, sp)],
      look: [-0.14, 1.42, -0.22],
      fov: 46,
    };
  }
  if (phase === "b2") {
    const sp = smoothstep(rangeP(t, T.b2_start, T.c1_start));
    return {
      pos: [lerp(0.64, 0.40, sp), lerp(1.48, 1.44, sp), lerp(2.72, 2.48, sp)],
      look: [-0.12, 1.40, -0.22],
      fov: 46,
    };
  }
  if (phase === "c1") {
    const upT = T.c1_upgrade_t;
    const upEnd = Math.min(T.quiz_q_start - 0.15, upT + 5.2);
    if (t >= upT && t < upEnd) {
      // Wide magical midnight framing: golden crescent moon (left-high) + beaming Alex (center) + First-Class Ticket (right)!
      const sp = smoothstep(rangeP(t, upT, upEnd));
      return {
        pos: [lerp(-0.44, -0.28, sp), lerp(1.50, 1.44, sp), lerp(3.04, 2.82, sp)],
        look: [lerp(0.02, 0.04, sp), lerp(1.44, 1.42, sp), -0.24],
        fov: 48,
      };
    }
    const sp = smoothstep(rangeP(t, T.c1_start, T.quiz_q_start));
    return {
      pos: [lerp(-0.46, -0.30, sp), lerp(1.52, 1.48, sp), lerp(2.94, 2.72, sp)],
      look: [0.0, 1.44, -0.26],
      fov: 47,
    };
  }
  // Outro: Recall quiz -> smooth glide to left-framed 3/4 so Alex points right at the Follow & Like rail!
  const ctaBlend = smoothstep(rangeP(t, T.cta_start - 0.34, T.cta_start + 0.16));
  const quizSp = smoothstep(rangeP(t, T.quiz_q_start, T.cta_start));
  const ctaSp = smoothstep(rangeP(t, T.cta_start, T.total_dur));
  const quizPos: [number, number, number] = [
    lerp(0.60, 0.40, quizSp),
    lerp(1.54, 1.48, quizSp),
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
      lerp(1.50, 1.44, ctaBlend),
      lerp(-0.28, -0.32, ctaBlend),
    ],
    fov: 45,
  };
}

const SceneContent: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const t = frame / fps;
  const { camera, scene } = useThree();
  const phase = getPhase(t);

  const rainCard = useMemo(() => createLiveCharCard(ALEX_RAIN_CFG, 0.10, false), []);
  const shadesCard = useMemo(() => createLiveCharCard(ALEX_RAIN_SHADES_CFG, 0.10, false), []);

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
      rainCard.dispose();
      shadesCard.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
    };
  }, [rainCard, shadesCard, shadowMat]);

  const moodMap: Record<RainPhase, KlausMood> = {
    hook: "rain_storm",
    a1: "rain_storm",
    a2: "snow_dusk",
    b1: "cozy_cafe",
    b2: "neon_city",
    c1: "pipe_dark",
    outro: "golden_miracle",
  };
  setKlausMood(moodMap[phase]);

  const fogHexMap: Record<RainPhase, string> = {
    hook: "#1f304d",
    a1: "#213452",
    a2: "#253959",
    b1: "#1d324d",
    b2: "#162242",
    c1: "#0e1733",
    outro: "#1c2c4d",
  };
  const fogHex = fogHexMap[phase];
  scene.background = new THREE.Color(fogHex);
  scene.fog = new THREE.FogExp2(fogHex, phase === "c1" ? 0.020 : 0.014);

  const camPose = getCamPose(t, phase);
  applyCamPose(camera as THREE.PerspectiveCamera, camPose);
  const camPos: [number, number, number] = camPose.pos;

  // Joyful subtle buoyant lift in C1 ("over the moon")!
  const moonLift =
    phase === "c1" && t >= T.c1_upgrade_t + 0.5
      ? smoothstep(rangeP(t, T.c1_upgrade_t + 0.5, T.c1_upgrade_t + 1.4)) *
        (0.045 + Math.sin(t * 4.5) * 0.015)
      : 0;
  const heroPos: [number, number, number] = [0.0, 0.0, -0.38];
  const ctaTurnP =
    phase === "outro" ? smoothstep(rangeP(t, T.cta_start - 0.16, T.cta_start + 0.12)) : 0;
  const heroFacingYaw = lerp(0, 0.34, ctaTurnP);
  const heroView = autoViewFromCamera(heroPos, heroFacingYaw, camPos);
  const cardYawY = Math.atan2(camPos[0] - heroPos[0], camPos[2] - heroPos[2]);

  // Exact live camera-to-hero focus distance along view axis -> razor-sharp character on every frame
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

  // Escalating joyful speech valence (0.35 -> 0.95)!
  const speechMood =
    phase === "hook"
      ? 0.50
      : phase === "a1"
      ? 0.38
      : phase === "a2"
      ? 0.56
      : phase === "b1"
      ? 0.74
      : phase === "b2"
      ? 0.88
      : phase === "c1"
      ? 0.96
      : 0.72;
  const lip = sampleLipSync(WORDS, t, speechMood);

  let expr: ModernExpr = "warm_smirk";
  let armPose: ArmPose = "hips";
  let actionPhase = 0.5;
  let allowLipSync = true;

  if (phase === "hook") {
    expr = t >= HOOK_ZOOM_START + 0.35 && t < T.a1_start - 0.8 ? "eager_grin" : "warm_smirk";
    armPose = t >= HOOK_ZOOM_START + 0.55 && t < T.a1_start - 0.4 ? "point" : "hips";
  } else if (phase === "a1") {
    expr = t >= T.a1_bill_t ? "happy_relief" : "warm_smirk";
    armPose = t >= T.a1_bill_t ? "point" : "hips";
  } else if (phase === "a2") {
    expr = t >= T.a2_free_t ? "amazed_smile" : "happy_relief";
    armPose = t >= T.a2_free_t ? "wave" : "hips";
    actionPhase = ((t * 1.4) % 1 + 1) % 1;
  } else if (phase === "b1") {
    expr = t >= T.b1_approve_t ? "amazed_smile" : "happy_relief";
    armPose = t >= T.b1_approve_t ? "raise_right" : "hips";
    actionPhase = ((t * 1.6) % 1 + 1) % 1;
  } else if (phase === "b2") {
    if (t >= T.b2_offer_t && t < T.b2_offer_t + 0.75) {
      expr = "awe_gasp";
      armPose = "raise_right";
      allowLipSync = false;
    } else if (t >= T.b2_offer_t + 0.75) {
      expr = t >= T.b2_offer_t + 2.6 ? "happy_relief" : "amazed_smile";
      armPose = "dance";
      actionPhase = ((t * 1.8) % 1 + 1) % 1;
    } else {
      expr = "amazed_smile";
      armPose = "hips";
    }
  } else if (phase === "c1") {
    const upT = T.c1_upgrade_t;
    if (t >= upT && t < upT + 0.85) {
      expr = "awe_gasp";
      armPose = "raise_right";
      allowLipSync = false;
    } else if (t >= upT + 0.85) {
      expr = t >= upT + 3.2 ? "happy_relief" : "amazed_smile";
      armPose = "dance";
      actionPhase = ((t * 2.1) % 1 + 1) % 1;
    } else {
      expr = "amazed_smile";
      armPose = "point";
    }
  } else {
    const revealed = t >= T.quiz_a_start;
    const isCta = t >= T.cta_start - 0.05;
    expr = revealed ? "eager_grin" : "warm_smirk";
    if (isCta) {
      armPose = "point_like";
      actionPhase = (((Math.max(0, t - T.cta_start) * 1.55) % 1) + 1) % 1;
    } else {
      armPose = revealed ? "point" : "hips";
    }
  }

  const activeMouthShape = allowLipSync && lip.speaking ? lip.mouthShape : undefined;
  const mouthOpen = allowLipSync && lip.speaking ? lip.mouthOpen : 0;

  const idlePreset =
    phase === "b2" || phase === "c1" || phase === "b1"
      ? "confident"
      : phase === "hook" || phase === "outro"
      ? "confident"
      : "calm";

  const motion = composeCharMotion(
    idlePersonality(t, idlePreset, 63),
    beatNod(t - 1.35, 1, 0.8, 0.55),
    beatNod(t - T.a1_bill_t, 1, 0.75, 0.65),
    beatLeanIn(t - T.a2_free_t, 1.1, 1, 0.45),
    beatStartle(t - T.b1_approve_t, 0.65, 0.55),
    beatStartle(t - T.b2_offer_t, 0.70, 0.70),
    beatDoubleBlink(t - (T.b2_start + 2.2)),
    beatStartle(t - T.c1_upgrade_t, 0.80, 0.75),
    beatNod(t - (T.quiz_a_start + 0.1), 1, 0.8, 0.75),
    beatNod(t - (T.cta_start + 0.15), 2, 1.35, 0.62)
  );

  // Stylish shades during Hook & Outro (ironic sunglasses in the pouring rain!); open expressive eyes A1 -> C1
  const activeCard = phase === "hook" || phase === "outro" ? shadesCard : rainCard;

  activeCard.update({
    expr,
    armPose,
    actionPhase,
    posture: "standing",
    view: heroView.view,
    facing: heroView.facing,
    walkPhase: 0,
    sweat: false,
    tremble: 0,
    mouthOpen,
    mouthShape: activeMouthShape,
    cameraYaw: heroView.cameraYaw,
    cameraPitch: heroView.cameraPitch,
    ...motion,
  } satisfies DrawCharOpts);

  // Beat-exclusive world prop progress values
  const a1BillP =
    phase === "a1" ? smoothstep(rangeP(t, T.a1_start + 0.35, T.a1_start + 0.85)) : 0;
  const a2CoffeeP =
    phase === "a2" ? smoothstep(rangeP(t, T.a2_start + 0.35, T.a2_start + 0.85)) : 0;
  const b1ApproveP =
    phase === "b1" ? smoothstep(rangeP(t, T.b1_start + 0.35, T.b1_start + 0.80)) : 0;
  const b2OfferP =
    phase === "b2" ? smoothstep(rangeP(t, T.b2_start + 0.35, T.b2_start + 0.85)) : 0;
  const c1MoonP =
    phase === "c1"
      ? smoothstep(rangeP(t, T.c1_start + 0.30, T.c1_start + 1.25))
      : phase === "outro"
      ? 0.85
      : 0;
  const c1TicketP =
    phase === "c1" ? smoothstep(rangeP(t, T.c1_upgrade_t - 0.18, T.c1_upgrade_t + 0.32)) : 0;

  // Rainy morning -> cool silver rain -> amber lamp evening -> golden moonlit midnight!
  const keyColor =
    phase === "hook" || phase === "a1"
      ? "#b8d4f5"
      : phase === "a2"
      ? "#c5dcf8"
      : phase === "b1"
      ? "#a8c8f0"
      : phase === "b2"
      ? "#8ab0f0"
      : phase === "c1"
      ? "#ffe396"
      : "#ffdca0";
  const keyInt =
    phase === "hook" || phase === "a1"
      ? 1.85
      : phase === "a2"
      ? 1.95
      : phase === "b1"
      ? 1.65
      : phase === "b2"
      ? 1.30
      : phase === "c1"
      ? 1.15
      : 1.80;

  const lampGlow =
    phase === "hook" || phase === "a1"
      ? 0.45
      : phase === "a2"
      ? 0.55
      : phase === "b1"
      ? 0.82
      : phase === "b2"
      ? 0.95
      : 1.0;
  const lampIntensity = 2.1 + lampGlow * 2.8 + Math.sin(t * 9.0) * 0.18;

  return (
    <>
      {/* Single 2048x2048 shadow-casting directional rain-sky / moon key light (GPU-SAFE!) */}
      <directionalLight
        position={[-4.0, 6.6, 4.6]}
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

      {/* Cool rainy-indigo sky & wet-cobblestone hemisphere fill */}
      <hemisphereLight
        args={[
          phase === "c1" ? "#3b58a6" : "#80a6d6",
          "#253042",
          phase === "c1" ? 0.62 : 0.88,
        ]}
      />

      {/* Non-shadow warm glowing Victorian Amber Streetlamp bounce light */}
      <pointLight
        position={[1.24, 2.75, -0.95]}
        color="#ffbb52"
        intensity={lampIntensity}
        distance={6.8}
        decay={2}
      />

      {/* Non-shadow warm golden prop / moonlight bounce light on front-left */}
      <pointLight
        position={[-0.52, 1.55, 0.32]}
        color={phase === "c1" || phase === "b2" ? "#ffe066" : "#ffdf9e"}
        intensity={
          phase === "c1"
            ? 2.6 * c1MoonP + 0.6
            : phase === "b2"
            ? 2.2 * b2OfferP + 0.4
            : 0.75
        }
        distance={4.8}
        decay={2}
      />

      {/* Stylized 2.5D Klaus Rainy Noir Bus Stop Diorama */}
      <RainBusStopWorld
        t={t}
        phase={phase}
        a1BillP={a1BillP}
        a2CoffeeP={a2CoffeeP}
        b1ApproveP={b1ApproveP}
        b2OfferP={b2OfferP}
        c1MoonP={c1MoonP}
        c1TicketP={c1TicketP}
        lampGlow={lampGlow}
      />

      {/* 2D Bézier Hero Card (Y-axis billboard PlaneGeometry, castShadow OFF + soft contact shadow) */}
      <group position={heroPos}>
        <mesh
          position={[0, 1.06 + moonLift, 0]}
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

      {/* Hero-locked dynamic DOF focus -> razor-sharp Alex + dreamy rainy noir street bokeh */}
      <PostStack
        focus={heroFocusDist}
        cInf={2.0}
        bloomIntensity={phase === "c1" || phase === "b2" ? 0.17 : 0.14}
        grainSeed={frame}
      />
    </>
  );
};

const VOCAB_BEATS: VocabBeat[] = [
  {
    level: "A1",
    phrase: "HAPPY",
    gloss: "feeling good or pleased",
    clockLabel: "9:00 AM",
    start: T.a1_start,
    end: T.a2_start,
    cardStart: T.a1_start + 0.15,
  },
  {
    level: "A2",
    phrase: "DELIGHTED",
    gloss: "warmly and genuinely pleased",
    clockLabel: "11:30 AM",
    start: T.a2_start,
    end: T.b1_start,
    cardStart: T.a2_start + 0.15,
  },
  {
    level: "B1",
    phrase: "THRILLED",
    gloss: "extremely happy and excited at once",
    clockLabel: "2:00 PM",
    start: T.b1_start,
    end: T.b2_start,
    cardStart: T.b1_start + 0.15,
  },
  {
    level: "B2",
    phrase: "ECSTATIC",
    gloss: "overwhelmed with electric, unstoppable joy",
    clockLabel: "6:00 PM",
    start: T.b2_start,
    end: T.c1_start,
    cardStart: T.b2_start + 0.15,
  },
  {
    level: "C1",
    phrase: "OVER THE MOON",
    gloss: "wildly happy about amazing news",
    clockLabel: "9:00 PM",
    start: T.c1_start,
    end: T.quiz_q_start,
    cardStart: T.c1_start + 0.15,
  },
];

const SelfieViewfinder: React.FC<{ t: number }> = ({ t }) => {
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
      <div style={corner({ top: 530, left: 48 }, { borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 10 })} />
      <div style={corner({ top: 530, right: 48 }, { borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 10 })} />
      <div style={corner({ bottom: 260, left: 48 }, { borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 10 })} />
      <div style={corner({ bottom: 260, right: 48 }, { borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 10 })} />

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

  const plusBeat = 1 + 0.14 * Math.pow(Math.max(0, Math.sin(followAge * Math.PI * 3.1)), 3);
  const heartBeat =
    likeAge > 0
      ? 1 +
        0.18 * Math.pow(Math.max(0, Math.sin(likeAge * Math.PI * 3.4)), 4) +
        0.09 * Math.pow(Math.max(0, Math.sin(likeAge * Math.PI * 3.4 - 0.7)), 4)
      : 1;

  const followRingP = (followAge % 1.9) / 0.65;
  const likeRingP = likeAge > 0 ? (likeAge % 1.85) / 0.72 : 2;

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
            <path d="M3 3 L12 12 L3 21" fill="none" stroke="#0b0a0e" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M3 3 L12 12 L3 21" fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      })}
    </div>
  );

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
                <path d="M12 4 V20 M4 12 H20" stroke="#ff2e63" strokeWidth="5" strokeLinecap="round" />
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
          {burstPhase >= 0 && burstPhase < 1 && (
            <div style={{ position: "absolute", left: 36, top: "50%", width: 0, height: 0 }}>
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

export const Ep03HappyRain: React.FC<EpisodeRenderProps> = ({
  safeZone = "off",
  subtitles = true,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const t = frame / fps;

  return (
    <AbsoluteFill style={{ backgroundColor: "#142038" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
        }}
        camera={{ fov: 45, near: 0.1, far: 60, position: [0.85, 1.56, 2.75] }}
      >
        <SceneContent frame={frame} fps={fps} />
      </ThreeCanvas>

      <SelfieViewfinder t={t} />
      <FollowLikePointer t={t} ctaStart={T.cta_start} likeTime={T.cta_like_t} />

      <VocabHud
        episodeCode="EP. 03"
        packCode="PACK #03"
        baseWord="HAPPY"
        hookEnd={T.a1_start}
        outroStart={T.quiz_q_start}
        quizRevealTime={T.quiz_a_start}
        quizQuestion="Which B2 word means overwhelming, electric joy when you can't stop smiling?"
        quizAnswer="ECSTATIC!"
        quizAnswerLevel="B2"
        outroCtaLabel="FOLLOW & LIKE FOR MORE VIDEOS!"
        beats={VOCAB_BEATS}
      />

      {subtitles && <Subtitles words={WORDS} position="bottom" maxWordsPerLine={4} />}
      <SafeZones mode={safeZone} />
    </AbsoluteFill>
  );
};
