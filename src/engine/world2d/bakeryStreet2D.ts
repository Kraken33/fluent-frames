import type { DrawCharOpts, ModernCharConfig } from "../modernChar";
import { drawStyledModernChar } from "./charStyleProxy";
import { STYLE_2D_THEMES, type Cam2DState, type Style2DId, type Style2DTheme } from "./types";

const W = 1080;
const H = 1920;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const mod = (n: number, m: number) => ((n % m) + m) % m;

function roundRectPath(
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

function maybeStroke(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number
) {
  if (width > 0.05) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

/**
 * Deterministic lightweight film/paper grain canvas tile (256x256)
 */
let grainPatternCanvas: HTMLCanvasElement | null = null;
function getGrainCanvas(): HTMLCanvasElement {
  if (grainPatternCanvas) return grainPatternCanvas;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const gctx = c.getContext("2d")!;
  const img = gctx.createImageData(256, 256);
  const d = img.data;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const v = rand() > 0.5 ? 255 : 0;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = Math.floor(rand() * 255);
  }
  gctx.putImageData(img, 0, 0);
  grainPatternCanvas = c;
  return c;
}

// ============================================================================
// LAYER 0 — SKY, SUN & CLOUDS
// ============================================================================

function drawSkyAndClouds(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  worldX: number,
  t: number
) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 1280);
  skyGrad.addColorStop(0, theme.skyStops[0]);
  skyGrad.addColorStop(0.55, theme.skyStops[1]);
  skyGrad.addColorStop(1, theme.skyStops[2]);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-120, -120, W + 240, H + 240);

  const sunX = 835 - worldX * 0.02;
  const sunY = 630;

  if (theme.id === "kurzgesagt") {
    // Crisp editorial concentric geometric sun halos
    const rings = [
      { r: 290, a: 0.08 },
      { r: 215, a: 0.13 },
      { r: 150, a: 0.22 },
      { r: 96, a: 0.96 },
    ];
    for (const ring of rings) {
      ctx.beginPath();
      ctx.arc(sunX, sunY, ring.r, 0, Math.PI * 2);
      ctx.fillStyle =
        ring.a > 0.5
          ? "#ffe48f"
          : `rgba(255, 210, 145, ${ring.a})`;
      ctx.fill();
    }
    // Crisp tiny twilight sparkle dots in upper sky
    const stars = [
      [140, 260, 4],
      [290, 190, 3],
      [480, 240, 5],
      [740, 210, 3.5],
      [940, 320, 4.5],
      [180, 420, 3],
      [620, 360, 3],
    ];
    ctx.fillStyle = "rgba(255, 242, 200, 0.72)";
    for (const [sx, sy, sr] of stars) {
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.8 + sx);
      ctx.beginPath();
      ctx.arc(sx, sy, sr * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme.id === "klaus" || theme.id === "indie_hilda") {
    // Warm sunlit bloom disc
    const sg = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 270);
    sg.addColorStop(0, "rgba(255, 248, 214, 0.95)");
    sg.addColorStop(0.32, "rgba(255, 224, 162, 0.45)");
    sg.addColorStop(1, "rgba(255, 210, 145, 0.0)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 270, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.id === "pop_comic") {
    // Bold bright Duolingo/pop sun disc with crisp ring
    ctx.beginPath();
    ctx.arc(sunX, sunY - 25, 76, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe05d";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sunX, sunY - 25, 96, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 224, 93, 0.45)";
    ctx.lineWidth = 10;
    ctx.stroke();
  }

  // Stylized drifting clouds (parallax 0.08)
  const cloudScroll = worldX * 0.08 + t * 8;
  const cloudTile = 1280;
  const clouds = [
    { x: 160, y: 585, w: 230, h: 52 },
    { x: 640, y: 515, w: 280, h: 60 },
    { x: 1020, y: 635, w: 195, h: 46 },
  ];

  for (let rep = -1; rep <= 1; rep++) {
    for (const c of clouds) {
      const cx = c.x - mod(cloudScroll, cloudTile) + rep * cloudTile;
      if (cx < -360 || cx > W + 360) continue;

      if (theme.id === "kurzgesagt") {
        // Sleek pill-shaped split-color geometric clouds
        roundRectPath(ctx, cx, c.y, c.w, c.h, c.h * 0.5);
        ctx.fillStyle = "rgba(255, 232, 206, 0.82)";
        ctx.fill();
        roundRectPath(ctx, cx + 26, c.y - c.h * 0.42, c.w * 0.56, c.h * 0.72, c.h * 0.36);
        ctx.fillStyle = "rgba(255, 244, 224, 0.92)";
        ctx.fill();
      } else if (theme.id === "pop_comic") {
        // Super clean puffy white clouds with crisp pale-blue under-shadow
        ctx.fillStyle = "#c8eeff";
        roundRectPath(ctx, cx, c.y + 8, c.w, c.h, c.h * 0.5);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        roundRectPath(ctx, cx, c.y, c.w, c.h, c.h * 0.5);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + c.w * 0.34, c.y + 4, c.h * 0.68, 0, Math.PI * 2);
        ctx.arc(cx + c.w * 0.62, c.y - 2, c.h * 0.82, 0, Math.PI * 2);
        ctx.fill();
      } else if (theme.id === "indie_hilda") {
        // Wispy horizontal storybook cloud ribbons with soft apricot edge (no overlapping inner seams)
        ctx.fillStyle = "rgba(252, 232, 204, 0.84)";
        ctx.beginPath();
        ctx.moveTo(cx + 16, c.y + c.h * 0.65);
        ctx.arc(cx + c.w * 0.28, c.y + 10, c.h * 0.50, Math.PI * 0.9, Math.PI * 1.9);
        ctx.arc(cx + c.w * 0.54, c.y - 4, c.h * 0.66, Math.PI * 1.05, Math.PI * 1.95);
        ctx.arc(cx + c.w * 0.78, c.y + 12, c.h * 0.44, Math.PI * 1.1, Math.PI * 0.15);
        ctx.lineTo(cx + c.w - 8, c.y + c.h * 0.65);
        ctx.closePath();
        ctx.fill();
        maybeStroke(ctx, "rgba(110, 74, 92, 0.36)", 2.2);
      } else {
        // Klaus painterly sunlit-top / lavender-base clouds
        const cg = ctx.createLinearGradient(0, c.y - 45, 0, c.y + c.h);
        cg.addColorStop(0, "rgba(255, 246, 224, 0.92)");
        cg.addColorStop(0.65, "rgba(247, 198, 184, 0.80)");
        cg.addColorStop(1, "rgba(155, 134, 184, 0.62)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cx + c.w * 0.22, c.y + 16, c.h * 0.58, 0, Math.PI * 2);
        ctx.arc(cx + c.w * 0.48, c.y - 6, c.h * 0.86, 0, Math.PI * 2);
        ctx.arc(cx + c.w * 0.75, c.y + 10, c.h * 0.66, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// ============================================================================
// LAYER 1 — FAR SKYLINE / HILLS (parallax 0.16)
// ============================================================================

function drawFarSkyline(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  worldX: number
) {
  const tileW = 1080;
  const scroll = mod(worldX * 0.16, tileW);
  const baseY = 1235;

  for (let rep = -1; rep <= 1; rep++) {
    const ox = -scroll + rep * tileW;
    if (ox > W + 200 || ox + tileW < -200) continue;

    // Gentle distant hills
    ctx.beginPath();
    ctx.moveTo(ox, baseY + 120);
    ctx.lineTo(ox, baseY - 190);
    ctx.bezierCurveTo(
      ox + 260,
      baseY - 310,
      ox + 480,
      baseY - 150,
      ox + 710,
      baseY - 260
    );
    ctx.bezierCurveTo(
      ox + 890,
      baseY - 330,
      ox + 990,
      baseY - 230,
      ox + tileW,
      baseY - 190
    );
    ctx.lineTo(ox + tileW, baseY + 120);
    ctx.closePath();

    const hg = ctx.createLinearGradient(0, baseY - 330, 0, baseY);
    hg.addColorStop(0, theme.farHighlight);
    hg.addColorStop(1, theme.farTint);
    ctx.fillStyle = hg;
    ctx.fill();

    // Distant charming neighborhood roofs (kept airy in pop_comic)
    const silhouettes =
      theme.id === "pop_comic"
        ? [
            { x: 90, w: 150, h: 170, roof: "flat" },
            { x: 460, w: 170, h: 210, roof: "gable" },
            { x: 830, w: 140, h: 155, roof: "flat" },
          ]
        : [
            { x: 40, w: 135, h: 235, roof: "gable" },
            { x: 185, w: 120, h: 195, roof: "flat" },
            { x: 340, w: 155, h: 265, roof: "spire" },
            { x: 540, w: 140, h: 215, roof: "gable" },
            { x: 710, w: 130, h: 250, roof: "flat" },
            { x: 870, w: 165, h: 220, roof: "gable" },
          ];

    for (const b of silhouettes) {
      const bx = ox + b.x;
      const by = baseY - b.h;
      ctx.fillStyle = theme.farTint;
      ctx.fillRect(bx, by, b.w, b.h + 60);

      if (b.roof === "gable") {
        ctx.beginPath();
        ctx.moveTo(bx - 8, by);
        ctx.lineTo(bx + b.w * 0.5, by - 58);
        ctx.lineTo(bx + b.w + 8, by);
        ctx.closePath();
        ctx.fill();
      } else if (b.roof === "spire") {
        ctx.beginPath();
        ctx.moveTo(bx + b.w * 0.2, by);
        ctx.lineTo(bx + b.w * 0.5, by - 95);
        ctx.lineTo(bx + b.w * 0.8, by);
        ctx.closePath();
        ctx.fill();
      }

      // Sunlit right-side highlight rim on distant buildings
      ctx.fillStyle = theme.farHighlight;
      ctx.globalAlpha = theme.id === "pop_comic" ? 0.45 : 0.32;
      ctx.fillRect(bx + b.w - 18, by, 18, b.h + 40);
      ctx.globalAlpha = 1;

      if (theme.id === "kurzgesagt") {
        // Tiny warm glowing distant editorial windows
        ctx.fillStyle = "rgba(255, 224, 130, 0.55)";
        for (let wy = by + 26; wy < baseY - 70; wy += 36) {
          for (let wx = bx + 20; wx < bx + b.w - 30; wx += 30) {
            ctx.fillRect(wx, wy, 12, 16);
          }
        }
      }
      if (theme.id === "indie_hilda") {
        ctx.strokeStyle = "rgba(74, 47, 64, 0.28)";
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, b.w, b.h);
      }
    }
  }
}

// ============================================================================
// LAYER 2 — MIDGROUND PASTEL BAKERY STREET (parallax 0.48)
// ============================================================================

function drawStripedAwning(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  x: number,
  y: number,
  w: number,
  h: number,
  stripes = 7
) {
  const sw = w / stripes;
  // Cast shadow beneath awning
  ctx.fillStyle = theme.shadowColor;
  ctx.fillRect(x + 6, y + h - 4, w - 4, 24);

  for (let i = 0; i < stripes; i++) {
    const sx = x + i * sw;
    const col = i % 2 === 0 ? theme.awningA : theme.awningB;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + sw, y);
    ctx.lineTo(sx + sw, y + h);
    ctx.arc(sx + sw * 0.5, y + h, sw * 0.5, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
  }
  // Top awning rod/trim
  ctx.fillStyle = theme.windowFrame;
  ctx.fillRect(x - 6, y - 8, w + 12, 10);
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
}

function drawTree2D(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  x: number,
  groundY: number,
  scale = 1
) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  // Trunk
  ctx.fillStyle = theme.trunk;
  roundRectPath(ctx, -14, -225, 28, 225, 10);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

  if (theme.id === "kurzgesagt") {
    // Iconic split-shaded geometric lollipop tree
    ctx.beginPath();
    ctx.arc(0, -275, 96, 0, Math.PI * 2);
    ctx.fillStyle = theme.foliageDark;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -275, 96, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fillStyle = theme.foliageLight;
    ctx.fill();
    // Small geometric floating leaf circle
    ctx.beginPath();
    ctx.arc(62, -210, 40, 0, Math.PI * 2);
    ctx.fillStyle = theme.foliageLight;
    ctx.fill();
  } else if (theme.id === "pop_comic") {
    // Clean bold Duolingo-style puffy cluster
    const puffs = [
      { cx: -52, cy: -240, r: 58, col: theme.foliageDark },
      { cx: 54, cy: -246, r: 62, col: theme.foliageLight },
      { cx: 0, cy: -305, r: 76, col: theme.foliageLight },
    ];
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.col;
      ctx.fill();
      maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
    }
    // Crisp white specular leaf highlight
    ctx.beginPath();
    ctx.arc(22, -330, 16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fill();
  } else {
    // Klaus painterly or Hilda cozy layered foliage
    const puffs = [
      { cx: -60, cy: -235, r: 62, col: theme.foliageDark },
      { cx: 56, cy: -245, r: 66, col: theme.foliageDark },
      { cx: 0, cy: -295, r: 84, col: theme.foliageLight },
      { cx: 36, cy: -315, r: 54, col: theme.foliageLight },
    ];
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.col;
      ctx.fill();
      if (theme.id === "indie_hilda") {
        maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
      }
    }
    // Warm sunlit leaf highlight on upper-right edge
    ctx.beginPath();
    ctx.arc(46, -328, 30, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 240, 178, 0.35)";
    ctx.fill();

    // Hilda branch Y-strokes inside canopy
    if (theme.id === "indie_hilda") {
      ctx.strokeStyle = theme.trunk;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -170);
      ctx.lineTo(-26, -220);
      ctx.moveTo(0, -190);
      ctx.lineTo(30, -238);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawStreetLamp(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  x: number,
  groundY: number
) {
  ctx.save();
  ctx.translate(x, groundY);
  const col = theme.windowFrame;
  // Base & post
  ctx.fillStyle = col;
  roundRectPath(ctx, -12, -36, 24, 36, 6);
  ctx.fill();
  ctx.fillRect(-5, -360, 10, 330);
  // Curved neck
  ctx.strokeStyle = col;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, -356);
  ctx.quadraticCurveTo(0, -395, 38, -385);
  ctx.stroke();
  // Lantern globe + warm glow
  const lg = ctx.createRadialGradient(38, -370, 4, 38, -370, 56);
  lg.addColorStop(0, "rgba(255, 242, 180, 0.85)");
  lg.addColorStop(1, "rgba(255, 224, 140, 0.0)");
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(38, -370, 56, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(38, -370, 14, 0, Math.PI * 2);
  ctx.fillStyle = theme.windowGlow;
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
  ctx.restore();
}

function drawBakeryStreetTile(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  ox: number,
  groundY: number
) {
  // === 1. HERO PASTEL CANDY BAKERY (ox + 60 .. ox + 520) ===
  const bx = ox + 60;
  const bw = 450;
  const bh = 540;
  const by = groundY - bh;

  // Main facade
  const wallGrad = ctx.createLinearGradient(bx, by, bx, groundY);
  wallGrad.addColorStop(0, theme.wallBlush);
  wallGrad.addColorStop(1, theme.wallCream);
  ctx.fillStyle = theme.id === "pop_comic" ? theme.wallCream : wallGrad;
  roundRectPath(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

  // Left shadow return wall for 2.5D architectural solidity
  ctx.fillStyle = theme.wallShadow;
  ctx.globalAlpha = theme.id === "pop_comic" ? 0.22 : 0.28;
  ctx.fillRect(bx, by, 28, bh);
  ctx.globalAlpha = 1;

  // Roof parapet & scalloped cornice
  ctx.fillStyle = theme.wallBlush;
  roundRectPath(ctx, bx - 14, by - 36, bw + 28, 42, 10);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

  // Upper cozy apartment windows
  for (let i = 0; i < 2; i++) {
    const wx = bx + 66 + i * 214;
    const wy = by + 56;
    const ww = 104;
    const wh = 128;

    // Window pane
    ctx.fillStyle = theme.windowGlow;
    roundRectPath(ctx, wx, wy, ww, wh, 14);
    ctx.fill();
    maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

    // Diagonal glass reflection
    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.beginPath();
    ctx.moveTo(wx + 18, wy + wh);
    ctx.lineTo(wx + 48, wy);
    ctx.lineTo(wx + 66, wy);
    ctx.lineTo(wx + 36, wy + wh);
    ctx.closePath();
    ctx.fill();

    // Window muntins
    ctx.strokeStyle = theme.windowFrame;
    ctx.lineWidth = theme.id === "kurzgesagt" ? 4 : 5;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy);
    ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.52);
    ctx.lineTo(wx + ww, wy + wh * 0.52);
    ctx.stroke();

    // Flower box under window (extra rich in Hilda & Klaus)
    ctx.fillStyle = theme.windowFrame;
    roundRectPath(ctx, wx - 10, wy + wh - 6, ww + 20, 22, 6);
    ctx.fill();
    maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
    if (theme.id !== "pop_comic") {
      const blooms = [theme.awningA, "#ffd966", theme.wallMint, theme.awningA];
      for (let f = 0; f < 4; f++) {
        ctx.beginPath();
        ctx.arc(wx + 10 + f * 28, wy + wh - 12, 9, 0, Math.PI * 2);
        ctx.fillStyle = blooms[f];
        ctx.fill();
      }
    }
  }

  // Bakery Signboard ("BAKERY")
  ctx.fillStyle = theme.windowFrame;
  roundRectPath(ctx, bx + 115, by + 208, 220, 44, 12);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
  ctx.fillStyle = "#fff8eb";
  ctx.font = `800 22px ${theme.hud.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SWEET BAKERY", bx + 225, by + 231);

  // Big arched bakery showcase window + cake display
  const swX = bx + 42;
  const swY = by + 318;
  const swW = 236;
  const swH = 186;
  ctx.fillStyle = theme.windowGlow;
  roundRectPath(ctx, swX, swY, swW, swH, 16);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

  // Cute 2D cake & cupcakes on bakery shelf inside window
  ctx.fillStyle = theme.windowFrame;
  ctx.fillRect(swX + 12, swY + swH - 42, swW - 24, 8);
  // Pink frosted cake
  ctx.fillStyle = "#ff9bb3";
  roundRectPath(ctx, swX + 42, swY + swH - 86, 62, 44, 8);
  ctx.fill();
  ctx.fillStyle = "#fff6eb";
  roundRectPath(ctx, swX + 40, swY + swH - 92, 66, 16, 8);
  ctx.fill();
  // Two pastel cupcakes
  for (let c = 0; c < 2; c++) {
    const cx = swX + 140 + c * 46;
    ctx.fillStyle = "#e09f67";
    ctx.fillRect(cx, swY + swH - 64, 28, 22);
    ctx.beginPath();
    ctx.arc(cx + 14, swY + swH - 66, 16, Math.PI, 0);
    ctx.fillStyle = c === 0 ? "#8de8d3" : "#ffd670";
    ctx.fill();
  }

  // Bakery Door
  const dx = bx + 306;
  const dy = by + 318;
  ctx.fillStyle = theme.wallMint;
  roundRectPath(ctx, dx, dy, 108, groundY - dy, 12);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
  ctx.fillStyle = theme.windowGlow;
  roundRectPath(ctx, dx + 18, dy + 22, 72, 92, 8);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dx + 92, dy + 132, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd66b";
  ctx.fill();

  // Striped bakery awning (drawn over window top)
  drawStripedAwning(ctx, theme, bx + 20, by + 260, bw - 40, 52, 8);

  // === 2. COZY MINT CORNER CAFE / TOWNHOUSE (ox + 560 .. ox + 980) ===
  const cx = ox + 580;
  const cw = 390;
  const ch = 470;
  const cy = groundY - ch;

  ctx.fillStyle = theme.id === "pop_comic" ? "#eefcf8" : theme.wallMint;
  roundRectPath(ctx, cx, cy, cw, ch, 12);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

  // Left vertical shadow plane
  ctx.fillStyle = theme.wallShadow;
  ctx.globalAlpha = 0.20;
  ctx.fillRect(cx, cy, 24, ch);
  ctx.globalAlpha = 1;

  // Warm gabled roof accent
  ctx.fillStyle = theme.awningA;
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy + 8);
  ctx.lineTo(cx + cw * 0.5, cy - 82);
  ctx.lineTo(cx + cw + 16, cy + 8);
  ctx.closePath();
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

  // Cozy brick texture ticks (only in indie_hilda for storybook craft!)
  if (theme.id === "indie_hilda") {
    ctx.strokeStyle = "rgba(74, 47, 64, 0.24)";
    ctx.lineWidth = 2;
    const ticks = [
      [cx + 46, cy + 72],
      [cx + 280, cy + 120],
      [cx + 78, cy + 250],
      [cx + 310, cy + 290],
      [cx + 185, cy + 195],
    ];
    for (const [tx, ty] of ticks) {
      ctx.strokeRect(tx, ty, 24, 11);
    }
  }

  // Café upper round window + ground café window
  ctx.beginPath();
  ctx.arc(cx + cw * 0.5, cy + 95, 42, 0, Math.PI * 2);
  ctx.fillStyle = theme.windowGlow;
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);

  ctx.fillStyle = theme.windowGlow;
  roundRectPath(ctx, cx + 52, cy + 230, cw - 104, 165, 16);
  ctx.fill();
  maybeStroke(ctx, theme.inkColor, theme.midInkWidth);
  drawStripedAwning(ctx, theme, cx + 36, cy + 194, cw - 72, 40, 6);

  // Street tree & vintage streetlamp placed in the plaza gap
  drawTree2D(ctx, theme, ox + 545, groundY, 0.96);
  drawTree2D(ctx, theme, ox + 1045, groundY, 1.08);
  drawStreetLamp(ctx, theme, ox + 1000, groundY);

  // Festive overhead pennant bunting between bakery and café (signature touch in Hilda & Klaus!)
  if (theme.id === "indie_hilda" || theme.id === "klaus") {
    const x1 = bx + bw;
    const y1 = by + 95;
    const x2 = cx;
    const y2 = cy + 60;
    ctx.strokeStyle = theme.windowFrame;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, Math.max(y1, y2) + 46, x2, y2);
    ctx.stroke();

    const flagCols = [theme.awningA, "#ffd670", theme.wallMint, "#f7a8b8"];
    for (let f = 1; f <= 4; f++) {
      const u = f / 5;
      const fx = x1 + (x2 - x1) * u;
      const fy =
        (1 - u) * (1 - u) * y1 +
        2 * (1 - u) * u * (Math.max(y1, y2) + 46) +
        u * u * y2;
      ctx.fillStyle = flagCols[f % flagCols.length];
      ctx.beginPath();
      ctx.moveTo(fx - 10, fy);
      ctx.lineTo(fx + 10, fy);
      ctx.lineTo(fx, fy + 22);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Halftone playful dot texture strip in pop_comic
  if (theme.halftone) {
    ctx.fillStyle = "rgba(27, 20, 41, 0.08)";
    for (let gx = bx + 24; gx < bx + bw - 20; gx += 22) {
      for (let gy = by + 18; gy < by + 52; gy += 18) {
        ctx.beginPath();
        ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawMidgroundStreet(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  worldX: number,
  groundY: number
) {
  const tileW = 1140;
  const scroll = mod(worldX * 0.48, tileW);
  for (let rep = -1; rep <= 1; rep++) {
    const ox = -scroll + rep * tileW;
    if (ox > W + 240 || ox + tileW < -240) continue;
    drawBakeryStreetTile(ctx, theme, ox, groundY);
  }
}

// ============================================================================
// LAYER 3 — GROUND SIDEWALK, CURB & ROAD (parallax 1.0)
// ============================================================================

function drawGroundPlane(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  worldX: number,
  groundY: number
) {
  const sidewalkTopY = groundY - 56;
  const curbY = groundY + 76;

  // Sidewalk gradient
  const sg = ctx.createLinearGradient(0, sidewalkTopY, 0, curbY);
  sg.addColorStop(0, theme.sidewalkTop);
  sg.addColorStop(1, theme.sidewalkBottom);
  ctx.fillStyle = sg;
  ctx.fillRect(-140, sidewalkTopY, W + 280, curbY - sidewalkTopY);

  // Back wall-to-sidewalk shadow seam
  ctx.fillStyle = theme.shadowColor;
  ctx.fillRect(-140, sidewalkTopY, W + 280, 18);

  // Scrolling sidewalk expansion joints / cobblestones (1.0x speed!)
  const slabW = 180;
  const slabScroll = mod(worldX, slabW);
  ctx.strokeStyle =
    theme.id === "kurzgesagt"
      ? "rgba(255, 255, 255, 0.25)"
      : theme.id === "indie_hilda"
        ? "rgba(74, 47, 64, 0.28)"
        : "rgba(40, 28, 56, 0.20)";
  ctx.lineWidth = theme.id === "pop_comic" ? 4 : 3;

  for (let x = -slabScroll - slabW; x < W + slabW * 2; x += slabW) {
    ctx.beginPath();
    ctx.moveTo(x + 28, sidewalkTopY);
    ctx.lineTo(x - 18, curbY);
    ctx.stroke();
  }

  // Curb edge
  ctx.fillStyle = theme.curbColor;
  ctx.fillRect(-140, curbY, W + 280, 26);
  if (theme.worldInkWidth > 0) {
    ctx.strokeStyle = theme.inkColor;
    ctx.lineWidth = theme.worldInkWidth * 0.7;
    ctx.beginPath();
    ctx.moveTo(-140, curbY);
    ctx.lineTo(W + 140, curbY);
    ctx.stroke();
  }

  // Street asphalt below curb (clean calm canvas for subtitles & bottom safe zone)
  ctx.fillStyle = theme.roadColor;
  ctx.fillRect(-140, curbY + 26, W + 280, H - curbY + 240);

  // Dashed painted street lane lines scrolling at 1.0x
  const dashTile = 260;
  const dashScroll = mod(worldX, dashTile);
  ctx.fillStyle = "rgba(255, 246, 218, 0.34)";
  for (let x = -dashScroll - dashTile; x < W + dashTile; x += dashTile) {
    roundRectPath(ctx, x, curbY + 115, 118, 14, 7);
    ctx.fill();
  }
}

// ============================================================================
// HERO PROP — FLOATING 3-DOT TYPING CHAT BUBBLE (A2: "nervous")
// ============================================================================

function drawTypingBubbleProp(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  localT: number,
  revealP: number
) {
  // Smooth elastic slide-in from right during 0.0s .. 0.65s
  const enterP = clamp01(localT / 0.62);
  const easeEnter = 1 - Math.pow(1 - enterP, 3);

  // Nervous bobbing + micro-tremble on reveal
  const bobY = Math.sin(localT * 3.8) * 10;
  const jitX = revealP > 0 ? Math.sin(localT * 48) * 5 * (1 - revealP * 0.5) : 0;
  const jitY = revealP > 0 ? Math.cos(localT * 54) * 3.5 * (1 - revealP * 0.5) : 0;

  const bx = 775 + (1 - easeEnter) * 340 + jitX;
  const by = 805 + bobY + jitY;
  const bw = 278;
  const bh = 144;
  const scale = 0.85 + 0.15 * easeEnter + (revealP > 0 ? Math.sin(revealP * Math.PI) * 0.08 : 0);

  // Typing dots "appear and disappear" rhythm synced to 11.8s..16.6s:
  // 0.0..1.15s: visible & bouncing ("Three typing dots appear")
  // 1.15..1.85s: vanished ("and disappear")
  // 1.85..2.85s: reappear faster ("for two minutes")
  // 2.85..3.55s: vanish briefly
  // 3.55..4.80s: tense rapid bounce + nervous glow on reveal ("At A2, that's nervous.")
  const dotsVisible =
    localT < 1.15 ||
    (localT >= 1.85 && localT < 2.85) ||
    localT >= 3.55;

  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(scale, scale);

  // Drop shadow per style
  if (theme.id === "pop_comic") {
    ctx.fillStyle = theme.inkColor;
    roundRectPath(ctx, -bw * 0.5 + 10, -bh * 0.5 + 10, bw, bh, 46);
    ctx.fill();
  } else {
    ctx.fillStyle = theme.shadowColor;
    roundRectPath(ctx, -bw * 0.5 + 6, -bh * 0.5 + 16, bw, bh, 46);
    ctx.fill();
  }

  // Bubble body + speech tail pointing down-left toward Alex's phone
  ctx.beginPath();
  const x0 = -bw * 0.5;
  const y0 = -bh * 0.5;
  const r = 46;
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x0 + bw, y0, x0 + bw, y0 + bh, r);
  ctx.arcTo(x0 + bw, y0 + bh, x0, y0 + bh, r);
  ctx.lineTo(x0 + 54, y0 + bh);
  // Tail
  ctx.lineTo(x0 - 12, y0 + bh + 34);
  ctx.lineTo(x0 + 20, y0 + bh - 6);
  ctx.arcTo(x0, y0 + bh, x0, y0, r);
  ctx.arcTo(x0, y0, x0 + bw, y0, r);
  ctx.closePath();

  if (theme.id === "kurzgesagt") {
    const bg = ctx.createLinearGradient(x0, y0, x0 + bw, y0 + bh);
    bg.addColorStop(0, "#ffffff");
    bg.addColorStop(1, "#e7f7f4");
    ctx.fillStyle = bg;
    ctx.fill();
  } else if (theme.id === "indie_hilda") {
    ctx.fillStyle = "#faf0dc";
    ctx.fill();
    maybeStroke(ctx, theme.inkColor, 4);
  } else if (theme.id === "pop_comic") {
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    maybeStroke(ctx, theme.inkColor, 7);
  } else {
    // Klaus warm cream with soft highlight
    const bg = ctx.createLinearGradient(0, y0, 0, y0 + bh);
    bg.addColorStop(0, "#fffdf7");
    bg.addColorStop(1, "#f2e5dc");
    ctx.fillStyle = bg;
    ctx.fill();
    maybeStroke(ctx, theme.inkColor, 5.5);
  }

  // Inner accent border for Hilda
  if (theme.id === "indie_hilda") {
    roundRectPath(ctx, x0 + 10, y0 + 10, bw - 20, bh - 20, 36);
    maybeStroke(ctx, "rgba(74, 47, 64, 0.22)", 2);
  }

  // Three typing dots or empty suspense shimmer
  if (dotsVisible) {
    const dotColors =
      theme.id === "kurzgesagt"
        ? ["#2cd4b2", "#3a86ff", "#ff7e82"]
        : theme.id === "pop_comic"
          ? ["#1cb0f6", "#58cc02", "#ff5964"]
          : theme.id === "indie_hilda"
            ? ["#3d7a6e", "#d97a4a", "#c45b4d"]
            : ["#27968a", "#e88a5a", "#d95b72"];

    const speed = localT >= 3.55 ? 11.5 : 7.5;
    for (let i = 0; i < 3; i++) {
      const wave = Math.max(0, Math.sin(localT * speed - i * 0.95));
      const dx = -64 + i * 64;
      const dy = -wave * 20;
      const dr = 18 + wave * 3.5;

      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fillStyle = dotColors[i];
      ctx.fill();
      if (theme.id === "pop_comic") {
        maybeStroke(ctx, theme.inkColor, 4.5);
      } else if (theme.id === "klaus") {
        maybeStroke(ctx, theme.inkColor, 3);
      } else if (theme.id === "indie_hilda") {
        maybeStroke(ctx, theme.inkColor, 2.2);
      }
    }
  } else {
    // Vanished dots ghost rings (visual gag for "and disappear!")
    for (let i = 0; i < 3; i++) {
      const dx = -64 + i * 64;
      ctx.beginPath();
      ctx.arc(dx, 0, 14, 0, Math.PI * 2);
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = "rgba(100, 90, 120, 0.32)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Nervous tension comic sparks around bubble when revealed
  if (revealP > 0) {
    ctx.strokeStyle =
      theme.id === "kurzgesagt" ? "#ff7e82" : theme.awningA;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    const rays = [
      [-158, -56, -182, -74],
      [158, -54, 184, -72],
      [164, 10, 192, 16],
    ];
    for (const [rx1, ry1, rx2, ry2] of rays) {
      ctx.beginPath();
      ctx.moveTo(rx1, ry1);
      ctx.lineTo(rx2, ry2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

// ============================================================================
// LAYER 4 — FOREGROUND PASS-BY PARALLAX SILHOUETTES (parallax 1.55)
// ============================================================================

function drawForegroundPassBy(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  worldX: number
) {
  const tileW = 1950;
  // Offset so a stylish foreground potted café planter / awning post glides past around t ~ 1.4s
  const x = 1480 - mod(worldX * 1.55 + 420, tileW);
  if (x < -320 || x > W + 320) return;

  ctx.save();
  if (theme.id === "klaus" || theme.id === "indie_hilda") {
    ctx.filter = "blur(4px)";
  }

  // Foreground hanging leafy branch + café post at frame edge (shows parallax wipe depth!)
  ctx.fillStyle = theme.fgColor;
  ctx.globalAlpha = theme.id === "pop_comic" ? 0.85 : 0.78;

  // Slim vertical awning pole passing swiftly in foreground
  ctx.fillRect(x, 0, 34, H);

  // Decorative foreground potted bush silhouette at bottom edge
  ctx.beginPath();
  ctx.arc(x + 17, 1620, 145, 0, Math.PI * 2);
  ctx.arc(x + 115, 1680, 110, 0, Math.PI * 2);
  ctx.arc(x - 78, 1690, 100, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ============================================================================
// LAYER 5 — ATMOSPHERE, SUNBEAMS, DUST MOTES & GRAIN
// ============================================================================

function drawPostAtmosphere(
  ctx: CanvasRenderingContext2D,
  theme: Style2DTheme,
  t: number
) {
  if (theme.sunbeams) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const beamGrad = ctx.createLinearGradient(980, 260, 220, 1450);
    beamGrad.addColorStop(
      0,
      theme.id === "klaus"
        ? "rgba(255, 226, 168, 0.24)"
        : "rgba(255, 220, 152, 0.16)"
    );
    beamGrad.addColorStop(1, "rgba(255, 220, 152, 0.0)");
    ctx.fillStyle = beamGrad;

    for (let i = 0; i < 3; i++) {
      const shift = Math.sin(t * 0.7 + i) * 18;
      ctx.beginPath();
      ctx.moveTo(640 + i * 210 + shift, 0);
      ctx.lineTo(790 + i * 210 + shift, 0);
      ctx.lineTo(290 + i * 240 + shift, H);
      ctx.lineTo(95 + i * 240 + shift, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Floating sunlit storybook dust motes in Hilda & Klaus
  if (theme.id === "indie_hilda" || theme.id === "klaus") {
    ctx.save();
    ctx.fillStyle = "rgba(255, 245, 206, 0.65)";
    for (let i = 0; i < 16; i++) {
      const mx = mod(i * 197 - t * (32 + (i % 4) * 14), W + 80) - 40;
      const my = 520 + ((i * 113) % 880) + Math.sin(t * 1.6 + i) * 22;
      const mr = 2.5 + (i % 3) * 1.6;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle deterministic editorial grain (Kurzgesagt & Hilda & Klaus)
  if (theme.grainAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = theme.grainAlpha;
    const pat = ctx.createPattern(getGrainCanvas(), "repeat");
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // Gentle soft edge vignette for cinema focus
  if (theme.id !== "pop_comic") {
    const vg = ctx.createRadialGradient(
      W * 0.5,
      H * 0.48,
      W * 0.32,
      W * 0.5,
      H * 0.5,
      H * 0.68
    );
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(24, 15, 36, 0.28)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }
}

// ============================================================================
// MASTER 2D SCENE DRAW FUNCTION
// ============================================================================

export type RenderBakery2DArgs = {
  ctx: CanvasRenderingContext2D;
  styleId: Style2DId;
  worldX: number;
  localT: number;
  revealP: number;
  cam: Cam2DState;
  alexCfg: ModernCharConfig;
  alexOpts: DrawCharOpts;
};

export function renderBakeryStreet2DFrame({
  ctx,
  styleId,
  worldX,
  localT,
  revealP,
  cam,
  alexCfg,
  alexOpts,
}: RenderBakery2DArgs): void {
  const theme = STYLE_2D_THEMES[styleId];
  const groundY = 1295;
  const heroFootX = 398;
  const heroHeight = 720;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Live 2D virtual camera (zooms around hero/prop focal center + subtle shake/roll)
  const pivotX = W * 0.48;
  const pivotY = H * 0.52;
  ctx.translate(pivotX + cam.panX + cam.shakeX, pivotY + cam.panY + cam.shakeY);
  if (Math.abs(cam.rollDeg) > 0.001) {
    ctx.rotate((cam.rollDeg * Math.PI) / 180);
  }
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-pivotX, -pivotY);

  // 0. Sky & clouds
  drawSkyAndClouds(ctx, theme, worldX, localT);

  // 1. Far skyline / hills (0.16x)
  drawFarSkyline(ctx, theme, worldX);

  // 2. Midground bakery street (0.48x)
  drawMidgroundStreet(ctx, theme, worldX, groundY);

  // 3. Ground sidewalk & road (1.0x)
  drawGroundPlane(ctx, theme, worldX, groundY);

  // Soft grounded contact shadow under walking Alex
  ctx.save();
  const strideBounce = Math.abs(Math.sin(alexOpts.walkPhase ?? 0));
  const shadRx = 112 - strideBounce * 12;
  const shadRy = 22 - strideBounce * 3;
  ctx.beginPath();
  ctx.ellipse(heroFootX + 4, groundY - 4, shadRx, shadRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = theme.shadowColor;
  ctx.fill();
  ctx.restore();

  // Hero Alex walking in 3/4 view (slightly left of center)
  drawStyledModernChar(
    ctx,
    alexCfg,
    alexOpts,
    styleId,
    heroFootX,
    groundY,
    heroHeight
  );

  // Crisp glowing smartphone held in Alex's hand (adds visual anchor for the 3-dot chat bubble)
  ctx.save();
  const phoneBob = Math.sin(localT * 4.5) * 4;
  const phX = heroFootX + 34;
  const phY = groundY - 355 + phoneBob;
  // Soft cyan phone screen glow toward Alex's face
  const glow = ctx.createRadialGradient(phX + 6, phY - 12, 4, phX + 6, phY - 12, 74);
  glow.addColorStop(0, "rgba(130, 232, 255, 0.40)");
  glow.addColorStop(1, "rgba(130, 232, 255, 0.0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(phX + 6, phY - 12, 74, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(phX, phY);
  ctx.rotate(-0.32);
  roundRectPath(ctx, -18, -32, 36, 62, 8);
  ctx.fillStyle = "#1b2238";
  ctx.fill();
  if (theme.id !== "kurzgesagt") {
    maybeStroke(ctx, theme.inkColor, theme.id === "indie_hilda" ? 2.5 : 4);
  }
  roundRectPath(ctx, -13, -25, 26, 48, 4);
  ctx.fillStyle = "#9ef0ff";
  ctx.fill();
  ctx.restore();

  // Floating 3-dot chat bubble prop entering on the right
  drawTypingBubbleProp(ctx, theme, localT, revealP);

  // 4. Foreground pass-by parallax silhouette (1.55x)
  drawForegroundPassBy(ctx, theme, worldX);

  ctx.restore();

  // 5. Screen-space atmosphere, sunbeams & grain
  drawPostAtmosphere(ctx, theme, localT);
}
