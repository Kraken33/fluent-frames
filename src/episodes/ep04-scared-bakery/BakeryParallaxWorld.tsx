import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { staticFile } from "remotion";
import { applyKlausWorldShader } from "../../engine/klausShade";
import {
  BeveledBox,
  createPainterlyTexture,
  createSeededRng,
  DIORAMA_SCALE,
} from "../../engine/diorama";
import { createGlowSpriteTexture } from "../../engine/pbrTextures";
import { NOINK } from "../../engine/ink";
import { ParallaxStage, useStaticTextures } from "../../engine/parallaxStage";
import type { BakerySkyMood, BakeryWorldProps } from "./BakeryWorld";

export type BakeryParallaxStageConfig = {
  /** Curved cyclorama radius in meters (default 7.2 -> back sits at z = centerZ - radius = -6.0) */
  radius?: number;
  /** Cylinder center Z in meters (default 1.2) */
  centerZ?: number;
  /** Horizontal arc span in degrees (default 92) */
  arcDeg?: number;
  /** Source plate aspect ratio W/H (default 16/9) */
  imageAspect?: number;
  /** Observed horizon Y fraction from top of image (default 0.51) */
  horizonY?: number;
  /** Camera eye level in world meters (default 1.45) */
  eyeY?: number;
  /** Fine vertical calibration offset in meters (default 0) */
  yOffset?: number;
  /** Base daylight plate exposure (default 1.0) */
  dayExposure?: number;
  /** Midnight plate exposure (default 0.96) */
  midnightExposure?: number;
  /** Linear Bloom-protection ceiling below 0.85 threshold (default 0.78) */
  bloomCap?: number;
};

export type BakeryParallaxWorldProps = BakeryWorldProps & {
  /** Optional geometry/exposure calibration overrides for A/B tuning */
  stageConfig?: BakeryParallaxStageConfig;
};

const BG_URLS = {
  day: staticFile("episodes/ep04-scared-bakery/bg/day.png"),
  midnight: staticFile("episodes/ep04-scared-bakery/bg/midnight.png"),
} as const;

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

// ---------------------------------------------------------------------------
// Deterministic Procedural Textures (Floor + Diegetic Hero Prop Screens Only)
// ---------------------------------------------------------------------------

function makeCheckeredFloorTex(): THREE.CanvasTexture {
  return createPainterlyTexture({
    width: 512,
    height: 512,
    seed: 4041,
    topColor: "#fff4e4",
    midColor: "#f8eadb",
    bottomColor: "#f2dfcf",
    warmBlotch: "#fffaf0",
    coolBlotch: "#e8c8d4",
    blotchCount: 32,
    blotchAlpha: 0.12,
    paperGrain: 0.032,
    repeatX: 8,
    repeatY: 7,
    overlay: (ctx, w, h, rng) => {
      const cells = 4;
      const cs = w / cells;
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const isPink = (r + c) % 2 === 0;
          const x = c * cs;
          const y = r * cs;
          const jitter = Math.round((rng() - 0.5) * 8);
          ctx.fillStyle = isPink
            ? `rgba(${246 + jitter}, ${205 + jitter}, ${216 + jitter}, 0.84)`
            : `rgba(${255 + Math.min(0, jitter)}, ${247 + jitter}, ${233 + jitter}, 0.86)`;
          ctx.fillRect(x + 3, y + 3, cs - 6, cs - 6);
          ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
          ctx.fillRect(x + 6, y + 6, cs - 12, 8);
        }
      }
      ctx.strokeStyle = "rgba(168, 128, 136, 0.38)";
      ctx.lineWidth = 4;
      for (let i = 0; i <= cells; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cs, 0);
        ctx.lineTo(i * cs, h);
        ctx.moveTo(0, i * cs);
        ctx.lineTo(w, i * cs);
        ctx.stroke();
      }
    },
  });
}

function drawAlarmClockCanvas(
  ctx: CanvasRenderingContext2D,
  t: number,
  isCrashTriggered: boolean
) {
  const w = 512;
  const h = 256;
  ctx.fillStyle = "#0e1326";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = isCrashTriggered ? "#ff4d5a" : "#3a5085";
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  const g = ctx.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, 230);
  g.addColorStop(0, isCrashTriggered ? "rgba(255, 58, 76, 0.24)" : "rgba(255, 82, 82, 0.14)");
  g.addColorStop(1, "rgba(10, 14, 30, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(14, 14, w - 28, h - 28);

  const colonOn = Math.sin(t * 9.5) > -0.25 || isCrashTriggered;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '900 132px "Arial Black", system-ui, sans-serif';
  ctx.fillStyle = isCrashTriggered ? "#ff384c" : "#ff5a66";
  ctx.fillText(colonOn ? "3:00" : "3 00", w * 0.44, h * 0.54);

  ctx.font = '900 44px "Arial Black", system-ui, sans-serif';
  ctx.fillStyle = "#ff9eaa";
  ctx.fillText("AM", w * 0.84, h * 0.62);

  ctx.fillStyle = isCrashTriggered ? "#ffe24a" : "#8ba8e0";
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(isCrashTriggered ? "CRASH!!" : "HOME ALONE", w * 0.5, 42);
}

function drawNoPhoneBadgeCanvas(ctx: CanvasRenderingContext2D, t: number) {
  const w = 512;
  const h = 512;
  ctx.clearRect(0, 0, w, h);

  const pulse = 0.5 + 0.5 * Math.sin(t * 12);
  ctx.fillStyle = "#181d30";
  ctx.beginPath();
  ctx.arc(256, 256, 236, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pulse > 0.5 ? "#ff4757" : "#ff8a5c";
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#f4efe6";
  ctx.strokeStyle = "#3a4664";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(104, 152);
  ctx.quadraticCurveTo(148, 128, 226, 154);
  ctx.quadraticCurveTo(246, 246, 198, 296);
  ctx.quadraticCurveTo(140, 314, 108, 272);
  ctx.quadraticCurveTo(94, 214, 104, 152);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(124, 174);
  ctx.quadraticCurveTo(170, 212, 186, 274);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = "#93c5fd";
  ctx.lineWidth = 7;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.roundRect(274, 118, 112, 188, 18);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#ffe24a";
  ctx.font = '900 84px "Arial Black", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 330, 214);

  ctx.strokeStyle = "#ff3b4e";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(260, 126);
  ctx.lineTo(400, 298);
  ctx.stroke();

  ctx.fillStyle = "#ff3b4e";
  ctx.beginPath();
  ctx.roundRect(82, 344, 348, 74, 20);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = '900 44px "Arial Black", system-ui, sans-serif';
  ctx.fillText("NO PHONE!", 256, 384);
}

function makeStarburstTex(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);

  const spikes = 12;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 116 : 54;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 118);
  g.addColorStop(0, inner);
  g.addColorStop(0.7, outer);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBusSignTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#161c2e";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#ffd659";
  ctx.font = '900 32px "Arial Black", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CITY 04  →", 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Foreground Interactive Café Furniture & Cupcake Primitives (Layer 0 -> InkPass)
// ---------------------------------------------------------------------------

const PastelCupcake: React.FC<{
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  linerMat: THREE.Material;
  frostingMat: THREE.Material;
  cherryMat: THREE.Material;
}> = ({ position, rotation = [0, 0, 0], scale = 1, linerMat, frostingMat, cherryMat }) => (
  <group position={position} rotation={rotation} scale={[scale, scale, scale]}>
    <mesh position={[0, 0.042, 0]} castShadow material={linerMat}>
      <cylinderGeometry args={[0.054, 0.038, 0.084, 12]} />
    </mesh>
    <mesh position={[0, 0.092, 0]} castShadow material={frostingMat}>
      <sphereGeometry args={[0.058, 14, 12]} />
    </mesh>
    <mesh position={[0, 0.132, 0]} castShadow material={frostingMat}>
      <coneGeometry args={[0.044, 0.055, 12]} />
    </mesh>
    <mesh position={[0, 0.165, 0]} material={cherryMat}>
      <sphereGeometry args={[0.017, 10, 10]} />
    </mesh>
  </group>
);

const PastelBistroChair: React.FC<{
  position: [number, number, number];
  rotation?: [number, number, number];
  frameMat: THREE.Material;
  cushionMat: THREE.Material;
}> = ({ position, rotation = [0, 0, 0], frameMat, cushionMat }) => (
  <group position={position} rotation={rotation}>
    {[
      [-0.16, DIORAMA_SCALE.chairHeight * 0.5, 0.15],
      [0.16, DIORAMA_SCALE.chairHeight * 0.5, 0.15],
      [-0.16, DIORAMA_SCALE.chairHeight * 0.5, -0.15],
      [0.16, DIORAMA_SCALE.chairHeight * 0.5, -0.15],
    ].map((lp, idx) => (
      <mesh
        key={idx}
        position={lp as [number, number, number]}
        castShadow
        receiveShadow
        material={frameMat}
      >
        <cylinderGeometry args={[0.02, 0.017, DIORAMA_SCALE.chairHeight, 10]} />
      </mesh>
    ))}
    <mesh position={[0, DIORAMA_SCALE.chairHeight, 0]} castShadow receiveShadow material={frameMat}>
      <cylinderGeometry args={[0.23, 0.22, 0.04, 18]} />
    </mesh>
    <mesh position={[0, DIORAMA_SCALE.chairHeight + 0.032, 0]} castShadow material={cushionMat}>
      <cylinderGeometry args={[0.21, 0.215, 0.036, 18]} />
    </mesh>
    <mesh position={[-0.15, DIORAMA_SCALE.chairHeight + 0.24, -0.18]} castShadow material={frameMat}>
      <cylinderGeometry args={[0.018, 0.018, 0.46, 10]} />
    </mesh>
    <mesh position={[0.15, DIORAMA_SCALE.chairHeight + 0.24, -0.18]} castShadow material={frameMat}>
      <cylinderGeometry args={[0.018, 0.018, 0.46, 10]} />
    </mesh>
    <mesh
      position={[0, DIORAMA_SCALE.chairHeight + 0.36, -0.19]}
      rotation={[Math.PI / 2, 0, 0]}
      castShadow
      material={cushionMat}
    >
      <cylinderGeometry args={[0.17, 0.17, 0.042, 18]} />
    </mesh>
    <mesh
      position={[0, DIORAMA_SCALE.chairHeight + 0.36, -0.195]}
      rotation={[Math.PI / 2, 0, 0]}
      material={frameMat}
    >
      <torusGeometry args={[0.175, 0.018, 10, 22]} />
    </mesh>
  </group>
);

// ---------------------------------------------------------------------------
// Hybrid Stage Bakery World (AI Curved Cyclorama + 3D Floor + 5 Hero Props)
// ---------------------------------------------------------------------------

export const BakeryParallaxWorld: React.FC<BakeryParallaxWorldProps> = ({
  t,
  skyMood = "sunny",
  gothicBlend = 0,
  a2TypingPhase = 0,
  a2RevealPhase = 0,
  b1CrashPhase = 0,
  pivotSprinklesPhase = 0,
  b2BusPhase = 0,
  c1BugPhase = 0,
  irlPayoffPhase = 0,
  includeLights = true,
  stageConfig,
}) => {
  // Deterministic Remotion delayRender()-gated loading of 4K Nano Banana plates
  const bgTextures = useStaticTextures(BG_URLS);

  const mats = useMemo(() => {
    const makeW = (opts: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial(opts);
      applyKlausWorldShader(m);
      return m;
    };

    const floorTex = makeCheckeredFloorTex();
    const busSignTex = makeBusSignTex();
    const crashStarTex = makeStarburstTex("#ffffff", "#ffe26a");
    const bagPopStarTex = makeStarburstTex("#fff8d6", "#ff9e5e");
    const redGlowTex = createGlowSpriteTexture("#ff5252", "#ff1e38");
    const cyanGlowTex = createGlowSpriteTexture("#c8ffff", "#38e8ff");

    const clockCanvas = document.createElement("canvas");
    clockCanvas.width = 512;
    clockCanvas.height = 256;
    const clockCtx = clockCanvas.getContext("2d")!;
    const clockTex = new THREE.CanvasTexture(clockCanvas);
    clockTex.colorSpace = THREE.SRGBColorSpace;
    const clockScreenMat = new THREE.MeshStandardMaterial({
      map: clockTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: clockTex,
      emissiveIntensity: 0.78,
      roughness: 0.25,
    });

    const badgeCanvas = document.createElement("canvas");
    badgeCanvas.width = 512;
    badgeCanvas.height = 512;
    const badgeCtx = badgeCanvas.getContext("2d")!;
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true });

    return {
      textures: [
        floorTex,
        busSignTex,
        crashStarTex,
        bagPopStarTex,
        redGlowTex,
        cyanGlowTex,
        clockTex,
        badgeTex,
      ],
      clockCtx,
      clockTex,
      clockScreenMat,
      badgeCtx,
      badgeTex,
      badgeMat,

      // Floor + foreground café seating ensemble
      floorMat: makeW({ map: floorTex, roughness: 0.74 }),
      trimCreamMat: makeW({ color: "#fff7ec", roughness: 0.72 }),
      mintFrameMat: makeW({ color: "#9ee2cd", roughness: 0.56 }),
      blushCushionMat: makeW({ color: "#ff9ebb", roughness: 0.82 }),
      marbleTopMat: makeW({ color: "#fffaf5", roughness: 0.42 }),
      brassMat: makeW({ color: "#e5b869", roughness: 0.36, metalness: 0.45 }),
      baseboardMat: makeW({ color: "#f6d6d2", roughness: 0.82, side: THREE.BackSide }),

      // Cupcakes & teacup on front café table
      linerPinkMat: makeW({ color: "#f5b0cb", roughness: 0.80 }),
      linerGoldMat: makeW({ color: "#f5d78c", roughness: 0.80 }),
      frostPinkMat: makeW({ color: "#ff8ab8", roughness: 0.58 }),
      frostMintMat: makeW({ color: "#8ee6cc", roughness: 0.58 }),
      frostLemonMat: makeW({ color: "#ffe785", roughness: 0.58 }),
      cherryMat: makeW({ color: "#e63956", roughness: 0.30 }),
      teacupMat: makeW({ color: "#fff5f8", roughness: 0.34 }),
      teaLiquidMat: makeW({ color: "#d48a4c", roughness: 0.25 }),

      // Prop 1: A2 Frosted-Glass Chat Bubble & Typing Dots
      bubbleShellMat: new THREE.MeshStandardMaterial({
        color: "#eaf6ff",
        emissive: new THREE.Color("#b8e4ff"),
        emissiveIntensity: 0.24,
        roughness: 0.18,
        metalness: 0.08,
        transparent: true,
        opacity: 0.90,
      }),
      bubbleRimMat: makeW({
        color: "#76c8ff",
        emissive: new THREE.Color("#52b4ff"),
        emissiveIntensity: 0.25,
        roughness: 0.35,
      }),
      bubbleRevealRimMat: makeW({
        color: "#ff8c52",
        emissive: new THREE.Color("#ff6b38"),
        emissiveIntensity: 0.45,
        roughness: 0.32,
      }),
      dotMat: makeW({
        color: "#2b3b5c",
        emissive: new THREE.Color("#3b5280"),
        emissiveIntensity: 0.22,
        roughness: 0.32,
      }),

      // Prop 2: B1 3 AM Clock + Shattering Ceramic Plate
      clockBodyMat: makeW({ color: "#283254", roughness: 0.44 }),
      clockBellMat: makeW({ color: "#e8ecf4", roughness: 0.28, metalness: 0.65 }),
      plateWhiteMat: makeW({ color: "#f9fbff", roughness: 0.26, side: THREE.DoubleSide }),
      plateBlueMat: makeW({ color: "#4d82d6", roughness: 0.32, side: THREE.DoubleSide }),
      crashStarMat: new THREE.MeshBasicMaterial({
        map: crashStarTex,
        transparent: true,
        depthWrite: false,
      }),

      // Prop 3: Mid-Pivot Sprinkles
      sprinkleMats: [
        makeW({ color: "#ff72a4", roughness: 0.45 }),
        makeW({ color: "#6de0be", roughness: 0.45 }),
        makeW({ color: "#ffdc5e", roughness: 0.45 }),
        makeW({ color: "#80bfff", roughness: 0.45 }),
        makeW({ color: "#c299ff", roughness: 0.45 }),
      ],

      // Prop 4: B2 City Bus
      busBodyMat: makeW({ color: "#38b6c9", roughness: 0.36 }),
      busStripeMat: makeW({ color: "#ff8566", roughness: 0.40 }),
      busRoofMat: makeW({ color: "#fff6e8", roughness: 0.50 }),
      busWinMat: new THREE.MeshStandardMaterial({
        color: "#fff0ba",
        emissive: new THREE.Color("#ffd97d"),
        emissiveIntensity: 0.55,
        roughness: 0.2,
      }),
      busSignMat: new THREE.MeshBasicMaterial({ map: busSignTex }),
      tireMat: makeW({ color: "#20242e", roughness: 0.84 }),
      tailLightMat: new THREE.MeshStandardMaterial({
        color: "#ff2a3c",
        emissive: new THREE.Color("#ff1e34"),
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }),
      dustMat: new THREE.MeshBasicMaterial({
        color: "#f2ebe4",
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),

      // Prop 5: C1 Winged Beetle
      bugShellMat: makeW({ color: "#542718", roughness: 0.26, metalness: 0.18 }),
      bugBellyMat: makeW({ color: "#7d3d22", roughness: 0.48 }),
      bugLegMat: makeW({ color: "#2d150e", roughness: 0.65 }),
      bugEyeMat: new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      bugPupilMat: new THREE.MeshBasicMaterial({ color: "#111111" }),
      bugWingMat: new THREE.MeshStandardMaterial({
        color: "#e6d8ff",
        emissive: new THREE.Color("#a885ff"),
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.58,
        roughness: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),

      // Prop 6: IRL Paper Bag Pop + Glows
      paperBagMat: makeW({ color: "#d6a472", roughness: 0.88, side: THREE.DoubleSide }),
      bagPopStarMat: new THREE.MeshBasicMaterial({
        map: bagPopStarTex,
        transparent: true,
        depthWrite: false,
      }),
      redGlowMat: new THREE.MeshBasicMaterial({
        map: redGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      cyanGlowMat: new THREE.MeshBasicMaterial({
        map: cyanGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      mats.textures.forEach((tx) => tx.dispose());
      mats.sprinkleMats.forEach((m) => m.dispose());
      Object.values(mats).forEach((v) => {
        if (v instanceof THREE.Material) v.dispose();
      });
    };
  }, [mats]);

  // Per-frame synchronous diegetic screen updates
  const effGothic = clamp01(skyMood === "gothic" ? 1 : gothicBlend);
  if (b1CrashPhase > 0.005) {
    drawAlarmClockCanvas(mats.clockCtx, t, b1CrashPhase >= 0.32);
    mats.clockTex.needsUpdate = true;
  }
  if (b2BusPhase > 0.18) {
    drawNoPhoneBadgeCanvas(mats.badgeCtx, t);
    mats.badgeTex.needsUpdate = true;
  }

  // Deterministic sprinkles, plate shards, and paper-bag scraps (identical seeds to BakeryWorld)
  const sprinkles = useMemo(() => {
    const rng = createSeededRng(40499);
    return Array.from({ length: 32 }, (_, i) => {
      const isAmbient = i < 8;
      return {
        x: -1.8 + rng() * 3.6,
        y: isAmbient ? 1.72 + rng() * 1.05 : 1.05 + rng() * 1.8,
        z: -1.6 + rng() * 1.95,
        rx: rng() * Math.PI,
        ry: rng() * Math.PI,
        rz: rng() * Math.PI,
        sp: 0.45 + rng() * 0.65,
        ph: rng() * Math.PI * 2,
        colIdx: i % 5,
        ambient: isAmbient,
      };
    });
  }, []);

  const plateShards = useMemo(() => {
    const rng = createSeededRng(40477);
    return Array.from({ length: 10 }, (_, idx) => {
      const ang = (idx / 10) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const spd = 0.55 + rng() * 0.65;
      return {
        vx: Math.cos(ang) * spd,
        vy: 0.45 + Math.sin(ang) * spd * 0.85 + rng() * 0.35,
        vz: (rng() - 0.35) * 0.48,
        spinX: (rng() - 0.5) * 14,
        spinY: (rng() - 0.5) * 14,
        spinZ: (rng() - 0.5) * 16,
        w: 0.08 + rng() * 0.06,
        h: 0.07 + rng() * 0.05,
        hasBlueStripe: idx % 2 === 0,
      };
    });
  }, []);

  const bagScraps = useMemo(() => {
    const rng = createSeededRng(40488);
    return Array.from({ length: 8 }, (_, idx) => {
      const a = (idx / 8) * Math.PI * 2;
      return {
        vx: Math.cos(a) * (0.35 + rng() * 0.32),
        vy: 0.3 + Math.sin(a) * 0.28 + rng() * 0.25,
        vz: (rng() - 0.5) * 0.25,
        spin: (rng() - 0.5) * 12,
        s: 0.04 + rng() * 0.03,
      };
    });
  }, []);

  // GPU-Safe Lighting Rig (identical to BakeryWorld)
  const lightCfg = useMemo(() => {
    const GOTHIC_CFG = {
      keyCol: "#c299ff",
      keyInt: 1.32,
      hemiSky: "#4c216e",
      hemiGround: "#210f2b",
      hemiInt: 0.64,
      interiorCol: "#ff9b52",
      interiorInt: 1.98,
      windowCol: "#8540cf",
      windowInt: 1.75,
    };

    const baseCfg =
      skyMood === "midnight"
        ? {
            keyCol: "#6d96e8",
            keyInt: 1.05,
            hemiSky: "#2a4585",
            hemiGround: "#211d36",
            hemiInt: 0.58,
            interiorCol: "#9ab6ff",
            interiorInt: 1.15,
            windowCol: "#4876d4",
            windowInt: 1.85,
          }
        : skyMood === "gothic"
        ? GOTHIC_CFG
        : skyMood === "twilight"
        ? {
            keyCol: "#f29682",
            keyInt: 1.65,
            hemiSky: "#7a5899",
            hemiGround: "#473242",
            hemiInt: 0.72,
            interiorCol: "#ffc999",
            interiorInt: 1.85,
            windowCol: "#e87892",
            windowInt: 1.45,
          }
        : skyMood === "calm"
        ? {
            keyCol: "#fff4df",
            keyInt: 2.55,
            hemiSky: "#cceaff",
            hemiGround: "#f5dce4",
            hemiInt: 1.08,
            interiorCol: "#ffe4c4",
            interiorInt: 1.65,
            windowCol: "#fff3d6",
            windowInt: 1.35,
          }
        : {
            keyCol: "#fff6e5",
            keyInt: 2.58,
            hemiSky: "#cde8ff",
            hemiGround: "#f7dde5",
            hemiInt: 1.06,
            interiorCol: "#ffe3c2",
            interiorInt: 1.55,
            windowCol: "#fff4dc",
            windowInt: 1.25,
          };

    if (effGothic <= 0.001 || skyMood === "gothic") return baseCfg;
    if (effGothic >= 0.999) return GOTHIC_CFG;

    const lerpHex = (a: string, b: string) =>
      `#${new THREE.Color(a).lerp(new THREE.Color(b), effGothic).getHexString()}`;
    const lerpN = (a: number, b: number) => a + (b - a) * effGothic;
    return {
      keyCol: lerpHex(baseCfg.keyCol, GOTHIC_CFG.keyCol),
      keyInt: lerpN(baseCfg.keyInt, GOTHIC_CFG.keyInt),
      hemiSky: lerpHex(baseCfg.hemiSky, GOTHIC_CFG.hemiSky),
      hemiGround: lerpHex(baseCfg.hemiGround, GOTHIC_CFG.hemiGround),
      hemiInt: lerpN(baseCfg.hemiInt, GOTHIC_CFG.hemiInt),
      interiorCol: lerpHex(baseCfg.interiorCol, GOTHIC_CFG.interiorCol),
      interiorInt: lerpN(baseCfg.interiorInt, GOTHIC_CFG.interiorInt),
      windowCol: lerpHex(baseCfg.windowCol, GOTHIC_CFG.windowCol),
      windowInt: lerpN(baseCfg.windowInt, GOTHIC_CFG.windowInt),
    };
  }, [skyMood, effGothic]);

  // Hard-cut plate selection (`day.png` vs `midnight.png`) + continuous shader mood tinting between cuts
  const useMidnightPlate = skyMood === "midnight" || skyMood === "twilight";
  const backdropTint = useMemo(() => {
    const base =
      skyMood === "twilight"
        ? new THREE.Color("#f0b5be")
        : skyMood === "midnight"
        ? new THREE.Color("#d8e4ff")
        : skyMood === "calm"
        ? new THREE.Color("#fff7ec")
        : new THREE.Color("#ffffff");
    if (effGothic > 0.001) {
      base.lerp(new THREE.Color("#73459e"), effGothic * 0.72);
    }
    return base;
  }, [skyMood, effGothic]);

  const ceilingColor =
    effGothic > 0.35
      ? "#38224a"
      : skyMood === "midnight"
      ? "#574864"
      : skyMood === "twilight"
      ? "#6e4e6a"
      : "#dec0a7";

  // Hero Prop Derived Kinematics (identical to BakeryWorld)
  const a2Active = a2TypingPhase > 0.005;
  const a2Pop = easeOutBack(Math.min(1, a2TypingPhase / 0.16));
  const a2RevealShake = a2RevealPhase > 0.01 ? Math.sin(t * 48) * 0.014 * a2RevealPhase : 0;
  const dotsVanishMask =
    a2TypingPhase < 0.40
      ? 1
      : a2TypingPhase < 0.46
      ? 1 - (a2TypingPhase - 0.40) / 0.06
      : a2TypingPhase < 0.56
      ? 0
      : a2TypingPhase < 0.63
      ? (a2TypingPhase - 0.56) / 0.07
      : 1;
  const dotWaveSpeed = a2TypingPhase > 0.56 ? 11.5 : 7.5;

  const b1Active = b1CrashPhase > 0.005;
  const b1ClockPop = easeOutBack(Math.min(1, b1CrashPhase / 0.14));
  const b1Shattered = b1CrashPhase >= 0.32;
  const b1ShatterT = b1Shattered ? clamp01((b1CrashPhase - 0.32) / 0.68) : 0;
  const b1ClockShake = b1Shattered ? Math.sin(t * 62) * 0.018 * (1 - b1ShatterT * 0.55) : 0;

  const b2BusActive = b2BusPhase > 0.005;
  const b2BusX = -2.2 + b2BusPhase * 6.4;
  const b2BadgeP = b2BusPhase > 0.22 ? easeOutBack(Math.min(1, (b2BusPhase - 0.22) / 0.18)) : 0;

  const c1Active = c1BugPhase > 0.005;
  const c1Airborne = c1BugPhase >= 0.45;
  const c1FlyT = c1Airborne ? clamp01((c1BugPhase - 0.45) / 0.55) : 0;
  const c1FlyEase = smoothstep(c1FlyT);
  const bugX = c1Airborne
    ? Math.min(
        0.44,
        0.62 + (0.34 - 0.62) * c1FlyEase + Math.sin(c1FlyT * Math.PI * 3.5) * 0.14 * (1 - c1FlyT * 0.45)
      )
    : 0.62 + Math.sin(t * 24) * 0.006 * (c1BugPhase > 0.32 ? 1 : 0);
  const bugY = c1Airborne
    ? Math.min(1.74, 1.82 + (1.52 - 1.82) * c1FlyEase + Math.sin(c1FlyT * Math.PI * 2.5) * 0.16)
    : 1.82;
  const bugZ = c1Airborne ? -3.72 + (0.24 - -3.72) * c1FlyEase : -3.72;
  const bugScale = c1Active ? 0.001 + 0.999 * easeOutBack(Math.min(1, c1BugPhase / 0.10)) : 0;
  const bugWingAngle = c1Airborne
    ? 0.65 + Math.sin(t * 78) * 0.62
    : c1BugPhase > 0.34
    ? 0.12 + smoothstep((c1BugPhase - 0.34) / 0.11) * 0.48
    : 0.06;
  const c1CupcakePanic = c1Airborne ? Math.sin(Math.min(1, c1FlyT * 1.4) * Math.PI) : 0;

  const irlActive = irlPayoffPhase > 0.005;
  const bagPopped = irlPayoffPhase >= 0.15;
  const bagBurstT = bagPopped ? clamp01((irlPayoffPhase - 0.15) / 0.65) : 0;
  const cupRattleAmt =
    irlActive && irlPayoffPhase < 0.78 ? Math.sin(clamp01(irlPayoffPhase / 0.78) * Math.PI) : 0;
  const cupcakeLevitate = irlActive ? smoothstep(Math.min(1, irlPayoffPhase / 0.32)) : 0;

  const cfg = {
    radius: stageConfig?.radius ?? 6.8,
    centerZ: stageConfig?.centerZ ?? 1.0,
    arcDeg: stageConfig?.arcDeg ?? 93.5,
    imageAspect: stageConfig?.imageAspect ?? 16 / 9,
    horizonY: stageConfig?.horizonY ?? 0.54,
    eyeY: stageConfig?.eyeY ?? 1.45,
    yOffset: stageConfig?.yOffset ?? 0,
    dayExposure: stageConfig?.dayExposure ?? 0.88,
    midnightExposure: stageConfig?.midnightExposure ?? 1.06,
    bloomCap: stageConfig?.bloomCap ?? 0.78,
  };

  return (
    <group>
      {/* GPU-Safe Lighting Rig (1× 2048² Directional + Hemi + 3 Non-Shadow Bounce Points) */}
      {includeLights && (
        <>
          <directionalLight
            position={[-3.8, 6.4, 4.6]}
            intensity={lightCfg.keyInt}
            color={lightCfg.keyCol}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0005}
            shadow-camera-left={-5.5}
            shadow-camera-right={5.5}
            shadow-camera-top={5.5}
            shadow-camera-bottom={-3.0}
            shadow-camera-near={1}
            shadow-camera-far={20}
          />
          <hemisphereLight args={[lightCfg.hemiSky, lightCfg.hemiGround, lightCfg.hemiInt]} />
          <pointLight
            position={[-1.4, 2.35, -1.65]}
            color={lightCfg.interiorCol}
            intensity={lightCfg.interiorInt}
            distance={7.5}
            decay={2}
          />
          <pointLight
            position={[0.45, 2.15, -2.25]}
            color={irlActive ? "#a8f2ff" : lightCfg.windowCol}
            intensity={irlActive ? lightCfg.windowInt + 1.15 * irlPayoffPhase : lightCfg.windowInt}
            distance={7.0}
            decay={2}
          />
          <pointLight
            position={[1.35, 1.85, 1.15]}
            color={b1Active && b1Shattered ? "#ff5266" : "#fff0de"}
            intensity={b1Active && b1Shattered ? 2.1 : 0.65}
            distance={5.5}
            decay={2}
          />
        </>
      )}

      {/* ================================================================= */}
      {/* AI HYBRID 2.5D PARALLAX BACKDROP (Replaces ~1,450 LOC of 3D Walls) */}
      {/* ================================================================= */}
      {bgTextures && (
        <ParallaxStage
          mapA={useMidnightPlate ? bgTextures.midnight : bgTextures.day}
          radius={cfg.radius}
          centerZ={cfg.centerZ}
          arcDeg={cfg.arcDeg}
          imageAspect={cfg.imageAspect}
          horizonY={cfg.horizonY}
          eyeY={cfg.eyeY}
          yOffset={cfg.yOffset}
          exposure={
            (useMidnightPlate ? cfg.midnightExposure : cfg.dayExposure) *
            (1 - effGothic * 0.32)
          }
          bloomCap={cfg.bloomCap}
          klausWeight={useMidnightPlate ? 0.14 : 0.18 + effGothic * 0.35}
          fogWeight={useMidnightPlate ? 0.16 : 0.10 + effGothic * 0.35}
          tint={backdropTint}
          ceiling={{ y: 4.81, color: ceilingColor }}
        />
      )}

      {/* ================================================================= */}
      {/* REAL 3D CHECKERED FLOOR (y = 0, receiveShadow + contact grounding) */}
      {/* ================================================================= */}
      <mesh
        position={[0, 0, -0.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.floorMat}
      >
        <planeGeometry args={[16.5, 13.5]} />
      </mesh>

      {/* ================================================================= */}
      {/* FOREGROUND HERO CAFÉ SEATING ENSEMBLE (Layer 0 -> Real InkPass)   */}
      {/* ================================================================= */}
      <PastelBistroChair
        position={[0.0, 0, -0.44]}
        rotation={[0, 0.06, 0]}
        frameMat={mats.mintFrameMat}
        cushionMat={mats.blushCushionMat}
      />
      <PastelBistroChair
        position={[-1.52, 0, -0.26]}
        rotation={[0, 1.42, 0]}
        frameMat={mats.mintFrameMat}
        cushionMat={mats.blushCushionMat}
      />

      <group position={[-0.86, 0, -0.18]}>
        <mesh position={[0, 0.035, 0]} castShadow receiveShadow material={mats.brassMat}>
          <cylinderGeometry args={[0.21, 0.26, 0.07, 18]} />
        </mesh>
        <mesh position={[0, 0.38, 0]} castShadow material={mats.mintFrameMat}>
          <cylinderGeometry args={[0.048, 0.062, 0.68, 14]} />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow material={mats.marbleTopMat}>
          <cylinderGeometry args={[0.35, 0.34, 0.045, 24]} />
        </mesh>
        <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.brassMat}>
          <torusGeometry args={[0.35, 0.012, 8, 28]} />
        </mesh>

        {/* Rattling Pastel Teacup & Saucer */}
        <group
          position={[
            0.11 + (cupRattleAmt > 0 ? Math.sin(t * 64) * 0.012 * cupRattleAmt : 0),
            0.745 + (cupRattleAmt > 0 ? Math.abs(Math.sin(t * 44)) * 0.036 * cupRattleAmt : 0),
            0.08 + (cupRattleAmt > 0 ? Math.cos(t * 58) * 0.010 * cupRattleAmt : 0),
          ]}
          rotation={[
            cupRattleAmt > 0 ? Math.sin(t * 38) * 0.16 * cupRattleAmt : 0,
            0,
            cupRattleAmt > 0 ? Math.cos(t * 42) * 0.18 * cupRattleAmt : 0,
          ]}
        >
          <mesh position={[0, 0.01, 0]} castShadow material={mats.teacupMat}>
            <cylinderGeometry args={[0.092, 0.066, 0.016, 16]} />
          </mesh>
          <mesh position={[0, 0.056, 0]} castShadow material={mats.teacupMat}>
            <cylinderGeometry args={[0.064, 0.046, 0.084, 16]} />
          </mesh>
          <mesh position={[0, 0.092, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.teaLiquidMat}>
            <circleGeometry args={[0.056, 14]} />
          </mesh>
          <mesh position={[0.066, 0.058, 0]} rotation={[0, 0, -Math.PI / 2]} material={mats.teacupMat}>
            <torusGeometry args={[0.026, 0.008, 8, 14, Math.PI]} />
          </mesh>
        </group>

        {/* Mini Cake Stand + 3 Reactive Hero Cupcakes */}
        <group position={[-0.10, 0.745, -0.07]}>
          <mesh position={[0, 0.035, 0]} castShadow material={mats.trimCreamMat}>
            <cylinderGeometry args={[0.032, 0.058, 0.07, 14]} />
          </mesh>
          <mesh position={[0, 0.075, 0]} castShadow receiveShadow material={mats.trimCreamMat}>
            <cylinderGeometry args={[0.16, 0.15, 0.018, 18]} />
          </mesh>
          {[
            { x: -0.06, z: 0.04, f: mats.frostPinkMat, l: mats.linerPinkMat, ph: 0.2 },
            { x: 0.07, z: 0.03, f: mats.frostMintMat, l: mats.linerGoldMat, ph: 1.8 },
            { x: 0.0, z: -0.065, f: mats.frostLemonMat, l: mats.linerPinkMat, ph: 3.4 },
          ].map((cp, ci) => {
            const panicHop =
              c1CupcakePanic * (0.11 + ci * 0.035) * Math.abs(Math.sin(t * 22 + cp.ph));
            const levY =
              cupcakeLevitate * (0.22 + ci * 0.065 + Math.sin(t * 3.8 + cp.ph) * 0.035);
            const tiltZ =
              c1CupcakePanic * Math.sin(t * 26 + cp.ph) * 0.32 +
              cupcakeLevitate * Math.sin(t * 2.4 + cp.ph) * 0.22;
            return (
              <PastelCupcake
                key={ci}
                position={[cp.x, 0.084 + panicHop + levY, cp.z]}
                rotation={[cupcakeLevitate * 0.16, t * 0.6 * cupcakeLevitate, tiltZ]}
                scale={0.95}
                linerMat={cp.l}
                frostingMat={cp.f}
                cherryMat={mats.cherryMat}
              />
            );
          })}
        </group>
      </group>

      {/* ================================================================= */}
      {/* HERO PROP 1 — A2 ("nervous"): 3D FROSTED-GLASS CHAT BUBBLE        */}
      {/* ================================================================= */}
      {a2Active && (
        <group
          position={[0.44 + a2RevealShake, 1.60 + Math.sin(t * 3.2) * 0.024, -0.18]}
          rotation={[0, -0.22, a2RevealShake * 1.4]}
          scale={[0.76 * a2Pop, 0.76 * a2Pop, 0.76 * a2Pop]}
        >
          <mesh castShadow material={mats.bubbleShellMat}>
            <BeveledBox args={[0.78, 0.42, 0.14]} radius={0.065} segments={4} />
          </mesh>
          <mesh
            position={[0, 0, -0.012]}
            material={a2RevealPhase > 0.05 ? mats.bubbleRevealRimMat : mats.bubbleRimMat}
          >
            <BeveledBox args={[0.83, 0.47, 0.10]} radius={0.075} segments={4} />
          </mesh>
          <mesh
            position={[-0.24, -0.24, 0]}
            rotation={[0, 0, 2.55]}
            material={a2RevealPhase > 0.05 ? mats.bubbleRevealRimMat : mats.bubbleRimMat}
          >
            <coneGeometry args={[0.078, 0.16, 4]} />
          </mesh>
          {[-0.20, 0.0, 0.20].map((dx, di) => {
            const bounce = Math.max(0, Math.sin(t * dotWaveSpeed - di * 1.05)) * 0.052;
            const s = Math.max(0.001, dotsVanishMask);
            return (
              <mesh
                key={di}
                position={[dx, -0.01 + bounce, 0.088]}
                scale={[s, s, s]}
                material={mats.dotMat}
              >
                <sphereGeometry args={[0.054, 16, 14]} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* ================================================================= */}
      {/* HERO PROP 2 — B1 ("terrified"): 3:00 AM CLOCK + SHATTERING PLATE  */}
      {/* ================================================================= */}
      {b1Active && (
        <group>
          <group
            position={[-0.40 + b1ClockShake, 1.84 + Math.sin(t * 3.0) * 0.018, -0.34]}
            rotation={[0.04, 0.22, b1ClockShake * 3.5]}
            scale={[0.76 * b1ClockPop, 0.76 * b1ClockPop, 0.76 * b1ClockPop]}
          >
            <mesh castShadow material={mats.clockBodyMat}>
              <BeveledBox args={[0.66, 0.36, 0.16]} radius={0.045} />
            </mesh>
            <mesh position={[0, 0, 0.084]} material={mats.clockScreenMat} layers={NOINK}>
              <planeGeometry args={[0.58, 0.28]} />
            </mesh>
            {[-0.20, 0.20].map((bx, bi) => (
              <mesh
                key={bi}
                position={[bx, 0.22, 0]}
                rotation={[0, 0, bi === 0 ? 0.32 : -0.32]}
                material={mats.clockBellMat}
              >
                <sphereGeometry args={[0.085, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
              </mesh>
            ))}
            <mesh position={[0, 0, 0.095]} material={mats.redGlowMat} layers={NOINK}>
              <planeGeometry args={[1.05, 0.65]} />
            </mesh>
          </group>

          <group position={[0.54, 1.38, -0.28]}>
            {!b1Shattered ? (
              <group
                rotation={[0.45 + Math.sin(t * 28) * 0.16, -0.32, Math.cos(t * 24) * 0.18]}
                scale={[b1ClockPop, b1ClockPop, b1ClockPop]}
              >
                <mesh castShadow material={mats.plateWhiteMat}>
                  <cylinderGeometry args={[0.25, 0.17, 0.032, 24]} />
                </mesh>
                <mesh position={[0, 0.017, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.plateBlueMat}>
                  <torusGeometry args={[0.21, 0.014, 8, 24]} />
                </mesh>
              </group>
            ) : (
              <>
                {plateShards.map((sh, si) => {
                  const sx = sh.vx * b1ShatterT;
                  const sy = sh.vy * b1ShatterT - 0.85 * b1ShatterT * b1ShatterT;
                  const sz = sh.vz * b1ShatterT;
                  const fadeS = b1ShatterT > 0.85 ? 1 - (b1ShatterT - 0.85) / 0.15 : 1;
                  return (
                    <mesh
                      key={si}
                      position={[sx, sy, sz]}
                      rotation={[sh.spinX * b1ShatterT, sh.spinY * b1ShatterT, sh.spinZ * b1ShatterT]}
                      scale={[fadeS, fadeS, fadeS]}
                      castShadow
                      material={sh.hasBlueStripe ? mats.plateBlueMat : mats.plateWhiteMat}
                    >
                      <coneGeometry args={[sh.w, sh.h * 1.4, 3]} />
                    </mesh>
                  );
                })}
                {b1ShatterT < 0.26 && (
                  <mesh
                    position={[0, 0.02, 0.06]}
                    scale={[0.55 + b1ShatterT * 2.2, 0.55 + b1ShatterT * 2.2, 1]}
                    material={mats.crashStarMat}
                    layers={NOINK}
                  >
                    <planeGeometry args={[0.58, 0.58]} />
                  </mesh>
                )}
              </>
            )}
          </group>
        </group>
      )}

      {/* ================================================================= */}
      {/* HERO PROP 3 — MID-PIVOT SUSPENDED SPRINKLES                       */}
      {/* ================================================================= */}
      <group>
        {sprinkles.map((sp, idx) => {
          const activeAmt = sp.ambient ? 0.85 : smoothstep(pivotSprinklesPhase);
          if (activeAmt <= 0.01) return null;
          const rawDriftY =
            sp.y + Math.sin(t * sp.sp + sp.ph) * 0.16 - ((t * 0.12 + sp.ph) % 0.65) * 0.25;
          const driftY = sp.ambient ? Math.max(1.52, rawDriftY) : rawDriftY;
          const driftX = sp.x + Math.cos(t * sp.sp * 0.8 + sp.ph) * 0.12;
          const sc = (sp.ambient ? 0.68 : 1.05) * activeAmt;
          return (
            <mesh
              key={idx}
              position={[driftX, driftY, sp.z]}
              rotation={[sp.rx + t * sp.sp * 1.4, sp.ry + t * sp.sp * 1.1, sp.rz + t * 0.8]}
              scale={[sc, sc, sc]}
              material={mats.sprinkleMats[sp.colIdx]}
            >
              <capsuleGeometry args={[0.014, 0.042, 4, 8]} />
            </mesh>
          );
        })}
      </group>

      {/* ================================================================= */}
      {/* HERO PROP 4 — B2 ("petrified"): 3D CITY BUS + "NO PHONE" BADGE    */}
      {/* ================================================================= */}
      {b2BusActive && (
        <group>
          <group position={[b2BusX, 0.56, -4.95]} scale={[1.10, 1.10, 1.10]}>
            <mesh position={[0, 0.78, 0]} castShadow material={mats.busBodyMat}>
              <BeveledBox args={[2.55, 1.12, 1.04]} radius={0.10} />
            </mesh>
            <mesh position={[0, 0.56, 0.525]} material={mats.busStripeMat}>
              <boxGeometry args={[2.48, 0.22, 0.03]} />
            </mesh>
            <mesh position={[0, 1.38, 0]} material={mats.busRoofMat}>
              <BeveledBox args={[2.32, 0.14, 0.94]} radius={0.05} />
            </mesh>
            {[-0.78, -0.18, 0.42, 0.96].map((wx, wi) => (
              <mesh key={wi} position={[wx, 0.96, 0.528]} material={mats.busWinMat} layers={NOINK}>
                <planeGeometry args={[0.46, 0.36]} />
              </mesh>
            ))}
            <mesh position={[0.25, 1.24, 0.53]} material={mats.busSignMat} layers={NOINK}>
              <planeGeometry args={[0.72, 0.16]} />
            </mesh>
            {[
              [-0.76, 0.24, 0.50],
              [0.76, 0.24, 0.50],
              [-0.76, 0.24, -0.50],
              [0.76, 0.24, -0.50],
            ].map((wp, wi) => (
              <mesh
                key={wi}
                position={wp as [number, number, number]}
                rotation={[Math.PI / 2, t * 14, 0]}
                material={mats.tireMat}
              >
                <cylinderGeometry args={[0.24, 0.24, 0.14, 16]} />
              </mesh>
            ))}
            {[-0.30, 0.30].map((tz, ti) => (
              <group key={ti} position={[-1.29, 0.60, tz]}>
                <mesh material={mats.tailLightMat}>
                  <boxGeometry args={[0.06, 0.22, 0.16]} />
                </mesh>
                <mesh
                  position={[-0.08, 0, 0.05]}
                  rotation={[0, -Math.PI / 4, 0]}
                  material={mats.redGlowMat}
                  layers={NOINK}
                >
                  <planeGeometry args={[0.75, 0.75]} />
                </mesh>
              </group>
            ))}
            {[0, 1, 2, 3, 4].map((di) => {
              const cyc = ((t * 2.4 + di * 0.2) % 1 + 1) % 1;
              const px = -1.42 - cyc * 1.45;
              const py = 0.50 + cyc * 0.42 + Math.sin(t * 6 + di) * 0.06;
              const r = (0.14 + cyc * 0.24) * (1 - cyc * 0.55);
              return (
                <mesh key={di} position={[px, py, 0.18]} material={mats.dustMat} layers={NOINK}>
                  <sphereGeometry args={[Math.max(0.02, r), 10, 8]} />
                </mesh>
              );
            })}
          </group>

          {b2BadgeP > 0.01 && (
            <group
              position={[0.42 + Math.sin(t * 36) * 0.008, 1.54 + Math.sin(t * 3.4) * 0.020, -0.10]}
              rotation={[0, -0.22, Math.sin(t * 26) * 0.04]}
              scale={[b2BadgeP, b2BadgeP, b2BadgeP]}
            >
              <mesh material={mats.badgeMat} layers={NOINK}>
                <planeGeometry args={[0.46, 0.46]} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* HERO PROP 5 — C1 ("scared out of my wits"): FLYING WINGED BEETLE  */}
      {/* ================================================================= */}
      {c1Active && (
        <group
          position={[bugX, bugY, bugZ]}
          rotation={[
            c1Airborne ? 0.35 + Math.sin(t * 24) * 0.18 : 0.05,
            c1Airborne ? -0.35 + Math.cos(t * 18) * 0.28 : 0.0,
            c1Airborne ? Math.sin(t * 32) * 0.25 : 0.24,
          ]}
          scale={[bugScale, bugScale, bugScale]}
        >
          <mesh scale={[0.82, 1.32, 0.62]} castShadow material={mats.bugShellMat}>
            <sphereGeometry args={[0.14, 16, 14]} />
          </mesh>
          <mesh position={[0, 0.17, 0.02]} scale={[0.92, 0.72, 0.78]} castShadow material={mats.bugBellyMat}>
            <sphereGeometry args={[0.095, 14, 12]} />
          </mesh>
          {[-0.045, 0.045].map((ex, ei) => (
            <group key={ei} position={[ex, 0.21, 0.08]}>
              <mesh material={mats.bugEyeMat}>
                <sphereGeometry args={[0.032, 10, 10]} />
              </mesh>
              <mesh position={[0, 0, 0.026]} material={mats.bugPupilMat}>
                <sphereGeometry args={[0.013, 8, 8]} />
              </mesh>
            </group>
          ))}
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * 0.07, 0.30, 0.06]}
              rotation={[
                0.35 + Math.sin(t * 28 + side) * 0.25,
                0,
                side * (-0.42 + Math.cos(t * 24) * 0.16),
              ]}
              material={mats.bugLegMat}
            >
              <cylinderGeometry args={[0.005, 0.009, 0.24, 6]} />
            </mesh>
          ))}
          {[-1, 1].map((side) =>
            [-0.08, 0.0, 0.08].map((ly, li) => (
              <mesh
                key={`${side}-${li}`}
                position={[side * 0.13, ly, -0.02]}
                rotation={[0, 0, side * (1.18 + (li - 1) * 0.28 + Math.sin(t * 36 + li) * 0.12)]}
                material={mats.bugLegMat}
              >
                <cylinderGeometry args={[0.006, 0.008, 0.14, 6]} />
              </mesh>
            ))
          )}
          {[-1, 1].map((side) => (
            <group
              key={side}
              position={[side * 0.04, 0.08, -0.04]}
              rotation={[-0.25, side * -bugWingAngle, side * (0.35 + bugWingAngle * 0.85)]}
            >
              <mesh
                position={[side * 0.14, -0.02, 0]}
                scale={[1.45, 0.56, 1]}
                material={mats.bugWingMat}
                layers={NOINK}
              >
                <circleGeometry args={[0.14, 14]} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* ================================================================= */}
      {/* HERO PROP 6 — IRL ("My soul left my body."): PAPER BAG BURST      */}
      {/* ================================================================= */}
      {irlActive && (
        <group position={[0.68, 1.34, -0.66]}>
          {!bagPopped ? (
            <group
              scale={[
                0.85 + (irlPayoffPhase / 0.15) * 0.35,
                0.90 + (irlPayoffPhase / 0.15) * 0.28,
                0.85 + (irlPayoffPhase / 0.15) * 0.35,
              ]}
            >
              <mesh castShadow material={mats.paperBagMat}>
                <BeveledBox args={[0.24, 0.30, 0.18]} radius={0.05} />
              </mesh>
            </group>
          ) : (
            <>
              {bagBurstT < 0.42 && (
                <mesh
                  scale={[0.45 + bagBurstT * 2.1, 0.45 + bagBurstT * 2.1, 1]}
                  material={mats.bagPopStarMat}
                  layers={NOINK}
                >
                  <planeGeometry args={[0.56, 0.56]} />
                </mesh>
              )}
              {bagBurstT < 0.88 &&
                bagScraps.map((sc, si) => {
                  const fade = 1 - bagBurstT / 0.88;
                  return (
                    <mesh
                      key={si}
                      position={[
                        sc.vx * bagBurstT,
                        sc.vy * bagBurstT - 0.55 * bagBurstT * bagBurstT,
                        sc.vz * bagBurstT,
                      ]}
                      rotation={[sc.spin * bagBurstT, sc.spin * 0.8 * bagBurstT, si * 0.7]}
                      scale={[fade, fade, fade]}
                      material={mats.paperBagMat}
                    >
                      <planeGeometry args={[sc.s * 1.4, sc.s]} />
                    </mesh>
                  );
                })}
            </>
          )}
          <mesh
            position={[-0.68, 0.45 + irlPayoffPhase * 0.75, 0.58]}
            material={mats.cyanGlowMat}
            layers={NOINK}
          >
            <planeGeometry args={[1.45, 1.85]} />
          </mesh>
        </group>
      )}
    </group>
  );
};
