import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { useThree } from "@react-three/fiber";
import { Subtitles } from "../engine/Subtitles";
import { SafeZones } from "../engine/SafeZones";
import { PostStack } from "../engine/PostStack";
import { TopicSlotHook } from "../engine/TopicSlotHook";
import { VocabHud, type VocabBeat } from "../engine/VocabHud";
import { NOINK } from "../engine/ink";
import { autoViewFromCamera, createLiveCharCard } from "../engine/liveChar";
import type { ArmPose, DrawCharOpts, ModernExpr, MouthShape } from "../engine/modernChar";
import { sampleLipSync } from "../engine/lipSync";
import { applyKlausWorldShader, setKlausMood, type KlausMood } from "../engine/klausShade";
import {
  applyCamPose,
  bulletTimeClock,
  handheld,
  hitStopClock,
  jumpCutPunchIn,
  type CamPose,
} from "../engine/camCraft";
import {
  beatDoubleBlink,
  beatHeadShake,
  beatLeanIn,
  beatNod,
  beatSigh,
  beatStartle,
  composeCharMotion,
  idlePersonality,
} from "../engine/charMotion";
import type { EpisodeRenderProps, WordTiming } from "../engine/types";
import wordsData from "../../episodes/ep02-angry-zen-v2/voice/words.json";
import timelineData from "../../episodes/ep02-angry-zen-v2/voice/timeline.json";
import mouthData from "../../episodes/ep02-angry-zen-v2/voice/mouth.json";
import {
  ALEX_RAGE_AURA_CFG,
  ALEX_ZEN_CFG,
  ALEX_ZEN_SHADES_CFG,
} from "./ep02-angry-zen/cast";
import { ZenGardenWorld, type ZenPhase } from "./ep02-angry-zen/ZenGardenWorld";

export const EP02_ANGRY_ZEN_V2_FRAMES = timelineData.total_frames;
const WORDS = wordsData as WordTiming[];
const T = timelineData;
const MOUTH = mouthData as { fps: number; open: number[]; speaking: number[] };

const MOUTH_KERNEL = [0.12, 0.22, 0.32, 0.22, 0.12] as const;

/**
 * Calm, smooth cartoon mouth sampler from real 30fps vocal-formant `MOUTH`:
 * - Hysteresis: only closes to resting face on genuine pauses (>= 4 consecutive silent frames, ~133ms),
 *   eliminating rapid 1-3 frame mouth/expression flicker between consecutive words.
 * - 5-frame Gaussian/triangular smoothing kernel + compressed tasteful jaw range (0.0..0.58, cap 0.62)
 *   so Alex articulates rhythmically with the voice without hyperactive jaw-slamming.
 */
function sampleCalmMouth(frame: number): { open: number; speaking: boolean } {
  const len = MOUTH.open.length;
  if (len === 0) return { open: 0, speaking: false };
  const f = Math.max(0, Math.min(len - 1, frame));

  // Check if `f` sits inside a contiguous silent run of >= 4 frames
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
  const isGenuinePause = silentRun >= 4;
  if (isGenuinePause) {
    return { open: 0, speaking: false };
  }

  let smoothRaw = 0;
  for (let k = -2; k <= 2; k++) {
    const idx = Math.max(0, Math.min(len - 1, f + k));
    smoothRaw += (MOUTH.open[idx] ?? 0) * MOUTH_KERNEL[k + 2];
  }
  const compressed = Math.min(0.62, Math.pow(Math.max(0, Math.min(1, smoothRaw)), 0.85) * 0.58);
  return { open: compressed, speaking: compressed > 0.06 };
}

type V2Phase =
  | "hook"
  | "a1"
  | "a2"
  | "b1"
  | "pivot"
  | "b2"
  | "c1"
  | "tease"
  | "irl";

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

function getPhase(t: number): V2Phase {
  if (t < T.a1_start) return "hook";
  if (t < T.a2_start) return "a1";
  if (t < T.b1_start) return "a2";
  if (t < T.pivot_start) return "b1";
  if (t < T.b2_start) return "pivot";
  if (t < T.c1_start) return "b2";
  if (t < T.tease_start) return "c1";
  if (t < T.irl_start) return "tease";
  return "irl";
}

function toWorldPhase(phase: V2Phase): ZenPhase {
  switch (phase) {
    case "hook":
      return "hook";
    case "a1":
      return "a1";
    case "a2":
      return "a2";
    case "b1":
      return "b1";
    case "pivot":
      return "b1";
    case "b2":
      return "b2";
    case "c1":
      return "c1";
    case "tease":
    case "irl":
      return "outro";
  }
}

/**
 * Interactive 3D Levitating Zen Meditation Stones:
 * Rest peacefully on the raked gravel during Hook..Pivot, tremble as the B2 teapot erupts,
 * levitate & vibrate wildly during C1 ("beside myself"), then drop smoothly back to earth
 * right when Zen calm snaps back at `tease_start`!
 */
const LevitatingZenStones: React.FC<{
  t: number;
  phase: V2Phase;
  b2SteamP: number;
}> = ({ t, phase, b2SteamP }) => {
  const { stoneMat, mossMat } = useMemo(() => {
    const s = new THREE.MeshStandardMaterial({ color: "#767b78", roughness: 0.90 });
    applyKlausWorldShader(s);
    const m = new THREE.MeshStandardMaterial({ color: "#527c44", roughness: 0.88 });
    applyKlausWorldShader(m);
    return { stoneMat: s, mossMat: m };
  }, []);

  useEffect(() => {
    return () => {
      stoneMat.dispose();
      mossMat.dispose();
    };
  }, [stoneMat, mossMat]);

  const stones = useMemo(
    () => [
      { base: [-0.82, 0.13, -0.54] as [number, number, number], s: [0.19, 0.12, 0.17], lift: 0.92, ph: 0.4 },
      { base: [-0.66, 0.09, -0.78] as [number, number, number], s: [0.14, 0.09, 0.13], lift: 1.32, ph: 1.9 },
      { base: [0.76, 0.12, -0.52] as [number, number, number], s: [0.18, 0.12, 0.16], lift: 1.06, ph: 3.1 },
      { base: [0.88, 0.08, -0.22] as [number, number, number], s: [0.14, 0.09, 0.13], lift: 0.78, ph: 4.5 },
    ],
    []
  );

  // Tremble ramps up during B2 steam eruption; full levitation during C1; crisp gravity drop at tease_start!
  const b2Rumble =
    phase === "b2" ? smoothstep(rangeP(t, T.b2_steam_t - 0.8, T.b2_steam_t + 1.0)) * b2SteamP : 0;
  const c1Lift =
    phase === "c1"
      ? 0.25 + 0.75 * smoothstep(rangeP(t, T.c1_ping_t - 0.15, T.c1_ping_t + 0.85))
      : 0;
  const dropBackP =
    phase === "tease" ? 1 - smoothstep(rangeP(t, T.tease_start, T.tease_start + 0.42)) : 0;
  const bounceDrop =
    phase === "tease" && t >= T.tease_start + 0.40 && t < T.tease_start + 0.65
      ? Math.sin(rangeP(t, T.tease_start + 0.40, T.tease_start + 0.65) * Math.PI) * 0.045
      : 0;

  const liftFactor = Math.max(c1Lift, dropBackP);
  const shakeAmt = phase === "c1" ? 0.022 * c1Lift : b2Rumble * 0.012;

  return (
    <group>
      {stones.map((st, idx) => {
        const hoverY =
          liftFactor * (st.lift + Math.sin(t * 3.8 + st.ph) * 0.08) + bounceDrop;
        const jx = shakeAmt * Math.sin(t * 48 + st.ph * 3.1);
        const jz = shakeAmt * Math.cos(t * 43 + st.ph * 2.4);
        const rotX = liftFactor * (Math.sin(t * 2.4 + st.ph) * 0.55);
        const rotZ = liftFactor * (Math.cos(t * 2.1 + st.ph) * 0.48);

        return (
          <group
            key={idx}
            position={[st.base[0] + jx, st.base[1] + hoverY, st.base[2] + jz]}
            rotation={[rotX, st.ph + liftFactor * t * 0.8, rotZ]}
          >
            <mesh
              scale={st.s as [number, number, number]}
              castShadow
              receiveShadow
              material={stoneMat}
            >
              <dodecahedronGeometry args={[1, 1]} />
            </mesh>
            <mesh
              position={[0, st.s[1] * 0.48, 0]}
              scale={[st.s[0] * 0.72, st.s[1] * 0.25, st.s[2] * 0.72]}
              material={mossMat}
            >
              <sphereGeometry args={[1, 10, 8]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

/**
 * Interactive 3D Glowing Handheld Smartphone Prop:
 * Appears right in front of Alex's hands during Mid-Pivot ("at work, yelling gets you fired"),
 * Redacted Tease (typing the 4-word native weapon), and IRL Unlock ("SENT ✓ Per my last email.")!
 */
const HandheldPhoneProp: React.FC<{
  t: number;
  phase: V2Phase;
  heroPos: [number, number, number];
  cardYawY: number;
}> = ({ t, phase, heroPos, cardYawY }) => {
  const visible =
    phase === "pivot" ||
    phase === "tease" ||
    (phase === "irl" && t < T.irl_start + 3.15);

  const res = useMemo(() => {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: "#171c28",
      roughness: 0.32,
      metalness: 0.45,
    });
    applyKlausWorldShader(bodyMat);

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 420;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const screenMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: tex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });

    return { bodyMat, canvas, ctx, tex, screenMat };
  }, []);

  useEffect(() => {
    return () => {
      res.bodyMat.dispose();
      res.tex.dispose();
      res.screenMat.dispose();
    };
  }, [res]);

  if (!visible) return null;

  const { ctx, tex } = res;
  const w = 256;
  const h = 420;
  ctx.clearRect(0, 0, w, h);

  if (phase === "pivot") {
    ctx.fillStyle = "#162133";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(14, 24, w - 28, 60);
    ctx.textAlign = "center";
    ctx.fillStyle = "#111827";
    ctx.font = '900 24px "Arial Black", system-ui, sans-serif';
    ctx.fillText("WORK INBOX", w / 2, 62);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText("TO: DAVE", w / 2, 148);
    ctx.fillStyle = "#94a3b8";
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText("CC: BOSS", w / 2, 186);
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.roundRect(28, 246, w - 56, 72, 16);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = '900 24px "Arial Black", system-ui, sans-serif';
    ctx.fillText("NO YELLING!", w / 2, 290);
  } else if (phase === "tease") {
    ctx.fillStyle = "#131b2b";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f5b83d";
    ctx.fillRect(14, 24, w - 28, 60);
    ctx.textAlign = "center";
    ctx.fillStyle = "#111827";
    ctx.font = '900 23px "Arial Black", system-ui, sans-serif';
    ctx.fillText("REPLY ALL", w / 2, 62);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText("TO: DAVE, BOSS", w / 2, 138);
    ctx.fillStyle = "#262f45";
    ctx.beginPath();
    ctx.roundRect(18, 178, w - 36, 110, 16);
    ctx.fill();
    ctx.fillStyle = "#ffe066";
    ctx.font = '900 28px "Arial Black", system-ui, sans-serif';
    ctx.fillText("[ ██████ ]", w / 2, 244);
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.roundRect(54, 326, w - 108, 56, 28);
    ctx.fill();
    ctx.fillStyle = "#0b1120";
    ctx.font = '900 24px "Arial Black", system-ui, sans-serif';
    ctx.fillText("TYPING...", w / 2, 362);
  } else {
    // IRL Unlock: SENT ✓ Per my last email.
    ctx.fillStyle = "#162421";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(14, 24, w - 28, 64);
    ctx.textAlign = "center";
    ctx.fillStyle = "#082012";
    ctx.font = '900 26px "Arial Black", system-ui, sans-serif';
    ctx.fillText("SENT  ✓", w / 2, 66);
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.roundRect(18, 118, w - 36, 176, 18);
    ctx.fill();
    ctx.fillStyle = "#111827";
    ctx.font = '900 30px "Arial Black", system-ui, sans-serif';
    ctx.fillText('"Per my', w / 2, 186);
    ctx.fillText('last email."', w / 2, 232);
    ctx.fillStyle = "#f59e0b";
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText("CC: BOSS • DAVE", w / 2, 350);
  }
  tex.needsUpdate = true;

  const popP =
    phase === "pivot"
      ? smoothstep(rangeP(t, T.pivot_start, T.pivot_start + 0.25))
      : phase === "tease"
      ? smoothstep(rangeP(t, T.tease_start, T.tease_start + 0.22))
      : 1 - smoothstep(rangeP(t, T.irl_start + 2.85, T.irl_start + 3.15));

  const tapBob =
    phase === "irl" && t < T.irl_start + 0.35
      ? Math.sin(rangeP(t, T.irl_start, T.irl_start + 0.35) * Math.PI) * 0.045
      : Math.sin(t * 3.5) * 0.008;

  const sc = 0.001 + 0.999 * popP;

  return (
    <group
      position={[heroPos[0], 0, heroPos[2]]}
      rotation={[0, cardYawY, 0]}
    >
      <group
        position={[0.24, 1.18 + tapBob, 0.26]}
        rotation={[-0.10, -0.18, 0.05]}
        scale={[sc, sc, sc]}
      >
        <mesh castShadow material={res.bodyMat}>
          <boxGeometry args={[0.17, 0.29, 0.022]} />
        </mesh>
        <mesh position={[0, 0, 0.013]} material={res.screenMat} layers={NOINK}>
          <planeGeometry args={[0.15, 0.25]} />
        </mesh>
      </group>
    </group>
  );
};

const HOOK_ZOOM_START = 2.40;
const HOOK_ZOOM_END = 3.25;

function getCamPose(t: number, phase: V2Phase): CamPose {
  if (phase === "hook") {
    // Close-up phone-selfie opening (0.00-1.85s, face 100% clear) -> smooth cubic pull-back
    // revealing the full sunlit 3D Zen Garden right as "Level 6 doesn't even yell" hands off to A1!
    const rawZ = rangeP(t, HOOK_ZOOM_START, HOOK_ZOOM_END);
    const zoomP =
      rawZ < 0.5 ? 4 * rawZ * rawZ * rawZ : 1 - Math.pow(-2 * rawZ + 2, 3) / 2;
    const swayFade = 1 - zoomP;
    const swayX = Math.sin(t * 2.4) * 0.028 * swayFade;
    const swayY = Math.cos(t * 1.9) * 0.014 * swayFade;

    // Subtle micro-breath on LOCK_TIME (1.40s) so the lock feels tactile without clipping the close-up
    const lockAge = t - T.hook_lock;
    const lockPulse =
      lockAge > 0 && lockAge < 0.42
        ? Math.sin((lockAge / 0.42) * Math.PI) * 0.035 * swayFade
        : 0;

    const driftP = smoothstep(rangeP(t, HOOK_ZOOM_END, T.a1_start));
    const widePos: [number, number, number] = [
      lerp(-0.68, -0.44, driftP),
      lerp(1.54, 1.48, driftP),
      lerp(2.86, 2.54, driftP),
    ];
    const wideLook: [number, number, number] = [lerp(0.02, -0.04, driftP), 1.44, -0.28];

    return {
      pos: [
        lerp(0.06 + swayX, widePos[0], zoomP),
        lerp(1.54 + swayY, widePos[1], zoomP),
        lerp(0.88 - lockPulse, widePos[2], zoomP),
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
      pos: [lerp(0.66, 0.44, sp), lerp(1.52, 1.46, sp), lerp(2.74, 2.52, sp)],
      look: [-0.14, 1.42, -0.24],
      fov: 46,
    };
  }

  if (phase === "a2") {
    const sp = smoothstep(rangeP(t, T.a2_start, T.b1_start));
    return {
      pos: [lerp(0.56, 0.36, sp), lerp(1.50, 1.46, sp), lerp(2.74, 2.52, sp)],
      look: [-0.14, 1.42, -0.24],
      fov: 46,
    };
  }

  if (phase === "b1") {
    const sp = smoothstep(rangeP(t, T.b1_start, T.pivot_start));
    const basePos: [number, number, number] = [
      lerp(0.64, 0.40, sp),
      lerp(1.52, 1.44, sp),
      lerp(2.76, 2.50, sp),
    ];
    const look: [number, number, number] = [-0.14, 1.38, -0.20];

    // Rhythmic 3-step Godard jumpCutPunchIn right on b1_splash_t ("splashes your jacket. I was furious!")
    const splashLocal = t - T.b1_splash_t;
    let zoomMul = 1.0;
    if (splashLocal >= 0 && splashLocal < 2.45) {
      const jc = jumpCutPunchIn(splashLocal, [0.48, 1.15], [1.06, 1.18, 1.30]);
      zoomMul = jc.zoom;
    } else if (splashLocal >= 2.45 && splashLocal < 3.15) {
      zoomMul = lerp(1.30, 1.0, smoothstep(rangeP(splashLocal, 2.45, 3.15)));
    }

    const dx = basePos[0] - look[0];
    const dy = basePos[1] - look[1];
    const dz = basePos[2] - look[2];
    const inv = 1 / zoomMul;
    return {
      pos: [look[0] + dx * inv, look[1] + dy * inv, look[2] + dz * inv],
      look: [look[0], lerp(look[1], 1.44, (zoomMul - 1) * 2.2), look[2]],
      fov: 46,
    };
  }

  if (phase === "pivot") {
    // Mid-video stakes pivot: focused push-in on Alex holding glowing phone
    const sp = smoothstep(rangeP(t, T.pivot_start, T.b2_start));
    const hh = handheld(t, 0.009, 0.85);
    return {
      pos: [
        lerp(-0.34, -0.18, sp) + hh[0],
        lerp(1.50, 1.46, sp) + hh[1],
        lerp(2.38, 2.18, sp),
      ],
      look: [0.02, 1.45, -0.34],
      fov: 44,
    };
  }

  if (phase === "b2") {
    const sp = smoothstep(rangeP(t, T.b2_start, T.c1_start));
    const steamShake =
      t >= T.b2_steam_t && t < T.c1_start
        ? Math.exp(-(t - T.b2_steam_t) * 1.1) * 0.014
        : 0;
    return {
      pos: [
        lerp(0.64, 0.38, sp) + Math.sin(t * 42) * steamShake,
        lerp(1.48, 1.42, sp) + Math.cos(t * 37) * steamShake,
        lerp(2.68, 2.42, sp),
      ],
      look: [-0.12, 1.38, -0.22],
      fov: 46,
    };
  }

  if (phase === "c1") {
    const pingT = T.c1_ping_t;
    const btStart = T.c1_ping_t + 1.85;
    if (t >= btStart) {
      // Bullet-time orbital arc sweeping smoothly around calm Alex + crimson astral rage clone + red Boss Phone!
      const orbitP = smoothstep(rangeP(t, btStart, T.tease_start));
      const az = lerp(-0.16, 0.24, orbitP);
      const dist = lerp(3.02, 2.74, orbitP);
      const target: [number, number, number] = [0.02, 1.40, -0.24];
      return {
        pos: [
          target[0] + Math.sin(az) * dist,
          lerp(1.46, 1.54, orbitP),
          target[2] + Math.cos(az) * dist,
        ],
        look: target,
        fov: 48,
        roll: Math.sin(orbitP * Math.PI) * 0.025,
      };
    }
    if (t >= pingT) {
      const sp = smoothstep(rangeP(t, pingT, btStart));
      return {
        pos: [lerp(-0.48, -0.44, sp), lerp(1.48, 1.46, sp), lerp(3.04, 2.98, sp)],
        look: [0.02, 1.40, -0.24],
        fov: 48,
      };
    }
    const sp = smoothstep(rangeP(t, T.c1_start, pingT));
    return {
      pos: [lerp(-0.48, -0.34, sp), lerp(1.50, 1.46, sp), lerp(2.90, 2.72, sp)],
      look: [0.02, 1.42, -0.26],
      fov: 47,
    };
  }

  if (phase === "tease") {
    // Instant snap to hyper-calm centered golden Zen framing as Alex raises phone
    const sp = smoothstep(rangeP(t, T.tease_start, T.irl_start));
    const hh = handheld(t, 0.006, 0.7);
    return {
      pos: [
        lerp(0.24, 0.14, sp) + hh[0],
        lerp(1.48, 1.46, sp) + hh[1],
        lerp(2.58, 2.38, sp),
      ],
      look: [0.0, 1.44, -0.34],
      fov: 45,
    };
  }

  // IRL Payoff: serene golden sakura Zen garden, slow confident glide-in on sinister-grin Alex
  const sp = smoothstep(rangeP(t, T.irl_start, T.total_s));
  const hh = handheld(t, 0.006, 0.65);
  return {
    pos: [
      lerp(-0.32, -0.18, sp) + hh[0],
      lerp(1.48, 1.45, sp) + hh[1],
      lerp(2.54, 2.32, sp),
    ],
    look: [0.0, 1.44, -0.34],
    fov: 45,
  };
}

const SceneContent: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const t = frame / fps;
  const { camera, scene } = useThree();
  const phase = getPhase(t);
  const worldPhase = toWorldPhase(phase);

  // Dual-clock time remapping:
  // 1) hitStopClock micro-freezes world on pivot_start ("Textbook anger stops here") and "fired."
  const hs = hitStopClock(
    frame,
    [Math.round(T.pivot_start * fps), Math.round(T.pivot_phrase * fps)],
    4
  );
  const hsTime = hs.worldFrame / fps;

  // 2) bulletTimeClock slows/freezes world motion during C1 astral rage climax while camera orbits smoothly!
  const bt = bulletTimeClock(hsTime, T.c1_ping_t + 1.85, 2.0, 0.25);
  const worldT = phase === "c1" ? bt.worldTime : hsTime;

  const zenCard = useMemo(() => createLiveCharCard(ALEX_ZEN_CFG, 0.10, false), []);
  const shadesCard = useMemo(() => createLiveCharCard(ALEX_ZEN_SHADES_CFG, 0.10, false), []);
  const rageAuraCard = useMemo(() => {
    const card = createLiveCharCard(ALEX_RAGE_AURA_CFG, 0.10, false);
    card.mat.transparent = true;
    card.mat.opacity = 0.68;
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

  const moodMap: Record<V2Phase, KlausMood> = {
    hook: "day_yard",
    a1: "day_yard",
    a2: "golden_street",
    b1: "cozy_cafe",
    pivot: "cozy_cafe",
    b2: "snow_dusk",
    c1: "pipe_dark",
    tease: "golden_miracle",
    irl: "golden_miracle",
  };
  setKlausMood(moodMap[phase]);

  const fogHexMap: Record<V2Phase, string> = {
    hook: "#c8dff5",
    a1: "#c8dff5",
    a2: "#b8daf2",
    b1: "#d68473",
    pivot: "#c27874",
    b2: "#472c5c",
    c1: "#101a3d",
    tease: "#d4e0f2",
    irl: "#c5d9f0",
  };
  const fogHex = fogHexMap[phase];
  scene.background = new THREE.Color(fogHex);
  scene.fog = new THREE.FogExp2(fogHex, phase === "c1" || phase === "b2" ? 0.017 : 0.008);

  const camPose = getCamPose(t, phase);
  applyCamPose(camera as THREE.PerspectiveCamera, camPose);
  const camPos: [number, number, number] = camPose.pos;

  const heroPos: [number, number, number] = [0.0, 0.0, -0.38];
  const heroView = autoViewFromCamera(heroPos, 0, camPos);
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

  // Keep Alex razor-sharp from Frame 0 in close-up phone-selfie framing
  const hookDofCInf = 2.0;

  const speechMood =
    phase === "hook"
      ? 0.45
      : phase === "a1"
      ? 0.15
      : phase === "a2"
      ? -0.15
      : phase === "b1"
      ? -0.50
      : phase === "pivot"
      ? -0.20
      : phase === "b2"
      ? -0.60
      : phase === "c1"
      ? -0.75
      : phase === "tease"
      ? 0.25
      : 0.65;
  const lip = sampleLipSync(WORDS, t, speechMood);

  // Calm 5-frame smoothed vocal-formant mouth envelope with 4-frame silence hysteresis
  const calmMouth = sampleCalmMouth(frame);
  const audioOpen = calmMouth.open;
  const audioSpeaking = calmMouth.speaking;
  const isA2Sigh =
    phase === "a2" && t >= T.a2_sigh_start && t <= T.a2_sigh_end;

  // Steady, readable per-beat expressions & arm poses (ZERO per-frame audio-threshold strobing!)
  let expr: ModernExpr = "warm_smirk";
  let armPose: ArmPose = "hips";
  let actionPhase = 0.5;
  let sweat = false;
  let tremble = 0;
  let allowLipSync = true;

  if (phase === "hook") {
    expr = t >= T.hook_lock + 0.03 ? "eager_grin" : "warm_smirk";
    armPose = t >= HOOK_ZOOM_START + 0.35 ? "point" : "hips";
  } else if (phase === "a1") {
    expr = t >= T.a1_phrase + 2.1 && t < T.a1_end - 1.2 ? "angry_scowl" : "warm_smirk";
    armPose = t >= T.a1_end - 1.3 ? "point" : "hips";
  } else if (phase === "a2") {
    // Expressive eyes-closed exhale during the preserved ElevenLabs [sighs] breath
    expr = isA2Sigh ? "eyes_closed" : "deadpan";
    armPose = "idle";
  } else if (phase === "b1") {
    const splashT = T.b1_splash_t;
    if (t >= splashT && t < splashT + 0.85) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      allowLipSync = false;
    } else if (t >= splashT + 0.85 && t < splashT + 3.2) {
      expr = "angry_scowl";
      armPose = "hips";
      sweat = true;
    } else {
      expr = "deadpan";
      armPose = "hips";
    }
  } else if (phase === "pivot") {
    // Mid-video stakes pivot: Alex holds glowing smartphone with sharp knowing gaze
    expr = "suspicious";
    armPose = "hold_phone";
  } else if (phase === "b2") {
    const erupting = t >= T.b2_steam_t - 0.55;
    sweat = erupting;
    tremble = erupting ? 0.16 : 0;
    expr = erupting ? "angry_scowl" : "deadpan";
    armPose = t > T.b2_start + 3.0 ? "hips" : "idle";
  } else if (phase === "c1") {
    const pingT = T.c1_ping_t;
    if (t < pingT) {
      expr = "deadpan";
      armPose = "idle";
    } else if (t < pingT + 0.90) {
      expr = "shock";
      armPose = "plead";
      sweat = true;
      allowLipSync = false;
    } else {
      // Steady, appealing controlled cartoon scowl while crimson rage aura explodes beside him (zero strobing!)
      expr = "angry_scowl";
      armPose = "hips";
      sweat = true;
    }
  } else if (phase === "tease") {
    // Instant snap to eerie golden calm + glowing phone in hand
    expr = t >= T.tease_phrase ? "sinister_grin" : "suspicious";
    armPose = "hold_phone";
  } else {
    // IRL Payoff: calm send tap on glowing phone -> serene tea-holding composure with sinister_grin
    expr = "sinister_grin";
    if (t < T.irl_start + 3.1) {
      armPose = "hold_phone";
      actionPhase = rangeP(t, T.irl_start, T.irl_start + 1.2);
    } else {
      armPose = "hold_coffee";
      actionPhase = (t * 0.8) % 1;
    }
  }

  // Calm, cohesive 2D cartoon lip-sync:
  // - Genuine pauses (>= 4 silent frames) -> resting closed expression (`activeMouthShape = undefined`)
  // - Preserved A2 `[sighs]` -> soft rounded exhale (`open ~ 0.12..0.18`)
  // - Speech -> 35% softened viseme flavor + 65% clean neutral cartoon oval/smile, fvBite disabled
  let activeMouthShape: MouthShape | undefined;
  let mouthOpen = 0;

  if (isA2Sigh) {
    const sighOpen = Math.min(0.20, Math.max(0.08, (MOUTH.open[Math.min(MOUTH.open.length - 1, Math.max(0, frame))] ?? 0.14)));
    mouthOpen = sighOpen;
    activeMouthShape = {
      open: sighOpen,
      width: 0.78,
      round: 0.78,
      teeth: 0,
      fvBite: 0,
      mood: -0.35,
    };
  } else if (allowLipSync && audioSpeaking && audioOpen > 0.06) {
    mouthOpen = audioOpen;
    const base = lip.mouthShape;
    const vW = base?.width ?? 1.0;
    const vR = base?.round ?? 0.24;
    const vT = base?.teeth ?? 0.32;
    const calmWidth = 0.96 * 0.65 + Math.max(0.76, Math.min(1.14, vW)) * 0.35;
    const calmRound = 0.28 * 0.65 + Math.max(0.10, Math.min(0.68, vR)) * 0.35;
    const calmTeeth = Math.min(0.52, (0.28 * 0.65 + vT * 0.35) * Math.min(1, audioOpen / 0.28));
    const calmMood = Math.max(-0.42, Math.min(0.42, speechMood * 0.60));
    activeMouthShape = {
      open: audioOpen,
      width: calmWidth,
      round: calmRound,
      teeth: calmTeeth,
      fvBite: 0,
      mood: calmMood,
    };
  }

  const idlePreset =
    phase === "b2"
      ? "nervous"
      : phase === "hook" || phase === "a1" || phase === "irl"
      ? "confident"
      : "calm";

  const motion = composeCharMotion(
    idlePersonality(worldT, idlePreset, 47),
    beatNod(t - (T.hook_lock + 0.06), 1, 0.75, 0.58),
    beatSigh(t - T.a2_sigh_start, 0.75, 0.85),
    beatStartle(t - T.b1_splash_t, 0.8, 0.85),
    beatHeadShake(t - (T.b1_splash_t + 1.35), 1.15, 0.55),
    beatLeanIn(t - (T.pivot_start + 0.25), 1.2, 1, 0.48),
    beatDoubleBlink(t - (T.b2_start + 2.4)),
    beatStartle(t - (T.c1_ping_t + 0.02), 0.85, 0.90),
    beatNod(t - (T.irl_start + 0.12), 1, 0.85, 0.68),
    beatLeanIn(t - (T.irl_start + 3.4), 1.5, 1, 0.42)
  );

  // Relaxed Zen shades throughout close-up selfie hook -> expressive eyes from A1 through IRL
  const activeCard = phase === "hook" ? shadesCard : zenCard;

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

  // C1 ONLY: Crimson "beside myself" astral rage silhouette stays at PEAK intensity until exact tease_start snap-off!
  const rageAuraP =
    phase === "c1" && t >= T.c1_ping_t + 0.25
      ? smoothstep(rangeP(t, T.c1_ping_t + 0.25, T.c1_ping_t + 0.75))
      : 0;
  if (rageAuraP > 0.01) {
    rageAuraCard.mat.opacity = 0.72 * rageAuraP;
    rageAuraCard.update({
      expr: "furious_shout",
      armPose: "shove_both",
      actionPhase: (t * 2.6) % 1,
      posture: "standing",
      view: heroView.view,
      facing: heroView.facing,
      walkPhase: 0,
      sweat: true,
      tremble: 0.96,
      cameraYaw: heroView.cameraYaw,
      cameraPitch: heroView.cameraPitch,
      bodyLean: -0.14 + Math.sin(t * 28) * 0.06,
      headTilt: Math.cos(t * 22) * 0.10,
    } satisfies DrawCharOpts);
  }

  // Beat-exclusive world prop progress values
  const a1SignP =
    phase === "a1" ? smoothstep(rangeP(t, T.a1_start + 0.20, T.a1_start + 0.65)) : 0;
  const a2SignP =
    phase === "a2" ? smoothstep(rangeP(t, T.a2_start + 0.20, T.a2_start + 0.65)) : 0;
  const b1CabP =
    phase === "b1" ? smoothstep(rangeP(t, T.b1_start + 0.45, T.b1_splash_t + 0.20)) : 0;
  const b1SplashP =
    phase === "b1" ? rangeP(t, T.b1_splash_t - 0.10, T.b1_splash_t + 0.95) : 0;
  // B2 teapot simmers early, then erupts vigorously right at b2_steam_t (42.144s)!
  const b2SteamP =
    phase === "b2"
      ? 0.45 * smoothstep(rangeP(t, T.b2_start + 0.35, T.b2_start + 1.25)) +
        0.55 * smoothstep(rangeP(t, T.b2_steam_t - 0.35, T.b2_steam_t + 0.45))
      : 0;
  const bossPingP =
    phase === "c1" ? rangeP(t, T.c1_ping_t - 0.12, T.c1_ping_t + 0.28) : 0;
  const lanternLit =
    phase === "b2" || phase === "c1" || phase === "tease" || phase === "irl";

  // Kyoto daylight -> golden sunset -> indigo twilight -> eerie hyper-calm sakura golden sunrise!
  const keyColor =
    phase === "hook" || phase === "a1"
      ? "#fff7ed"
      : phase === "a2"
      ? "#fff2d8"
      : phase === "b1" || phase === "pivot"
      ? "#ffab6b"
      : phase === "b2"
      ? "#e87872"
      : phase === "c1"
      ? "#4a6cd4"
      : "#ffe5bd";
  const keyInt =
    phase === "hook" || phase === "a1"
      ? 2.68
      : phase === "a2"
      ? 2.50
      : phase === "b1"
      ? 2.15
      : phase === "pivot"
      ? 1.75
      : phase === "b2"
      ? 1.15
      : phase === "c1"
      ? 0.62
      : 2.45;

  const lanternFlicker = lanternLit ? 3.4 + Math.sin(worldT * 11) * 0.30 : 0;
  const phoneGlowActive =
    phase === "pivot" ||
    phase === "tease" ||
    (phase === "irl" && t < T.irl_start + 3.2);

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

      {/* Non-shadow warm glowing Stone Garden Lantern bounce light */}
      <pointLight
        position={[1.08, 1.24, -1.05]}
        color="#ffaa4c"
        intensity={lanternFlicker}
        distance={5.6}
        decay={2}
      />

      {/* Non-shadow vivid RED C1 Boss Email phone light / handheld glowing phone bounce */}
      <pointLight
        position={phoneGlowActive ? [0.18, 1.28, 0.22] : [0.58, 0.96, 0.36]}
        color={
          phase === "c1" && bossPingP > 0.12
            ? "#ff2e42"
            : phoneGlowActive
            ? "#a6e6ff"
            : "#ffe6cc"
        }
        intensity={
          phase === "c1" && bossPingP > 0.12
            ? 3.2
            : phoneGlowActive
            ? 1.55
            : phase === "b2" || phase === "c1"
            ? 0.85
            : 0.35
        }
        distance={4.5}
        decay={2}
      />

      {/* Full Stylized 2.5D Klaus Japanese Cherry-Blossom Zen Garden Diorama */}
      <ZenGardenWorld
        t={worldT}
        phase={worldPhase}
        a1SignP={a1SignP}
        a2SignP={a2SignP}
        b1CabP={b1CabP}
        b1SplashP={b1SplashP}
        b2SteamP={b2SteamP}
        bossPingP={bossPingP}
        lanternLit={lanternLit}
      />

      {/* Beat-synced Levitating Zen Stones (tremble in B2 -> hover in C1 -> drop cleanly at tease_start!) */}
      <LevitatingZenStones t={worldT} phase={phase} b2SteamP={b2SteamP} />

      {/* Interactive 3D Glowing Handheld Smartphone (Mid-Pivot, Redacted Tease & IRL Send) */}
      <HandheldPhoneProp t={t} phase={phase} heroPos={heroPos} cardYawY={cardYawY} />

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

        {/* C1 ONLY: Crimson comic "beside myself" astral rage copy vibrating beside calm Alex! */}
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

      {/* Hero-locked dynamic DOF focus -> bright readable Zen garden on f0 -> razor-sharp hero */}
      <PostStack
        focus={heroFocusDist}
        cInf={hookDofCInf}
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
    end: T.pivot_start,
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
    end: T.tease_start,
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
    width: 42,
    height: 42,
    borderColor: "rgba(255, 255, 255, 0.78)",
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
      <div style={corner({ top: 530, left: 48 }, { borderTopWidth: 4.5, borderLeftWidth: 4.5, borderTopLeftRadius: 10 })} />
      <div style={corner({ top: 530, right: 48 }, { borderTopWidth: 4.5, borderRightWidth: 4.5, borderTopRightRadius: 10 })} />
      <div style={corner({ bottom: 260, left: 48 }, { borderBottomWidth: 4.5, borderLeftWidth: 4.5, borderBottomLeftRadius: 10 })} />
      <div style={corner({ bottom: 260, right: 48 }, { borderBottomWidth: 4.5, borderRightWidth: 4.5, borderBottomRightRadius: 10 })} />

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
          backgroundColor: "rgba(12, 18, 30, 0.62)",
          border: "1.5px solid rgba(255,255,255,0.26)",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontWeight: 800,
          fontSize: 21,
          letterSpacing: "0.08em",
          color: "#ffffff",
        }}
      >
        <span
          style={{
            width: 13,
            height: 13,
            borderRadius: "50%",
            backgroundColor: "#ef4444",
            boxShadow: "0 0 10px #ef4444",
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
          backgroundColor: "rgba(12, 18, 30, 0.54)",
          border: "1.5px solid rgba(255,255,255,0.24)",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontWeight: 800,
          fontSize: 19,
          color: "#ffe24a",
        }}
      >
        FRONT CAM • 1x
      </div>
    </div>
  );
};

export const Ep02AngryZenV2: React.FC<EpisodeRenderProps> = ({
  safeZone = "off",
  subtitles = true,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const t = frame / fps;

  const isIrlUnlocked = t >= T.irl_start;
  // Keep IRL 🔒 calm/quiet during 0..29s; pulse right on cue at pivot_irl_tease_t & during redacted tease!
  const isIrlTease =
    (t >= T.pivot_irl_tease_t && t < T.b2_start) ||
    (t >= T.tease_start && t < T.irl_start);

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
        camera={{ fov: 52, near: 0.1, far: 60, position: [0.06, 1.54, 0.88] }}
      >
        <SceneContent frame={frame} fps={fps} />
      </ThreeCanvas>

      {/* Subtle phone-recording front-cam viewfinder corners during close-up opening (0.00 - 2.30s) */}
      <SelfieViewfinder t={t} />

      {/* 6-Tier CEFR + IRL Ladder, Spotlight Cards, Unlocked IRL Card & Silent End Prompt */}
      <VocabHud
        episodeCode="EP. 02"
        packCode="PACK #02-V2"
        baseWord="ANGRY"
        hookEnd={T.a1_start}
        outroStart={999}
        hideHookBanner
        beats={VOCAB_BEATS}
        bonusTier={{
          label: "IRL",
          lockedLabel: "IRL 🔒",
          teaseActive: isIrlTease,
          unlocked: isIrlUnlocked,
          card: {
            phrase: "Per my last email.",
            gloss: "Polite office code for: I'm about to destroy you, Dave.",
            badgeLabel: "IRL • REAL LIFE",
            startSec: T.irl_start,
          },
        }}
        endPrompt={{
          text: "Your level? A1–IRL 👇",
          startSec: T.total_s - 3.0,
          endSec: T.total_s,
        }}
      />

      {/* Inline Subtitle-Zone Word Spinner (0.00 - 2.55s, hands off seamlessly into Subtitles at same Y) */}
      <TopicSlotHook
        targetId="angry"
        leadInText="STOP SAYING THIS WORD..."
        exitStart={2.35}
        exitDur={0.20}
      />

      {/* Kinetic Subtitles starting cleanly on "Let's upgrade it — A1 to C1." (2.78s) + Redacted Tease */}
      {subtitles && (
        <Subtitles
          words={WORDS}
          position="bottom"
          maxWordsPerLine={4}
          startAfterSec={2.45}
          maskRanges={[
            {
              startSec: T.tease_phrase,
              endSec: T.irl_start,
              label: "[ ████████ ]",
            },
          ]}
        />
      )}

      <SafeZones mode={safeZone} />
    </AbsoluteFill>
  );
};
