import * as THREE from "three";
import { createPainterlyTexture, createSeededRng, paintPaperGrain } from "./diorama";

function mkTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { repeatX?: number; repeatY?: number; srgb?: boolean } = {}
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeatX || opts.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Industrial metal/concrete bunker wall panel texture + roughness/bump pair.
 * Gives walls vertical panel seams, rivets, subtle grime gradient, and realistic light catch.
 */
export function createBunkerWallPBR(repeatX = 4, repeatY = 2) {
  const map = mkTex(
    512,
    512,
    (ctx, w, h) => {
      // Base muted dark olive-charcoal concrete/steel
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#2f3338");
      grad.addColorStop(0.55, "#3a3c42");
      grad.addColorStop(1, "#25262b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle vertical paneling & subtle grime streaks
      const panels = 4;
      const pw = w / panels;
      for (let i = 0; i < panels; i++) {
        const x = i * pw;
        const shade = (i % 2 === 0 ? 1 : -1) * 6;
        ctx.fillStyle = `rgba(${128 + shade}, ${128 + shade}, ${135 + shade}, 0.05)`;
        ctx.fillRect(x + 2, 0, pw - 4, h);

        // Panel seam
        ctx.fillStyle = "rgba(8, 10, 14, 0.55)";
        ctx.fillRect(x, 0, 4, h);
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        ctx.fillRect(x + 4, 0, 2, h);

        // Rivets along top/bottom rail
        ctx.fillStyle = "rgba(15, 18, 22, 0.5)";
        for (const ry of [24, h - 24, h * 0.5]) {
          ctx.beginPath();
          ctx.arc(x + 14, ry, 4, 0, Math.PI * 2);
          ctx.arc(x + pw - 14, ry, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Horizontal seam + subtle industrial trim band
      ctx.fillStyle = "rgba(8, 10, 14, 0.45)";
      ctx.fillRect(0, h * 0.5 - 2, w, 4);
      ctx.fillStyle = "rgba(180, 145, 70, 0.16)";
      ctx.fillRect(0, h * 0.52, w, 12);

      // Fine concrete grain noise
      for (let i = 0; i < 1600; i++) {
        const nx = (i * 97) % w;
        const ny = (i * 53 + Math.floor(i / 8) * 19) % h;
        ctx.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.03)";
        ctx.fillRect(nx, ny, 3, 3);
      }
    },
    { repeatX, repeatY, srgb: true }
  );

  const roughnessMap = mkTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#a8a8a8"; // ~0.66 roughness
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#969696" : "#b8b8b8";
        ctx.fillRect((i * w) / 4 + 2, 0, w / 4 - 4, h);
        ctx.fillStyle = "#e0e0e0";
        ctx.fillRect((i * w) / 4, 0, 3, h);
      }
    },
    { repeatX, repeatY, srgb: false }
  );

  return { map, roughnessMap };
}

/**
 * Painterly gouache industrial bunker tile floor that catches dramatic orange/red/cyan light pools.
 */
export function createBunkerFloorPBR(repeatX = 6, repeatY = 12) {
  const map = createPainterlyTexture({
    width: 512,
    height: 512,
    seed: 202,
    topColor: "#3a424d",
    midColor: "#313844",
    bottomColor: "#282e3a",
    warmBlotch: "#585654",
    coolBlotch: "#1f2538",
    blotchCount: 42,
    blotchAlpha: 0.16,
    paperGrain: 0.04,
    repeatX,
    repeatY,
    overlay: (ctx, w, h, rng) => {
      const n = 4;
      const cell = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const dv = Math.round((rng() - 0.5) * 14);
          ctx.fillStyle = `rgba(${52 + dv}, ${58 + dv}, ${68 + dv}, 0.42)`;
          ctx.fillRect(c * cell + 3, r * cell + 3, cell - 6, cell - 6);
          // Subtle warm beveled tile rim
          ctx.fillStyle = "rgba(255, 246, 232, 0.06)";
          ctx.fillRect(c * cell + 4, r * cell + 4, cell - 8, 3);
        }
      }
      // Deep indigo-slate grout seams
      ctx.strokeStyle = "rgba(18, 16, 30, 0.62)";
      ctx.lineWidth = 4;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, h);
        ctx.moveTo(0, i * cell);
        ctx.lineTo(w, i * cell);
        ctx.stroke();
      }
    },
  });

  const roughnessMap = mkTex(
    512,
    512,
    (ctx, w, h) => {
      const rng = createSeededRng(203);
      ctx.fillStyle = "#686868";
      ctx.fillRect(0, 0, w, h);
      const n = 4;
      const cell = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const v = Math.round(88 + rng() * 34);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(c * cell + 4, r * cell + 4, cell - 8, cell - 8);
        }
      }
      ctx.strokeStyle = "#d8d8d8";
      ctx.lineWidth = 6;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, h);
        ctx.moveTo(0, i * cell);
        ctx.lineTo(w, i * cell);
        ctx.stroke();
      }
      paintPaperGrain(ctx, w, h, rng, 0.03, true);
    },
    { repeatX, repeatY, srgb: false }
  );

  return { map, roughnessMap };
}

/**
 * Heavy brushed steel blast door texture with recessed panels + big sector number "7".
 */
export function createBlastDoorTexture() {
  return mkTex(512, 768, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#4c4142");
    grad.addColorStop(0.5, "#3b3438");
    grad.addColorStop(1, "#262228");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Outer recessed frame bevel
    ctx.strokeStyle = "#18151a";
    ctx.lineWidth = 18;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.strokeStyle = "rgba(255, 220, 190, 0.14)";
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, w - 64, h - 64);

    // Cross reinforcement ribs
    ctx.fillStyle = "rgba(15, 14, 18, 0.35)";
    ctx.fillRect(36, h * 0.48, w - 72, 16);
    ctx.fillRect(w * 0.22, 36, 12, h - 72);

    // Big industrial stenciled "7"
    ctx.fillStyle = "rgba(225, 138, 52, 0.72)";
    ctx.font = `900 320px "Arial Black", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("7", w * 0.54, h * 0.53);
  });
}

/** Crisp diagonal yellow/black industrial hazard stripe tape */
export function createHazardStripeTexture(repeatX = 4) {
  return mkTex(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = "#e09f24";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#18141a";
      for (let x = -h; x < w + h; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 32, h);
        ctx.lineTo(x + 32 + h * 0.85, 0);
        ctx.lineTo(x + h * 0.85, 0);
        ctx.closePath();
        ctx.fill();
      }
    },
    { repeatX, repeatY: 1, srgb: true }
  );
}

/** Soft additive radial glow sprite for sirens, ceiling lights, and doorway volumetric light spill */
export function createGlowSpriteTexture(
  innerColor = "#ff6a2b",
  midColor = "#ff3b14",
  outerColor = "rgba(0, 0, 0, 0)"
) {
  return mkTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, innerColor);
    g.addColorStop(0.28, midColor);
    g.addColorStop(0.65, outerColor);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Soft deep indigo-purple oval contact shadow to ground every 2D character naturally onto the 3D floor */
export function createContactShadowTexture() {
  return mkTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2 - 4);
    g.addColorStop(0, "rgba(18, 10, 34, 0.88)");
    g.addColorStop(0.38, "rgba(22, 13, 42, 0.56)");
    g.addColorStop(0.72, "rgba(26, 16, 50, 0.16)");
    g.addColorStop(1, "rgba(26, 16, 50, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Warm vertical architectural wood cladding for the sunny institute ground floor */
export function createWoodCladdingPBR(repeatX = 5, repeatY = 1) {
  const map = mkTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#b5956c";
      ctx.fillRect(0, 0, w, h);
      const planks = 10;
      const pw = w / planks;
      for (let i = 0; i < planks; i++) {
        const x = i * pw;
        const delta = ((i * 23) % 18) - 9;
        ctx.fillStyle = `rgb(${182 + delta}, ${150 + delta}, ${108 + delta})`;
        ctx.fillRect(x + 1, 0, pw - 2, h);
        // Subtle vertical grain lines
        ctx.strokeStyle = "rgba(90, 62, 34, 0.14)";
        ctx.lineWidth = 2;
        for (let g = 0; g < 4; g++) {
          const gx = x + 6 + g * (pw / 4.5);
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx + ((i + g) % 3 - 1) * 3, h);
          ctx.stroke();
        }
        // Plank groove
        ctx.fillStyle = "rgba(42, 30, 18, 0.42)";
        ctx.fillRect(x, 0, 3, h);
      }
      // Subtle ambient occlusion near ground base
      const ao = ctx.createLinearGradient(0, h * 0.72, 0, h);
      ao.addColorStop(0, "rgba(0,0,0,0)");
      ao.addColorStop(1, "rgba(25,20,16,0.28)");
      ctx.fillStyle = ao;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
    },
    { repeatX, repeatY, srgb: true }
  );
  return { map };
}

/** Multi-story modern office facade with recessed blue-tinted windows & white frames */
export function createOfficeFacadeTexture(repeatX = 2, repeatY = 2) {
  return mkTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#c9b392";
      ctx.fillRect(0, 0, w, h);
      // Subtle floor slab seams
      const rows = 4;
      const cols = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = "rgba(60,50,40,0.12)";
        ctx.fillRect(0, r * ch, w, 4);
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 16;
          const y = r * ch + 18;
          const ww = cw - 32;
          const wh = ch - 36;
          // Recessed shadow + white frame
          ctx.fillStyle = "#e6e3dc";
          ctx.fillRect(x - 4, y - 4, ww + 8, wh + 8);
          ctx.fillStyle = "#20344c";
          ctx.fillRect(x, y, ww, wh);
          // Sky reflection gradient inside window
          const wg = ctx.createLinearGradient(x, y, x, y + wh);
          wg.addColorStop(0, "#356699");
          wg.addColorStop(0.55, "#1f3e60");
          wg.addColorStop(1, "#14263b");
          ctx.fillStyle = wg;
          ctx.fillRect(x + 3, y + 3, ww - 6, wh - 6);
          // Occasional warm lit blind
          if ((r * 7 + c * 11) % 7 === 0) {
            ctx.fillStyle = "rgba(220, 200, 165, 0.32)";
            ctx.fillRect(x + 3, y + 3, ww - 6, wh * 0.45);
          }
        }
      }
    },
    { repeatX, repeatY, srgb: true }
  );
}

/** Concrete sidewalk pavers texture */
export function createSidewalkPBR(repeatX = 12, repeatY = 2) {
  return mkTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#c4bfb4";
      ctx.fillRect(0, 0, w, h);
      const n = 2;
      const cell = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const v = 188 + ((r * 9 + c * 13) % 12);
          ctx.fillStyle = `rgb(${v}, ${v - 3}, ${v - 9})`;
          ctx.fillRect(c * cell + 3, r * cell + 3, cell - 6, cell - 6);
        }
      }
      ctx.strokeStyle = "rgba(50, 48, 44, 0.35)";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    { repeatX, repeatY, srgb: true }
  );
}

