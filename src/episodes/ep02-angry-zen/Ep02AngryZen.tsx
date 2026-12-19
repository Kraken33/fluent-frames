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
import wordsData from "../../../episodes/ep02-angry-zen/voice/words.json";
import timelineData from "../../../episodes/ep02-angry-zen/voice/timeline.json";
import {
  ALEX_RAGE_AURA_CFG,
  ALEX_ZEN_CFG,
  ALEX_ZEN_SHADES_CFG,
} from "./cast";
import { ZenGardenWorld, type ZenPhase } from "./ZenGardenWorld";

export const EP02_ANGRY_ZEN_FRAMES = timelineData.total_frames;
const WORDS = wordsData as WordTiming[];
const T = timelineData;

// Opening 2s front-camera selfie close-up ("Stop saying, 'I'm angry.'"),
// then smooth cinematic zoom-out revealing the full Japanese cherry-blossom Zen garden!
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
  g.addColorStop(0, "rgba(32, 26, 22, 0.70)");
  g.addColorStop(0.55, "rgba(32, 26, 22, 0.30)");
  g.addColorStop(1, "rgba(32, 26, 22, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getPhase(t: number): ZenPhase {
  if (t < T.a1_start) return "hook";
  if (t < T.a2_start) return "a1";
  if (t < T.b1_start) return "a2";
  if (t < T.b2_start) return "b1";
  if (t < T.c1_start) return "b2";
  if (t < T.quiz_q_start) return "c1";
  return "outro";
}

function getCamPose(t: number, phase: ZenPhase): CamPose {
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
      lerp(2.96, 2.50, driftP),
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
    // Oblique right-3/4 framing Alex + full A1 DEPARTED transit sign + matcha cup & teapot!
    return {
      pos: [lerp(0.68, 0.44, sp), lerp(1.52, 1.46, sp), lerp(2.76, 2.52, sp)],
      look: [-0.14, 1.42, -0.24],
      fov: 46,
    };
  }
  if (phase === "a2") {
    const sp = smoothstep(rangeP(t, T.a2_start, T.b1_start));
    // Oblique right-3/4 framing Alex + full A2 DELAYED +20 MIN sign + tea table
    return {
      pos: [lerp(0.56, 0.36, sp), lerp(1.50, 1.46, sp), lerp(2.76, 2.52, sp)],
      look: [-0.14, 1.42, -0.24],
      fov: 46,
    };
  }
  if (phase === "b1") {
    const sp = smoothstep(rangeP(t, T.b1_start, T.b2_start));
    // Golden hour oblique framing Alex + yellow taxi & comic water splash right on the tea table!
    return {
      pos: [lerp(0.64, 0.40, sp), lerp(1.52, 1.44, sp), lerp(2.76, 2.52, sp)],
      look: [-0.14, 1.38, -0.20],
      fov: 46,
    };
  }
  if (phase === "b2") {
    const sp = smoothstep(rangeP(t, T.b2_start, T.c1_start));
    // Coral sunset oblique framing BOTH calm Alex AND the violently boiling/steaming Zen teapot!
    return {
      pos: [lerp(0.64, 0.40, sp), lerp(1.48, 1.42, sp), lerp(2.68, 2.44, sp)],
      look: [-0.12, 1.38, -0.22],
      fov: 46,
    };
  }
  if (phase === "c1") {
    const pingT = T.c1_ping_t;
    const pingEnd = Math.min(T.quiz_q_start - 0.15, pingT + 5.2);
    if (t >= pingT && t < pingEnd) {
      // Wide dramatic twilight framing: crimson "beside myself" rage aura (left) + calm Alex (center) + RED Boss Phone (right)!
      const sp = smoothstep(rangeP(t, pingT, pingEnd));
      return {
        pos: [lerp(-0.46, -0.32, sp), lerp(1.48, 1.42, sp), lerp(3.04, 2.82, sp)],
        look: [lerp(0.02, 0.04, sp), lerp(1.40, 1.38, sp), -0.22],
        fov: 48,
      };
    }
    const sp = smoothstep(rangeP(t, T.c1_start, T.quiz_q_start));
    return {
      pos: [lerp(-0.48, -0.30, sp), lerp(1.50, 1.46, sp), lerp(2.92, 2.70, sp)],
      look: [0.02, 1.42, -0.26],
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

  const zenCard = useMemo(() => createLiveCharCard(ALEX_ZEN_CFG, 0.10, false), []);
  const shadesCard = useMemo(() => createLiveCharCard(ALEX_ZEN_SHADES_CFG, 0.10, false), []);
  const rageAuraCard = useMemo(() => {
    const card = createLiveCharCard(ALEX_RAGE_AURA_CFG, 0.10, false);
    card.mat.transparent = true;
    card.mat.opacity = 0.62;
    return card;
  }, []);

  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      zenCard.dispose();
      shadesCard.dispose();
      rageAuraCard.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
    };
  }, [zenCard, shadesCard, rageAuraCard, shadowMat]);

  const moodMap: Record<ZenPhase, KlausMood> = {
    hook: "day_yard",
    a1: "day_yard",
    a2: "golden_street",
    b1: "cozy_cafe",
    b2: "snow_dusk",
    c1: "pipe_dark",
    outro: "golden_miracle",
  };
  setKlausMood(moodMap[phase]);

  const fogHexMap: Record<ZenPhase, string> = {
    hook: "#c8dff5",
    a1: "#c8dff5",
    a2: "#b8daf2",
    b1: "#d68473",
    b2: "#472c5c",
    c1: "#101a3d",
    outro: "#c5d9f0",
  };
  const fogHex = fogHexMap[phase];
  scene.background = new THREE.Color(fogHex);
  scene.fog = new THREE.FogExp2(fogHex, phase === "c1" || phase === "b2" ? 0.017 : 0.008);

  const camPose = getCamPose(t, phase);
  applyCamPose(camera as THREE.PerspectiveCamera, camPose);
  const camPos: [number, number, number] = camPose.pos;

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

  const speechMood =
    phase === "hook"
      ? 0.45
      : phase === "a1"
      ? 0.25
      : phase === "a2"
      ? -0.10
      : phase === "b1"
      ? -0.45
      : phase === "b2"
      ? -0.60
      : phase === "c1"
      ? -0.75
      : 0.65;
  const lip = sampleLipSync(WORDS, t, speechMood);

  let expr: ModernExpr = "warm_smirk";
  let armPose: ArmPose = "hips";
  let actionPhase = 0.5;
  let sweat = false;
  let tremble = 0;
  let allowLipSync = true;

  if (phase === "hook") {
    expr = t >= HOOK_ZOOM_START + 0.35 && t < T.a1_start - 1.0 ? "eager_grin" : "warm_smirk";
    armPose = t >= HOOK_ZOOM_START + 0.55 && t < T.a1_start - 0.5 ? "point" : "hips";
  } else if (phase === "a1") {
    expr = "warm_smirk";
    armPose = t > T.a1_start + 2.8 ? "point" : "hips";
  } else if (phase === "a2") {
    expr = "deadpan";
    armPose = "idle";
  } else if (phase === "b1") {
    const splashT = T.b1_splash_t;
    if (t >= splashT && t < splashT + 0.85) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      allowLipSync = false;
    } else if (t >= splashT + 0.85 && t < splashT + 2.8) {
      expr = "angry_panic";
      armPose = "shove_both";
    } else {
      expr = "deadpan";
      armPose = "hips";
    }
  } else if (phase === "b2") {
    sweat = t >= T.b2_steam_t - 0.6;
    tremble = t >= T.b2_steam_t - 0.6 ? 0.20 : 0;
    expr = t >= T.b2_steam_t - 0.6 ? "nervous" : "deadpan";
    armPose = t > T.b2_start + 3.2 ? "hips" : "idle";
  } else if (phase === "c1") {
    const pingT = T.c1_ping_t;
    if (t < pingT) {
      expr = "deadpan";
      armPose = "idle";
    } else if (t < pingT + 1.1) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      allowLipSync = false;
    } else if (t < T.quiz_q_start - 1.8) {
      // Ironic Zen contrast: Alex keeps a serene calm smirk while his crimson rage silhouette explodes beside him!
      expr = "warm_smirk";
      armPose = "idle";
      sweat = true;
    } else {
      expr = "warm_smirk";
      armPose = "hips";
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
    phase === "b2"
      ? "nervous"
      : phase === "hook" || phase === "a1" || phase === "outro"
      ? "confident"
      : "calm";

  const motion = composeCharMotion(
    idlePersonality(t, idlePreset, 47),
    beatNod(t - 1.4, 1, 0.8, 0.55),
    beatSigh(t - (T.a2_start + 5.55), 1.2, 0.78),
    beatStartle(t - T.b1_splash_t, 0.8, 0.85),
    beatHeadShake(t - (T.b1_splash_t + 1.4), 1.2, 0.55),
    beatDoubleBlink(t - (T.b2_start + 2.5)),
    beatStartle(t - (T.c1_ping_t + 0.03), 0.85, 0.90),
    beatLeanIn(t - (T.c1_ping_t + 1.5), 1.4, 1, 0.50),
    beatNod(t - (T.quiz_a_start + 0.1), 1, 0.8, 0.75),
    beatNod(t - (T.cta_start + 0.15), 2, 1.35, 0.62)
  );

  // Relaxed Zen shades during Hook & Outro; open expressive eyes throughout A1 -> C1
  const activeCard = phase === "hook" || phase === "outro" ? shadesCard : zenCard;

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
  } satisfies DrawCharOpts);

  // C1 ONLY: Translucent crimson "beside myself" rage silhouette vibrating beside calm Alex!
  const rageAuraP =
    phase === "c1" && t >= T.c1_ping_t + 0.35
      ? smoothstep(rangeP(t, T.c1_ping_t + 0.35, T.c1_ping_t + 0.85)) *
        (1 - smoothstep(rangeP(t, T.quiz_q_start - 1.2, T.quiz_q_start - 0.15)))
      : 0;
  if (rageAuraP > 0.01) {
    rageAuraCard.mat.opacity = 0.68 * rageAuraP;
    rageAuraCard.update({
      expr: "furious_shout",
      armPose: "shove_both",
      actionPhase: (t * 2.5) % 1,
      posture: "standing",
      view: heroView.view,
      facing: heroView.facing,
      walkPhase: 0,
      sweat: true,
      tremble: 0.95,
      cameraYaw: heroView.cameraYaw,
      cameraPitch: heroView.cameraPitch,
      bodyLean: -0.14 + Math.sin(t * 28) * 0.06,
      headTilt: Math.cos(t * 22) * 0.10,
    } satisfies DrawCharOpts);
  }

  // Beat-exclusive world prop progress values
  const a1SignP =
    phase === "a1" ? smoothstep(rangeP(t, T.a1_start + 0.25, T.a1_start + 0.70)) : 0;
  const a2SignP =
    phase === "a2" ? smoothstep(rangeP(t, T.a2_start + 0.25, T.a2_start + 0.70)) : 0;
  const b1CabP =
    phase === "b1" ? smoothstep(rangeP(t, T.b1_start + 0.45, T.b1_splash_t + 0.25)) : 0;
  const b1SplashP =
    phase === "b1" ? rangeP(t, T.b1_splash_t - 0.10, T.b1_splash_t + 0.95) : 0;
  const b2SteamP =
    phase === "b2" ? smoothstep(rangeP(t, T.b2_start + 0.40, T.b2_start + 1.15)) : 0;
  const bossPingP =
    phase === "c1" ? rangeP(t, T.c1_ping_t - 0.12, T.c1_ping_t + 0.28) : 0;
  const lanternLit = phase === "b2" || phase === "c1" || phase === "outro";

  // Kyoto daylight -> golden sunset -> indigo lantern twilight -> sakura sunrise lighting
  const keyColor =
    phase === "hook" || phase === "a1"
      ? "#fff7ed"
      : phase === "a2"
      ? "#fff2d8"
      : phase === "b1"
      ? "#ffab6b"
      : phase === "b2"
      ? "#e87872"
      : phase === "c1"
      ? "#4a6cd4"
      : "#ffe5bd";
  const keyInt =
    phase === "hook" || phase === "a1"
      ? 2.65
      : phase === "a2"
      ? 2.50
      : phase === "b1"
      ? 2.15
      : phase === "b2"
      ? 1.15
      : phase === "c1"
      ? 0.62
      : 2.40;

  const lanternFlicker = lanternLit ? 3.4 + Math.sin(t * 11) * 0.30 : 0;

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

      {/* Sakura sky & warm raked-gravel hemisphere fill */}
      <hemisphereLight
        args={[
          phase === "c1" ? "#3452a8" : phase === "b2" ? "#7a4d82" : "#cbe5ff",
          phase === "c1" ? "#1e1c30" : "#dfd5c3",
          phase === "c1" ? 0.42 : phase === "b2" ? 0.62 : 1.05,
        ]}
      />

      {/* Non-shadow warm glowing Stone Garden Lantern bounce light (B2/C1/Outro) */}
      <pointLight
        position={[1.08, 1.24, -1.05]}
        color="#ffaa4c"
        intensity={lanternFlicker}
        distance={5.6}
        decay={2}
      />

      {/* Non-shadow vivid RED C1 Boss Email phone light / soft tea-table fill */}
      <pointLight
        position={[0.58, 0.96, 0.36]}
        color={phase === "c1" && bossPingP > 0.12 ? "#ff2e42" : "#ffe6cc"}
        intensity={
          phase === "c1" && bossPingP > 0.12
            ? 3.1
            : phase === "b2" || phase === "c1"
            ? 0.85
            : 0.35
        }
        distance={4.5}
        decay={2}
      />

      {/* Stylized 2.5D Klaus Japanese Cherry-Blossom Zen Garden Diorama */}
      <ZenGardenWorld
        t={t}
        phase={phase}
        a1SignP={a1SignP}
        a2SignP={a2SignP}
        b1CabP={b1CabP}
        b1SplashP={b1SplashP}
        b2SteamP={b2SteamP}
        bossPingP={bossPingP}
        lanternLit={lanternLit}
      />

      {/* 2D Bézier Hero Card (Y-axis billboard PlaneGeometry, castShadow OFF + soft contact shadow) */}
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

        {/* C1 ONLY: Crimson comic "beside myself" astral rage copy shaking right BESIDE calm Alex! */}
        {rageAuraP > 0.01 && (
          <mesh
            position={[
              -0.36 * rageAuraP + Math.sin(t * 42) * 0.022,
              1.06 + Math.cos(t * 34) * 0.018,
              -0.14,
            ]}
            rotation={[0, cardYawY, 0]}
            material={rageAuraCard.mat}
            layers={NOINK}
          >
            <planeGeometry args={[1.16, 1.92]} />
          </mesh>
        )}
      </group>

      {/* Hero-locked dynamic DOF focus -> razor-sharp Alex + soft sakura depth */}
      <PostStack
        focus={heroFocusDist}
        cInf={2.0}
        bloomIntensity={phase === "c1" && bossPingP > 0.12 ? 0.16 : 0.13}
        grainSeed={frame}
      />
    </>
  );
};

const VOCAB_BEATS: VocabBeat[] = [
  {
    level: "A1",
    phrase: "ANGRY",
    gloss: "feeling upset or mad",
    clockLabel: "8:00 AM",
    start: T.a1_start,
    end: T.a2_start,
    cardStart: T.a1_start + 0.15,
  },
  {
    level: "A2",
    phrase: "FRUSTRATED",
    gloss: "annoyed and stuck when things keep blocking you",
    clockLabel: "8:15 AM",
    start: T.a2_start,
    end: T.b1_start,
    cardStart: T.a2_start + 0.15,
  },
  {
    level: "B1",
    phrase: "FURIOUS",
    gloss: "extremely angry — pure, loud rage",
    clockLabel: "8:45 AM",
    start: T.b1_start,
    end: T.b2_start,
    cardStart: T.b1_start + 0.15,
  },
  {
    level: "B2",
    phrase: "FUMING",
    gloss: "burning with quiet anger like a boiling kettle",
    clockLabel: "9:00 AM",
    start: T.b2_start,
    end: T.c1_start,
    cardStart: T.b2_start + 0.15,
  },
  {
    level: "C1",
    phrase: "BESIDE MYSELF",
    gloss: "overcome by extreme rage or emotion",
    clockLabel: "9:15 AM",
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

export const Ep02AngryZen: React.FC<EpisodeRenderProps> = ({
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
          toneMappingExposure: 1.08,
        }}
        camera={{ fov: 45, near: 0.1, far: 60, position: [0.85, 1.56, 2.75] }}
      >
        <SceneContent frame={frame} fps={fps} />
      </ThreeCanvas>

      <SelfieViewfinder t={t} />
      <FollowLikePointer t={t} ctaStart={T.cta_start} likeTime={T.cta_like_t} />

      <VocabHud
        episodeCode="EP. 02"
        packCode="PACK #02"
        baseWord="ANGRY"
        hookEnd={T.a1_start}
        outroStart={T.quiz_q_start}
        quizRevealTime={T.quiz_a_start}
        quizQuestion="Which B2 word means burning with silent anger like a boiling kettle?"
        quizAnswer="FUMING!"
        quizAnswerLevel="B2"
        outroCtaLabel="FOLLOW & LIKE FOR MORE VIDEOS!"
        beats={VOCAB_BEATS}
      />

      {subtitles && <Subtitles words={WORDS} position="bottom" maxWordsPerLine={4} />}
      <SafeZones mode={safeZone} />
    </AbsoluteFill>
  );
};
