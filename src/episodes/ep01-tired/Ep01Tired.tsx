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
import wordsData from "../../../episodes/ep01-tired/voice/words.json";
import timelineData from "../../../episodes/ep01-tired/voice/timeline.json";
import { ALEX_FRESH_CFG, ALEX_WRECKED_CFG } from "./cast";
import { OfficeWorld, type WorkdayPhase } from "./OfficeWorld";

export const EP01_TIRED_FRAMES = timelineData.total_frames;
const WORDS = wordsData as WordTiming[];
const T = timelineData;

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
  g.addColorStop(0, "rgba(18, 12, 28, 0.88)");
  g.addColorStop(0.55, "rgba(18, 12, 28, 0.42)");
  g.addColorStop(1, "rgba(18, 12, 28, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getPhase(t: number): WorkdayPhase {
  if (t < T.a1_start) return "hook";
  if (t < T.a2_start) return "a1";
  if (t < T.b1_start) return "a2";
  if (t < T.b2_start) return "b1";
  if (t < T.c1_start) return "b2";
  if (t < T.quiz_q_start) return "c1";
  return "outro";
}

function getCamPose(t: number, phase: WorkdayPhase): CamPose {
  // Elevated look.y (~1.48-1.56) places Alex cleanly in the open mid-frame (y ~ 36%-64%)
  // with ZERO overlap from the top VocabHud or bottom Subtitles!
  if (phase === "hook") {
    const sp = smoothstep(rangeP(t, 0, T.a1_start));
    return {
      pos: [lerp(1.02, 0.56, sp), lerp(1.66, 1.54, sp), lerp(2.85, 2.32, sp)],
      look: [lerp(-0.10, -0.02, sp), lerp(1.48, 1.50, sp), -0.35],
      fov: 46,
    };
  }
  if (phase === "a1") {
    const sp = smoothstep(rangeP(t, T.a1_start, T.a2_start));
    return {
      pos: [lerp(0.82, 0.52, sp), lerp(1.56, 1.50, sp), lerp(2.45, 2.20, sp)],
      look: [-0.08, 1.52, -0.35],
      fov: 45,
    };
  }
  if (phase === "a2") {
    const sp = smoothstep(rangeP(t, T.a2_start, T.b1_start));
    return {
      pos: [lerp(-0.74, -0.46, sp), lerp(1.54, 1.48, sp), lerp(2.35, 2.12, sp)],
      look: [0.06, 1.50, -0.30],
      fov: 45,
    };
  }
  if (phase === "b1") {
    const sp = smoothstep(rangeP(t, T.b1_start, T.b2_start));
    // Oblique left high-3/4 angle showcasing the heavy folder stack slamming onto the right desk!
    return {
      pos: [lerp(-0.92, -0.62, sp), lerp(1.72, 1.54, sp), lerp(2.58, 2.26, sp)],
      look: [lerp(0.16, 0.08, sp), 1.48, -0.22],
      fov: 46,
    };
  }
  if (phase === "b2") {
    const sp = smoothstep(rangeP(t, T.b2_start, T.c1_start));
    // Late-night oblique right-3/4 shot showing coffee mugs, night window glimpse & jittering Alex!
    return {
      pos: [lerp(0.84, 0.56, sp), lerp(1.54, 1.48, sp), lerp(2.32, 2.04, sp)],
      look: [-0.05, 1.50, -0.32],
      fov: 44,
    };
  }
  if (phase === "c1") {
    const bossPingT = T.c1_start + 3.5;
    const bossCutEnd = T.c1_start + 6.4;
    if (t >= bossPingT && t < bossCutEnd) {
      // Crisp oblique punch-in framing BOTH the "BOSS: Quick call?" laptop screen AND shocked Alex!
      const sp = smoothstep(rangeP(t, bossPingT, bossCutEnd));
      return {
        pos: [lerp(0.68, 0.48, sp), lerp(1.48, 1.42, sp), lerp(2.14, 1.92, sp)],
        look: [lerp(-0.10, -0.12, sp), lerp(1.42, 1.40, sp), -0.22],
        fov: 44,
      };
    }
    const sp = smoothstep(rangeP(t, T.c1_start, T.quiz_q_start));
    return {
      pos: [lerp(-0.68, -0.38, sp), lerp(1.52, 1.46, sp), lerp(2.26, 1.98, sp)],
      look: [0.02, 1.50, -0.32],
      fov: 44,
    };
  }
  // Outro: clean hero framing with ample headroom below the Recall Quiz card!
  const sp = smoothstep(rangeP(t, T.quiz_q_start, T.total_dur));
  return {
    pos: [lerp(0.68, 0.42, sp), lerp(1.58, 1.54, sp), lerp(2.52, 2.26, sp)],
    look: [0.0, 1.56, -0.32],
    fov: 45,
  };
}

const SceneContent: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const t = frame / fps;
  const { camera, scene } = useThree();

  const phase = getPhase(t);

  // Two 2D Bézier character cards: fresh morning Alex -> heavy under-eye late-night Alex
  const freshCard = useMemo(() => createLiveCharCard(ALEX_FRESH_CFG, 0.10, false), []);
  const wreckedCard = useMemo(() => createLiveCharCard(ALEX_WRECKED_CFG, 0.10, false), []);
  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      freshCard.dispose();
      wreckedCard.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
    };
  }, [freshCard, wreckedCard, shadowMat]);

  // Mood & atmosphere escalation from 9:00 AM -> 3:00 AM -> Warm Outro
  const moodMap: Record<WorkdayPhase, KlausMood> = {
    hook: "living_room",
    a1: "day_yard",
    a2: "living_room",
    b1: "snow_dusk",
    b2: "cold_shock",
    c1: "pipe_dark",
    outro: "golden_street",
  };
  setKlausMood(moodMap[phase]);

  const fogHexMap: Record<WorkdayPhase, string> = {
    hook: "#2e2a2c",
    a1: "#3a4552",
    a2: "#383432",
    b1: "#2a2238",
    b2: "#121a33",
    c1: "#0c1226",
    outro: "#2b211a",
  };
  const fogHex = fogHexMap[phase];
  scene.background = new THREE.Color(fogHex);
  scene.fog = new THREE.FogExp2(fogHex, phase === "c1" || phase === "b2" ? 0.022 : 0.014);

  const camPose = getCamPose(t, phase);
  applyCamPose(camera as THREE.PerspectiveCamera, camPose);
  const camPos: [number, number, number] = camPose.pos;

  // Exact camera-to-hero focus distance along view axis so Alex is 100% razor-sharp on every frame!
  const heroPos: [number, number, number] = [0.02, 0.0, -0.44];
  const heroView = autoViewFromCamera(heroPos, 0, camPos);
  const cardYawY = Math.atan2(camPos[0] - heroPos[0], camPos[2] - heroPos[2]);
  const ldx = camPose.look[0] - camPos[0];
  const ldy = camPose.look[1] - camPos[1];
  const ldz = camPose.look[2] - camPos[2];
  const lLen = Math.max(1e-4, Math.hypot(ldx, ldy, ldz));
  const heroFocusDist = Math.max(
    0.8,
    ((heroPos[0] - camPos[0]) * ldx +
      (1.48 - camPos[1]) * ldy +
      (heroPos[2] - camPos[2]) * ldz) /
      lLen
  );

  // Emotion-aware multi-viseme lip-sync driven directly by words.json timestamps
  const speechMood =
    phase === "hook"
      ? 0.05
      : phase === "a1"
      ? -0.15
      : phase === "a2"
      ? -0.45
      : phase === "b1"
      ? -0.65
      : phase === "b2"
      ? -0.55
      : phase === "c1"
      ? -0.75
      : 0.65;
  const lip = sampleLipSync(WORDS, t, speechMood);

  let expr: ModernExpr = "neutral";
  let armPose: ArmPose = "idle";
  let sweat = false;
  let tremble = 0;
  let allowLipSync = true;

  if (phase === "hook") {
    expr = t > 2.4 ? "warm_smirk" : "deadpan";
    armPose = t > 1.8 ? "point" : "hips";
  } else if (phase === "a1") {
    expr = "deadpan";
    armPose = "hold_mug";
  } else if (phase === "a2") {
    expr = "sad_plead";
    armPose = "hold_mug";
  } else if (phase === "b1") {
    const dropHit = T.b1_start + 2.5;
    if (t >= dropHit && t < dropHit + 0.9) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      allowLipSync = false;
    } else if (t >= dropHit + 0.9 && t < dropHit + 3.6) {
      expr = "sad_plead";
      armPose = "plead";
    } else {
      expr = "deadpan";
      armPose = "idle";
    }
  } else if (phase === "b2") {
    sweat = true;
    tremble = 0.36;
    expr = "nervous";
    armPose = "hold_mug";
  } else if (phase === "c1") {
    const bossPingT = T.c1_start + 3.5;
    sweat = true;
    tremble = 0.44;
    if (t < bossPingT) {
      expr = "sad_plead";
      armPose = "idle";
    } else if (t < bossPingT + 1.3) {
      expr = "shock";
      armPose = "plead";
      allowLipSync = false;
    } else {
      expr = "angry_panic";
      armPose = "shove_both";
    }
  } else {
    // Outro: quiz & playful confident reveal!
    const revealed = t >= T.quiz_a_start;
    expr = revealed ? "eager_grin" : "warm_smirk";
    armPose = revealed ? "point" : "hips";
  }

  const activeMouthShape = allowLipSync && lip.speaking ? lip.mouthShape : undefined;
  const mouthOpen = allowLipSync && lip.speaking ? lip.mouthOpen : 0;

  const idlePreset =
    phase === "b2" || phase === "c1"
      ? "nervous"
      : phase === "outro"
      ? "confident"
      : "calm";

  const motion = composeCharMotion(
    idlePersonality(t, idlePreset, 17),
    beatSigh(t - (T.a1_start + 2.2), 1.4, 0.7),
    beatSigh(t - (T.a2_start + 2.4), 1.5, 0.85),
    beatStartle(t - (T.b1_start + 2.48), 0.85, 0.92),
    beatHeadShake(t - (T.b1_start + 4.0), 1.2, 0.65),
    beatDoubleBlink(t - (T.b2_start + 2.1)),
    beatStartle(t - (T.c1_start + 3.55), 0.85, 0.95),
    beatLeanIn(t - (T.c1_start + 5.6), 1.4, 1, 0.72),
    beatNod(t - (T.quiz_a_start + 0.1), 1, 0.8, 0.75)
  );

  const activeCard = phase === "b2" || phase === "c1" ? wreckedCard : freshCard;
  activeCard.update({
    expr,
    armPose,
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

  // Prop escalations synchronized with audio
  const mugCount =
    phase === "hook" || phase === "a1"
      ? 1
      : phase === "a2"
      ? 3
      : phase === "b1"
      ? 5
      : phase === "b2"
      ? 7
      : 9;
  const folderDropP =
    phase === "hook" || phase === "a1" || phase === "a2"
      ? 0
      : phase === "b1"
      ? rangeP(t, T.b1_start + 2.1, T.b1_start + 2.55)
      : 1;
  const bossPingP =
    phase === "c1"
      ? rangeP(t, T.c1_start + 3.5, T.c1_start + 3.85)
      : 0;
  const lampOn = phase === "b1" || phase === "b2" || phase === "c1" || phase === "outro";

  // Lighting colors evolve dramatically from bright 9 AM daylight -> warm 6 PM dusk -> deep cobalt 11 PM / 3 AM night!
  const keyColor =
    phase === "a1" || phase === "hook"
      ? "#fff3d6"
      : phase === "a2"
      ? "#ffe7c2"
      : phase === "b1"
      ? "#ff9b5e"
      : phase === "b2"
      ? "#4a72d6"
      : phase === "c1"
      ? "#3454b5"
      : "#ffd996";
  const keyInt =
    phase === "a1" || phase === "hook"
      ? 2.85
      : phase === "a2"
      ? 2.35
      : phase === "b1"
      ? 1.75
      : phase === "b2"
      ? 0.72
      : phase === "c1"
      ? 0.52
      : 2.35;

  return (
    <>
      {/* Single 2048x2048 shadow-casting directional key light (GPU-SAFE!) */}
      <directionalLight
        position={[-4.5, 6.5, 4.2]}
        intensity={keyInt}
        color={keyColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={18}
      />

      {/* Painterly sky/ground fill bounce */}
      <hemisphereLight
        args={[
          phase === "b2" || phase === "c1" ? "#3654a8" : "#a8d2ff",
          phase === "b2" || phase === "c1" ? "#1e162e" : "#8c5c3e",
          phase === "c1" ? 0.34 : phase === "b2" ? 0.44 : 1.05,
        ]}
      />

      {/* Non-shadow warm desk lamp bounce pointLight (calibrated so face stays crisp, never bloom-washed!) */}
      <pointLight
        position={[-0.78, 1.38, 0.16]}
        color="#ffaa4c"
        intensity={lampOn ? (phase === "c1" ? 3.2 : phase === "b2" ? 3.6 : 4.0) : 0.45}
        distance={4.6}
        decay={2}
      />

      {/* Non-shadow cool laptop / dramatic red Boss Ping bounce light (vivid color, crisp character ink!) */}
      <pointLight
        position={[-0.25, 1.15, 0.25]}
        color={phase === "c1" && bossPingP > 0.2 ? "#ff3838" : "#5cb8ff"}
        intensity={
          phase === "c1" && bossPingP > 0.2
            ? 3.1
            : phase === "b2"
            ? 2.2
            : phase === "c1"
            ? 2.0
            : 0.7
        }
        distance={4.4}
        decay={2}
      />

      {/* Painterly 3D Office World */}
      <OfficeWorld
        t={t}
        phase={phase}
        folderDropP={folderDropP}
        bossPingP={bossPingP}
        mugCount={mugCount}
        lampOn={lampOn}
        jitter={phase === "b2" ? 0.8 : phase === "c1" ? 1.0 : 0}
      />

      {/* 2D Bézier Hero Card (Y-axis billboard PlaneGeometry, castShadow OFF + soft contact shadow blob) */}
      <group position={heroPos}>
        <mesh
          position={[0, 1.06, 0]}
          rotation={[0, cardYawY, 0]}
          material={activeCard.mat}
          layers={NOINK}
        >
          <planeGeometry args={[1.30, 2.16]} />
        </mesh>
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} material={shadowMat}>
          <planeGeometry args={[1.05, 0.65]} />
        </mesh>
      </group>

      <PostStack
        focus={heroFocusDist}
        cInf={2.2}
        bloomIntensity={phase === "c1" && bossPingP > 0.2 ? 0.16 : 0.14}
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

export const Ep01Tired: React.FC<EpisodeRenderProps> = ({
  safeZone = "off",
  subtitles = true,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: "#0e1324" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
        camera={{ fov: 44, near: 0.1, far: 60, position: [0.85, 1.56, 2.55] }}
      >
        <SceneContent frame={frame} fps={fps} />
      </ThreeCanvas>

      {/* Reusable English A1->C1 Ladder + Spotlight Phrase Card + Recall Quiz HUD */}
      <VocabHud
        episodeCode="EP. 01"
        packCode="PACK #01"
        baseWord="TIRED"
        hookEnd={T.a1_start}
        outroStart={T.quiz_q_start}
        quizRevealTime={T.quiz_a_start}
        quizQuestion="Which B2 phrase means barely surviving on zero fuel?"
        quizAnswer="RUNNING ON FUMES!"
        quizAnswerLevel="B2"
        beats={VOCAB_BEATS}
      />

      {subtitles && <Subtitles words={WORDS} position="bottom" maxWordsPerLine={4} />}
      <SafeZones mode={safeZone} />
    </AbsoluteFill>
  );
};
