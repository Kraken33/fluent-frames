import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Standard diorama scale constants (meters) to keep 2D characters & 3D furniture visually cohesive.
 */
export const DIORAMA_SCALE = {
  charHeight: 1.7,
  tableHeight: 0.75,
  chairHeight: 0.45,
  doorHeight: 2.1,
  contactShadowY: 0.004,
} as const;

/**
 * Deterministic seeded PRNG (Mulberry32) so procedural CanvasTextures are 100% identical
 * across Remotion parallel render workers with zero modulo-grid diagonal artifacts.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha.toFixed(4)})`;
}

function shiftRgb(
  rgb: [number, number, number],
  dr: number,
  dg: number,
  db: number
): [number, number, number] {
  return [
    Math.max(0, Math.min(255, rgb[0] + dr)),
    Math.max(0, Math.min(255, rgb[1] + dg)),
    Math.max(0, Math.min(255, rgb[2] + db)),
  ];
}

/**
 * Draws a soft feathered gouache brush blotch that wraps seamlessly across canvas edges when `tileable` is true.
 */
function paintGouacheBlotch(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  colorRgb: [number, number, number],
  peakAlpha: number,
  tileable: boolean
) {
  const offsets: [number, number][] = tileable
    ? [
        [0, 0],
        [-w, 0],
        [w, 0],
        [0, -h],
        [0, h],
        [-w, -h],
        [w, -h],
        [-w, h],
        [w, h],
      ]
    : [[0, 0]];

  for (const [ox, oy] of offsets) {
    const px = cx + ox;
    const py = cy + oy;
    const maxR = Math.max(rx, ry);
    if (px + maxR < 0 || px - maxR > w || py + maxR < 0 || py - maxR > h) continue;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.scale(1, ry / Math.max(rx, 1e-4));

    const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    grad.addColorStop(0, rgba(colorRgb, peakAlpha));
    grad.addColorStop(0.52, rgba(colorRgb, peakAlpha * 0.62));
    grad.addColorStop(0.84, rgba(colorRgb, peakAlpha * 0.16));
    grad.addColorStop(1, rgba(colorRgb, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Adds organic watercolor/gouache paper grain & faint dry-brush fibers (no harsh digital pixel noise).
 */
export function paintPaperGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rng: () => number,
  strength = 0.045,
  tileable = true
) {
  if (strength <= 0) return;
  // Soft woven paper tooth using very low-opacity short organic strokes
  const fiberCount = Math.round((w * h) / 480);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < fiberCount; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const horiz = rng() > 0.42;
    const len = 5 + rng() * 16;
    const ang = (horiz ? 0 : Math.PI / 2) + (rng() - 0.5) * 0.35;
    const bright = rng() > 0.48;
    const a = strength * (0.35 + rng() * 0.65);
    ctx.strokeStyle = bright
      ? `rgba(255, 248, 236, ${a.toFixed(4)})`
      : `rgba(24, 18, 40, ${(a * 1.15).toFixed(4)})`;
    ctx.lineWidth = 0.8 + rng() * 1.4;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const drawSeg = (ox: number, oy: number) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + dx, y + oy + dy);
      ctx.stroke();
    };
    drawSeg(0, 0);
    if (tileable) {
      if (x + dx > w) drawSeg(-w, 0);
      if (x + dx < 0) drawSeg(w, 0);
      if (y + dy > h) drawSeg(0, -h);
      if (y + dy < 0) drawSeg(0, h);
    }
  }
  ctx.restore();
}

export type PainterlyTextureOpts = {
  width?: number;
  height?: number;
  seed?: number;
  /** Top of broad tonal gradient */
  topColor: string;
  /** Middle of broad tonal gradient (defaults to blend of top & bottom) */
  midColor?: string;
  /** Bottom of broad tonal gradient */
  bottomColor: string;
  /** Warm light gouache blotch tint (auto-derived if omitted) */
  warmBlotch?: string;
  /** Cool shadow gouache blotch tint (auto-derived if omitted) */
  coolBlotch?: string;
  /** Number of soft overlapping gouache blotches (default 44) */
  blotchCount?: number;
  /** Peak alpha of gouache blotches (default 0.14) */
  blotchAlpha?: number;
  /** Aspect ratio bias for brush strokes (1 = roundish, >2 = directional brush streaks) */
  strokeStretch?: number;
  /** Primary brush angle in radians (undefined = organic varied angles) */
  strokeAngle?: number;
  /** Paper/canvas tooth intensity (default 0.042) */
  paperGrain?: number;
  /** Seamless wrap for tiled walls/floors (default true) */
  tileable?: boolean;
  repeatX?: number;
  repeatY?: number;
  /** Optional structural painterly pass drawn between gouache base and final paper wash */
  overlay?: (ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) => void;
};

/**
 * Core painterly diorama CanvasTexture generator:
 *   1. Broad smooth tonal gradient
 *   2. Soft overlapping semi-transparent gouache brush blotches (warm + cool hue drift)
 *   3. Optional architectural/organic overlay (planks, blocks, seams)
 *   4. Unifying subtle paper grain tooth (zero harsh pixel noise!)
 */
export function createPainterlyTexture(opts: PainterlyTextureOpts): THREE.CanvasTexture {
  const w = opts.width ?? 512;
  const h = opts.height ?? 512;
  const tileable = opts.tileable ?? true;
  const rng = createSeededRng(opts.seed ?? 1337);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const topRgb = hexToRgb(opts.topColor);
  const botRgb = hexToRgb(opts.bottomColor);
  const midRgb: [number, number, number] = opts.midColor
    ? hexToRgb(opts.midColor)
    : [(topRgb[0] + botRgb[0]) * 0.5, (topRgb[1] + botRgb[1]) * 0.5, (topRgb[2] + botRgb[2]) * 0.5];

  // 1. Broad smooth tonal gradient (vertical; subtle when tileable vertically so seams stay invisible)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (tileable && (opts.repeatY ?? 1) > 1) {
    // Seamless vertical wave gradient: top -> mid -> bottom -> mid -> top
    grad.addColorStop(0, opts.topColor);
    grad.addColorStop(0.28, opts.midColor ?? `rgb(${Math.round(midRgb[0])},${Math.round(midRgb[1])},${Math.round(midRgb[2])})`);
    grad.addColorStop(0.55, opts.bottomColor);
    grad.addColorStop(0.82, opts.midColor ?? `rgb(${Math.round(midRgb[0])},${Math.round(midRgb[1])},${Math.round(midRgb[2])})`);
    grad.addColorStop(1, opts.topColor);
  } else {
    grad.addColorStop(0, opts.topColor);
    grad.addColorStop(0.52, opts.midColor ?? `rgb(${Math.round(midRgb[0])},${Math.round(midRgb[1])},${Math.round(midRgb[2])})`);
    grad.addColorStop(1, opts.bottomColor);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 2. Soft semi-transparent gouache brush blotches (warm highlights + cool indigo-shifted shadows)
  const warmRgb = opts.warmBlotch ? hexToRgb(opts.warmBlotch) : shiftRgb(midRgb, 28, 22, 10);
  const coolRgb = opts.coolBlotch ? hexToRgb(opts.coolBlotch) : shiftRgb(midRgb, -24, -20, -4);
  const blotchCount = opts.blotchCount ?? 46;
  const baseAlpha = opts.blotchAlpha ?? 0.14;
  const stretch = opts.strokeStretch ?? 1.45;

  for (let i = 0; i < blotchCount; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const baseR = (0.09 + rng() * 0.19) * Math.min(w, h);
    const rx = baseR * (0.75 + rng() * 0.55) * stretch;
    const ry = baseR * (0.55 + rng() * 0.55);
    const angle =
      opts.strokeAngle !== undefined
        ? opts.strokeAngle + (rng() - 0.5) * 0.28
        : (rng() - 0.5) * Math.PI;
    const isWarm = i % 2 === 0;
    const col = isWarm ? warmRgb : coolRgb;
    const alpha = baseAlpha * (0.55 + rng() * 0.75);
    paintGouacheBlotch(ctx, w, h, cx, cy, rx, ry, angle, col, alpha, tileable);
  }

  // 3. Optional architectural / material painterly detail overlay
  if (opts.overlay) {
    opts.overlay(ctx, w, h, rng);
  }

  // 4. Subtle unifying paper grain tooth
  paintPaperGrain(ctx, w, h, rng, opts.paperGrain ?? 0.042, tileable);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (tileable || opts.repeatX || opts.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Hand-painted concrete bunker masonry block wall (replaces dotted pixel noise with soft gouache blocks!).
 */
export function createPainterlyBunkerBlocks(opts?: {
  seed?: number;
  repeatX?: number;
  repeatY?: number;
}): THREE.CanvasTexture {
  return createPainterlyTexture({
    width: 512,
    height: 512,
    seed: opts?.seed ?? 301,
    topColor: "#848c96",
    midColor: "#757d87",
    bottomColor: "#636b76",
    warmBlotch: "#a8a49c",
    coolBlotch: "#485166",
    blotchCount: 38,
    blotchAlpha: 0.13,
    paperGrain: 0.038,
    repeatX: opts?.repeatX ?? 3,
    repeatY: opts?.repeatY ?? 2,
    overlay: (ctx, w, h, rng) => {
      const rows = 8;
      const cols = 4;
      const rh = h / rows;
      const cw = w / cols;

      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off;
          // Per-block painterly tonal variation (warm plaster vs cool slate-indigo)
          const warmShift = (rng() - 0.5) * 20;
          const coolShift = (rng() - 0.5) * 14;
          const br = Math.round(124 + warmShift);
          const bg = Math.round(129 + warmShift * 0.85);
          const bb = Math.round(138 + coolShift);

          // Soft vertical gradient inside each concrete block
          const bGrad = ctx.createLinearGradient(x, y + 3, x, y + rh - 3);
          bGrad.addColorStop(0, `rgba(${br + 12}, ${bg + 11}, ${bb + 8}, 0.88)`);
          bGrad.addColorStop(0.55, `rgba(${br}, ${bg}, ${bb}, 0.86)`);
          bGrad.addColorStop(1, `rgba(${br - 16}, ${bg - 15}, ${bb - 8}, 0.90)`);
          ctx.fillStyle = bGrad;
          ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);

          // 2 soft internal gouache brush dabs per block (subtle plastered hand-painted feel)
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + 3, y + 3, cw - 6, rh - 6);
          ctx.clip();
          for (let d = 0; d < 2; d++) {
            const bx = x + 12 + rng() * (cw - 24);
            const by = y + 8 + rng() * (rh - 16);
            const rx = 18 + rng() * 32;
            const ry = 10 + rng() * 16;
            const dabCol: [number, number, number] =
              d === 0 ? [br + 26, bg + 22, bb + 14] : [br - 26, bg - 24, bb - 10];
            paintGouacheBlotch(ctx, w, h, bx, by, rx, ry, (rng() - 0.5) * 0.4, dabCol, 0.16, false);
          }
          // Soft top light-catch edge & bottom indigo shadow edge
          ctx.fillStyle = "rgba(255, 246, 228, 0.14)";
          ctx.fillRect(x + 4, y + 4, cw - 8, 4.5);
          ctx.fillStyle = "rgba(22, 20, 38, 0.22)";
          ctx.fillRect(x + 4, y + rh - 8, cw - 8, 4.5);
          ctx.restore();

          // Deep indigo-charcoal inked mortar joint (matches 2D character ink!)
          ctx.strokeStyle = "rgba(22, 20, 34, 0.78)";
          ctx.lineWidth = 4.2;
          ctx.strokeRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
        }
      }
    },
  });
}

/**
 * Hand-painted wooden planks (horizontal clapboard siding, vertical fence pickets, or warm desk wood).
 */
export function createPainterlyWood(opts: {
  orientation: "horizontal" | "vertical";
  planks: number;
  baseTop: string;
  baseBottom: string;
  warmBlotch?: string;
  coolBlotch?: string;
  grooveAlpha?: number;
  seed?: number;
  repeatX?: number;
  repeatY?: number;
}): THREE.CanvasTexture {
  const isHoriz = opts.orientation === "horizontal";
  return createPainterlyTexture({
    width: 512,
    height: 512,
    seed: opts.seed ?? 404,
    topColor: opts.baseTop,
    bottomColor: opts.baseBottom,
    warmBlotch: opts.warmBlotch,
    coolBlotch: opts.coolBlotch,
    blotchCount: 36,
    blotchAlpha: 0.14,
    strokeStretch: 2.6,
    strokeAngle: isHoriz ? 0 : Math.PI / 2,
    paperGrain: 0.036,
    repeatX: opts.repeatX ?? 1,
    repeatY: opts.repeatY ?? 1,
    overlay: (ctx, w, h, rng) => {
      const n = Math.max(1, opts.planks);
      const span = (isHoriz ? h : w) / n;
      const baseRgb = hexToRgb(opts.baseTop);
      const grooveAlpha = opts.grooveAlpha ?? 0.56;

      for (let i = 0; i < n; i++) {
        const start = i * span;
        const delta = (rng() - 0.5) * 26;
        const pCol = shiftRgb(baseRgb, delta, delta * 0.85, delta * 0.65);

        ctx.save();
        if (isHoriz) {
          ctx.beginPath();
          ctx.rect(0, start + 1, w, span - 2);
          ctx.clip();
          const pg = ctx.createLinearGradient(0, start, 0, start + span);
          pg.addColorStop(0, rgba(shiftRgb(pCol, 16, 12, 6), 0.72));
          pg.addColorStop(0.5, rgba(pCol, 0.68));
          pg.addColorStop(1, rgba(shiftRgb(pCol, -22, -18, -10), 0.78));
          ctx.fillStyle = pg;
          ctx.fillRect(0, start, w, span);
        } else {
          ctx.beginPath();
          ctx.rect(start + 1, 0, span - 2, h);
          ctx.clip();
          const pg = ctx.createLinearGradient(start, 0, start + span, 0);
          pg.addColorStop(0, rgba(shiftRgb(pCol, 14, 10, 5), 0.72));
          pg.addColorStop(0.55, rgba(pCol, 0.68));
          pg.addColorStop(1, rgba(shiftRgb(pCol, -20, -16, -8), 0.78));
          ctx.fillStyle = pg;
          ctx.fillRect(start, 0, span, h);
        }

        // Soft long painterly wood-grain brush washes along each plank
        const streaks = 5;
        for (let s = 0; s < streaks; s++) {
          const cx = isHoriz ? rng() * w : start + rng() * span;
          const cy = isHoriz ? start + rng() * span : rng() * h;
          const rx = isHoriz ? 55 + rng() * 90 : 8 + rng() * 14;
          const ry = isHoriz ? 6 + rng() * 12 : 55 + rng() * 90;
          const sc =
            s % 2 === 0
              ? shiftRgb(pCol, -34, -26, -16)
              : shiftRgb(pCol, 28, 22, 12);
          paintGouacheBlotch(ctx, w, h, cx, cy, rx, ry, (rng() - 0.5) * 0.08, sc, 0.22, false);
        }

        // Gentle hand-brushed wood fiber curves
        ctx.strokeStyle = rgba(shiftRgb(pCol, -48, -36, -24), 0.18);
        ctx.lineWidth = 1.6;
        for (let g = 0; g < 3; g++) {
          const pos = start + (0.2 + g * 0.28 + rng() * 0.1) * span;
          const drift = (rng() - 0.5) * 6;
          ctx.beginPath();
          if (isHoriz) {
            ctx.moveTo(0, pos);
            ctx.bezierCurveTo(w * 0.33, pos + drift, w * 0.66, pos - drift, w, pos);
          } else {
            ctx.moveTo(pos, 0);
            ctx.bezierCurveTo(pos + drift, h * 0.33, pos - drift, h * 0.66, pos, h);
          }
          ctx.stroke();
        }
        ctx.restore();

        // Warm bevel highlight + deep indigo-brown shadow seam between planks
        if (n > 1) {
          if (isHoriz) {
            ctx.fillStyle = "rgba(255, 244, 220, 0.18)";
            ctx.fillRect(0, start + 2, w, 3.5);
            ctx.fillStyle = `rgba(26, 16, 20, ${grooveAlpha.toFixed(2)})`;
            ctx.fillRect(0, start + span - 5, w, 5);
          } else {
            ctx.fillStyle = "rgba(255, 244, 220, 0.14)";
            ctx.fillRect(start + 3, 0, 3, h);
            ctx.fillStyle = `rgba(26, 16, 20, ${grooveAlpha.toFixed(2)})`;
            ctx.fillRect(start, 0, 4.5, h);
          }
        }
      }
    },
  });
}

/**
 * Hand-painted ground / grass / dusty yard earth (zero pixel grid dots!).
 */
export function createPainterlyGround(opts: {
  topColor: string;
  midColor: string;
  bottomColor: string;
  warmBlotch: string;
  coolBlotch: string;
  tufts?: boolean;
  seed?: number;
  repeatX?: number;
  repeatY?: number;
}): THREE.CanvasTexture {
  return createPainterlyTexture({
    width: 512,
    height: 512,
    seed: opts.seed ?? 505,
    topColor: opts.topColor,
    midColor: opts.midColor,
    bottomColor: opts.bottomColor,
    warmBlotch: opts.warmBlotch,
    coolBlotch: opts.coolBlotch,
    blotchCount: 58,
    blotchAlpha: 0.17,
    strokeStretch: 1.75,
    paperGrain: 0.045,
    repeatX: opts.repeatX ?? 3,
    repeatY: opts.repeatY ?? 3,
    overlay: (ctx, w, h, rng) => {
      if (!opts.tufts) return;
      // Soft painterly grass blades / soil strokes clustered organically
      const warmRgb = hexToRgb(opts.warmBlotch);
      const coolRgb = hexToRgb(opts.coolBlotch);
      ctx.save();
      ctx.lineCap = "round";
      for (let i = 0; i < 64; i++) {
        const cx = rng() * w;
        const cy = rng() * h;
        const blades = 2 + Math.floor(rng() * 3);
        const col = i % 2 === 0 ? warmRgb : coolRgb;
        ctx.strokeStyle = rgba(col, 0.24 + rng() * 0.14);
        ctx.lineWidth = 2.4 + rng() * 1.8;
        for (let b = 0; b < blades; b++) {
          const bx = cx + (b - 1) * 5;
          const bh = 8 + rng() * 12;
          const lean = (rng() - 0.5) * 9;
          ctx.beginPath();
          ctx.moveTo(bx, cy);
          ctx.quadraticCurveTo(bx + lean * 0.4, cy - bh * 0.6, bx + lean, cy - bh);
          ctx.stroke();
        }
      }
      ctx.restore();
    },
  });
}

/**
 * Hand-painted subterranean soil strata for cutaway shots (undulating painted earth bands + organic stones).
 */
export function createPainterlySoilStrata(seed = 606): THREE.CanvasTexture {
  return createPainterlyTexture({
    width: 512,
    height: 512,
    seed,
    topColor: "#3a2f27",
    midColor: "#2a231f",
    bottomColor: "#1b1819",
    warmBlotch: "#5a4636",
    coolBlotch: "#1a1728",
    blotchCount: 42,
    blotchAlpha: 0.16,
    strokeStretch: 2.2,
    strokeAngle: 0,
    paperGrain: 0.045,
    repeatX: 2,
    repeatY: 1,
    overlay: (ctx, w, h, rng) => {
      // Soft undulating painted soil strata layers
      const strata = [
        { y0: 0, y1: 48, col: "rgba(32, 52, 38, 0.85)" },
        { y0: 44, y1: 162, col: "rgba(62, 46, 36, 0.68)" },
        { y0: 155, y1: 318, col: "rgba(44, 34, 32, 0.68)" },
        { y0: 310, y1: 512, col: "rgba(26, 22, 30, 0.78)" },
      ];
      for (const s of strata) {
        ctx.fillStyle = s.col;
        ctx.beginPath();
        ctx.moveTo(0, s.y0);
        for (let x = 0; x <= w; x += 32) {
          const wave = Math.sin((x / w) * Math.PI * 2 + s.y0 * 0.05) * 7;
          ctx.lineTo(x, s.y0 + wave);
        }
        ctx.lineTo(w, s.y1);
        ctx.lineTo(0, s.y1);
        ctx.closePath();
        ctx.fill();
      }
      // Clustered organic rounded pebbles (big-medium-small groups)
      for (let i = 0; i < 65; i++) {
        const x = rng() * w;
        const y = 44 + rng() * (h - 56);
        const r = 3.5 + rng() * 9;
        const light = i % 3 === 0;
        ctx.fillStyle = light ? "rgba(112, 98, 92, 0.42)" : "rgba(16, 14, 24, 0.50)";
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.35, r * 0.85, (rng() - 0.5) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  });
}

/**
 * Helper to construct a safe Three.js RoundedBoxGeometry (clamps bevel radius so thin planks never self-intersect).
 */
export function createBeveledBoxGeometry(
  w: number,
  h: number,
  d: number,
  radius?: number,
  segments = 3
): RoundedBoxGeometry {
  const minDim = Math.min(w, h, d);
  const r = Math.min(radius ?? minDim * 0.14, minDim * 0.42);
  return new RoundedBoxGeometry(w, h, d, segments, Math.max(0.002, r));
}

export type BeveledBoxProps = {
  args: [number, number, number];
  radius?: number;
  segments?: number;
};

/**
 * Drop-in R3F geometry replacement for `<boxGeometry args={[w, h, d]} />` with smooth beveled edges
 * that catch rim light & Bloom optical light-wrap instead of razor-sharp CG corners.
 */
export const BeveledBox: React.FC<BeveledBoxProps> = ({
  args: [w, h, d],
  radius,
  segments = 3,
}) => {
  const geo = useMemo(
    () => createBeveledBoxGeometry(w, h, d, radius, segments),
    [w, h, d, radius, segments]
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return React.createElement("primitive", { object: geo, attach: "geometry" });
};
