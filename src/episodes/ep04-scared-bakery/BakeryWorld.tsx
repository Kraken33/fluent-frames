import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { applyKlausWorldShader } from "../../engine/klausShade";
import {
  BeveledBox,
  createPainterlyTexture,
  createPainterlyWood,
  createSeededRng,
  DIORAMA_SCALE,
} from "../../engine/diorama";
import { createGlowSpriteTexture } from "../../engine/pbrTextures";
import { NOINK } from "../../engine/ink";

export type BakerySkyMood = "sunny" | "midnight" | "twilight" | "calm" | "gothic";

export type BakeryWorldProps = {
  /** World simulation time in seconds (pass hitStopClock output so sprinkles & props freeze cleanly) */
  t: number;
  /** Sky & interior lighting mood: sunny morning -> eerie midnight 3 AM -> tense twilight -> sunlit calm */
  skyMood?: BakerySkyMood;
  /** Optional 0..1 smooth cross-fade into gothic-plum lighting & sky over the active `skyMood` */
  gothicBlend?: number;
  /** 0..1 A2 giant frosted-glass 3D chat bubble with animated bouncing/vanishing typing dots */
  a2TypingPhase?: number;
  /** 0..1 A2 BAM reveal pulse & nervous tremble on the typing bubble */
  a2RevealPhase?: number;
  /** 0..1 B1 3:00 AM digital alarm clock + ceramic plate shattering mid-air (shatter triggers at >= 0.32) */
  b1CrashPhase?: number;
  /** 0..1 Mid-Pivot suspended pastel sprinkles/confetti cloud (freezes cleanly when t pauses) */
  pivotSprinklesPhase?: number;
  /** 0..1 B2 stylized 3D city minibus zooming outside window + floating "NO PHONE" empty-pocket badge */
  b2BusPhase?: number;
  /** 0..1 C1 oversized winged beetle/cockroach (0..0.45 perched on wall, 0.45..1.0 dive-bombing + cupcake panic) */
  c1BugPhase?: number;
  /** 0..1 IRL payoff: paper bag pop behind Alex + rattling teacup + comic levitating cupcakes */
  irlPayoffPhase?: number;
  /** Render the GPU-safe lighting rig inside BakeryWorld (default true). Set false if parent provides lights. */
  includeLights?: boolean;
};

/**
 * Shared world-space staging landmarks so Ep04ScaredBakery.tsx can stage Alex, Bestie,
 * Ghost-Alex, and dynamic skit cameras with zero Z-clipping or void leaks.
 */
export const BAKERY_STAGE = {
  /** Primary clear hero zone: x in [-0.50, 0.75], z in [-0.30, 0.55], y = 0 */
  alexDefaultPos: [0.0, 0.0, 0.0] as const,
  /** Hero pastel bistro chair tucked cleanly behind Alex's billboard plane */
  heroChairPos: [0.0, 0.0, -0.44] as const,
  /** Round marble-top cafe table beside Alex on left (top at y = 0.74, radius = 0.34) */
  cafeTablePos: [-0.86, 0.0, -0.18] as const,
  /** Second pastel chair opposite the round cafe table */
  guestChairPos: [-1.52, 0.0, -0.26] as const,
  /** Bestie sneak-up anchor behind right shoulder (deltaX = +0.90m, deltaZ = -0.78m from Alex) */
  bestieSneakPos: [0.90, 0.0, -0.78] as const,
  /** Glass pastry display counter (left-back) */
  pastryCounterPos: [-1.95, 0.0, -2.35] as const,
  /** Wooden candy cabinet + smiling plush teddy bear shelf (right-back) */
  teddyCabinetPos: [1.98, 0.0, -2.38] as const,
  /** World-space focal centers of the 5 storytelling 3D hero props (for Prop Insert shots) */
  propAnchors: {
    a2ChatBubble: [0.44, 1.60, -0.18] as const,
    b1AlarmClock: [-0.40, 1.84, -0.34] as const,
    b1PlateCrash: [0.54, 1.38, -0.28] as const,
    b2BusWindow: [0.0, 1.72, -5.45] as const,
    b2NoPhoneBadge: [0.42, 1.54, -0.10] as const,
    c1BugWallPerch: [0.62, 1.82, -3.72] as const,
    c1BugDiveTarget: [0.34, 1.52, 0.24] as const,
    irlPaperBag: [0.68, 1.34, -0.66] as const,
    irlTeacup: [-0.76, 0.78, -0.12] as const,
  },
  /** Safe camera bounds keeping all sightlines inside the 3-wall bakery & pastel street vista */
  safeCamera: {
    azimuthDegRange: [-52, 52] as const,
    zRange: [1.45, 3.35] as const,
    yRange: [1.05, 1.95] as const,
  },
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
// Procedural Painterly Canvas Textures (100% deterministic, zero Math.random)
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
    repeatX: 6,
    repeatY: 5,
    overlay: (ctx, w, h, rng) => {
      const cells = 4;
      const cs = w / cells;
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const isPink = (r + c) % 2 === 0;
          const x = c * cs;
          const y = r * cs;
          const jitter = Math.round((rng() - 0.5) * 8);
          if (isPink) {
            ctx.fillStyle = `rgba(${246 + jitter}, ${205 + jitter}, ${216 + jitter}, 0.84)`;
          } else {
            ctx.fillStyle = `rgba(${255 + Math.min(0, jitter)}, ${247 + jitter}, ${233 + jitter}, 0.86)`;
          }
          ctx.fillRect(x + 3, y + 3, cs - 6, cs - 6);

          // Soft painted sheen highlight on top-left corner of each tile
          ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
          ctx.fillRect(x + 6, y + 6, cs - 12, 8);
        }
      }
      // Subtle warm dusty-rose grout lines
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

function makePastelWallTex(): THREE.CanvasTexture {
  return createPainterlyTexture({
    width: 512,
    height: 512,
    seed: 4042,
    topColor: "#fff6e8",
    midColor: "#fdebd8",
    bottomColor: "#f7dcc9",
    warmBlotch: "#fffaf2",
    coolBlotch: "#f2c6d4",
    blotchCount: 38,
    blotchAlpha: 0.14,
    paperGrain: 0.036,
    repeatX: 2,
    repeatY: 1,
    overlay: (ctx, w, h) => {
      // Delicate vertical pastel cream-blush bakery wallpaper stripes
      const stripes = 12;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        if (i % 2 === 0) {
          ctx.fillStyle = "rgba(255, 224, 232, 0.24)";
          ctx.fillRect(i * sw, 0, sw * 0.56, h);
        }
      }
    },
  });
}

function makeAwningStripeTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const stripes = 10;
  const sw = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#ff7ea8" : "#fffaf4";
    ctx.fillRect(i * sw, 0, sw + 1, 256);
    // Subtle painterly cloth crease shading
    ctx.fillStyle = "rgba(168, 56, 94, 0.10)";
    ctx.fillRect(i * sw + sw - 5, 0, 5, 256);
  }
  // Bottom trim band
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.fillRect(0, 232, 512, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeMenuBoardTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext("2d")!;

  // Chalkboard slate with soft indigo-plum tone
  ctx.fillStyle = "#2b293b";
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = "#f4b9cb";
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 480, 352);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd6e6";
  ctx.font = '900 44px "Arial Black", system-ui, sans-serif';
  ctx.fillText("SWEET CLOUD", 256, 78);

  ctx.fillStyle = "#ffe699";
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText("★  FRESH BAKERY  ★", 256, 114);

  const items = [
    ["CUPCAKES", "$3.50"],
    ["MACARONS", "$4.00"],
    ["PINK LATTE", "$4.50"],
    ["HONEY TEA", "$3.00"],
  ];
  ctx.textAlign = "left";
  ctx.font = '700 28px system-ui, sans-serif';
  items.forEach(([name, price], i) => {
    const y = 176 + i * 48;
    ctx.fillStyle = "#fff4eb";
    ctx.fillText(name, 54, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#a8f0d8";
    ctx.fillText(price, 458, y);
    ctx.textAlign = "left";
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTeddyFaceTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#d99d6a";
  ctx.fillRect(0, 0, 256, 256);

  // Cream snout oval
  ctx.fillStyle = "#f9e3c6";
  ctx.beginPath();
  ctx.ellipse(128, 152, 54, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rosy pastel cheeks
  ctx.fillStyle = "rgba(255, 134, 164, 0.55)";
  ctx.beginPath();
  ctx.ellipse(66, 142, 22, 14, 0, 0, Math.PI * 2);
  ctx.ellipse(190, 142, 22, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Button eyes with cheerful specular highlight
  ctx.fillStyle = "#1c1314";
  ctx.beginPath();
  ctx.arc(92, 108, 14, 0, Math.PI * 2);
  ctx.arc(164, 108, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(97, 103, 5, 0, Math.PI * 2);
  ctx.arc(169, 103, 5, 0, Math.PI * 2);
  ctx.fill();

  // Cute chocolate button nose & stitched smile
  ctx.fillStyle = "#4a271c";
  ctx.beginPath();
  ctx.ellipse(128, 138, 18, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#4a271c";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(128, 150);
  ctx.lineTo(128, 166);
  ctx.moveTo(104, 164);
  ctx.quadraticCurveTo(116, 178, 128, 166);
  ctx.quadraticCurveTo(140, 178, 152, 164);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePosterTex(variant: "cupcake" | "macaron"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = variant === "cupcake" ? "#ffe4ee" : "#e2f7f0";
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = variant === "cupcake" ? "#f497b6" : "#80d4be";
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 292);

  if (variant === "cupcake") {
    // Stylized pastel cupcake illustration
    ctx.fillStyle = "#f2b880";
    ctx.beginPath();
    ctx.moveTo(76, 172);
    ctx.lineTo(180, 172);
    ctx.lineTo(164, 242);
    ctx.lineTo(92, 242);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ff85b3";
    ctx.beginPath();
    ctx.arc(128, 152, 54, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(128, 126, 36, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#ff4567";
    ctx.beginPath();
    ctx.arc(128, 86, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7a3b52";
    ctx.textAlign = "center";
    ctx.font = '900 24px "Arial Black", sans-serif';
    ctx.fillText("SWEET DAY", 128, 282);
  } else {
    // Stacked macarons illustration
    const cols = ["#ffb3c6", "#fff0a6", "#a8e6cf"];
    cols.forEach((col, i) => {
      const y = 104 + i * 52;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(66, y, 124, 38, 19);
      ctx.fill();
      ctx.fillStyle = "#fffdf7";
      ctx.fillRect(72, y + 16, 112, 8);
    });
    ctx.fillStyle = "#2b6b5c";
    ctx.textAlign = "center";
    ctx.font = '900 24px "Arial Black", sans-serif';
    ctx.fillText("FRESHLY BAKED", 128, 282);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawBakerySkyCanvas(
  ctx: CanvasRenderingContext2D,
  mood: BakerySkyMood,
  t: number
) {
  const w = 1024;
  const h = 512;
  const g = ctx.createLinearGradient(0, 0, 0, h);

  if (mood === "sunny") {
    g.addColorStop(0, "#66bdf5");
    g.addColorStop(0.50, "#b8e4ff");
    g.addColorStop(0.84, "#ffe2ec");
    g.addColorStop(1, "#fff3db");
  } else if (mood === "midnight") {
    // Eerie 3 AM deep midnight blue
    g.addColorStop(0, "#05091f");
    g.addColorStop(0.50, "#0e1d47");
    g.addColorStop(0.84, "#1b3366");
    g.addColorStop(1, "#243b6b");
  } else if (mood === "gothic") {
    // Dramatic gothic-plum & deep violet haunted café flash (brief scare beat on "I'm scared!")
    g.addColorStop(0, "#0b0618");
    g.addColorStop(0.45, "#26113d");
    g.addColorStop(0.80, "#541d48");
    g.addColorStop(1, "#38183f");
  } else if (mood === "twilight") {
    // Tense dusk plum-indigo twilight
    g.addColorStop(0, "#1c1845");
    g.addColorStop(0.45, "#59306b");
    g.addColorStop(0.78, "#c25a70");
    g.addColorStop(1, "#f29c79");
  } else {
    // Sunlit calm pastel snap-back (warm golden-pink morning glow)
    g.addColorStop(0, "#5cb4f2");
    g.addColorStop(0.48, "#b5e0ff");
    g.addColorStop(0.80, "#ffd9e8");
    g.addColorStop(1, "#ffefc8");
  }

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (mood === "midnight" || mood === "gothic") {
    // Twinkling stars & pale eerie crescent moon
    for (let i = 0; i < 68; i++) {
      const sx = (i * 173 + 31) % w;
      const sy = (i * 67 + 19) % 270;
      const tw = 0.4 + 0.6 * Math.sin(t * 2.8 + i * 1.4);
      ctx.fillStyle =
        mood === "gothic"
          ? `rgba(235, 205, 255, ${(0.28 + 0.68 * tw).toFixed(2)})`
          : `rgba(220, 238, 255, ${(0.28 + 0.68 * tw).toFixed(2)})`;
      const r = i % 5 === 0 ? 3.2 : 1.9;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const moonX = mood === "gothic" ? 650 : 690;
    const moonY = 128;
    const halo = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 138);
    halo.addColorStop(0, mood === "gothic" ? "rgba(226, 178, 255, 0.52)" : "rgba(195, 224, 255, 0.48)");
    halo.addColorStop(1, mood === "gothic" ? "rgba(128, 60, 190, 0)" : "rgba(130, 175, 255, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 138, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = mood === "gothic" ? "#f4e6ff" : "#e6f2ff";
    ctx.beginPath();
    ctx.arc(moonX, moonY, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mood === "gothic" ? "#1e0d33" : "#0b173c";
    ctx.beginPath();
    ctx.arc(moonX + 16, moonY - 9, 35, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Painterly glowing sun disc
    const sunX = mood === "twilight" ? 660 : 380;
    const sunY = mood === "twilight" ? 292 : 148;
    const haloR = mood === "twilight" ? 175 : 148;
    const halo = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, haloR);
    halo.addColorStop(
      0,
      mood === "twilight" ? "rgba(255, 198, 148, 0.92)" : "rgba(255, 252, 228, 0.95)"
    );
    halo.addColorStop(
      0.45,
      mood === "twilight" ? "rgba(255, 124, 108, 0.38)" : "rgba(255, 232, 195, 0.32)"
    );
    halo.addColorStop(1, "rgba(255, 220, 180, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = mood === "twilight" ? "#ffe0b2" : "#fffcf0";
    ctx.beginPath();
    ctx.arc(sunX, sunY, mood === "twilight" ? 42 : 46, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft drifting cotton-candy pastel clouds
  const cloudCol =
    mood === "midnight"
      ? "rgba(42, 68, 126, 0.36)"
      : mood === "gothic"
      ? "rgba(116, 52, 138, 0.42)"
      : mood === "twilight"
      ? "rgba(242, 146, 152, 0.44)"
      : "rgba(255, 252, 250, 0.82)";
  ctx.fillStyle = cloudCol;
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 280 + t * 10 + 70) % (w + 260)) - 130;
    const cy = 118 + (i % 2) * 58;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.arc(cx + 38, cy - 14, 46, 0, Math.PI * 2);
    ctx.arc(cx + 84, cy, 34, 0, Math.PI * 2);
    ctx.fill();
  }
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

  // Subtle LED panel border
  ctx.strokeStyle = isCrashTriggered ? "#ff4d5a" : "#3a5085";
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Subtle scanline glow
  const g = ctx.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, 230);
  g.addColorStop(0, isCrashTriggered ? "rgba(255, 58, 76, 0.24)" : "rgba(255, 82, 82, 0.14)");
  g.addColorStop(1, "rgba(10, 14, 30, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(14, 14, w - 28, h - 28);

  const colonOn = Math.sin(t * 9.5) > -0.25 || isCrashTriggered;
  const timeText = colonOn ? "3:00" : "3 00";

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '900 132px "Arial Black", system-ui, sans-serif';
  ctx.fillStyle = isCrashTriggered ? "#ff384c" : "#ff5a66";
  ctx.fillText(timeText, w * 0.44, h * 0.54);

  ctx.font = '900 44px "Arial Black", system-ui, sans-serif';
  ctx.fillStyle = "#ff9eaa";
  ctx.fillText("AM", w * 0.84, h * 0.62);

  // Tiny alarm bell indicator
  ctx.fillStyle = isCrashTriggered ? "#ffe24a" : "#8ba8e0";
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(isCrashTriggered ? "CRASH!!" : "HOME ALONE", w * 0.5, 42);
}

function drawNoPhoneBadgeCanvas(ctx: CanvasRenderingContext2D, t: number) {
  const w = 512;
  const h = 512;
  ctx.clearRect(0, 0, w, h);

  const pulse = 0.5 + 0.5 * Math.sin(t * 12);

  // Bold circular comic warning medallion
  ctx.fillStyle = "#181d30";
  ctx.beginPath();
  ctx.arc(256, 256, 236, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pulse > 0.5 ? "#ff4757" : "#ff8a5c";
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Pulled-out inside-out empty pocket cloth silhouette (left-center)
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

  // Dashed stitching inside empty pocket
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(124, 174);
  ctx.quadraticCurveTo(170, 212, 186, 274);
  ctx.stroke();
  ctx.setLineDash([]);

  // Dotted missing smartphone outline on right with red X slash
  ctx.strokeStyle = "#93c5fd";
  ctx.lineWidth = 7;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.roundRect(274, 118, 112, 188, 18);
  ctx.stroke();
  ctx.setLineDash([]);

  // Question mark inside missing phone
  ctx.fillStyle = "#ffe24a";
  ctx.font = '900 84px "Arial Black", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 330, 214);

  // Red diagonal "no" slash over missing phone
  ctx.strokeStyle = "#ff3b4e";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(260, 126);
  ctx.lineTo(400, 298);
  ctx.stroke();

  // Bottom bold banner "NO PHONE!"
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
  const cx = 128;
  const cy = 128;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 116 : 54;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 118);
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
// Sub-Components for Reusable Cute Bakery Geometry
// ---------------------------------------------------------------------------

type CupcakeProps = {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  linerMat: THREE.Material;
  frostingMat: THREE.Material;
  cherryMat: THREE.Material;
};

const PastelCupcake: React.FC<CupcakeProps> = ({
  position,
  rotation = [0, 0, 0],
  scale = 1,
  linerMat,
  frostingMat,
  cherryMat,
}) => (
  <group position={position} rotation={rotation} scale={[scale, scale, scale]}>
    {/* Fluted cupcake wrapper */}
    <mesh position={[0, 0.042, 0]} castShadow material={linerMat}>
      <cylinderGeometry args={[0.054, 0.038, 0.084, 12]} />
    </mesh>
    {/* Swirled frosting base + peak */}
    <mesh position={[0, 0.092, 0]} castShadow material={frostingMat}>
      <sphereGeometry args={[0.058, 14, 12]} />
    </mesh>
    <mesh position={[0, 0.132, 0]} castShadow material={frostingMat}>
      <coneGeometry args={[0.044, 0.055, 12]} />
    </mesh>
    {/* Glossy cherry on top */}
    <mesh position={[0, 0.165, 0]} material={cherryMat}>
      <sphereGeometry args={[0.017, 10, 10]} />
    </mesh>
  </group>
);

type BistroChairProps = {
  position: [number, number, number];
  rotation?: [number, number, number];
  frameMat: THREE.Material;
  cushionMat: THREE.Material;
};

const PastelBistroChair: React.FC<BistroChairProps> = ({
  position,
  rotation = [0, 0, 0],
  frameMat,
  cushionMat,
}) => (
  <group position={position} rotation={rotation}>
    {/* Four slim painted café legs */}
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
    {/* Seat frame + plush pastel cushion */}
    <mesh
      position={[0, DIORAMA_SCALE.chairHeight, 0]}
      castShadow
      receiveShadow
      material={frameMat}
    >
      <cylinderGeometry args={[0.23, 0.22, 0.04, 18]} />
    </mesh>
    <mesh position={[0, DIORAMA_SCALE.chairHeight + 0.032, 0]} castShadow material={cushionMat}>
      <cylinderGeometry args={[0.21, 0.215, 0.036, 18]} />
    </mesh>
    {/* Backrest posts + rounded pastel back medallion */}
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
// Main World Component
// ---------------------------------------------------------------------------

export const BakeryWorld: React.FC<BakeryWorldProps> = ({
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
}) => {
  const mats = useMemo(() => {
    const makeW = (opts: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial(opts);
      applyKlausWorldShader(m);
      return m;
    };

    const floorTex = makeCheckeredFloorTex();
    const wallTex = makePastelWallTex();
    const awningTex = makeAwningStripeTex();
    const woodTex = createPainterlyWood({
      orientation: "horizontal",
      planks: 6,
      baseTop: "#e3b892",
      baseBottom: "#c9956c",
      warmBlotch: "#f7dcc0",
      coolBlotch: "#9e6b54",
      seed: 4045,
      repeatX: 2,
      repeatY: 1,
    });
    const menuTex = makeMenuBoardTex();
    const teddyFaceTex = makeTeddyFaceTex();
    const posterCupcakeTex = makePosterTex("cupcake");
    const posterMacaronTex = makePosterTex("macaron");
    const busSignTex = makeBusSignTex();
    const crashStarTex = makeStarburstTex("#ffffff", "#ffe26a");
    const bagPopStarTex = makeStarburstTex("#fff8d6", "#ff9e5e");
    const redGlowTex = createGlowSpriteTexture("#ff5252", "#ff1e38");
    const cyanGlowTex = createGlowSpriteTexture("#c8ffff", "#38e8ff");
    const warmGlowTex = createGlowSpriteTexture("#fff6d6", "#ffbf66");

    // Dynamic sky canvas
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const skyCtx = skyCanvas.getContext("2d")!;
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false });

    // Dynamic 3:00 AM alarm clock screen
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

    // Dynamic B2 "NO PHONE" empty pocket badge
    const badgeCanvas = document.createElement("canvas");
    badgeCanvas.width = 512;
    badgeCanvas.height = 512;
    const badgeCtx = badgeCanvas.getContext("2d")!;
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeMat = new THREE.MeshBasicMaterial({
      map: badgeTex,
      transparent: true,
    });

    return {
      // Textures for disposal
      textures: [
        floorTex,
        wallTex,
        awningTex,
        woodTex,
        menuTex,
        teddyFaceTex,
        posterCupcakeTex,
        posterMacaronTex,
        busSignTex,
        crashStarTex,
        bagPopStarTex,
        redGlowTex,
        cyanGlowTex,
        warmGlowTex,
        skyTex,
        clockTex,
        badgeTex,
      ],
      skyCtx,
      skyTex,
      skyMat,
      clockCtx,
      clockTex,
      clockScreenMat,
      badgeCtx,
      badgeTex,
      badgeMat,

      // Architecture & furniture materials
      floorMat: makeW({ map: floorTex, roughness: 0.74 }),
      wallMat: makeW({ map: wallTex, roughness: 0.88 }),
      wainscotMat: makeW({ color: "#f6c2d2", roughness: 0.80 }),
      trimCreamMat: makeW({ color: "#fff7ec", roughness: 0.72 }),
      woodMat: makeW({ map: woodTex, roughness: 0.72 }),
      awningMat: makeW({ map: awningTex, roughness: 0.78, side: THREE.DoubleSide }),
      mintFrameMat: makeW({ color: "#9ee2cd", roughness: 0.56 }),
      blushCushionMat: makeW({ color: "#ff9ebb", roughness: 0.82 }),
      marbleTopMat: makeW({ color: "#fffaf5", roughness: 0.42 }),
      brassMat: makeW({ color: "#e5b869", roughness: 0.36, metalness: 0.45 }),
      menuMat: new THREE.MeshBasicMaterial({ map: menuTex }),
      posterCupcakeMat: new THREE.MeshBasicMaterial({ map: posterCupcakeTex }),
      posterMacaronMat: new THREE.MeshBasicMaterial({ map: posterMacaronTex }),

      // Glass & translucent showcase materials (placed on NOINK)
      glassMat: new THREE.MeshStandardMaterial({
        color: "#e6f8ff",
        transparent: true,
        opacity: 0.24,
        roughness: 0.12,
        metalness: 0.1,
        depthWrite: false,
      }),
      windowGlassMat: new THREE.MeshStandardMaterial({
        color: "#dff4ff",
        transparent: true,
        opacity: 0.14,
        roughness: 0.08,
        depthWrite: false,
      }),

      // Exterior pastel street & houses
      roadMat: makeW({ color: "#687082", roughness: 0.90 }),
      sidewalkMat: makeW({ color: "#e8dfd5", roughness: 0.86 }),
      housePeachMat: makeW({ color: "#f7c7b2", roughness: 0.85 }),
      houseMintMat: makeW({ color: "#bfe8dc", roughness: 0.85 }),
      houseLavenderMat: makeW({ color: "#d5c8f2", roughness: 0.85 }),
      roofCoralMat: makeW({ color: "#d97a7e", roughness: 0.82 }),
      extWinWarmMat: new THREE.MeshBasicMaterial({ color: "#fff2c2" }),
      extWinNightMat: new THREE.MeshBasicMaterial({ color: "#ffd578" }),
      foliageMat: makeW({ color: "#68b67c", roughness: 0.84 }),

      // Pastries, teacup, plush teddy
      linerPinkMat: makeW({ color: "#f5b0cb", roughness: 0.80 }),
      linerGoldMat: makeW({ color: "#f5d78c", roughness: 0.80 }),
      frostPinkMat: makeW({ color: "#ff8ab8", roughness: 0.58 }),
      frostMintMat: makeW({ color: "#8ee6cc", roughness: 0.58 }),
      frostLemonMat: makeW({ color: "#ffe785", roughness: 0.58 }),
      frostLavMat: makeW({ color: "#c9a8ff", roughness: 0.58 }),
      frostChocMat: makeW({ color: "#784836", roughness: 0.62 }),
      cherryMat: makeW({ color: "#e63956", roughness: 0.30 }),
      teacupMat: makeW({ color: "#fff5f8", roughness: 0.34 }),
      teaLiquidMat: makeW({ color: "#d48a4c", roughness: 0.25 }),
      teddyFurMat: makeW({ color: "#d49562", roughness: 0.92 }),
      teddySnoutMat: makeW({ color: "#f8e0c2", roughness: 0.88 }),
      teddyFaceMat: makeW({ map: teddyFaceTex, roughness: 0.86 }),
      teddyBowMat: makeW({ color: "#ff5c8a", roughness: 0.72 }),
      lampShadeMat: makeW({
        color: "#ffdbe8",
        emissive: new THREE.Color("#ffd099"),
        emissiveIntensity: 0.32,
        roughness: 0.55,
      }),
      buntingMats: [
        makeW({ color: "#ff94b8", roughness: 0.8, side: THREE.DoubleSide }),
        makeW({ color: "#9ee2cd", roughness: 0.8, side: THREE.DoubleSide }),
        makeW({ color: "#ffe388", roughness: 0.8, side: THREE.DoubleSide }),
        makeW({ color: "#c9b2ff", roughness: 0.8, side: THREE.DoubleSide }),
      ],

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

      // Prop 3: Sprinkles
      sprinkleMats: [
        makeW({ color: "#ff72a4", roughness: 0.45 }),
        makeW({ color: "#6de0be", roughness: 0.45 }),
        makeW({ color: "#ffdc5e", roughness: 0.45 }),
        makeW({ color: "#80bfff", roughness: 0.45 }),
        makeW({ color: "#c299ff", roughness: 0.45 }),
      ],

      // Prop 4: B2 City Bus + Dust + Red Tail-Lights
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

      // Prop 5: C1 Oversized Winged Beetle/Cockroach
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
      warmGlowMat: new THREE.MeshBasicMaterial({
        map: warmGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      mats.textures.forEach((tx) => tx.dispose());
      mats.buntingMats.forEach((m) => m.dispose());
      mats.sprinkleMats.forEach((m) => m.dispose());
      Object.values(mats).forEach((v) => {
        if (v instanceof THREE.Material) v.dispose();
      });
    };
  }, [mats]);

  // Synchronous per-frame dynamic canvas updates (Remotion deterministic)
  const effGothic = clamp01(skyMood === "gothic" ? 1 : gothicBlend);
  if (effGothic > 0.001 && effGothic < 0.999) {
    drawBakerySkyCanvas(mats.skyCtx, skyMood, t);
    mats.skyCtx.save();
    mats.skyCtx.globalAlpha = effGothic;
    drawBakerySkyCanvas(mats.skyCtx, "gothic", t);
    mats.skyCtx.restore();
  } else {
    drawBakerySkyCanvas(mats.skyCtx, effGothic >= 0.999 ? "gothic" : skyMood, t);
  }
  mats.skyTex.needsUpdate = true;

  // Smoothly tint exterior townhouse windows during gothic cross-fade (zero 1-frame snap)
  mats.extWinWarmMat.color.set("#fff2c2").lerp(new THREE.Color("#ffd578"), effGothic);

  if (b1CrashPhase > 0.005) {
    drawAlarmClockCanvas(mats.clockCtx, t, b1CrashPhase >= 0.32);
    mats.clockTex.needsUpdate = true;
  }
  if (b2BusPhase > 0.18) {
    drawNoPhoneBadgeCanvas(mats.badgeCtx, t);
    mats.badgeTex.needsUpdate = true;
  }

  // Deterministic sprinkles cloud (ambient + Mid-Pivot burst)
  const sprinkles = useMemo(() => {
    const rng = createSeededRng(40499);
    const items: {
      x: number;
      y: number;
      z: number;
      rx: number;
      ry: number;
      rz: number;
      sp: number;
      ph: number;
      colIdx: number;
      ambient: boolean;
    }[] = [];
    for (let i = 0; i < 32; i++) {
      const isAmbient = i < 8;
      items.push({
        x: -1.8 + rng() * 3.6,
        y: isAmbient ? 1.72 + rng() * 1.05 : 1.05 + rng() * 1.80,
        z: -1.6 + rng() * 1.95,
        rx: rng() * Math.PI,
        ry: rng() * Math.PI,
        rz: rng() * Math.PI,
        sp: 0.45 + rng() * 0.65,
        ph: rng() * Math.PI * 2,
        colIdx: i % 5,
        ambient: isAmbient,
      });
    }
    return items;
  }, []);

  // Deterministic 10 ceramic plate shatter shards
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

  // Deterministic paper-bag burst confetti scraps
  const bagScraps = useMemo(() => {
    const rng = createSeededRng(40488);
    return Array.from({ length: 8 }, (_, idx) => {
      const a = (idx / 8) * Math.PI * 2;
      return {
        vx: Math.cos(a) * (0.35 + rng() * 0.32),
        vy: 0.30 + Math.sin(a) * 0.28 + rng() * 0.25,
        vz: (rng() - 0.5) * 0.25,
        spin: (rng() - 0.5) * 12,
        s: 0.04 + rng() * 0.03,
      };
    });
  }, []);

  // -------------------------------------------------------------------------
  // Lighting Rig Parameters (GPU-Safe: 1 directional + 1 hemi + non-shadow points)
  // -------------------------------------------------------------------------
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
            // Sunny pastel morning default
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

  // -------------------------------------------------------------------------
  // Hero Prop Derived Kinematics
  // -------------------------------------------------------------------------

  // 1) A2 Typing Bubble
  const a2Active = a2TypingPhase > 0.005;
  const a2Pop = easeOutBack(Math.min(1, a2TypingPhase / 0.16));
  const a2RevealShake = a2RevealPhase > 0.01 ? Math.sin(t * 48) * 0.014 * a2RevealPhase : 0;
  // Dots appear (0..0.42), vanish nervously (0.42..0.58), and return faster (0.58..1.0)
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

  // 2) B1 3 AM Clock + Shattering Plate
  const b1Active = b1CrashPhase > 0.005;
  const b1ClockPop = easeOutBack(Math.min(1, b1CrashPhase / 0.14));
  const b1Shattered = b1CrashPhase >= 0.32;
  const b1ShatterT = b1Shattered ? clamp01((b1CrashPhase - 0.32) / 0.68) : 0;
  const b1ClockShake = b1Shattered ? Math.sin(t * 62) * 0.018 * (1 - b1ShatterT * 0.55) : 0;

  // 3) B2 City Bus + Empty Pocket Badge
  const b2BusActive = b2BusPhase > 0.005;
  const b2BusX = -2.2 + b2BusPhase * 6.4;
  const b2BadgeP = b2BusPhase > 0.22 ? easeOutBack(Math.min(1, (b2BusPhase - 0.22) / 0.18)) : 0;

  // 4) C1 Winged Bug + Cupcake Panic
  const c1Active = c1BugPhase > 0.005;
  const c1Airborne = c1BugPhase >= 0.45;
  const c1FlyT = c1Airborne ? clamp01((c1BugPhase - 0.45) / 0.55) : 0;
  const c1FlyEase = smoothstep(c1FlyT);
  // Perched on pastel back window mullion -> swooping dive-bomb toward Alex (tight 9:16 framing)
  const bugX = c1Airborne
    ? Math.min(
        0.44,
        0.62 + (0.34 - 0.62) * c1FlyEase + Math.sin(c1FlyT * Math.PI * 3.5) * 0.14 * (1 - c1FlyT * 0.45)
      )
    : 0.62 + Math.sin(t * 24) * 0.006 * (c1BugPhase > 0.32 ? 1 : 0);
  const bugY = c1Airborne
    ? Math.min(
        1.74,
        1.82 + (1.52 - 1.82) * c1FlyEase + Math.sin(c1FlyT * Math.PI * 2.5) * 0.16
      )
    : 1.82;
  const bugZ = c1Airborne
    ? -3.72 + (0.24 - -3.72) * c1FlyEase
    : -3.72;
  const bugScale = c1Active ? 0.001 + 0.999 * easeOutBack(Math.min(1, c1BugPhase / 0.10)) : 0;
  const bugWingAngle = c1Airborne
    ? 0.65 + Math.sin(t * 78) * 0.62
    : c1BugPhase > 0.34
    ? 0.12 + smoothstep((c1BugPhase - 0.34) / 0.11) * 0.48
    : 0.06;
  const c1CupcakePanic = c1Airborne ? Math.sin(Math.min(1, c1FlyT * 1.4) * Math.PI) : 0;

  // 5) IRL Payoff: Paper Bag Burst + Teacup Rattle + Cupcake Levitation
  const irlActive = irlPayoffPhase > 0.005;
  const bagPopped = irlPayoffPhase >= 0.15;
  const bagBurstT = bagPopped ? clamp01((irlPayoffPhase - 0.15) / 0.65) : 0;
  const cupRattleAmt =
    irlActive && irlPayoffPhase < 0.78
      ? Math.sin(clamp01(irlPayoffPhase / 0.78) * Math.PI)
      : 0;
  const cupcakeLevitate = irlActive ? smoothstep(Math.min(1, irlPayoffPhase / 0.32)) : 0;

  return (
    <group>
      {/* ================================================================= */}
      {/* GPU-SAFE LIGHTING RIG (Single 2048x2048 Directional + Hemi + Bounce) */}
      {/* ================================================================= */}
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
          <hemisphereLight
            args={[lightCfg.hemiSky, lightCfg.hemiGround, lightCfg.hemiInt]}
          />
          {/* Non-shadow warm pastry-case bounce light */}
          <pointLight
            position={[-1.4, 2.35, -1.65]}
            color={lightCfg.interiorCol}
            intensity={lightCfg.interiorInt}
            distance={7.5}
            decay={2}
          />
          {/* Non-shadow arched-window / IRL cyan-gold bounce light */}
          <pointLight
            position={[0.45, 2.15, -2.25]}
            color={irlActive ? "#a8f2ff" : lightCfg.windowCol}
            intensity={irlActive ? lightCfg.windowInt + 1.15 * irlPayoffPhase : lightCfg.windowInt}
            distance={7.0}
            decay={2}
          />
          {/* Non-shadow front-right accent fill (pulses red on B1 3 AM crash) */}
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
      {/* EXTERIOR SKY BACKDROP + PASTEL STREET VISTA (Behind Arched Window) */}
      {/* ================================================================= */}
      <mesh position={[0, 3.8, -15.5]} material={mats.skyMat} layers={NOINK}>
        <planeGeometry args={[36, 18]} />
      </mesh>

      {/* Sidewalk + Street Road Strip Outside Window */}
      <mesh
        position={[0, 0.02, -4.65]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.sidewalkMat}
      >
        <planeGeometry args={[18, 1.6]} />
      </mesh>
      <mesh
        position={[0, 0.0, -6.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.roadMat}
      >
        <planeGeometry args={[22, 3.2]} />
      </mesh>

      {/* Charming Pastel European Townhouses Across the Street (zero empty void at +-55 deg) */}
      <group position={[0, 0, -8.6]}>
        {[
          { x: -4.4, w: 2.6, h: 5.4, mat: mats.houseLavenderMat },
          { x: -1.8, w: 2.5, h: 5.0, mat: mats.housePeachMat },
          { x: 0.75, w: 2.6, h: 5.6, mat: mats.houseMintMat },
          { x: 3.35, w: 2.6, h: 4.9, mat: mats.housePeachMat },
          { x: 5.9, w: 2.5, h: 5.3, mat: mats.houseLavenderMat },
        ].map((h, idx) => (
          <group key={idx} position={[h.x, 0, (idx % 2) * -0.35]}>
            <mesh position={[0, h.h * 0.5, 0]} material={h.mat}>
              <boxGeometry args={[h.w, h.h, 1.4]} />
            </mesh>
            {/* Sloped coral roof cap */}
            <mesh position={[0, h.h + 0.35, 0.1]} rotation={[0.22, 0, 0]} material={mats.roofCoralMat}>
              <boxGeometry args={[h.w + 0.18, 0.55, 1.65]} />
            </mesh>
            {/* Warm glowing townhouse windows */}
            {[1.65, 3.05, 4.25].map((wy, wi) =>
              [-0.55, 0.55].map((wx, xi) => (
                <mesh
                  key={`${wi}-${xi}`}
                  position={[wx, wy, 0.72]}
                  material={skyMood === "midnight" ? mats.extWinNightMat : mats.extWinWarmMat}
                  layers={NOINK}
                >
                  <planeGeometry args={[0.42, 0.58]} />
                </mesh>
              ))
            )}
          </group>
        ))}
      </group>

      {/* Exterior Potted Planter Bushes on Sidewalk Below Window */}
      {[-1.55, 1.55].map((px, i) => (
        <group key={i} position={[px, 0, -4.42]}>
          <mesh position={[0, 0.24, 0]} material={mats.woodMat}>
            <cylinderGeometry args={[0.24, 0.19, 0.48, 12]} />
          </mesh>
          <mesh position={[0, 0.62, 0]} material={mats.foliageMat}>
            <icosahedronGeometry args={[0.34, 1]} />
          </mesh>
        </group>
      ))}

      {/* ================================================================= */}
      {/* BAKERY INTERIOR SHELL (3-Wall U-Diorama + Checkered Floor + Ceiling) */}
      {/* ================================================================= */}
      {/* Checkered Pastel Cream & Blush Tile Floor */}
      <mesh
        position={[0, 0, 0.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.floorMat}
      >
        <planeGeometry args={[12.5, 9.2]} />
      </mesh>

      {/* Back Wall (z = -3.85) Framed Around Big Central Arched Bakery Window (x in [-1.70, 1.70], y in [1.02, 3.25]) */}
      <group position={[0, 0, -3.85]}>
        {/* Lower wall under window (full width) */}
        <mesh position={[0, 0.51, 0]} receiveShadow material={mats.wainscotMat}>
          <boxGeometry args={[10.4, 1.02, 0.24]} />
        </mesh>
        {/* Cream chair-rail trim across lower wall */}
        <mesh position={[0, 1.04, 0.08]} receiveShadow material={mats.trimCreamMat}>
          <boxGeometry args={[10.4, 0.09, 0.20]} />
        </mesh>
        {/* Left wall pier beside arched window */}
        <mesh position={[-3.45, 2.75, 0]} receiveShadow material={mats.wallMat}>
          <boxGeometry args={[3.5, 3.5, 0.24]} />
        </mesh>
        {/* Right wall pier beside arched window */}
        <mesh position={[3.45, 2.75, 0]} receiveShadow material={mats.wallMat}>
          <boxGeometry args={[3.5, 3.5, 0.24]} />
        </mesh>
        {/* Upper header lintel above arched window */}
        <mesh position={[0, 3.92, 0]} receiveShadow material={mats.wallMat}>
          <boxGeometry args={[3.6, 1.24, 0.24]} />
        </mesh>
        {/* Decorative Arched Window Surround Molding + Mullions */}
        <mesh position={[-1.70, 2.18, 0.09]} castShadow material={mats.trimCreamMat}>
          <boxGeometry args={[0.14, 2.30, 0.16]} />
        </mesh>
        <mesh position={[1.70, 2.18, 0.09]} castShadow material={mats.trimCreamMat}>
          <boxGeometry args={[0.14, 2.30, 0.16]} />
        </mesh>
        {/* Curved top arch trim ring */}
        <mesh position={[0, 2.35, 0.09]} material={mats.trimCreamMat}>
          <torusGeometry args={[1.70, 0.085, 10, 32, Math.PI]} />
        </mesh>
        {/* Subtle vertical & horizontal window mullions (wide enough to show bus clearly!) */}
        <mesh position={[-0.62, 2.14, 0.04]} material={mats.trimCreamMat}>
          <boxGeometry args={[0.055, 2.22, 0.07]} />
        </mesh>
        <mesh position={[0.62, 2.14, 0.04]} material={mats.trimCreamMat}>
          <boxGeometry args={[0.055, 2.22, 0.07]} />
        </mesh>
        <mesh position={[0, 2.48, 0.04]} material={mats.trimCreamMat}>
          <boxGeometry args={[3.4, 0.055, 0.07]} />
        </mesh>
        {/* Faint glossy window glass pane (NOINK) */}
        <mesh position={[0, 2.16, 0.02]} material={mats.windowGlassMat} layers={NOINK}>
          <planeGeometry args={[3.35, 2.24]} />
        </mesh>

        {/* Iconic Striped Pink-and-White Interior Bakery Awning Above Window */}
        <group position={[0, 3.42, 0.44]} rotation={[0.42, 0, 0]}>
          <mesh castShadow material={mats.awningMat}>
            <boxGeometry args={[4.45, 0.10, 0.92]} />
          </mesh>
          {/* Scalloped pink/white front valence fringe */}
          {Array.from({ length: 12 }, (_, idx) => (
            <mesh
              key={idx}
              position={[-2.02 + idx * 0.368, -0.06, 0.44]}
              rotation={[-0.42, 0, 0]}
              material={idx % 2 === 0 ? mats.blushCushionMat : mats.trimCreamMat}
            >
              <cylinderGeometry args={[0.16, 0.16, 0.05, 12]} />
            </mesh>
          ))}
        </group>

        {/* Framed Pastel Posters Flanking the Arched Window */}
        <group position={[-2.62, 2.24, 0.14]}>
          <mesh castShadow material={mats.trimCreamMat}>
            <boxGeometry args={[0.78, 0.96, 0.05]} />
          </mesh>
          <mesh position={[0, 0, 0.032]} material={mats.posterCupcakeMat} layers={NOINK}>
            <planeGeometry args={[0.68, 0.86]} />
          </mesh>
        </group>
        <group position={[2.62, 2.24, 0.14]}>
          <mesh castShadow material={mats.trimCreamMat}>
            <boxGeometry args={[0.78, 0.96, 0.05]} />
          </mesh>
          <mesh position={[0, 0, 0.032]} material={mats.posterMacaronMat} layers={NOINK}>
            <planeGeometry args={[0.68, 0.86]} />
          </mesh>
        </group>
      </group>

      {/* Left Return Wall (x = -4.65) — Prevents any void when camera pans right-to-left */}
      <group position={[-4.65, 0, 0.15]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 2.3, 0]} receiveShadow material={mats.wallMat}>
          <boxGeometry args={[8.4, 4.6, 0.24]} />
        </mesh>
        <mesh position={[0, 0.51, 0.06]} receiveShadow material={mats.wainscotMat}>
          <boxGeometry args={[8.4, 1.02, 0.18]} />
        </mesh>
        <mesh position={[0, 1.04, 0.10]} receiveShadow material={mats.trimCreamMat}>
          <boxGeometry args={[8.4, 0.09, 0.16]} />
        </mesh>
        {/* Bakery Chalkboard Menu Sign on Left Wall */}
        <group position={[1.15, 2.15, 0.16]}>
          <mesh castShadow material={mats.woodMat}>
            <boxGeometry args={[1.55, 1.18, 0.07]} />
          </mesh>
          <mesh position={[0, 0, 0.042]} material={mats.menuMat} layers={NOINK}>
            <planeGeometry args={[1.42, 1.06]} />
          </mesh>
        </group>
      </group>

      {/* Right Return Wall (x = +4.65) — Prevents any void when camera pans left-to-right */}
      <group position={[4.65, 0, 0.15]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 2.3, 0]} receiveShadow material={mats.wallMat}>
          <boxGeometry args={[8.4, 4.6, 0.24]} />
        </mesh>
        <mesh position={[0, 0.51, 0.06]} receiveShadow material={mats.wainscotMat}>
          <boxGeometry args={[8.4, 1.02, 0.18]} />
        </mesh>
        <mesh position={[0, 1.04, 0.10]} receiveShadow material={mats.trimCreamMat}>
          <boxGeometry args={[8.4, 0.09, 0.16]} />
        </mesh>
        {/* Floating Pastry Display Shelves on Right Wall */}
        {[1.75, 2.45].map((sy, si) => (
          <mesh key={si} position={[-0.95, sy, 0.22]} castShadow material={mats.woodMat}>
            <boxGeometry args={[1.85, 0.08, 0.30]} />
          </mesh>
        ))}
      </group>

      {/* Cozy Pastel Ceiling + Crown Beams + Hanging Pendant Lamps + Bunting Flags */}
      <mesh
        position={[0, 4.45, 0.1]}
        rotation={[Math.PI / 2, 0, 0]}
        material={mats.trimCreamMat}
      >
        <planeGeometry args={[10.5, 9.0]} />
      </mesh>
      {[-2.6, -0.4, 1.8].map((bz, idx) => (
        <mesh key={idx} position={[0, 4.32, bz]} material={mats.woodMat}>
          <boxGeometry args={[9.6, 0.18, 0.22]} />
        </mesh>
      ))}

      {/* Hanging Pastel Pendant Lamps */}
      {[
        [-1.65, 3.28, -1.85],
        [1.65, 3.28, -1.85],
        [0.0, 3.52, -2.55],
      ].map((lp, idx) => (
        <group key={idx} position={lp as [number, number, number]}>
          <mesh position={[0, 0.52, 0]} material={mats.brassMat}>
            <cylinderGeometry args={[0.012, 0.012, 1.05, 8]} />
          </mesh>
          <mesh castShadow material={mats.lampShadeMat}>
            <coneGeometry args={[0.24, 0.22, 18, 1, true]} />
          </mesh>
          <mesh position={[0, -0.06, 0]} material={mats.extWinWarmMat} layers={NOINK}>
            <sphereGeometry args={[0.065, 10, 10]} />
          </mesh>
          <mesh position={[0, -0.08, 0.05]} material={mats.warmGlowMat} layers={NOINK}>
            <planeGeometry args={[0.72, 0.72]} />
          </mesh>
        </group>
      ))}

      {/* Festive Pastel Triangle Bunting Banner String Across Upper Back */}
      <group position={[0, 3.62, -3.15]}>
        {Array.from({ length: 11 }, (_, idx) => {
          const u = (idx - 5) / 5;
          const x = u * 3.8;
          const sag = (1 - u * u) * -0.26;
          return (
            <mesh
              key={idx}
              position={[x, sag, 0]}
              rotation={[0, 0, Math.PI]}
              material={mats.buntingMats[idx % mats.buntingMats.length]}
            >
              <coneGeometry args={[0.14, 0.24, 3]} />
            </mesh>
          );
        })}
      </group>

      {/* ================================================================= */}
      {/* GLASS PASTRY DISPLAY COUNTER (Left-Back, Filled with Cupcakes & Macarons) */}
      {/* ================================================================= */}
      <group position={[-1.95, 0, -2.35]} rotation={[0, 0.28, 0]}>
        {/* Pastel cream counter cabinet base */}
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow material={mats.trimCreamMat}>
          <BeveledBox args={[1.95, 0.88, 0.84]} radius={0.04} />
        </mesh>
        {/* Mint decorative front wainscoting panel */}
        <mesh position={[0, 0.44, 0.425]} receiveShadow material={mats.mintFrameMat}>
          <boxGeometry args={[1.76, 0.68, 0.03]} />
        </mesh>
        {/* Marble countertop */}
        <mesh position={[0, 0.90, 0]} castShadow receiveShadow material={mats.marbleTopMat}>
          <BeveledBox args={[2.04, 0.06, 0.92]} radius={0.02} />
        </mesh>
        {/* Glass Display Case Frame Posts */}
        {[
          [-0.90, 1.24, 0.36],
          [0.90, 1.24, 0.36],
          [-0.90, 1.24, -0.36],
          [0.90, 1.24, -0.36],
        ].map((p, i) => (
          <mesh key={i} position={p as [number, number, number]} material={mats.brassMat}>
            <cylinderGeometry args={[0.018, 0.018, 0.64, 8]} />
          </mesh>
        ))}
        {/* Interior Display Shelf */}
        <mesh position={[0, 1.22, 0]} material={mats.marbleTopMat}>
          <boxGeometry args={[1.74, 0.03, 0.62]} />
        </mesh>

        {/* Row of Colorful Pastel Cupcakes Inside Case (bottom & upper tier) */}
        {[
          { x: -0.62, y: 0.93, z: 0.06, f: mats.frostPinkMat, l: mats.linerPinkMat },
          { x: -0.34, y: 0.93, z: 0.08, f: mats.frostMintMat, l: mats.linerGoldMat },
          { x: -0.06, y: 0.93, z: 0.05, f: mats.frostLemonMat, l: mats.linerPinkMat },
          { x: 0.22, y: 0.93, z: 0.08, f: mats.frostLavMat, l: mats.linerGoldMat },
          { x: -0.48, y: 1.24, z: 0.0, f: mats.frostChocMat, l: mats.linerGoldMat },
          { x: -0.18, y: 1.24, z: 0.02, f: mats.frostPinkMat, l: mats.linerPinkMat },
        ].map((c, idx) => {
          const hop = idx >= 4 ? c1CupcakePanic * (0.06 + (idx % 2) * 0.04) : 0;
          return (
            <PastelCupcake
              key={idx}
              position={[c.x, c.y + hop, c.z]}
              rotation={[0, 0, hop * 1.4]}
              linerMat={c.l}
              frostingMat={c.f}
              cherryMat={mats.cherryMat}
            />
          );
        })}

        {/* Pastel Macaron Tower on Right Side of Glass Case */}
        <group position={[0.56, 0.93, 0.02]}>
          <mesh position={[0, 0.02, 0]} material={mats.brassMat}>
            <cylinderGeometry args={[0.16, 0.14, 0.04, 16]} />
          </mesh>
          {[
            { y: 0.065, r: 0.13, m: mats.frostPinkMat },
            { y: 0.12, r: 0.11, m: mats.frostMintMat },
            { y: 0.175, r: 0.09, m: mats.frostLemonMat },
            { y: 0.225, r: 0.07, m: mats.frostLavMat },
          ].map((mac, mi) => (
            <group key={mi} position={[0, mac.y, 0]}>
              <mesh material={mac.m}>
                <cylinderGeometry args={[mac.r, mac.r, 0.04, 16]} />
              </mesh>
              <mesh material={mats.trimCreamMat}>
                <cylinderGeometry args={[mac.r * 1.03, mac.r * 1.03, 0.012, 16]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Translucent Glass Case Panes (NOINK so cupcakes stay crisp!) */}
        <mesh position={[0, 1.25, 0.37]} material={mats.glassMat} layers={NOINK}>
          <planeGeometry args={[1.82, 0.64]} />
        </mesh>
        <mesh
          position={[0, 1.56, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={mats.glassMat}
          layers={NOINK}
        >
          <planeGeometry args={[1.82, 0.74]} />
        </mesh>
      </group>

      {/* ================================================================= */}
      {/* RIGHT-BACK BAKERY SHELF + SMILING PLUSH TEDDY BEAR                */}
      {/* ================================================================= */}
      <group position={[1.98, 0, -2.38]} rotation={[0, -0.28, 0]}>
        {/* Cozy Pastel Wooden Bakery Sideboard Cabinet */}
        <mesh position={[0, 0.56, 0]} castShadow receiveShadow material={mats.woodMat}>
          <BeveledBox args={[1.46, 1.12, 0.62]} radius={0.035} />
        </mesh>
        <mesh position={[0, 1.14, 0]} castShadow receiveShadow material={mats.trimCreamMat}>
          <BeveledBox args={[1.54, 0.06, 0.68]} radius={0.02} />
        </mesh>

        {/* Smiling Plush Teddy Bear Sitting Cheerfully on the Shelf! */}
        <group position={[-0.24, 1.17, 0.04]} rotation={[0, -0.18, 0]}>
          {/* Plump sitting body */}
          <mesh position={[0, 0.20, 0]} scale={[1.05, 1.12, 0.92]} castShadow material={mats.teddyFurMat}>
            <sphereGeometry args={[0.20, 18, 16]} />
          </mesh>
          {/* Soft cream belly patch */}
          <mesh position={[0, 0.19, 0.14]} scale={[0.72, 0.85, 0.45]} material={mats.teddySnoutMat}>
            <sphereGeometry args={[0.14, 14, 12]} />
          </mesh>
          {/* Seated paws & feet */}
          {[-0.14, 0.14].map((lx, i) => (
            <group key={i}>
              <mesh position={[lx, 0.07, 0.17]} rotation={[0.25, 0, 0]} castShadow material={mats.teddyFurMat}>
                <sphereGeometry args={[0.085, 12, 10]} />
              </mesh>
              <mesh position={[lx * 1.38, 0.26, 0.07]} rotation={[0, 0, lx > 0 ? -0.5 : 0.5]} castShadow material={mats.teddyFurMat}>
                <capsuleGeometry args={[0.055, 0.12, 8, 10]} />
              </mesh>
            </group>
          ))}
          {/* Cute Pink Bow Tie */}
          <mesh position={[-0.045, 0.36, 0.15]} rotation={[0, 0, 0.2]} material={mats.teddyBowMat}>
            <coneGeometry args={[0.045, 0.09, 6]} />
          </mesh>
          <mesh position={[0.045, 0.36, 0.15]} rotation={[0, 0, -0.2]} material={mats.teddyBowMat}>
            <coneGeometry args={[0.045, 0.09, 6]} />
          </mesh>
          <mesh position={[0, 0.36, 0.16]} material={mats.teddyBowMat}>
            <sphereGeometry args={[0.024, 8, 8]} />
          </mesh>
          {/* Teddy Head with Smiling Face CanvasTexture */}
          <mesh position={[0, 0.52, 0.02]} rotation={[0, -Math.PI / 2, 0]} castShadow material={mats.teddyFaceMat}>
            <sphereGeometry args={[0.195, 20, 16]} />
          </mesh>
          {/* Round Plush Ears */}
          {[-0.14, 0.14].map((ex, i) => (
            <group key={i} position={[ex, 0.68, 0.0]}>
              <mesh castShadow material={mats.teddyFurMat}>
                <sphereGeometry args={[0.068, 12, 10]} />
              </mesh>
              <mesh position={[0, 0, 0.032]} material={mats.teddySnoutMat}>
                <sphereGeometry args={[0.038, 10, 8]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Glass Candy Jar Filled with Pastel Gumdrops beside Teddy */}
        <group position={[0.36, 1.17, 0.02]}>
          <mesh position={[0, 0.16, 0]} material={mats.glassMat} layers={NOINK}>
            <cylinderGeometry args={[0.13, 0.13, 0.32, 16]} />
          </mesh>
          <mesh position={[0, 0.33, 0]} castShadow material={mats.blushCushionMat}>
            <cylinderGeometry args={[0.11, 0.13, 0.05, 16]} />
          </mesh>
          <mesh position={[0, 0.37, 0]} material={mats.brassMat}>
            <sphereGeometry args={[0.03, 10, 10]} />
          </mesh>
          {[
            [-0.04, 0.06, 0.03, mats.frostPinkMat],
            [0.05, 0.07, -0.02, mats.frostMintMat],
            [0.0, 0.13, 0.04, mats.frostLemonMat],
            [-0.03, 0.18, -0.03, mats.frostLavMat],
            [0.04, 0.21, 0.02, mats.frostPinkMat],
          ].map(([cx, cy, cz, m], ci) => (
            <mesh key={ci} position={[cx as number, cy as number, cz as number]} material={m as THREE.Material}>
              <sphereGeometry args={[0.048, 10, 10]} />
            </mesh>
          ))}
        </group>
      </group>

      {/* ================================================================= */}
      {/* COZY ROUND CAFÉ TABLE + 2 PASTEL CHAIRS (Hero Seating Ensemble)   */}
      {/* ================================================================= */}
      {/* Hero Chair 1 cleanly behind Alex's billboard at z = -0.44 */}
      <PastelBistroChair
        position={[0.0, 0, -0.44]}
        rotation={[0, 0.06, 0]}
        frameMat={mats.mintFrameMat}
        cushionMat={mats.blushCushionMat}
      />

      {/* Guest Chair 2 opposite the round café table */}
      <PastelBistroChair
        position={[-1.52, 0, -0.26]}
        rotation={[0, 1.42, 0]}
        frameMat={mats.mintFrameMat}
        cushionMat={mats.blushCushionMat}
      />

      {/* Round Café Table at [-0.86, 0, -0.18], tabletop at y = 0.74 */}
      <group position={[-0.86, 0, -0.18]}>
        {/* Flared brass & cream pedestal */}
        <mesh position={[0, 0.035, 0]} castShadow receiveShadow material={mats.brassMat}>
          <cylinderGeometry args={[0.21, 0.26, 0.07, 18]} />
        </mesh>
        <mesh position={[0, 0.38, 0]} castShadow material={mats.mintFrameMat}>
          <cylinderGeometry args={[0.048, 0.062, 0.68, 14]} />
        </mesh>
        {/* Round marble-cream tabletop */}
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow material={mats.marbleTopMat}>
          <cylinderGeometry args={[0.35, 0.34, 0.045, 24]} />
        </mesh>
        <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.brassMat}>
          <torusGeometry args={[0.35, 0.012, 8, 28]} />
        </mesh>

        {/* Pastel Teacup & Saucer (Rattles in Comic Shock during IRL!) */}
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

        {/* Mini Cake Stand + 3 Hero Cupcakes (Panic-Pop on C1 Bug + Levitate on IRL!) */}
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
              c1CupcakePanic *
              (0.11 + ci * 0.035) *
              Math.abs(Math.sin(t * 22 + cp.ph));
            const levY =
              cupcakeLevitate *
              (0.22 + ci * 0.065 + Math.sin(t * 3.8 + cp.ph) * 0.035);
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
      {/* HERO PROP 1 — A2 ("nervous"): GIANT FROSTED-GLASS 3D CHAT BUBBLE  */}
      {/* ================================================================= */}
      {a2Active && (
        <group
          position={[
            0.44 + a2RevealShake,
            1.60 + Math.sin(t * 3.2) * 0.024,
            -0.18,
          ]}
          rotation={[0, -0.22, a2RevealShake * 1.4]}
          scale={[0.76 * a2Pop, 0.76 * a2Pop, 0.76 * a2Pop]}
        >
          {/* Chunky beveled frosted-glass speech bubble body */}
          <mesh castShadow material={mats.bubbleShellMat}>
            <BeveledBox args={[0.78, 0.42, 0.14]} radius={0.065} segments={4} />
          </mesh>
          {/* Pastel/Amber glowing border frame */}
          <mesh position={[0, 0, -0.012]} material={a2RevealPhase > 0.05 ? mats.bubbleRevealRimMat : mats.bubbleRimMat}>
            <BeveledBox args={[0.83, 0.47, 0.10]} radius={0.075} segments={4} />
          </mesh>
          {/* 3D speech tail pointing down-left toward Alex */}
          <mesh
            position={[-0.24, -0.24, 0]}
            rotation={[0, 0, 2.55]}
            material={a2RevealPhase > 0.05 ? mats.bubbleRevealRimMat : mats.bubbleRimMat}
          >
            <coneGeometry args={[0.078, 0.16, 4]} />
          </mesh>
          {/* Three animated bouncing / vanishing / returning typing dots • • • */}
          {[-0.20, 0.0, 0.20].map((dx, di) => {
            const bounce =
              Math.max(0, Math.sin(t * dotWaveSpeed - di * 1.05)) * 0.052;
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
          {/* Floating Glowing 3:00 AM Retro Digital Alarm Clock (Upper-Left) */}
          <group
            position={[-0.40 + b1ClockShake, 1.84 + Math.sin(t * 3.0) * 0.018, -0.34]}
            rotation={[0.04, 0.22, b1ClockShake * 3.5]}
            scale={[0.76 * b1ClockPop, 0.76 * b1ClockPop, 0.76 * b1ClockPop]}
          >
            <mesh castShadow material={mats.clockBodyMat}>
              <BeveledBox args={[0.66, 0.36, 0.16]} radius={0.045} />
            </mesh>
            {/* Glowing red 3:00 AM LED face */}
            <mesh position={[0, 0, 0.084]} material={mats.clockScreenMat} layers={NOINK}>
              <planeGeometry args={[0.58, 0.28]} />
            </mesh>
            {/* Twin ringing chrome alarm bells on top */}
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
            {/* Subtle red alarm glow halo */}
            <mesh position={[0, 0, 0.095]} material={mats.redGlowMat} layers={NOINK}>
              <planeGeometry args={[1.05, 0.65]} />
            </mesh>
          </group>

          {/* 3D Ceramic Plate: Intact Wobble (0..0.32) -> 10 Spinning Porcelain Shards (>= 0.32) */}
          <group position={[0.54, 1.38, -0.28]}>
            {!b1Shattered ? (
              <group
                rotation={[
                  0.45 + Math.sin(t * 28) * 0.16,
                  -0.32,
                  Math.cos(t * 24) * 0.18,
                ]}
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
                      rotation={[
                        sh.spinX * b1ShatterT,
                        sh.spinY * b1ShatterT,
                        sh.spinZ * b1ShatterT,
                      ]}
                      scale={[fadeS, fadeS, fadeS]}
                      castShadow
                      material={sh.hasBlueStripe ? mats.plateBlueMat : mats.plateWhiteMat}
                    >
                      <coneGeometry args={[sh.w, sh.h * 1.4, 3]} />
                    </mesh>
                  );
                })}
                {/* Brief bright comic crash starburst flash right at shatter trigger */}
                {b1ShatterT < 0.26 && (
                  <mesh
                    position={[0, 0.02, 0.06]}
                    scale={[
                      0.55 + b1ShatterT * 2.2,
                      0.55 + b1ShatterT * 2.2,
                      1,
                    ]}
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
      {/* HERO PROP 3 — MID-PIVOT SUSPENDED SPRINKLES / CONFETTI            */}
      {/* (Driven strictly by worldTime `t` so hitStopClock freezes mid-air!) */}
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
              rotation={[
                sp.rx + t * sp.sp * 1.4,
                sp.ry + t * sp.sp * 1.1,
                sp.rz + t * 0.8,
              ]}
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
          {/* Stylized Colorful 3D City Minibus Zooming Outside Arched Window */}
          <group position={[b2BusX, 0.56, -5.45]} scale={[1.15, 1.15, 1.15]}>
            {/* Main teal bus chassis */}
            <mesh position={[0, 0.78, 0]} castShadow material={mats.busBodyMat}>
              <BeveledBox args={[2.55, 1.12, 1.04]} radius={0.10} />
            </mesh>
            {/* Coral accent stripe along side */}
            <mesh position={[0, 0.56, 0.525]} material={mats.busStripeMat}>
              <boxGeometry args={[2.48, 0.22, 0.03]} />
            </mesh>
            {/* Rounded cream roof cap */}
            <mesh position={[0, 1.38, 0]} material={mats.busRoofMat}>
              <BeveledBox args={[2.32, 0.14, 0.94]} radius={0.05} />
            </mesh>
            {/* Warm glowing side passenger windows */}
            {[-0.78, -0.18, 0.42, 0.96].map((wx, wi) => (
              <mesh key={wi} position={[wx, 0.96, 0.528]} material={mats.busWinMat} layers={NOINK}>
                <planeGeometry args={[0.46, 0.36]} />
              </mesh>
            ))}
            {/* Illuminated destination header sign */}
            <mesh position={[0.25, 1.24, 0.53]} material={mats.busSignMat} layers={NOINK}>
              <planeGeometry args={[0.72, 0.16]} />
            </mesh>
            {/* Spinning Wheels */}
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
            {/* Bright Glowing Red Tail-Lights on Rear (Left) End + Glow Halos */}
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
            {/* Cartoon Exhaust Dust Puffs Trailing Behind the Leaving Bus */}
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

          {/* Floating Empty Inside-Out Pocket / "NO PHONE!" Warning Medallion Beside Alex */}
          {b2BadgeP > 0.01 && (
            <group
              position={[
                0.42 + Math.sin(t * 36) * 0.008,
                1.54 + Math.sin(t * 3.4) * 0.020,
                -0.10,
              ]}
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
          {/* Chunky shiny mahogany beetle carapace body */}
          <mesh scale={[0.82, 1.32, 0.62]} castShadow material={mats.bugShellMat}>
            <sphereGeometry args={[0.14, 16, 14]} />
          </mesh>
          {/* Thorax & head */}
          <mesh position={[0, 0.17, 0.02]} scale={[0.92, 0.72, 0.78]} castShadow material={mats.bugBellyMat}>
            <sphereGeometry args={[0.095, 14, 12]} />
          </mesh>
          {/* Oversized goofy-menacing white eyes with tiny pupils */}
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
          {/* Two long twitching antennae */}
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
          {/* Six splayed cartoon insect legs */}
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
          {/* Two Translucent Iridescent Fluttering Wings */}
          {[-1, 1].map((side) => (
            <group
              key={side}
              position={[side * 0.04, 0.08, -0.04]}
              rotation={[
                -0.25,
                side * -bugWingAngle,
                side * (0.35 + bugWingAngle * 0.85),
              ]}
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
            /* Inflating kraft bakery paper bag right before Bestie pops it */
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
            /* Comic POP starburst + flying kraft-paper scraps */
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
                      rotation={[
                        sc.spin * bagBurstT,
                        sc.spin * 0.8 * bagBurstT,
                        si * 0.7,
                      ]}
                      scale={[fade, fade, fade]}
                      material={mats.paperBagMat}
                    >
                      <planeGeometry args={[sc.s * 1.4, sc.s]} />
                    </mesh>
                  );
                })}
            </>
          )}
          {/* Subtle ethereal cyan aura glow rising behind Alex's seat during IRL */}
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
