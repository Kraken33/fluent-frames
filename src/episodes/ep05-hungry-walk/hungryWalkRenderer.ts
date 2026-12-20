import type { DrawCharOpts, ModernCharConfig } from "../../engine/modernChar";
import { drawStyledModernChar } from "../../engine/world2d/charStyleProxy";
import type { Cam2DState } from "../../engine/world2d/types";

const W = 1080;
const H = 1920;
const INK = "#4a2f40"; // Signature warm dark plum Hilda/Gravity Falls outline

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp01(t);
const mod = (n: number, m: number) => ((n % m) + m) % m;

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function lerpHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const u = clamp01(t);
  const r = Math.round(r1 + (r2 - r1) * u);
  const g = Math.round(g1 + (g2 - g1) * u);
  const bl = Math.round(b1 + (b2 - b1) * u);
  return `rgb(${r},${g},${bl})`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function inkStroke(ctx: CanvasRenderingContext2D, width = 2.6, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

let grainTile: HTMLCanvasElement | null = null;
function getGrainTile(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  const img = g.createImageData(256, 256);
  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rand() > 0.5 ? 255 : 0;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = Math.floor(rand() * 255);
  }
  g.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

export type SkyMoodId = "morning" | "dusk" | "night_market" | "starry_park";

type SkyPalette = {
  top: string;
  mid: string;
  bot: string;
  hillFar: string;
  hillNear: string;
  starAlpha: number;
  sunAlpha: number;
  moonAlpha: number;
  sunbeamAlpha: number;
  ambientWash: string;
};

const PALETTES: Record<SkyMoodId, SkyPalette> = {
  morning: {
    top: "#5b7b8c",
    mid: "#d99e82",
    bot: "#f6d9a7",
    hillFar: "#7f8f8f",
    hillNear: "#5c7a6e",
    starAlpha: 0,
    sunAlpha: 1,
    moonAlpha: 0,
    sunbeamAlpha: 0.17,
    ambientWash: "rgba(255, 224, 165, 0.06)",
  },
  dusk: {
    top: "#3a4066",
    mid: "#9e6878",
    bot: "#e8a578",
    hillFar: "#5c4d69",
    hillNear: "#453a54",
    starAlpha: 0.35,
    sunAlpha: 0.25,
    moonAlpha: 0.55,
    sunbeamAlpha: 0.07,
    ambientWash: "rgba(128, 72, 102, 0.10)",
  },
  night_market: {
    top: "#22294a",
    mid: "#464069",
    bot: "#8c6175",
    hillFar: "#383557",
    hillNear: "#2c2947",
    starAlpha: 0.72,
    sunAlpha: 0,
    moonAlpha: 0.85,
    sunbeamAlpha: 0,
    ambientWash: "rgba(38, 30, 66, 0.14)",
  },
  starry_park: {
    top: "#1b2440",
    mid: "#2f4063",
    bot: "#586d87",
    hillFar: "#2b3b54",
    hillNear: "#223342",
    starAlpha: 1,
    sunAlpha: 0,
    moonAlpha: 1,
    sunbeamAlpha: 0,
    ambientWash: "rgba(26, 36, 64, 0.18)",
  },
};

function blendPalettes(a: SkyPalette, b: SkyPalette, u: number): SkyPalette {
  const t = clamp01(u);
  return {
    top: lerpHex(a.top, b.top, t),
    mid: lerpHex(a.mid, b.mid, t),
    bot: lerpHex(a.bot, b.bot, t),
    hillFar: lerpHex(a.hillFar, b.hillFar, t),
    hillNear: lerpHex(a.hillNear, b.hillNear, t),
    starAlpha: lerp(a.starAlpha, b.starAlpha, t),
    sunAlpha: lerp(a.sunAlpha, b.sunAlpha, t),
    moonAlpha: lerp(a.moonAlpha, b.moonAlpha, t),
    sunbeamAlpha: lerp(a.sunbeamAlpha, b.sunbeamAlpha, t),
    ambientWash: t < 0.5 ? a.ambientWash : b.ambientWash,
  };
}

export type HungryWorldState = {
  t: number;
  /** Time frozen during Mid-Pivot hitStop for drifting leaves */
  leafTime: number;
  worldX: number;
  /** Smooth palette blend */
  moodFrom: SkyMoodId;
  moodTo: SkyMoodId;
  moodBlend: number;
  /** Active zone index 0..4 (0: Bakery, 1: Closed Cafe, 2: Food Trucks, 3: Starry Park, 4: Morning Bench) */
  zoneIdx: number;
  /** 0..1 wipe progress when a foreground tree/pillar sweeps across at a zone transition */
  wipeProgress: number;
  wipeVariant: number;
  /** Prop animations (0 = off, >0 = active phase) */
  a2SteamP: number;
  a2GrowlP: number;
  b1ClosedP: number;
  b1LightsOff: boolean;
  b2ScooterP: number;
  c1HorseP: number;
  /** Tease & IRL bestie skit */
  bestieEnterP: number;
  bestieQuestionP: number;
  hangryBurstP: number;
  snackHandP: number;
  /** Character states */
  alexCfg: ModernCharConfig;
  alexOpts: DrawCharOpts;
  bestieCfg: ModernCharConfig;
  bestieOpts: DrawCharOpts;
  cam: Cam2DState;
};

// ============================================================================
// LAYER 0 & 1 — SKY, CELESTIALS, CLOUDS & GRAVITY FALLS PINE HILLS
// ============================================================================

function drawSkyAndHills(
  ctx: CanvasRenderingContext2D,
  pal: SkyPalette,
  worldX: number,
  t: number
) {
  const sg = ctx.createLinearGradient(0, 0, 0, 1280);
  sg.addColorStop(0, pal.top);
  sg.addColorStop(0.55, pal.mid);
  sg.addColorStop(1, pal.bot);
  ctx.fillStyle = sg;
  ctx.fillRect(-140, -140, W + 280, H + 280);

  // Twinkling storybook 4-point stars
  if (pal.starAlpha > 0.02) {
    ctx.save();
    const stars = [
      [120, 210, 6],
      [275, 165, 4.5],
      [440, 250, 7],
      [620, 185, 5],
      [815, 225, 6.5],
      [960, 310, 5],
      [185, 395, 4.5],
      [530, 365, 5.5],
      [735, 390, 4],
      [910, 470, 6],
      [340, 495, 4.5],
    ];
    for (const [sx, sy, sr] of stars) {
      const tw = 0.65 + 0.35 * Math.sin(t * 3.1 + sx * 0.1);
      ctx.fillStyle = `rgba(255, 246, 206, ${pal.starAlpha * tw})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.quadraticCurveTo(sx, sy, sx + sr, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + sr);
      ctx.quadraticCurveTo(sx, sy, sx - sr, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - sr);
      ctx.fill();
    }
    ctx.restore();
  }

  // Morning sun
  if (pal.sunAlpha > 0.02) {
    const sunX = 830;
    const sunY = 620;
    const g = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 260);
    g.addColorStop(0, `rgba(255, 248, 214, ${0.95 * pal.sunAlpha})`);
    g.addColorStop(0.35, `rgba(255, 218, 152, ${0.42 * pal.sunAlpha})`);
    g.addColorStop(1, "rgba(255, 218, 152, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 260, 0, Math.PI * 2);
    ctx.fill();
  }

  // Storybook glowing moon
  if (pal.moonAlpha > 0.02) {
    const mx = 845;
    const my = 595;
    const mg = ctx.createRadialGradient(mx, my, 20, mx, my, 175);
    mg.addColorStop(0, `rgba(255, 245, 208, ${0.48 * pal.moonAlpha})`);
    mg.addColorStop(1, "rgba(255, 245, 208, 0)");
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, 175, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = pal.moonAlpha;
    ctx.fillStyle = "#fff5d4";
    ctx.beginPath();
    ctx.arc(mx, my, 52, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 2.4, "rgba(74, 47, 64, 0.5)");
    ctx.restore();
  }

  // Wispy single-contour storybook clouds (parallax 0.07)
  const cloudScroll = worldX * 0.07 + t * 6;
  const cloudTile = 1280;
  const clouds = [
    { x: 140, y: 580, w: 230, h: 48 },
    { x: 610, y: 510, w: 270, h: 54 },
    { x: 990, y: 635, w: 195, h: 44 },
  ];
  for (let rep = -1; rep <= 1; rep++) {
    for (const c of clouds) {
      const cx = c.x - mod(cloudScroll, cloudTile) + rep * cloudTile;
      if (cx < -320 || cx > W + 320) continue;
      ctx.fillStyle =
        pal.starAlpha > 0.5
          ? "rgba(130, 146, 184, 0.34)"
          : "rgba(252, 234, 208, 0.80)";
      ctx.beginPath();
      ctx.moveTo(cx + 16, c.y + c.h * 0.65);
      ctx.arc(cx + c.w * 0.28, c.y + 10, c.h * 0.5, Math.PI * 0.9, Math.PI * 1.9);
      ctx.arc(cx + c.w * 0.54, c.y - 4, c.h * 0.66, Math.PI * 1.05, Math.PI * 1.95);
      ctx.arc(cx + c.w * 0.78, c.y + 12, c.h * 0.44, Math.PI * 1.1, Math.PI * 0.15);
      ctx.lineTo(cx + c.w - 8, c.y + c.h * 0.65);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 2, "rgba(74, 47, 64, 0.24)");
    }
  }

  // Far rolling Gravity Falls pine-clad hills (parallax 0.15)
  const tileW = 1080;
  const hillScroll = mod(worldX * 0.15, tileW);
  const baseY = 1235;
  for (let rep = -1; rep <= 1; rep++) {
    const ox = -hillScroll + rep * tileW;
    if (ox > W + 180 || ox + tileW < -180) continue;

    ctx.beginPath();
    ctx.moveTo(ox, baseY + 140);
    ctx.lineTo(ox, baseY - 210);
    ctx.bezierCurveTo(ox + 250, baseY - 340, ox + 510, baseY - 170, ox + 750, baseY - 290);
    ctx.bezierCurveTo(ox + 920, baseY - 350, ox + 1010, baseY - 240, ox + tileW, baseY - 210);
    ctx.lineTo(ox + tileW, baseY + 140);
    ctx.closePath();
    ctx.fillStyle = pal.hillFar;
    ctx.fill();

    // Distant jagged pine tree ridge silhouettes
    ctx.fillStyle = pal.hillNear;
    for (let px = 30; px < tileW; px += 76) {
      const ph = 90 + ((px * 37) % 65);
      const py = baseY - 110 - Math.sin((px / tileW) * Math.PI * 2) * 35;
      ctx.beginPath();
      ctx.moveTo(ox + px, py - ph);
      ctx.lineTo(ox + px + 32, py + 40);
      ctx.lineTo(ox + px - 32, py + 40);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// ============================================================================
// SHARED HILDA / GRAVITY FALLS ARCHITECTURE HELPERS
// ============================================================================

function drawAutumnTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  scale = 1,
  autumn = true,
  nightTint = 0
) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  // Trunk
  ctx.fillStyle = lerpHex("#694649", "#372738", nightTint);
  roundRect(ctx, -13, -225, 26, 225, 8);
  ctx.fill();
  inkStroke(ctx, 2.4);

  // Canopy puffs (warm golden-amber / russet autumn OR cozy Gravity Falls sage)
  const darkCol = lerpHex(autumn ? "#b85d46" : "#456b58", "#2d3b4d", nightTint);
  const midCol = lerpHex(autumn ? "#d9824a" : "#679164", "#3d5366", nightTint);
  const hiCol = lerpHex(autumn ? "#f2b866" : "#8eb87c", "#506b7d", nightTint);

  const puffs = [
    [-58, -238, 60, darkCol],
    [54, -245, 62, darkCol],
    [-4, -296, 82, midCol],
    [34, -312, 52, hiCol],
  ] as const;

  for (const [cx, cy, r, col] of puffs) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    inkStroke(ctx, 2.2);
  }
  // Internal twig Y-lines
  ctx.strokeStyle = lerpHex("#694649", "#2c2233", nightTint);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, -175);
  ctx.lineTo(-26, -225);
  ctx.moveTo(0, -195);
  ctx.lineTo(28, -242);
  ctx.stroke();

  ctx.restore();
}

function drawPineTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  scale = 1,
  nightTint = 0
) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  ctx.fillStyle = lerpHex("#5c3d42", "#2e2230", nightTint);
  ctx.fillRect(-12, -130, 24, 130);
  inkStroke(ctx, 2.2);

  const cDark = lerpHex("#375c50", "#1e363c", nightTint);
  const cMid = lerpHex("#4c7a64", "#294a50", nightTint);
  const tiers = [
    { y: -115, w: 108, h: 135, col: cDark },
    { y: -205, w: 88, h: 125, col: cMid },
    { y: -290, w: 66, h: 115, col: cMid },
  ];
  for (const tr of tiers) {
    ctx.beginPath();
    ctx.moveTo(0, tr.y - tr.h);
    ctx.lineTo(tr.w, tr.y);
    ctx.lineTo(-tr.w, tr.y);
    ctx.closePath();
    ctx.fillStyle = tr.col;
    ctx.fill();
    inkStroke(ctx, 2.2);
  }
  ctx.restore();
}

function drawVintageLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  lit = 1
) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = "#4d3544";
  roundRect(ctx, -12, -38, 24, 38, 6);
  ctx.fill();
  ctx.fillRect(-5, -365, 10, 332);
  ctx.strokeStyle = "#4d3544";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, -360);
  ctx.quadraticCurveTo(0, -402, 40, -390);
  ctx.stroke();

  if (lit > 0.05) {
    const lg = ctx.createRadialGradient(40, -374, 4, 40, -374, 90 * lit);
    lg.addColorStop(0, `rgba(255, 232, 152, ${0.85 * lit})`);
    lg.addColorStop(1, "rgba(255, 210, 120, 0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(40, -374, 90 * lit, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(40, -374, 15, 0, Math.PI * 2);
  ctx.fillStyle = lit > 0.2 ? "#ffe89e" : "#c7b8a8";
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.restore();
}

function drawAwning(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colA: string,
  colB: string,
  stripes = 7
) {
  const sw = w / stripes;
  ctx.fillStyle = "rgba(56, 34, 48, 0.26)";
  ctx.fillRect(x + 4, y + h - 2, w - 4, 22);
  for (let i = 0; i < stripes; i++) {
    const sx = x + i * sw;
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + sw, y);
    ctx.lineTo(sx + sw, y + h);
    ctx.arc(sx + sw * 0.5, y + h, sw * 0.5, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 2.0);
  }
  ctx.fillStyle = "#543847";
  ctx.fillRect(x - 6, y - 8, w + 12, 10);
  inkStroke(ctx, 2.0);
}

// ============================================================================
// LAYER 2 — 5 DISTINCT MIDGROUND ZONES (parallax 0.48)
// ============================================================================

function drawZone0BakeryStreet(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number,
  t: number,
  steamP: number
) {
  // 1. Cozy Sweet Hearth Bakery (ox + 60 .. ox + 520)
  const bx = ox + 60;
  const bw = 460;
  const bh = 535;
  const by = groundY - bh;

  const wg = ctx.createLinearGradient(bx, by, bx, groundY);
  wg.addColorStop(0, "#e39b86");
  wg.addColorStop(1, "#f3e2c7");
  ctx.fillStyle = wg;
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  inkStroke(ctx, 2.4);

  // Roof trim
  ctx.fillStyle = "#c96859";
  roundRect(ctx, bx - 14, by - 36, bw + 28, 42, 10);
  ctx.fill();
  inkStroke(ctx, 2.4);

  // Upper windows + flower boxes
  for (let i = 0; i < 2; i++) {
    const wx = bx + 68 + i * 218;
    const wy = by + 56;
    ctx.fillStyle = "#fae09e";
    roundRect(ctx, wx, wy, 104, 126, 12);
    ctx.fill();
    inkStroke(ctx, 2.2);
    ctx.strokeStyle = "#543847";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx + 52, wy);
    ctx.lineTo(wx + 52, wy + 126);
    ctx.moveTo(wx, wy + 64);
    ctx.lineTo(wx + 104, wy + 64);
    ctx.stroke();

    ctx.fillStyle = "#694649";
    roundRect(ctx, wx - 10, wy + 120, 124, 22, 6);
    ctx.fill();
    inkStroke(ctx, 2.0);
  }

  // Signboard
  ctx.fillStyle = "#543847";
  roundRect(ctx, bx + 106, by + 204, 248, 44, 10);
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.fillStyle = "#fff6e3";
  ctx.font = "800 22px 'Georgia', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FRESH BAKERY", bx + 230, by + 227);

  // Bakery bread & croissant showcase window
  const swX = bx + 42;
  const swY = by + 314;
  ctx.fillStyle = "#fce09d";
  roundRect(ctx, swX, swY, 240, 186, 14);
  ctx.fill();
  inkStroke(ctx, 2.2);

  // Golden croissants & baguette loaf on shelf
  ctx.fillStyle = "#694649";
  ctx.fillRect(swX + 12, swY + 142, 216, 8);
  // Warm golden loaf
  ctx.fillStyle = "#d98841";
  ctx.beginPath();
  ctx.ellipse(swX + 82, swY + 122, 46, 22, 0, Math.PI, 0);
  ctx.fill();
  inkStroke(ctx, 2.0);
  // Two croissants
  for (let c = 0; c < 2; c++) {
    ctx.fillStyle = "#e8a44a";
    ctx.beginPath();
    ctx.arc(swX + 162 + c * 42, swY + 128, 16, Math.PI, 0);
    ctx.fill();
    inkStroke(ctx, 1.8);
  }

  // Swirling warm aroma curls drifting out of bakery window when A2 steam is active
  if (steamP > 0.01) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 246, 214, ${0.72 * steamP})`;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (let s = 0; s < 3; s++) {
      const sx = swX + 70 + s * 65;
      const sy = swY + 100;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      const w1 = Math.sin(t * 3.8 + s * 1.4) * 22;
      const w2 = Math.cos(t * 3.4 + s * 1.1) * 26;
      ctx.bezierCurveTo(sx - 25 + w1, sy - 60, sx - 65 + w2, sy - 125, sx - 110 + w1, sy - 185);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Bakery door
  ctx.fillStyle = "#8eb5a3";
  roundRect(ctx, bx + 310, by + 314, 110, groundY - (by + 314), 10);
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.fillStyle = "#fae09e";
  roundRect(ctx, bx + 328, by + 336, 74, 92, 8);
  ctx.fill();
  inkStroke(ctx, 2.0);

  drawAwning(ctx, bx + 20, by + 258, bw - 40, 52, "#c45b4d", "#f5e8cf", 8);

  // 2. Cozy Sage Townhouse (ox + 590 .. ox + 980)
  const cx = ox + 590;
  const cw = 390;
  const ch = 465;
  const cy = groundY - ch;
  ctx.fillStyle = "#91b5a4";
  roundRect(ctx, cx, cy, cw, ch, 12);
  ctx.fill();
  inkStroke(ctx, 2.4);

  // Gabled roof
  ctx.fillStyle = "#c45b4d";
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy + 8);
  ctx.lineTo(cx + cw * 0.5, cy - 82);
  ctx.lineTo(cx + cw + 16, cy + 8);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 2.4);

  // Round attic window & café lower window
  ctx.beginPath();
  ctx.arc(cx + cw * 0.5, cy + 92, 40, 0, Math.PI * 2);
  ctx.fillStyle = "#fae09e";
  ctx.fill();
  inkStroke(ctx, 2.2);

  ctx.fillStyle = "#fae09e";
  roundRect(ctx, cx + 52, cy + 230, cw - 104, 165, 14);
  ctx.fill();
  inkStroke(ctx, 2.2);
  drawAwning(ctx, cx + 36, cy + 194, cw - 72, 40, "#d9824a", "#f5e8cf", 6);

  drawAutumnTree(ctx, ox + 555, groundY, 0.96, true, 0);
  drawAutumnTree(ctx, ox + 1045, groundY, 1.06, false, 0);
  drawVintageLamp(ctx, ox + 1002, groundY, 0.6);
}

function drawZone1ClosedCafe(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number,
  lightsOff: boolean
) {
  // Dusk Alley Corner Bistro Café
  const bx = ox + 90;
  const bw = 500;
  const bh = 520;
  const by = groundY - bh;

  ctx.fillStyle = "#b5857c";
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  inkStroke(ctx, 2.4);

  // Brick ticks
  ctx.strokeStyle = "rgba(74, 47, 64, 0.25)";
  ctx.lineWidth = 2;
  for (const [tx, ty] of [
    [bx + 42, by + 66],
    [bx + 360, by + 95],
    [bx + 85, by + 175],
    [bx + 410, by + 230],
  ]) {
    ctx.strokeRect(tx, ty, 28, 12);
  }

  // Mansard dark slate roof
  ctx.fillStyle = "#4c435e";
  ctx.beginPath();
  ctx.moveTo(bx - 16, by + 6);
  ctx.lineTo(bx + 36, by - 78);
  ctx.lineTo(bx + bw - 36, by - 78);
  ctx.lineTo(bx + bw + 16, by + 6);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 2.4);

  // Café signboard
  ctx.fillStyle = "#3c2b3d";
  roundRect(ctx, bx + 115, by + 185, 270, 48, 10);
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.fillStyle = lightsOff ? "#9e8ea6" : "#ffdf9e";
  ctx.font = "800 22px 'Georgia', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CORNER CAFÉ", bx + 250, by + 210);

  // Big café window (clicks dark indigo when CLOSED!)
  const winCol = lightsOff ? "#363b57" : "#f5cf84";
  ctx.fillStyle = winCol;
  roundRect(ctx, bx + 42, by + 295, 260, 185, 14);
  ctx.fill();
  inkStroke(ctx, 2.2);

  // Door + hanging CLOSED sign inside door glass
  ctx.fillStyle = "#5c4a63";
  roundRect(ctx, bx + 332, by + 295, 124, groundY - (by + 295), 10);
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.fillStyle = winCol;
  roundRect(ctx, bx + 350, by + 318, 88, 105, 8);
  ctx.fill();
  inkStroke(ctx, 2.0);

  // Small door placard
  ctx.fillStyle = lightsOff ? "#c94646" : "#44916c";
  roundRect(ctx, bx + 360, by + 355, 68, 30, 5);
  ctx.fill();
  inkStroke(ctx, 1.8);
  ctx.fillStyle = "#fff8eb";
  ctx.font = "900 13px 'Avenir Next', sans-serif";
  ctx.fillText(lightsOff ? "CLOSED" : "OPEN", bx + 394, by + 371);

  drawAwning(ctx, bx + 20, by + 240, bw - 40, 48, "#7d4454", "#ded0c1", 8);

  // Narrow dusk alley archway & iron gate beside café
  ctx.fillStyle = "#6c617a";
  roundRect(ctx, ox + 650, groundY - 380, 320, 380, 12);
  ctx.fill();
  inkStroke(ctx, 2.4);
  // Warm glowing upper apartment window
  ctx.fillStyle = "#f2c679";
  roundRect(ctx, ox + 760, groundY - 310, 96, 115, 10);
  ctx.fill();
  inkStroke(ctx, 2.2);

  drawAutumnTree(ctx, ox + 622, groundY, 0.94, true, 0.35);
  drawVintageLamp(ctx, ox + 1010, groundY, 1.0);
}

function drawZone2FoodTrucks(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number,
  t: number
) {
  // Overhead warm string fairy bulbs across night market
  ctx.save();
  ctx.strokeStyle = "#362638";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox, groundY - 465);
  ctx.quadraticCurveTo(ox + 570, groundY - 370, ox + 1140, groundY - 465);
  ctx.stroke();

  for (let i = 1; i <= 11; i++) {
    const u = i / 12;
    const lx = ox + 1140 * u;
    const ly =
      (1 - u) * (1 - u) * (groundY - 465) +
      2 * (1 - u) * u * (groundY - 370) +
      u * u * (groundY - 465);
    const pulse = 0.85 + 0.15 * Math.sin(t * 4 + i * 0.9);
    const g = ctx.createRadialGradient(lx, ly + 8, 2, lx, ly + 8, 34 * pulse);
    g.addColorStop(0, "rgba(255, 224, 130, 0.85)");
    g.addColorStop(1, "rgba(255, 190, 90, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly + 8, 34 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lx, ly + 8, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#fff0a8";
    ctx.fill();
    inkStroke(ctx, 1.5);
  }
  ctx.restore();

  // 1. Cozy Retro Wood-Fire Pizza Food Truck (ox + 70 .. ox + 520)
  const tx = ox + 70;
  const tw = 440;
  const th = 275;
  const ty = groundY - th - 26;

  // Truck body (warm terracotta + cream)
  ctx.fillStyle = "#d96b52";
  roundRect(ctx, tx, ty, tw, th, 26);
  ctx.fill();
  inkStroke(ctx, 2.6);

  ctx.fillStyle = "#f5e3c6";
  roundRect(ctx, tx + 10, ty + 145, tw - 20, 118, 12);
  ctx.fill();
  inkStroke(ctx, 2.0);

  // Serving window with warm orange oven glow
  ctx.fillStyle = "#ffcf73";
  roundRect(ctx, tx + 42, ty + 48, 245, 115, 12);
  ctx.fill();
  inkStroke(ctx, 2.2);

  // Cute round pizza graphic on roof sign
  ctx.fillStyle = "#4d3140";
  roundRect(ctx, tx + 96, ty - 46, 220, 48, 10);
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.fillStyle = "#ffe596";
  ctx.font = "900 22px 'Georgia', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("WOOD-FIRE PIZZA", tx + 206, ty - 22);

  // Cab window
  ctx.fillStyle = "#526382";
  roundRect(ctx, tx + 318, ty + 44, 96, 94, 12);
  ctx.fill();
  inkStroke(ctx, 2.2);

  // Serving awning & wheels
  drawAwning(ctx, tx + 34, ty + 20, 262, 34, "#c4453d", "#fff2d6", 6);
  for (const wx of [tx + 96, tx + 356]) {
    ctx.beginPath();
    ctx.arc(wx, groundY - 34, 38, 0, Math.PI * 2);
    ctx.fillStyle = "#362a3d";
    ctx.fill();
    inkStroke(ctx, 2.4);
    ctx.beginPath();
    ctx.arc(wx, groundY - 34, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#e8d5bc";
    ctx.fill();
  }

  // 2. Mint Taco & Burger Stand (ox + 600 .. ox + 980)
  const sx = ox + 600;
  const sw = 360;
  const sh = 295;
  const sy = groundY - sh;
  ctx.fillStyle = "#6ca394";
  roundRect(ctx, sx, sy, sw, sh, 14);
  ctx.fill();
  inkStroke(ctx, 2.4);
  ctx.fillStyle = "#ffd985";
  roundRect(ctx, sx + 38, sy + 72, sw - 76, 125, 10);
  ctx.fill();
  inkStroke(ctx, 2.2);
  drawAwning(ctx, sx + 14, sy + 28, sw - 28, 44, "#e08743", "#f7ecd4", 7);

  drawVintageLamp(ctx, ox + 558, groundY, 1.0);
  drawVintageLamp(ctx, ox + 1040, groundY, 1.0);
}

function drawZone3StarryPark(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number
) {
  // Classic Gravity Falls pine forest park boulevard + wrought-iron fence!
  drawPineTree(ctx, ox + 110, groundY - 12, 1.25, 0.72);
  drawPineTree(ctx, ox + 295, groundY - 12, 1.02, 0.78);
  drawAutumnTree(ctx, ox + 520, groundY - 12, 1.08, true, 0.68);
  drawPineTree(ctx, ox + 755, groundY - 12, 1.32, 0.74);
  drawPineTree(ctx, ox + 960, groundY - 12, 1.05, 0.70);

  // Wrought-iron park fence running cleanly along path
  ctx.strokeStyle = "#2d283d";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ox, groundY - 115);
  ctx.lineTo(ox + 1140, groundY - 115);
  ctx.moveTo(ox, groundY - 26);
  ctx.lineTo(ox + 1140, groundY - 26);
  ctx.stroke();

  for (let fx = ox + 24; fx < ox + 1140; fx += 44) {
    ctx.beginPath();
    ctx.moveTo(fx, groundY - 126);
    ctx.lineTo(fx, groundY - 12);
    ctx.stroke();
    // Finial spear tip
    ctx.fillStyle = "#2d283d";
    ctx.beginPath();
    ctx.moveTo(fx, groundY - 138);
    ctx.lineTo(fx + 6, groundY - 124);
    ctx.lineTo(fx - 6, groundY - 124);
    ctx.closePath();
    ctx.fill();
  }

  // Park wooden trail bench
  const bnx = ox + 420;
  ctx.fillStyle = "#6e4b45";
  roundRect(ctx, bnx, groundY - 94, 185, 22, 5);
  ctx.fill();
  inkStroke(ctx, 2.0);
  roundRect(ctx, bnx - 6, groundY - 64, 197, 16, 4);
  ctx.fill();
  inkStroke(ctx, 2.0);
  ctx.fillStyle = "#362b3d";
  ctx.fillRect(bnx + 16, groundY - 64, 10, 56);
  ctx.fillRect(bnx + 158, groundY - 64, 10, 56);

  drawVintageLamp(ctx, ox + 205, groundY, 1.0);
  drawVintageLamp(ctx, ox + 860, groundY, 1.0);
}

function drawZone4MorningPark(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number
) {
  // Bright Golden-Hour Morning Park (Uplifting IRL Snap-Back!)
  drawPineTree(ctx, ox + 120, groundY - 10, 1.18, 0.0);
  drawAutumnTree(ctx, ox + 365, groundY - 10, 1.12, true, 0.0);
  drawAutumnTree(ctx, ox + 715, groundY - 10, 1.04, false, 0.0);
  drawPineTree(ctx, ox + 980, groundY - 10, 1.22, 0.0);

  // Cozy sunlit stone garden wall
  ctx.fillStyle = "#d9c2a3";
  roundRect(ctx, ox, groundY - 82, 1140, 74, 4);
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.fillStyle = "#c4a889";
  ctx.fillRect(ox, groundY - 90, 1140, 14);
  inkStroke(ctx, 2.0);

  // Sunny wooden park bench
  const bnx = ox + 470;
  ctx.fillStyle = "#a66c49";
  roundRect(ctx, bnx, groundY - 102, 200, 24, 6);
  ctx.fill();
  inkStroke(ctx, 2.2);
  roundRect(ctx, bnx - 8, groundY - 68, 216, 18, 5);
  ctx.fill();
  inkStroke(ctx, 2.2);
  ctx.fillStyle = "#4d3544";
  ctx.fillRect(bnx + 18, groundY - 68, 12, 62);
  ctx.fillRect(bnx + 170, groundY - 68, 12, 62);

  drawVintageLamp(ctx, ox + 240, groundY, 0.4);
  drawVintageLamp(ctx, ox + 885, groundY, 0.4);
}

function drawMidgroundZone(
  ctx: CanvasRenderingContext2D,
  state: HungryWorldState,
  groundY: number
) {
  const tileW = 1140;
  const scroll = mod(state.worldX * 0.48, tileW);
  for (let rep = -1; rep <= 1; rep++) {
    const ox = -scroll + rep * tileW;
    if (ox > W + 220 || ox + tileW < -220) continue;

    switch (state.zoneIdx) {
      case 0:
        drawZone0BakeryStreet(ctx, ox, groundY, state.t, state.a2SteamP);
        break;
      case 1:
        drawZone1ClosedCafe(ctx, ox, groundY, state.b1LightsOff);
        break;
      case 2:
        drawZone2FoodTrucks(ctx, ox, groundY, state.t);
        break;
      case 3:
        drawZone3StarryPark(ctx, ox, groundY);
        break;
      case 4:
      default:
        drawZone4MorningPark(ctx, ox, groundY);
        break;
    }
  }
}

// ============================================================================
// LAYER 3 — GROUND SIDEWALK, CURB & ROAD (parallax 1.0)
// ============================================================================

function drawGround(
  ctx: CanvasRenderingContext2D,
  worldX: number,
  groundY: number,
  nightTint: number
) {
  const swTop = groundY - 52;
  const curbY = groundY + 74;

  const sg = ctx.createLinearGradient(0, swTop, 0, curbY);
  sg.addColorStop(0, lerpHex("#e6d2b5", "#8a7f91", nightTint));
  sg.addColorStop(1, lerpHex("#c4a98f", "#6a6073", nightTint));
  ctx.fillStyle = sg;
  ctx.fillRect(-140, swTop, W + 280, curbY - swTop);

  // Wall shadow line
  ctx.fillStyle = "rgba(48, 30, 48, 0.25)";
  ctx.fillRect(-140, swTop, W + 280, 16);

  // Scrolling cobblestones / paving seams (1.0x)
  const slabW = 180;
  const slabScroll = mod(worldX, slabW);
  ctx.strokeStyle = "rgba(74, 47, 64, 0.26)";
  ctx.lineWidth = 3;
  for (let x = -slabScroll - slabW; x < W + slabW * 2; x += slabW) {
    ctx.beginPath();
    ctx.moveTo(x + 26, swTop);
    ctx.lineTo(x - 18, curbY);
    ctx.stroke();
  }

  // Curb
  ctx.fillStyle = lerpHex("#8f7168", "#504659", nightTint);
  ctx.fillRect(-140, curbY, W + 280, 26);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-140, curbY);
  ctx.lineTo(W + 140, curbY);
  ctx.stroke();

  // Street asphalt
  ctx.fillStyle = lerpHex("#574a57", "#2b283b", nightTint);
  ctx.fillRect(-140, curbY + 26, W + 280, H - curbY + 240);

  // Dashed lane lines scrolling 1.0x
  const dashTile = 260;
  const dashScroll = mod(worldX, dashTile);
  ctx.fillStyle = "rgba(255, 242, 206, 0.30)";
  for (let x = -dashScroll - dashTile; x < W + dashTile; x += dashTile) {
    roundRect(ctx, x, curbY + 112, 116, 14, 7);
    ctx.fill();
  }
}

// ============================================================================
// 5 BESPOKE STORYTELLING 2D HERO PROPS (HILDA / GRAVITY FALLS ILLUSTRATED)
// ============================================================================

function drawA2StomachGrowlProp(
  ctx: CanvasRenderingContext2D,
  heroFootX: number,
  groundY: number,
  t: number,
  growlP: number
) {
  if (growlP <= 0.01) return;
  const cx = heroFootX + 46;
  const cy = groundY - 315;
  ctx.save();
  ctx.globalAlpha = clamp01(growlP);
  // Comic rippling stomach-growl sound arcs
  for (let i = 0; i < 3; i++) {
    const ph = mod(t * 2.8 + i * 0.33, 1);
    const r = 34 + ph * 64;
    ctx.strokeStyle = `rgba(196, 91, 77, ${(1 - ph) * 0.9})`;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, r, -0.55, 0.55);
    ctx.stroke();
  }
  // Floating illustrated croissant daydream badge on right
  const pop = Math.min(1, growlP * 1.4);
  const bx = 770;
  const by = 815 + Math.sin(t * 3.6) * 10;
  ctx.translate(bx, by);
  ctx.scale(pop, pop);

  ctx.fillStyle = "rgba(74, 47, 64, 0.25)";
  roundRect(ctx, -118, -74, 244, 152, 42);
  ctx.fill();

  ctx.fillStyle = "#faf0dc";
  roundRect(ctx, -124, -80, 244, 152, 42);
  ctx.fill();
  inkStroke(ctx, 3.6);

  // Cute illustrated golden croissant inside bubble!
  ctx.fillStyle = "#e39842";
  ctx.beginPath();
  ctx.ellipse(0, 6, 62, 30, -0.15, Math.PI, 0);
  ctx.quadraticCurveTo(54, 24, 0, 14);
  ctx.quadraticCurveTo(-54, 24, -60, 14);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 3.0);

  // Croissant ridge lines
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-22, -20);
  ctx.quadraticCurveTo(-14, -2, -20, 14);
  ctx.moveTo(20, -22);
  ctx.quadraticCurveTo(26, -4, 18, 12);
  ctx.stroke();

  // Warm wavy steam lines above croissant
  ctx.strokeStyle = "#d97a4a";
  ctx.lineWidth = 4;
  for (let s = -1; s <= 1; s++) {
    const sx = s * 32;
    const sw = Math.sin(t * 5 + s) * 6;
    ctx.beginPath();
    ctx.moveTo(sx, -28);
    ctx.quadraticCurveTo(sx + sw, -46, sx - sw, -62);
    ctx.stroke();
  }
  ctx.restore();
}

function drawB1ClosedSignProp(
  ctx: CanvasRenderingContext2D,
  t: number,
  closedP: number
) {
  if (closedP <= 0.01) return;
  const enter = 1 - Math.pow(1 - clamp01(closedP * 2.2), 3);
  const swing = Math.sin(t * 6.5) * 0.14 * Math.exp(-closedP * 1.4);

  ctx.save();
  ctx.translate(775 + (1 - enter) * 260, 775);

  // Hanging string triangle
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -110);
  ctx.lineTo(-78, -45);
  ctx.moveTo(0, -110);
  ctx.lineTo(78, -45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -110, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#543847";
  ctx.fill();

  ctx.rotate(swing);
  // Shadow
  ctx.fillStyle = "rgba(45, 25, 38, 0.35)";
  roundRect(ctx, -124, -40, 258, 114, 16);
  ctx.fill();

  // Crimson wooden CLOSED signboard
  ctx.fillStyle = "#bf4342";
  roundRect(ctx, -130, -48, 260, 114, 16);
  ctx.fill();
  inkStroke(ctx, 4.0);

  roundRect(ctx, -116, -34, 232, 86, 10);
  inkStroke(ctx, 2.2, "#fae6c8");

  ctx.fillStyle = "#fff6e6";
  ctx.font = "900 46px 'Georgia', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CLOSED", 0, 10);

  // Tiny glowing 9:00 PM badge tucked beneath
  ctx.fillStyle = "#2b2540";
  roundRect(ctx, -74, 78, 148, 44, 12);
  ctx.fill();
  inkStroke(ctx, 3.0);
  ctx.fillStyle = "#ffca6e";
  ctx.font = "800 24px 'Avenir Next', monospace";
  ctx.fillText("9:00 PM", 0, 101);

  ctx.restore();
}

function drawB2PizzaScooterProp(
  ctx: CanvasRenderingContext2D,
  t: number,
  scooterP: number,
  groundY: number
) {
  if (scooterP <= 0.01 || scooterP >= 1) return;
  // Scooter glides right-to-left along the foreground street lane, slowing briefly beside Alex!
  const sx = lerp(1360, -340, scooterP);
  const sy = groundY + 75 + Math.sin(t * 22) * 3;

  ctx.save();
  ctx.translate(sx, sy);

  // Headlight cone pointing left
  const hl = ctx.createLinearGradient(-110, -105, -360, -60);
  hl.addColorStop(0, "rgba(255, 236, 150, 0.55)");
  hl.addColorStop(1, "rgba(255, 236, 150, 0)");
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.moveTo(-112, -105);
  ctx.lineTo(-350, -165);
  ctx.lineTo(-350, -20);
  ctx.closePath();
  ctx.fill();

  // Contact shadow
  ctx.fillStyle = "rgba(24, 16, 36, 0.42)";
  ctx.beginPath();
  ctx.ellipse(0, 6, 130, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels
  for (const wx of [-78, 76]) {
    ctx.beginPath();
    ctx.arc(wx, -26, 32, 0, Math.PI * 2);
    ctx.fillStyle = "#2d2538";
    ctx.fill();
    inkStroke(ctx, 3.5);
    ctx.beginPath();
    ctx.arc(wx, -26, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#f2dec2";
    ctx.fill();
  }

  // Retro mint-teal scooter body
  ctx.fillStyle = "#5aa897";
  roundRect(ctx, -104, -95, 204, 66, 26);
  ctx.fill();
  inkStroke(ctx, 3.6);

  // Handlebars & steering column
  ctx.fillStyle = "#4b8c7e";
  roundRect(ctx, -106, -158, 28, 92, 12);
  ctx.fill();
  inkStroke(ctx, 3.2);

  // Headlight
  ctx.beginPath();
  ctx.arc(-108, -124, 14, 0, Math.PI * 2);
  ctx.fillStyle = "#ffe896";
  ctx.fill();
  inkStroke(ctx, 2.8);

  // Charming cartoon delivery rider in cap holding handlebars!
  ctx.fillStyle = "#3a4d6b";
  roundRect(ctx, -38, -152, 54, 68, 18);
  ctx.fill();
  inkStroke(ctx, 3.0);
  // Rider arm reaching to handlebars
  ctx.strokeStyle = "#3a4d6b";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-24, -132);
  ctx.lineTo(-82, -138);
  ctx.stroke();
  // Rider head + red delivery cap
  ctx.beginPath();
  ctx.arc(-16, -176, 22, 0, Math.PI * 2);
  ctx.fillStyle = "#f2cba9";
  ctx.fill();
  inkStroke(ctx, 2.8);
  ctx.fillStyle = "#c94c42";
  ctx.beginPath();
  ctx.arc(-14, -182, 23, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 2.6);
  // Cap visor pointing left
  ctx.fillStyle = "#c94c42";
  roundRect(ctx, -48, -186, 24, 9, 4);
  ctx.fill();
  inkStroke(ctx, 2.2);

  // Insulated red HOT PIZZA delivery box on rear rack!
  ctx.fillStyle = "#c94c42";
  roundRect(ctx, 24, -186, 112, 92, 12);
  ctx.fill();
  inkStroke(ctx, 3.6);
  ctx.fillStyle = "#fff4d9";
  ctx.font = "900 21px 'Georgia', serif";
  ctx.textAlign = "center";
  ctx.fillText("HOT", 80, -152);
  ctx.fillText("PIZZA", 80, -126);

  // Floating golden cheesy pizza slice + aroma trails streaming behind!
  ctx.strokeStyle = "rgba(255, 224, 132, 0.80)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  for (let s = 0; s < 3; s++) {
    const sy0 = -170 + s * 28;
    const wave = Math.sin(t * 10 + s) * 8;
    ctx.beginPath();
    ctx.moveTo(146, sy0);
    ctx.quadraticCurveTo(210, sy0 + wave, 275, sy0 - wave);
    ctx.stroke();
  }

  ctx.restore();
}

function drawC1HorseDaydreamProp(
  ctx: CanvasRenderingContext2D,
  t: number,
  horseP: number
) {
  if (horseP <= 0.01) return;
  const pop = 1 - Math.pow(1 - clamp01(horseP * 1.9), 3);
  const bx = 768;
  const by = 795 + Math.sin(t * 3.2) * 10;

  ctx.save();
  ctx.globalAlpha = pop;

  // Thought-cloud trail dots rising from Alex toward cloud
  const trail = [
    [560, 865, 13],
    [606, 835, 20],
  ];
  for (const [dx, dy, dr] of trail) {
    ctx.beginPath();
    ctx.arc(dx, dy, dr * pop, 0, Math.PI * 2);
    ctx.fillStyle = "#faf0dc";
    ctx.fill();
    inkStroke(ctx, 3.0);
  }

  ctx.translate(bx, by);
  ctx.scale(pop, pop);

  // Fluffy parchment daydream cloud
  ctx.fillStyle = "rgba(32, 22, 42, 0.30)";
  roundRect(ctx, -148, -118, 304, 228, 76);
  ctx.fill();

  ctx.fillStyle = "#faf0dc";
  roundRect(ctx, -154, -126, 304, 228, 76);
  ctx.fill();
  inkStroke(ctx, 4.0);

  // Adorable Gravity-Falls-style cartoon horse wearing a dinner bib!
  const wobble = Math.sin(t * 6.0) * 0.05;
  ctx.rotate(wobble);

  // Horse neck & head
  ctx.fillStyle = "#a66949";
  roundRect(ctx, -46, -16, 78, 86, 20);
  ctx.fill();
  inkStroke(ctx, 3.2);

  // Snout / head
  ctx.fillStyle = "#b57452";
  roundRect(ctx, -74, -76, 136, 72, 28);
  ctx.fill();
  inkStroke(ctx, 3.2);

  // Lighter muzzle
  ctx.fillStyle = "#deb692";
  roundRect(ctx, -76, -54, 54, 48, 22);
  ctx.fill();
  inkStroke(ctx, 2.8);

  // Ears
  ctx.fillStyle = "#a66949";
  for (const ex of [20, 44]) {
    ctx.beginPath();
    ctx.moveTo(ex - 10, -72);
    ctx.lineTo(ex + 2, -104);
    ctx.lineTo(ex + 14, -72);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 2.8);
  }

  // Dark brown fluffy mane tufts
  ctx.fillStyle = "#4d2f2a";
  ctx.beginPath();
  ctx.arc(48, -42, 20, 0, Math.PI * 2);
  ctx.arc(54, -14, 18, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 2.6);

  // Wide nervous cartoon eyes + sweatdrop!
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-10, -48, 13, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 2.4);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-14, -48, 5, 0, Math.PI * 2);
  ctx.fill();

  // Sweatdrop on horse forehead
  ctx.fillStyle = "#8fd4f5";
  ctx.beginPath();
  ctx.moveTo(20, -68);
  ctx.quadraticCurveTo(28, -50, 20, -48);
  ctx.quadraticCurveTo(12, -50, 20, -68);
  ctx.fill();
  inkStroke(ctx, 2.0);

  // White polka-dot dinner bib around horse's neck!
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(-48, 12);
  ctx.lineTo(28, 12);
  ctx.quadraticCurveTo(24, 72, -10, 74);
  ctx.quadraticCurveTo(-44, 72, -48, 12);
  ctx.closePath();
  ctx.fill();
  inkStroke(ctx, 2.8);
  ctx.fillStyle = "#d95b5b";
  for (const [px, py] of [
    [-22, 34],
    [4, 34],
    [-10, 54],
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny silver fork & knife icons framing the horse
  ctx.strokeStyle = "#6e7a8c";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  // Fork on left
  ctx.beginPath();
  ctx.moveTo(-110, 48);
  ctx.lineTo(-110, -24);
  ctx.moveTo(-118, -24);
  ctx.lineTo(-118, -46);
  ctx.moveTo(-110, -24);
  ctx.lineTo(-110, -48);
  ctx.moveTo(-102, -24);
  ctx.lineTo(-102, -46);
  ctx.stroke();

  ctx.restore();
}

function drawIrlHangryEffects(
  ctx: CanvasRenderingContext2D,
  heroFootX: number,
  groundY: number,
  t: number,
  hangryP: number,
  snackP: number,
  bestieQuestionP: number
) {
  // 1. Bestie's innocent question bubble during Tease
  if (bestieQuestionP > 0.01 && hangryP < 0.15) {
    const a = clamp01(bestieQuestionP) * (1 - clamp01(hangryP * 6));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(770, 680 + Math.sin(t * 3.5) * 6);
    ctx.fillStyle = "#faf0dc";
    roundRect(ctx, -148, -44, 296, 86, 26);
    ctx.fill();
    inkStroke(ctx, 3.2);
    ctx.fillStyle = "#3b2333";
    ctx.font = "800 26px 'Georgia', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("“What do you want?”", 0, 0);
    ctx.restore();
  }

  // 2. Comic fiery orange-red "HANGRY" flame tongues & steam jets around Alex's head!
  if (hangryP > 0.01 && snackP < 0.85) {
    const a = clamp01(hangryP) * (1 - clamp01((snackP - 0.25) / 0.6));
    ctx.save();
    ctx.globalAlpha = a;
    const cx = heroFootX;
    const cy = groundY - 625;

    // Stylized rising comic flame tongues behind Alex's head
    const flames = [
      { dx: -72, dy: 28, h: 66, w: 28, tilt: -0.35, col: "#e05a36" },
      { dx: -26, dy: -6, h: 86, w: 34, tilt: -0.1, col: "#f08a32" },
      { dx: 24, dy: -4, h: 82, w: 32, tilt: 0.14, col: "#e05a36" },
      { dx: 72, dy: 30, h: 62, w: 26, tilt: 0.38, col: "#f2a93b" },
    ];
    for (let i = 0; i < flames.length; i++) {
      const fl = flames[i];
      const flick = Math.sin(t * 18 + i * 1.7) * 8;
      ctx.save();
      ctx.translate(cx + fl.dx, cy + fl.dy);
      ctx.rotate(fl.tilt + flick * 0.012);
      ctx.fillStyle = fl.col;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.bezierCurveTo(-fl.w, 2, -fl.w * 0.7, -fl.h * 0.55, flick * 0.6, -fl.h);
      ctx.bezierCurveTo(fl.w * 0.7, -fl.h * 0.55, fl.w, 2, 0, 14);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 2.6);
      // Inner golden flame core
      ctx.fillStyle = "#ffe382";
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.bezierCurveTo(-fl.w * 0.45, -2, -fl.w * 0.3, -fl.h * 0.35, flick * 0.3, -fl.h * 0.55);
      ctx.bezierCurveTo(fl.w * 0.3, -fl.h * 0.35, fl.w * 0.45, -2, 0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Classic stylized comic anger mark near temple
    ctx.save();
    ctx.translate(cx + 88, cy + 56);
    ctx.strokeStyle = "#d94336";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI * 0.5);
      ctx.beginPath();
      ctx.moveTo(5, 16);
      ctx.quadraticCurveTo(5, 5, 16, 5);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  // 3. Warm steaming gourmet sandwich handed from Bestie to Alex!
  if (snackP > 0.01) {
    const p = 1 - Math.pow(1 - clamp01(snackP), 3);
    const sx = lerp(675, heroFootX + 125, p);
    const sy = groundY - 385 - Math.sin(p * Math.PI) * 35;

    ctx.save();
    ctx.translate(sx, sy);

    // Golden radiant relief halo
    const hg = ctx.createRadialGradient(0, 0, 10, 0, 0, 96);
    hg.addColorStop(0, "rgba(255, 232, 148, 0.72)");
    hg.addColorStop(1, "rgba(255, 232, 148, 0)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fill();

    // Cute illustrated burger / warm sandwich!
    // Bottom bun
    ctx.fillStyle = "#e3a154";
    roundRect(ctx, -46, 12, 92, 22, 10);
    ctx.fill();
    inkStroke(ctx, 3.0);
    // Patty & melted cheese
    ctx.fillStyle = "#6e3d2e";
    roundRect(ctx, -50, -4, 100, 18, 7);
    ctx.fill();
    inkStroke(ctx, 2.8);
    ctx.fillStyle = "#ffd15c";
    ctx.beginPath();
    ctx.moveTo(-44, -4);
    ctx.lineTo(44, -4);
    ctx.lineTo(28, 12);
    ctx.lineTo(-10, 4);
    ctx.lineTo(-34, 12);
    ctx.closePath();
    ctx.fill();
    // Lettuce wave
    ctx.fillStyle = "#6cb85c";
    roundRect(ctx, -50, -14, 100, 12, 6);
    ctx.fill();
    inkStroke(ctx, 2.4);
    // Top sesame bun
    ctx.fillStyle = "#ebaa57";
    ctx.beginPath();
    ctx.arc(0, -12, 46, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    inkStroke(ctx, 3.0);

    ctx.restore();
  }
}

// ============================================================================
// LAYER 4 & 5 — FOREGROUND PASS-BY TRANSITION WIPE & HILDA ATMOSPHERE
// ============================================================================

function drawForegroundWipe(
  ctx: CanvasRenderingContext2D,
  wipeProgress: number,
  variant: number
) {
  if (wipeProgress <= 0.001 || wipeProgress >= 0.999) return;
  const x = lerp(W + 260, -340, wipeProgress);
  ctx.save();
  ctx.filter = "blur(4px)";
  ctx.fillStyle = variant % 2 === 0 ? "#362333" : "#27333b";
  ctx.globalAlpha = 0.88;

  // Big sweeping foreground tree trunk + leafy canopy wiping across frame!
  ctx.fillRect(x, 0, 125, H);
  ctx.beginPath();
  ctx.arc(x + 62, 520, 220, 0, Math.PI * 2);
  ctx.arc(x - 65, 620, 170, 0, Math.PI * 2);
  ctx.arc(x + 175, 640, 175, 0, Math.PI * 2);
  ctx.arc(x + 60, 1650, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHildaAtmosphere(
  ctx: CanvasRenderingContext2D,
  pal: SkyPalette,
  leafTime: number
) {
  // Diagonal warm sunbeams in morning / golden hour
  if (pal.sunbeamAlpha > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const bg = ctx.createLinearGradient(980, 260, 200, 1450);
    bg.addColorStop(0, `rgba(255, 222, 156, ${pal.sunbeamAlpha})`);
    bg.addColorStop(1, "rgba(255, 222, 156, 0)");
    ctx.fillStyle = bg;
    for (let i = 0; i < 3; i++) {
      const sh = Math.sin(leafTime * 0.65 + i) * 16;
      ctx.beginPath();
      ctx.moveTo(640 + i * 210 + sh, 0);
      ctx.lineTo(790 + i * 210 + sh, 0);
      ctx.lineTo(290 + i * 240 + sh, H);
      ctx.lineTo(95 + i * 240 + sh, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Drifting autumn maple leaves & warm storybook dust motes (freeze cleanly during Mid-Pivot hitStop!)
  ctx.save();
  for (let i = 0; i < 12; i++) {
    const mx = mod(i * 211 - leafTime * (44 + (i % 4) * 18), W + 120) - 60;
    const my = 480 + ((i * 131) % 920) + Math.sin(leafTime * 1.9 + i) * 28;
    if (i % 3 === 0) {
      // Cute drifting autumn leaf
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(leafTime * 1.2 + i);
      ctx.fillStyle = i % 2 === 0 ? "#d97a4a" : "#e8b454";
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 1.5);
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(255, 245, 206, 0.58)";
      ctx.beginPath();
      ctx.arc(mx, my, 2.5 + (i % 3) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Warm paper grain texture
  ctx.save();
  ctx.globalAlpha = 0.042;
  const pat = ctx.createPattern(getGrainTile(), "repeat");
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  // Soft storybook vignette
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.34, W * 0.5, H * 0.5, H * 0.68);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(32, 18, 36, 0.28)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

// ============================================================================
// MASTER EP05 2D RENDERER
// ============================================================================

export function renderHungryWalk2DFrame(
  ctx: CanvasRenderingContext2D,
  state: HungryWorldState
): void {
  const groundY = 1295;
  const heroFootX = 398;
  const heroHeight = 720;

  const pal = blendPalettes(
    PALETTES[state.moodFrom],
    PALETTES[state.moodTo],
    state.moodBlend
  );
  const nightTint = clamp01(pal.starAlpha * 0.9);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Live 2D virtual camera
  const pivotX = W * 0.48;
  const pivotY = H * 0.52;
  ctx.translate(
    pivotX + state.cam.panX + state.cam.shakeX,
    pivotY + state.cam.panY + state.cam.shakeY
  );
  if (Math.abs(state.cam.rollDeg) > 0.001) {
    ctx.rotate((state.cam.rollDeg * Math.PI) / 180);
  }
  ctx.scale(state.cam.zoom, state.cam.zoom);
  ctx.translate(-pivotX, -pivotY);

  // 0 & 1. Sky + Gravity Falls distant hills
  drawSkyAndHills(ctx, pal, state.worldX, state.t);

  // 2. Active midground 2D world zone
  drawMidgroundZone(ctx, state, groundY);

  // 3. Scrolling ground sidewalk & road
  drawGround(ctx, state.worldX, groundY, nightTint);

  // Subtle ambient mood wash harmonizing background behind characters
  ctx.fillStyle = pal.ambientWash;
  ctx.fillRect(-140, -140, W + 280, H + 280);

  // Bestie NPC walking in from right during Tease / IRL payoff!
  if (state.bestieEnterP > 0.01) {
    const bx = lerp(1180, 745, 1 - Math.pow(1 - clamp01(state.bestieEnterP), 3));
    ctx.beginPath();
    ctx.ellipse(bx, groundY - 4, 96, 20, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(56, 36, 52, 0.30)";
    ctx.fill();
    drawStyledModernChar(
      ctx,
      state.bestieCfg,
      state.bestieOpts,
      "indie_hilda",
      bx,
      groundY,
      heroHeight * 0.96,
      true
    );
  }

  // Hero Alex grounded contact shadow
  const strideBounce = Math.abs(Math.sin(state.alexOpts.walkPhase ?? 0));
  ctx.beginPath();
  ctx.ellipse(
    heroFootX + 4,
    groundY - 4,
    110 - strideBounce * 12,
    21 - strideBounce * 3,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = "rgba(56, 36, 52, 0.32)";
  ctx.fill();

  // Hero Alex walking in Hilda / Gravity Falls style!
  drawStyledModernChar(
    ctx,
    state.alexCfg,
    state.alexOpts,
    "indie_hilda",
    heroFootX,
    groundY,
    heroHeight
  );

  // Story-synced 2D hero props
  drawA2StomachGrowlProp(ctx, heroFootX, groundY, state.t, state.a2GrowlP);
  drawB1ClosedSignProp(ctx, state.t, state.b1ClosedP);
  drawB2PizzaScooterProp(ctx, state.t, state.b2ScooterP, groundY);
  drawC1HorseDaydreamProp(ctx, state.t, state.c1HorseP);
  drawIrlHangryEffects(
    ctx,
    heroFootX,
    groundY,
    state.t,
    state.hangryBurstP,
    state.snackHandP,
    state.bestieQuestionP
  );

  // 4. Sweeping foreground pass-by wipe on zone boundaries
  drawForegroundWipe(ctx, state.wipeProgress, state.wipeVariant);

  ctx.restore();

  // 5. Screen-space Hilda sunbeams, autumn leaves & warm grain
  drawHildaAtmosphere(ctx, pal, state.leafTime);
}
