import type { DrawCharOpts, ModernCharConfig } from "../../engine/modernChar";
import { drawStyledModernChar } from "../../engine/world2d/charStyleProxy";
import type { Cam2DState } from "../../engine/world2d/types";
import {
  drawCliffEdgeWarning,
  drawStageStamp,
  renderPaperTearTransition,
} from "../../engine/world2d/paperTear";

const W = 1080;
const H = 1920;
const INK = "#4a2f40";
const PAPER = "#faf0de";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp01(t);
const easeOutBack = (x: number) => {
  const c = clamp01(x);
  const c1 = 1.7;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};

export type StageId = 0 | 1 | 2 | 3 | 4 | 5; // 0:A1, 1:A2, 2:B1, 3:B2, 4:C1, 5:IRL

export type Ep05StageRenderArgs = {
  t: number;
  rainTime: number; // Freezes during Mid-Pivot 4-frame hitStop!
  stageId: StageId;
  /** Non-null when actively ripping from `stageId` -> `nextStageId` */
  tearTransition: {
    from: StageId;
    to: StageId;
    progress: number;
    seed: number;
  } | null;
  /** 0..1 while Alex walks right toward the torn paper cliff at end of stage */
  exitWalkP: number;
  /** 0..1 while Alex steps in from the left edge at start of stage */
  enterWalkP: number;
  /** Live choreographed X positions so Alex & Bestie actively walk & act inside every stage! */
  alexX: number;
  bestieX: number;
  /** Expressive vertical hop/bounce offset (px, positive = up) */
  alexHopY?: number;
  /** Stage-specific animated cues */
  a1SkipP: number;
  a2FridgeP: number;
  a2MustardP: number;
  a2GrowlP: number;
  b1ClosedP: number;
  b1LightsOff: boolean;
  pivotFreezeFlash: number;
  b2PizzaP: number;
  b2LungeP: number;
  c1CarrotP: number;
  irlQuestionP: number;
  irlHangryP: number;
  irlBurgerSlideP: number;
  irlReliefP: number;
  /** Hero & Bestie configs + dynamic acting opts */
  alexCfg: ModernCharConfig;
  alexOpts: DrawCharOpts;
  bestieCfg: ModernCharConfig;
  bestieOpts: DrawCharOpts;
  cam: Cam2DState;
};

/* -------------------------------------------------------------------------- */
/* Shared Hilda Storybook Helpers                                             */
/* -------------------------------------------------------------------------- */

function drawHero(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  opts: DrawCharOpts,
  footX: number,
  footY: number,
  heightPx: number,
  useBasePalette = false
): void {
  // Soft warm plum contact shadow under shoes
  ctx.save();
  ctx.fillStyle = "rgba(42, 22, 36, 0.28)";
  ctx.beginPath();
  ctx.ellipse(footX, footY + 4, heightPx * 0.16, heightPx * 0.028, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawStyledModernChar(ctx, cfg, opts, "indie_hilda", footX, footY, heightPx, useBasePalette);
}

function drawPaperGrainOverlay(ctx: CanvasRenderingContext2D, seed: number): void {
  ctx.save();
  ctx.globalAlpha = 0.04;
  ctx.fillStyle = "#523244";
  for (let i = 0; i < 140; i++) {
    const rx = ((Math.sin(i * 19.3 + seed * 3.1) * 43758.5) % 1 + 1) % 1;
    const ry = ((Math.sin(i * 73.7 + seed * 1.7) * 28311.3) % 1 + 1) % 1;
    ctx.fillRect(rx * W, ry * H, 4, 4);
  }
  ctx.restore();
}

function drawFloorBase(
  ctx: CanvasRenderingContext2D,
  groundY: number,
  topColor: string,
  botColor: string,
  stripeColor?: string
): void {
  const g = ctx.createLinearGradient(0, groundY, 0, H);
  g.addColorStop(0, topColor);
  g.addColorStop(1, botColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, groundY, W, H - groundY);

  if (stripeColor) {
    ctx.save();
    ctx.strokeStyle = stripeColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.stroke();
    ctx.restore();
  }
}

function drawComicSpeechBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  popP: number,
  tailDir: "left" | "right" = "right"
): void {
  const p = clamp01(popP);
  if (p <= 0.01) return;
  const s = easeOutBack(p);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  ctx.font = "800 30px 'Avenir Next', 'Nunito', system-ui, sans-serif";
  const tw = ctx.measureText(text).width + 52;
  const th = 72;

  // Shadow
  ctx.fillStyle = "rgba(42, 22, 36, 0.25)";
  ctx.beginPath();
  ctx.roundRect(-tw / 2 + 6, -th / 2 + 8, tw, th, 22);
  ctx.fill();

  // Parchment bubble
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-tw / 2, -th / 2, tw, th, 22);
  ctx.fill();
  ctx.stroke();

  // Tail triangle
  const tx = tailDir === "right" ? tw * 0.22 : -tw * 0.22;
  ctx.beginPath();
  ctx.moveTo(tx - 12, th / 2 - 2);
  ctx.lineTo(tx + (tailDir === "right" ? 18 : -18), th / 2 + 24);
  ctx.lineTo(tx + 14, th / 2 - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cover inner seam
  ctx.fillStyle = PAPER;
  ctx.fillRect(tx - 11, th / 2 - 6, 24, 8);

  ctx.fillStyle = "#3b2333";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 2);
  ctx.restore();
}

function drawComicSpeedLines(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + Math.sin(t * 14 + i) * 0.04;
    const inner = 360 + ((i * 53) % 140);
    const outer = 1150;
    ctx.lineWidth = i % 3 === 0 ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* STAGE 0: A1 — Bare Minimalist Starter Kitchen (Crossed Out & Ripped!)      */
/* -------------------------------------------------------------------------- */

function drawStageA1(ctx: CanvasRenderingContext2D, a: Ep05StageRenderArgs): void {
  const groundY = 1415;
  // Plain cream starter wall
  const bg = ctx.createLinearGradient(0, 0, 0, groundY);
  bg.addColorStop(0, "#efe4d0");
  bg.addColorStop(1, "#e5d5bc");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, groundY);

  // Subtle pale kitchen tiles
  ctx.save();
  ctx.strokeStyle = "rgba(130, 102, 114, 0.16)";
  ctx.lineWidth = 2.5;
  for (let y = 500; y < groundY; y += 92) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  for (let x = 0; x < W; x += 108) {
    ctx.beginPath();
    ctx.moveTo(x, 500);
    ctx.lineTo(x, groundY);
    ctx.stroke();
  }
  ctx.restore();

  // Warm wood floor
  drawFloorBase(ctx, groundY, "#c8a783", "#a8835e", INK);

  // Giant graphic A1 stamp cleanly in open upper headroom (zero head overlap!)
  drawStageStamp(ctx, {
    code: "A1",
    subtitle: "BASIC LEVEL",
    x: 540,
    y: 590,
    fill: "#c9b9b2",
    stroke: INK,
    shadow: "rgba(74,47,64,0.22)",
    subtitleFill: "#755d69",
    scale: 0.84,
    crossedOutP: a.a1SkipP,
    tiltDeg: -1.5,
  });

  // Small minimalist kitchen stool + comically tiny empty plate on right
  ctx.save();
  const tx = 795;
  const ty = 1220;
  ctx.fillStyle = "#c99665";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.fillRect(tx - 110, ty + 18, 18, 178);
  ctx.strokeRect(tx - 110, ty + 18, 18, 178);
  ctx.fillRect(tx + 92, ty + 18, 18, 178);
  ctx.strokeRect(tx + 92, ty + 18, 18, 178);
  ctx.beginPath();
  ctx.roundRect(tx - 140, ty, 280, 26, 8);
  ctx.fill();
  ctx.stroke();

  // Empty white plate
  ctx.fillStyle = "#fffcf7";
  ctx.beginPath();
  ctx.ellipse(tx, ty - 4, 82, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(tx, ty - 4, 52, 9, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(74,47,64,0.35)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Alex walks & inspects the sad empty plate before briskly walking right!
  drawHero(ctx, a.alexCfg, a.alexOpts, a.alexX, groundY - (a.alexHopY ?? 0), 680);
}

/* -------------------------------------------------------------------------- */
/* STAGE 1: A2 — Midnight Kitchen & Glowing Open Empty Fridge                 */
/* -------------------------------------------------------------------------- */

function drawStageA2(ctx: CanvasRenderingContext2D, a: Ep05StageRenderArgs): void {
  const groundY = 1415;

  // Deep cozy midnight indigo wall
  const bg = ctx.createLinearGradient(0, 0, 0, groundY);
  bg.addColorStop(0, "#171f38");
  bg.addColorStop(0.55, "#222e4d");
  bg.addColorStop(1, "#2b385c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, groundY);

  // Subtle moonlight backsplash tiles
  ctx.save();
  ctx.strokeStyle = "rgba(180, 212, 238, 0.09)";
  ctx.lineWidth = 2.5;
  for (let y = 560; y < groundY; y += 84) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  for (let x = 0; x < W; x += 84) {
    ctx.beginPath();
    ctx.moveTo(x, 560);
    ctx.lineTo(x, groundY);
    ctx.stroke();
  }
  ctx.restore();

  // Arched moonlit kitchen window on the left
  ctx.save();
  const wx = 82;
  const wy = 740;
  const ww = 195;
  const wh = 265;
  ctx.fillStyle = "#10172b";
  ctx.strokeStyle = "#48597d";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, [98, 98, 10, 10]);
  ctx.fill();
  ctx.stroke();

  // Crescent moon & stars inside window
  ctx.fillStyle = "#f9e7b2";
  ctx.beginPath();
  ctx.arc(wx + 125, wy + 80, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#10172b";
  ctx.beginPath();
  ctx.arc(wx + 138, wy + 72, 25, 0, Math.PI * 2);
  ctx.fill();

  for (let s = 0; s < 7; s++) {
    const tw = 0.5 + 0.5 * Math.sin(a.t * 3 + s * 2.1);
    ctx.fillStyle = `rgba(255, 245, 200, ${0.4 + tw * 0.6})`;
    ctx.beginPath();
    ctx.arc(wx + 34 + (s * 29) % 130, wy + 48 + (s * 41) % 145, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#48597d";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.55);
  ctx.lineTo(wx + ww, wy + wh * 0.55);
  ctx.stroke();
  ctx.restore();

  // Checkered midnight kitchen floor
  drawFloorBase(ctx, groundY, "#26324d", "#182136", "#586d8f");
  ctx.save();
  ctx.fillStyle = "rgba(218, 202, 174, 0.14)";
  for (let row = 0; row < 6; row++) {
    const y0 = groundY + row * 92;
    for (let col = 0; col < 10; col++) {
      if ((row + col) % 2 === 0) {
        ctx.fillRect(col * 116 - 20, y0, 116, 92);
      }
    }
  }
  ctx.restore();

  // Giant A2 graphic cleanly above Alex's head & fridge!
  drawStageStamp(ctx, {
    code: "A2",
    subtitle: "MIDNIGHT KITCHEN",
    x: 540,
    y: 615,
    fill: "#58b09c",
    stroke: "#1c1324",
    shadow: "rgba(10, 14, 28, 0.55)",
    subtitleFill: "#2c6b5e",
    scale: 0.78,
    tiltDeg: -1.8,
  });

  // Volumetric golden light beam spilling from the open fridge!
  const openP = clamp01(a.a2FridgeP);
  if (openP > 0.05) {
    ctx.save();
    const beamGrad = ctx.createLinearGradient(730, 1000, 140, 1320);
    beamGrad.addColorStop(0, `rgba(255, 232, 165, ${0.46 * openP})`);
    beamGrad.addColorStop(0.55, `rgba(255, 215, 130, ${0.18 * openP})`);
    beamGrad.addColorStop(1, "rgba(255, 215, 130, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(735, 810);
    ctx.lineTo(80, 1120);
    ctx.lineTo(80, 1560);
    ctx.lineTo(735, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Retro Rounded Cream Refrigerator on the right!
  ctx.save();
  const fx = 720;
  const fy = 775;
  const fw = 275;
  const fh = groundY - fy;

  // Fridge body outer shell
  ctx.fillStyle = "#e8dcc4";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(fx, fy, fw, fh, [36, 36, 8, 8]);
  ctx.fill();
  ctx.stroke();

  if (openP > 0.05) {
    // Warm illuminated empty fridge interior!
    const inGrad = ctx.createLinearGradient(fx + 18, fy + 30, fx + fw - 18, fy + fh - 20);
    inGrad.addColorStop(0, "#fff8d6");
    inGrad.addColorStop(0.6, "#ffe9aa");
    inGrad.addColorStop(1, "#e8c882");
    ctx.fillStyle = inGrad;
    ctx.beginPath();
    ctx.roundRect(fx + 18, fy + 28, fw - 36, fh - 48, 20);
    ctx.fill();
    ctx.stroke();

    // 3 empty glass shelves
    ctx.strokeStyle = "rgba(92, 138, 156, 0.72)";
    ctx.lineWidth = 6;
    for (const sy of [fy + 180, fy + 335, fy + 490]) {
      ctx.beginPath();
      ctx.moveTo(fx + 26, sy);
      ctx.lineTo(fx + fw - 26, sy);
      ctx.stroke();
    }

    // ONE lonely sad yellow mustard bottle on the middle shelf!
    const mx = fx + fw * 0.48;
    const my = fy + 333;
    const bottleScale = 0.85 + 0.15 * easeOutBack(a.a2MustardP);
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(bottleScale, bottleScale);
    // Nozzle
    ctx.fillStyle = "#f2b82e";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-10, -82);
    ctx.lineTo(0, -108);
    ctx.lineTo(10, -82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bottle body
    ctx.beginPath();
    ctx.roundRect(-24, -84, 48, 84, 14);
    ctx.fill();
    ctx.stroke();
    // Cute sad label face
    ctx.fillStyle = "#fff4d6";
    ctx.fillRect(-18, -56, 36, 36);
    ctx.strokeRect(-18, -56, 36, 36);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-7, -43, 3, 0, Math.PI * 2);
    ctx.arc(7, -43, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -28, 7, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();

    // Tiny dusty moth fluttering out of the empty fridge!
    const mothT = a.t * 3.4;
    const mothX = fx + 15 - openP * 115 + Math.cos(mothT) * 44;
    const mothY = fy + 225 + Math.sin(mothT * 2) * 32;
    ctx.save();
    ctx.translate(mothX, mothY);
    const flap = Math.sin(a.t * 36) * 0.45;
    ctx.fillStyle = "#e6d8c3";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.save();
    ctx.rotate(-0.4 + flap);
    ctx.beginPath();
    ctx.ellipse(-10, -4, 14, 7, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(0.4 - flap);
    ctx.beginPath();
    ctx.ellipse(10, -4, 14, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Swung-open fridge door on the far right edge
    ctx.fillStyle = "#dfd0b4";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(fx + fw - 12, fy + 16, 78, fh - 28, [8, 22, 22, 8]);
    ctx.fill();
    ctx.stroke();
  } else {
    // Closed retro fridge with chrome handle
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(fx + 8, fy + 215);
    ctx.lineTo(fx + fw - 8, fy + 215);
    ctx.stroke();
    ctx.fillStyle = "#a3b5c4";
    ctx.beginPath();
    ctx.roundRect(fx + 24, fy + 260, 18, 120, 9);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Alex walks up to fridge, opens door, recoils from sad mustard, paces with rumbling stomach!
  drawHero(ctx, a.alexCfg, a.alexOpts, a.alexX, groundY - (a.alexHopY ?? 0), 680);

  // Comic orange stomach-growl shockwaves + "GRRRL!" badge
  if (a.a2GrowlP > 0.02 && a.exitWalkP < 0.2) {
    const gp = clamp01(a.a2GrowlP);
    const pulse = 0.5 + 0.5 * Math.sin(a.t * 16);
    const gx = a.alexX + 18;
    const gy = groundY - 365;
    ctx.save();
    for (let k = 0; k < 3; k++) {
      const r = 34 + k * 28 + pulse * 14;
      ctx.strokeStyle = k === 0 ? "#ff9843" : "#ffd06b";
      ctx.globalAlpha = (1 - k * 0.25) * gp * 0.9;
      ctx.lineWidth = 5.5 - k * 1.2;
      ctx.beginPath();
      ctx.arc(gx, gy, r, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, gy, r, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();
    }
    // Tilted comic GRRRL! bubble
    ctx.globalAlpha = gp;
    ctx.translate(gx - 150, gy - 45 + Math.sin(a.t * 22) * 5);
    ctx.rotate(-0.14);
    ctx.fillStyle = "#ff9843";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-84, -28, 168, 56, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff9ec";
    ctx.font = "900 32px 'Avenir Next', 'Nunito', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("GRRRL!", 0, 2);
    ctx.restore();
  }
}

/* -------------------------------------------------------------------------- */
/* STAGE 2: B1 — Rainy 9 PM Neon Retro Diner + Mid-Pivot Rain Freeze          */
/* -------------------------------------------------------------------------- */

function drawStageB1(ctx: CanvasRenderingContext2D, a: Ep05StageRenderArgs): void {
  const groundY = 1415;

  // Deep moody rainy evening sky
  const bg = ctx.createLinearGradient(0, 0, 0, groundY);
  bg.addColorStop(0, "#132236");
  bg.addColorStop(0.6, "#1f344d");
  bg.addColorStop(1, "#2a4159");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, groundY);

  // Giant retro rooftop neon B1 sign cleanly ABOVE the diner awning (zero head overlap!)
  drawStageStamp(ctx, {
    code: "B1",
    subtitle: "9:00 PM DINER",
    x: 540,
    y: 600,
    fill: a.b1LightsOff ? "#6ea4d9" : "#4b95d4",
    stroke: "#1c1324",
    shadow: "rgba(10, 16, 28, 0.55)",
    subtitleFill: "#2f5f8a",
    scale: 0.76,
    tiltDeg: -1.4,
  });

  // Retro 1950s Corner Diner Building facade (lowered neatly beneath rooftop sign)
  ctx.save();
  const dx = 185;
  const dy = 740;
  const dw = 895;
  const dh = groundY - dy;

  ctx.fillStyle = "#3a4c5e";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.fillRect(dx, dy, dw, dh);
  ctx.strokeRect(dx, dy, dw, dh);

  // Large Diner Display Window
  const winX = dx + 45;
  const winY = dy + 110;
  const winW = 790;
  const winH = 470;
  const winGrad = ctx.createLinearGradient(winX, winY, winX, winY + winH);
  if (a.b1LightsOff) {
    winGrad.addColorStop(0, "#1d293d");
    winGrad.addColorStop(1, "#293852");
  } else {
    winGrad.addColorStop(0, "#ffd88a");
    winGrad.addColorStop(0.65, "#f5b864");
    winGrad.addColorStop(1, "#d98f4a");
  }
  ctx.fillStyle = winGrad;
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, 16);
  ctx.fill();
  ctx.stroke();

  // Inside diner window: Tall golden stack of pancakes on counter!
  ctx.save();
  const px = 760;
  const py = winY + winH - 72;
  ctx.globalAlpha = a.b1LightsOff ? 0.35 : 0.98;
  ctx.fillStyle = "#8a5a44";
  ctx.fillRect(winX + 4, py + 14, winW - 8, 56);
  ctx.fillStyle = "#fff9ef";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(px, py + 12, 95, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#e89c46" : "#f0ab54";
    ctx.beginPath();
    ctx.ellipse(px, py - i * 20, 74 - i * 3, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = "#fff199";
  ctx.beginPath();
  ctx.roundRect(px - 22, py - 86, 44, 18, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Round retro wall clock inside window showing 9:00 PM
  ctx.save();
  const cx = winX + 675;
  const cy = winY + 95;
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - 28);
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - 22, cy);
  ctx.stroke();
  ctx.restore();

  // Striped retro diner awning overhead
  const awY = dy + 22;
  const stripeW = 64;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#c94842" : "#faf0de";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(dx + 12 + i * stripeW, awY, stripeW, 86, [0, 0, 26, 26]);
    ctx.fill();
    ctx.stroke();
  }

  // Hanging Neon OPEN -> CLOSED Sign!
  const sx = 760;
  const sy = winY + 230;
  const sway = Math.sin(a.t * 4.5) * 0.03 + (a.b1ClosedP > 0 && a.b1ClosedP < 0.7 ? Math.sin(a.t * 42) * 0.12 : 0);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(sway);
  // Hanging chain
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-45, -42);
  ctx.lineTo(0, -82);
  ctx.lineTo(45, -42);
  ctx.stroke();

  const isClosed = a.b1LightsOff;
  const neonGlow = isClosed ? "#ff4d5a" : "#5cf2b4";
  ctx.fillStyle = "#241926";
  ctx.strokeStyle = neonGlow;
  ctx.lineWidth = 5;
  ctx.shadowColor = neonGlow;
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.roundRect(-118, -44, 236, 88, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = neonGlow;
  ctx.font = "900 44px 'Avenir Next', 'Nunito', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isClosed ? "CLOSED" : "OPEN", 0, 3);
  ctx.restore();

  // Electric neon sparks popping right when sign flips CLOSED!
  if (a.b1ClosedP > 0.02 && a.b1ClosedP < 0.55) {
    const sp = a.b1ClosedP / 0.55;
    ctx.save();
    ctx.strokeStyle = "#ffe875";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + 0.3;
      const r0 = 70 + sp * 70;
      const r1 = r0 + 36 * (1 - sp);
      ctx.globalAlpha = 1 - sp;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(ang) * r0, sy + Math.sin(ang) * r0);
      ctx.lineTo(sx + Math.cos(ang) * r1, sy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // Wet rainy asphalt street + shimmering puddles
  drawFloorBase(ctx, groundY, "#26364a", "#172230", "#4f6b85");
  ctx.save();
  // Reflective neon puddle on street
  ctx.fillStyle = a.b1LightsOff
    ? "rgba(255, 77, 90, 0.16)"
    : "rgba(255, 206, 115, 0.22)";
  ctx.beginPath();
  ctx.ellipse(720, groundY + 95, 240, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  // Expanding raindrop puddle ripples
  ctx.strokeStyle = "rgba(180, 215, 245, 0.38)";
  ctx.lineWidth = 2.5;
  for (let r = 0; r < 4; r++) {
    const rp = (a.rainTime * 1.4 + r * 0.27) % 1;
    const rx = 210 + r * 225;
    const ry = groundY + 60 + (r % 2) * 58;
    ctx.globalAlpha = (1 - rp) * 0.65;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 10 + rp * 48, 3 + rp * 12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Alex strolls along the rainy diner window, then shuffles weakly when CLOSED hits!
  drawHero(ctx, a.alexCfg, a.alexOpts, a.alexX, groundY - (a.alexHopY ?? 0), 680);

  // Pouring diagonal silver-blue rain (FREEZES solid during Mid-Pivot 4-frame hitStop!)
  ctx.save();
  ctx.strokeStyle = a.pivotFreezeFlash > 0.1 ? "#ffe07d" : "rgba(195, 224, 250, 0.52)";
  ctx.lineWidth = a.pivotFreezeFlash > 0.1 ? 3.5 : 2.6;
  ctx.lineCap = "round";
  for (let i = 0; i < 58; i++) {
    const seedX = ((i * 197.3) % 1200) - 60;
    const speed = 1150 + (i % 5) * 190;
    const yPos = ((a.rainTime * speed + i * 213) % (H + 200)) - 100;
    const xPos = seedX - yPos * 0.16;
    const len = 42 + (i % 3) * 16;
    ctx.beginPath();
    ctx.moveTo(xPos, yPos);
    ctx.lineTo(xPos - len * 0.16, yPos + len);
    ctx.stroke();
  }
  ctx.restore();

  // Mid-Pivot tactile golden freeze rim flash
  if (a.pivotFreezeFlash > 0.02) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 212, 107, ${a.pivotFreezeFlash * 0.85})`;
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.restore();
  }
}

/* -------------------------------------------------------------------------- */
/* STAGE 3: B2 — Sizzling Lantern Night Market & Giant Pizza Counter          */
/* -------------------------------------------------------------------------- */

function drawStageB2(ctx: CanvasRenderingContext2D, a: Ep05StageRenderArgs): void {
  const groundY = 1415;

  // Vibrant festive night-market sky
  const bg = ctx.createLinearGradient(0, 0, 0, groundY);
  bg.addColorStop(0, "#291433");
  bg.addColorStop(0.5, "#4d2038");
  bg.addColorStop(1, "#7a3038");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, groundY);

  // Radial comic speed-lines bursting when Alex lunges at the pizza!
  if (a.b2LungeP > 0.02 && a.exitWalkP < 0.25) {
    drawComicSpeedLines(ctx, 560, 1020, a.t, "#ffcf5c", a.b2LungeP * 0.42);
  }

  // Night market festival stall backdrop & canopy
  ctx.save();
  ctx.fillStyle = "#5c2734";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.fillRect(60, 745, 960, 670);
  ctx.strokeRect(60, 745, 960, 670);

  ctx.fillStyle = "#47222b";
  ctx.fillRect(72, 745, 34, 670);
  ctx.fillRect(974, 745, 34, 670);

  // Giant bold B2 Festival Poster Stamp cleanly above Alex's head!
  drawStageStamp(ctx, {
    code: "B2",
    subtitle: "NIGHT MARKET",
    x: 540,
    y: 615,
    fill: "#f59d3d",
    stroke: "#261224",
    shadow: "rgba(32, 12, 26, 0.55)",
    subtitleFill: "#b84d27",
    scale: 0.78,
    tiltDeg: 1.4,
  });

  // Billowing stylized warm steam clouds drifting behind counter
  ctx.fillStyle = "rgba(255, 232, 198, 0.22)";
  for (let s = 0; s < 6; s++) {
    const sx = 170 + s * 155 + Math.sin(a.t * 1.8 + s) * 26;
    const sy = 1090 - ((a.t * 48 + s * 65) % 210);
    const sr = 42 + (s % 3) * 16;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swaying glowing festival paper lanterns draped along left & right edges framing B2!
  ctx.strokeStyle = "#2b1626";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 720);
  ctx.quadraticCurveTo(W * 0.5, 785, W, 720);
  ctx.stroke();

  for (const [lx, ly, idx] of [
    [125, 742, 0],
    [255, 758, 1],
    [825, 758, 2],
    [955, 742, 3],
  ]) {
    const swing = Math.sin(a.t * 2.4 + idx * 1.1) * 0.08;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(swing);
    const isGold = idx % 2 === 1;
    const lg = ctx.createRadialGradient(0, 36, 6, 0, 36, 78);
    lg.addColorStop(0, isGold ? "rgba(255, 224, 115, 0.55)" : "rgba(255, 112, 82, 0.55)");
    lg.addColorStop(1, "rgba(255, 120, 60, 0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(0, 36, 78, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isGold ? "#f7c443" : "#e35642";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 36, 28, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(-13, 0, 26, 8);
    ctx.fillRect(-11, 66, 22, 7);
    ctx.strokeStyle = "#f7c443";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 73);
    ctx.lineTo(0, 92);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Warm night-market cobblestone lane
  drawFloorBase(ctx, groundY, "#4a2c3b", "#2a1724", INK);

  // Alex strolls excitedly through the night market and lunges toward the steaming pizza counter!
  drawHero(ctx, a.alexCfg, a.alexOpts, a.alexX, groundY - (a.alexHopY ?? 0), 680);

  // Wooden Serving Counter on the right + Giant Cheesy Pizza Box Slam!
  ctx.save();
  const cX = 525;
  const cY = 1190;
  const cW = 510;
  const cH = groundY - cY;
  // Counter body
  ctx.fillStyle = "#8c4f3b";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.fillRect(cX, cY, cW, cH);
  ctx.strokeRect(cX, cY, cW, cH);
  // Checkered counter cloth overhang
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#e35642" : PAPER;
    ctx.fillRect(cX + i * 64, cY, 64, 34);
  }
  ctx.strokeRect(cX, cY, cW, 34);

  // Colossal Open Pizza Box slamming onto counter!
  if (a.b2PizzaP > 0.01) {
    const slam = easeOutBack(clamp01(a.b2PizzaP * 2.2));
    const dropY = (1 - clamp01(a.b2PizzaP * 3.0)) * -180;
    const px = cX + 245;
    const py = cY - 8 + dropY;

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(slam, 1 / Math.max(0.85, Math.min(1.15, slam)));

    // Open cardboard box lid tilted up behind pizza
    ctx.fillStyle = "#e6c38c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-175, -18);
    ctx.lineTo(-145, -165);
    ctx.lineTo(155, -165);
    ctx.lineTo(175, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Red retro "HOT PIZZA" graphic on lid
    ctx.fillStyle = "#c94038";
    ctx.font = "900 32px 'Avenir Next', 'Nunito', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("HOT PIZZA!", 0, -90);

    // Box base
    ctx.fillStyle = "#d9ae72";
    ctx.beginPath();
    ctx.roundRect(-185, -20, 370, 42, 8);
    ctx.fill();
    ctx.stroke();

    // Giant bubbling melted-cheese pepperoni pizza!
    ctx.fillStyle = "#e09a48"; // Crust
    ctx.beginPath();
    ctx.ellipse(0, -18, 152, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffd147"; // Melted cheese
    ctx.beginPath();
    ctx.ellipse(0, -20, 130, 35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pepperoni slices
    ctx.fillStyle = "#cc3b31";
    const peps = [
      [-68, -24],
      [-12, -32],
      [54, -26],
      [-35, -10],
      [28, -10],
      [88, -16],
    ];
    for (const [ox, oy] of peps) {
      ctx.beginPath();
      ctx.ellipse(ox, oy, 19, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Rising golden cheesy aroma swirls
    ctx.strokeStyle = "rgba(255, 240, 185, 0.85)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    for (let w = -1; w <= 1; w++) {
      const wx = w * 65;
      const wave = Math.sin(a.t * 6 + w * 2) * 14;
      ctx.beginPath();
      ctx.moveTo(wx, -60);
      ctx.quadraticCurveTo(wx + wave, -105, wx - wave * 0.6, -155);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* STAGE 4: C1 — Surreal Starry Gravity-Falls Banquet Hall + Nervous Horse!   */
/* -------------------------------------------------------------------------- */

function drawNervousHorse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  carrotP: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const nervousJitter = Math.sin(t * 28) * 2.5;
  ctx.translate(nervousJitter, 0);

  // High-backed ornate velvet chair behind horse
  ctx.fillStyle = "#7a2644";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.roundRect(-85, -240, 175, 280, [48, 48, 10, 10]);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#e6b84c";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-70, -225, 145, 240, [38, 38, 8, 8]);
  ctx.stroke();

  // Horse neck & torso (warm storybook chestnut)
  ctx.fillStyle = "#9e623f";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.roundRect(-62, -110, 124, 155, 42);
  ctx.fill();
  ctx.stroke();

  // Fluffy dark espresso mane
  ctx.fillStyle = "#3d2224";
  ctx.beginPath();
  ctx.moveTo(35, -245);
  ctx.quadraticCurveTo(96, -210, 82, -135);
  ctx.quadraticCurveTo(98, -95, 62, -62);
  ctx.lineTo(35, -90);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cute Horse Head facing left toward Alex!
  ctx.save();
  ctx.translate(-8, -195 + Math.sin(t * 4) * 4);
  // Ears
  ctx.fillStyle = "#9e623f";
  ctx.beginPath();
  ctx.moveTo(8, -62);
  ctx.lineTo(28, -112);
  ctx.lineTo(44, -55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-22, -58);
  ctx.lineTo(-14, -106);
  ctx.lineTo(6, -58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head + long goofy snout facing left
  ctx.beginPath();
  ctx.ellipse(8, -18, 56, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#c98b63"; // Lighter muzzle
  ctx.beginPath();
  ctx.ellipse(-54, 4, 48, 34, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Nostril & tiny worried zig-zag mouth
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-74, -4, 6, 4, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-78, 20);
  ctx.quadraticCurveTo(-58, 12, -38, 22);
  ctx.stroke();

  // Huge wide nervous cartoon eyes glancing sharply left at Alex's giant fork!
  for (const [ex, ey, r] of [
    [-16, -26, 20],
    [18, -24, 18],
  ] as const) {
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(ex, ey, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tiny nervous contracted pupils looking left!
    ctx.fillStyle = "#261420";
    ctx.beginPath();
    ctx.arc(ex - 7, ey + 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Big bobbing comic blue sweatdrop!
  const dropY = -75 + ((t * 45) % 24);
  ctx.fillStyle = "#7ad2ff";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(48, dropY - 20);
  ctx.quadraticCurveTo(64, dropY + 4, 48, dropY + 12);
  ctx.quadraticCurveTo(32, dropY + 4, 48, dropY - 20);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Crisp White Polka-Dot Dinner Bib tied around the horse's neck!
  ctx.fillStyle = "#fffcf5";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-58, -118);
  ctx.quadraticCurveTo(0, -104, 52, -118);
  ctx.quadraticCurveTo(64, -35, 0, -16);
  ctx.quadraticCurveTo(-64, -35, -58, -118);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cute red polka dots
  ctx.fillStyle = "#e35d52";
  for (const [px, py] of [
    [-26, -86],
    [16, -88],
    [-4, -62],
    [-30, -48],
    [22, -52],
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nervous hoof offering a tiny plate with ONE baby carrot!
  if (carrotP > 0.01) {
    const cp = easeOutBack(carrotP);
    ctx.save();
    ctx.translate(-112, -25);
    ctx.scale(cp, cp);
    // Tiny plate
    ctx.fillStyle = "#fffdf7";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 10, 48, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Single tiny baby carrot
    ctx.fillStyle = "#f27f29";
    ctx.beginPath();
    ctx.moveTo(-24, 4);
    ctx.lineTo(22, -6);
    ctx.lineTo(20, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tiny green carrot leaf
    ctx.strokeStyle = "#4fa357";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(35, -8);
    ctx.moveTo(22, 0);
    ctx.lineTo(36, 4);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawStageC1(ctx: CanvasRenderingContext2D, a: Ep05StageRenderArgs): void {
  const groundY = 1390;

  // Starry Twilight Banquet Hall
  const bg = ctx.createLinearGradient(0, 0, 0, groundY);
  bg.addColorStop(0, "#1c1538");
  bg.addColorStop(0.55, "#2f2052");
  bg.addColorStop(1, "#452b63");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, groundY);

  // Tall arched cathedral windows with twinkling stars!
  for (const wx of [185, 895]) {
    ctx.save();
    ctx.fillStyle = "#100d24";
    ctx.strokeStyle = "#7a5b94";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(wx - 90, 560, 180, 520, [90, 90, 8, 8]);
    ctx.fill();
    ctx.stroke();

    for (let s = 0; s < 10; s++) {
      const tw = 0.4 + 0.6 * Math.sin(a.t * 3.2 + s * 1.9 + wx);
      ctx.fillStyle = `rgba(255, 240, 185, ${tw})`;
      ctx.beginPath();
      ctx.arc(wx - 58 + (s * 37) % 116, 610 + (s * 47) % 360, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draped crimson velvet curtains framing left & right
  ctx.fillStyle = "#6e223d";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(145, 0);
  ctx.quadraticCurveTo(105, 820, 42, groundY);
  ctx.lineTo(0, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - 145, 0);
  ctx.quadraticCurveTo(W - 105, 820, W - 42, groundY);
  ctx.lineTo(W, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Giant Gilded C1 Banquet Crest cleanly above Alex & the horse!
  drawStageStamp(ctx, {
    code: "C1",
    subtitle: "ROYAL BANQUET",
    x: 540,
    y: 645,
    fill: "#e6b84c",
    stroke: "#26142e",
    shadow: "rgba(18, 8, 28, 0.55)",
    subtitleFill: "#7a3b75",
    scale: 0.74,
    tiltDeg: 0,
  });

  // Floating magical Gravity-Falls brass candlesticks bobbing in mid-air!
  for (const [cx, cy, ph] of [
    [225, 835, 0],
    [855, 820, 2.2],
  ]) {
    const bob = Math.sin(a.t * 2.5 + ph) * 14;
    ctx.save();
    ctx.translate(cx, cy + bob);
    // Warm glow halo
    const cg = ctx.createRadialGradient(0, -48, 4, 0, -48, 72);
    cg.addColorStop(0, "rgba(255, 220, 120, 0.55)");
    cg.addColorStop(1, "rgba(255, 190, 80, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, -48, 72, 0, Math.PI * 2);
    ctx.fill();
    // Brass holder
    ctx.fillStyle = "#e6b84c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 18, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Wax candle
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.roundRect(-10, -34, 20, 52, 4);
    ctx.fill();
    ctx.stroke();
    // Flickering flame
    const fl = Math.sin(a.t * 19 + ph) * 3;
    ctx.fillStyle = "#ffba3b";
    ctx.beginPath();
    ctx.moveTo(0, -64 + fl);
    ctx.quadraticCurveTo(13, -44, 0, -34);
    ctx.quadraticCurveTo(-13, -44, 0, -64 + fl);
    ctx.fill();
    ctx.restore();
  }

  // Polished dark banquet floor
  drawFloorBase(ctx, groundY, "#362247", "#21142e", "#7a5b94");

  // Nervous Cartoon Horse leans nervously back as Alex waves his giant fork & slides the tiny carrot closer!
  const horseShiftX = a.c1CarrotP * 18 + Math.sin(a.t * 3.5) * 6;
  drawNervousHorse(ctx, 795 + horseShiftX, 1210, a.t, a.c1CarrotP);

  // Alex marches in and enthusiastically bangs/waves his giant fork & knife at the banquet table!
  drawHero(ctx, a.alexCfg, a.alexOpts, a.alexX, groundY + 35 - (a.alexHopY ?? 0), 675);

  // Comically GIANT Silver Fork & Knife actively waving/banging rhythmically while Alex is at the table!
  if (a.exitWalkP < 0.12 && a.enterWalkP > 0.72) {
    const tapFork = Math.sin(a.t * 11) * 16;
    const tapKnife = Math.sin(a.t * 11 + Math.PI) * 16;
    const tiltFork = Math.sin(a.t * 11) * 0.14;
    const tiltKnife = Math.sin(a.t * 11 + Math.PI) * 0.14;
    ctx.save();
    ctx.translate(a.alexX + 102, 1120 + tapFork);
    ctx.rotate(tiltFork);
    ctx.fillStyle = "#dce6f2";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-8, -20, 16, 130, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-26, -110);
    ctx.lineTo(-26, -34);
    ctx.quadraticCurveTo(0, -10, 26, -34);
    ctx.lineTo(26, -110);
    ctx.lineTo(14, -110);
    ctx.lineTo(14, -52);
    ctx.lineTo(6, -52);
    ctx.lineTo(6, -110);
    ctx.lineTo(-6, -110);
    ctx.lineTo(-6, -52);
    ctx.lineTo(-14, -52);
    ctx.lineTo(-14, -110);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(a.alexX + 162, 1132 + tapKnife);
    ctx.rotate(tiltKnife);
    ctx.fillStyle = "#dce6f2";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-8, -10, 16, 120, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(-10, -125);
    ctx.quadraticCurveTo(22, -105, 14, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Regal Velvet Banquet Table in foreground!
  ctx.save();
  const tbY = 1210;
  ctx.fillStyle = "#8c2440";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(120, tbY, 840, 215, [18, 18, 6, 6]);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e6b84c";
  ctx.fillRect(124, tbY + 26, 832, 16);
  ctx.strokeRect(124, tbY + 26, 832, 16);
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* STAGE 5: IRL — Sunlit Pastel Café -> Boss-Fight Flames -> Burger Halo!     */
/* -------------------------------------------------------------------------- */

function drawBurgerOnPlate(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  // Wooden board plate
  ctx.fillStyle = "#c98c53";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 16, 86, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bottom bun
  ctx.fillStyle = "#e6a452";
  ctx.beginPath();
  ctx.roundRect(-58, -4, 116, 22, 10);
  ctx.fill();
  ctx.stroke();
  // Juicy patty
  ctx.fillStyle = "#6e3829";
  ctx.beginPath();
  ctx.roundRect(-62, -22, 124, 22, 10);
  ctx.fill();
  ctx.stroke();
  // Melted cheddar cheese triangle drip
  ctx.fillStyle = "#ffd140";
  ctx.beginPath();
  ctx.moveTo(-62, -22);
  ctx.lineTo(62, -22);
  ctx.lineTo(54, -4);
  ctx.lineTo(18, -14);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-54, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Crisp green lettuce wave
  ctx.fillStyle = "#5cb860";
  ctx.beginPath();
  ctx.roundRect(-64, -34, 128, 15, 8);
  ctx.fill();
  ctx.stroke();
  // Sesame top bun dome
  ctx.fillStyle = "#f0ae59";
  ctx.beginPath();
  ctx.arc(0, -32, 60, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Sesame seeds
  ctx.fillStyle = "#fff7de";
  for (const [sx, sy] of [
    [-26, -64],
    [0, -72],
    [25, -62],
    [-12, -52],
    [16, -49],
  ]) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, 5, 2.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cozy rising burger steam
  ctx.strokeStyle = "rgba(255, 250, 232, 0.85)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const ox of [-22, 18]) {
    const wv = Math.sin(t * 6 + ox) * 8;
    ctx.beginPath();
    ctx.moveTo(ox, -95);
    ctx.quadraticCurveTo(ox + wv, -125, ox - wv, -155);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStageIRL(ctx: CanvasRenderingContext2D, a: Ep05StageRenderArgs): void {
  const groundY = 1390;
  // Blend into fiery crimson boss-fight during Hangry burst, then snap right back to golden sunshine on burger relief!
  const rage = clamp01(a.irlHangryP) * (1 - clamp01(a.irlReliefP));

  const bg = ctx.createLinearGradient(0, 0, 0, groundY);
  if (rage > 0.35) {
    bg.addColorStop(0, "#4f131f");
    bg.addColorStop(0.55, "#8f241e");
    bg.addColorStop(1, "#c74222");
  } else {
    bg.addColorStop(0, "#fce4b8");
    bg.addColorStop(0.55, "#f7d4a1");
    bg.addColorStop(1, "#edbe85");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, groundY);

  // Sunny arched café windows + lush greenery outside (dimmed during boss-fight rage)
  if (rage < 0.7) {
    ctx.save();
    ctx.globalAlpha = 1 - rage;
    for (const wx of [220, 860]) {
      ctx.fillStyle = "#b8e3e6";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(wx - 125, 575, 250, 440, [125, 125, 12, 12]);
      ctx.fill();
      ctx.stroke();
      // Soft sunny diagonal rays
      ctx.fillStyle = "rgba(255, 250, 224, 0.45)";
      ctx.beginPath();
      ctx.moveTo(wx - 70, 585);
      ctx.lineTo(wx + 25, 585);
      ctx.lineTo(wx - 45, 1010);
      ctx.lineTo(wx - 115, 1010);
      ctx.closePath();
      ctx.fill();
      // Cozy green treetops outside
      ctx.fillStyle = "#6aa876";
      ctx.beginPath();
      ctx.arc(wx - 45, 965, 68, 0, Math.PI * 2);
      ctx.arc(wx + 45, 975, 60, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Boss-fight comic speed-lines during rage!
  if (rage > 0.08) {
    drawComicSpeedLines(ctx, 360, 960, a.t, "#ffcf54", rage * 0.52);
  }

  // Giant Sunlit / Fiery IRL Wall Mural Badge cleanly in open headroom!
  drawStageStamp(ctx, {
    code: "IRL ★",
    subtitle: rage > 0.35 ? "BOSS FIGHT MODE!" : a.irlReliefP > 0.4 ? "PEACE RESTORED!" : "REAL-LIFE ENGLISH",
    x: 540,
    y: 652,
    fill: rage > 0.35 ? "#ffd447" : "#d99b26",
    stroke: "#261420",
    shadow: "rgba(42, 16, 26, 0.38)",
    subtitleFill: rage > 0.35 ? "#b52820" : "#8f5f12",
    scale: 0.72,
    tiltDeg: rage > 0.35 ? Math.sin(a.t * 32) * 1.8 : -1.5,
  });

  // Warm café wood floor
  drawFloorBase(ctx, groundY + 25, rage > 0.35 ? "#5c2528" : "#c7976b", rage > 0.35 ? "#331217" : "#9c6d48", INK);

  // Flowing organic cartoon flame tongues behind Alex during Hangry Boss-Fight!
  if (rage > 0.05) {
    ctx.save();
    ctx.translate(a.alexX, 1210);
    ctx.globalAlpha = rage;
    for (let f = 0; f < 7; f++) {
      const fx = -135 + f * 45;
      const fh = 240 + Math.sin(a.t * 22 + f * 1.9) * 45 + (f === 3 ? 85 : 0);
      const sway = Math.cos(a.t * 16 + f) * 26;
      ctx.fillStyle = "#e84a27";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(fx - 42, 0);
      ctx.bezierCurveTo(fx - 48, -fh * 0.45, fx - 12 + sway * 0.5, -fh * 0.75, fx + sway, -fh);
      ctx.bezierCurveTo(fx + 22 + sway * 0.5, -fh * 0.7, fx + 48, -fh * 0.42, fx + 42, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffd64a";
      ctx.beginPath();
      ctx.moveTo(fx - 22, 0);
      ctx.bezierCurveTo(fx - 24, -fh * 0.3, fx - 4 + sway * 0.4, -fh * 0.5, fx + sway * 0.65, -fh * 0.68);
      ctx.bezierCurveTo(fx + 14 + sway * 0.4, -fh * 0.48, fx + 24, -fh * 0.28, fx + 22, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Bestie actively enters, recoils from hangry flames, and steps back in with the burger!
  drawHero(ctx, a.bestieCfg, a.bestieOpts, a.bestieX, groundY + 25, 675, true);

  // Alex strolls in, stomps forward during hangry burst, and bounces happily with his burger halo!
  drawHero(ctx, a.alexCfg, a.alexOpts, a.alexX, groundY + 25 - (a.alexHopY ?? 0), 680, false);

  // Red comic `#` anger vein pulsing beside Alex's brow during Hangry!
  if (rage > 0.2) {
    const pulse = 1 + Math.sin(a.t * 26) * 0.14;
    ctx.save();
    ctx.translate(a.alexX + 74, 825 - (a.alexHopY ?? 0));
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = "#ff3b30";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(sx * 22, sy * 6);
      ctx.quadraticCurveTo(sx * 7, sy * 7, sx * 6, sy * 22);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Shimmering Golden Angel Halo cleanly above Alex's head once the burger brings instant peace!
  if (a.irlReliefP > 0.05) {
    const hp = easeOutBack(a.irlReliefP);
    ctx.save();
    ctx.translate(a.alexX, 748 - (a.alexHopY ?? 0) + Math.sin(a.t * 5) * 5);
    ctx.scale(hp, hp);
    ctx.strokeStyle = "#ffd954";
    ctx.lineWidth = 10;
    ctx.shadowColor = "#ffe275";
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.ellipse(0, 0, 70, 17, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#fff9d6";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // Cozy Wooden Café Table in front of Alex & Bestie!
  ctx.save();
  const tbY = 1235;
  ctx.fillStyle = "#b87948";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(145, tbY, 790, 32, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#6e422e";
  ctx.fillRect(500, tbY + 32, 80, 155);
  ctx.strokeRect(500, tbY + 32, 80, 155);

  // Two ceramic coffee mugs (rattling wildly during Hangry boss-fight!)
  const rattle = rage > 0.2 ? Math.sin(a.t * 54) * 7 * rage : 0;
  for (const [mx, col] of [
    [250, "#f2e6cf"],
    [825, "#e08469"],
  ] as const) {
    ctx.save();
    ctx.translate(mx, tbY - 26 + Math.abs(rattle) * -1.4);
    ctx.rotate(rattle * 0.025);
    ctx.fillStyle = col;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.roundRect(-22, -24, 44, 50, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Bestie slides the steaming gourmet cheeseburger smoothly across the table!
  if (a.irlBurgerSlideP > 0.01) {
    const bx = lerp(700, 465, clamp01(a.irlBurgerSlideP));
    drawBurgerOnPlate(ctx, bx, tbY - 12, a.t);
  }
  ctx.restore();

  // Bestie's innocent question speech bubble during Redacted Tease!
  if (a.irlQuestionP > 0.02 && a.irlHangryP < 0.15) {
    drawComicSpeechBubble(ctx, 690, 740, "So... what do you want?", a.irlQuestionP, "right");
  }
}

/* -------------------------------------------------------------------------- */
/* Stage Dispatcher + Camera + Paper-Tear Cliff Master Renderer               */
/* -------------------------------------------------------------------------- */

function drawStageById(
  ctx: CanvasRenderingContext2D,
  id: StageId,
  args: Ep05StageRenderArgs
): void {
  switch (id) {
    case 0:
      drawStageA1(ctx, args);
      break;
    case 1:
      drawStageA2(ctx, args);
      break;
    case 2:
      drawStageB1(ctx, args);
      break;
    case 3:
      drawStageB2(ctx, args);
      break;
    case 4:
      drawStageC1(ctx, args);
      break;
    case 5:
      drawStageIRL(ctx, args);
      break;
  }
}

const STAGE_ACCENT: Record<StageId, string> = {
  0: "#58b09c",
  1: "#5cf2b4",
  2: "#ffcf5c",
  3: "#e6b84c",
  4: "#ffd954",
  5: "#ffd954",
};

export function renderEp05GameStagesFrame(
  ctx: CanvasRenderingContext2D,
  args: Ep05StageRenderArgs
): void {
  ctx.clearRect(0, 0, W, H);

  // Apply live 2D virtual camera (zoom punch-in + micro-shake + gentle roll)
  const { cam } = args;
  ctx.save();
  ctx.translate(W * 0.5 + cam.panX + cam.shakeX, H * 0.5 + cam.panY + cam.shakeY);
  ctx.rotate((cam.rollDeg * Math.PI) / 180);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-W * 0.5, -H * 0.5);

  if (args.tearTransition) {
    const { from, to, progress, seed } = args.tearTransition;
    const outArgs: Ep05StageRenderArgs = {
      ...args,
      exitWalkP: 1,
      enterWalkP: 1,
      alexX: 985,
    };
    const inArgs: Ep05StageRenderArgs = {
      ...args,
      exitWalkP: 0,
      enterWalkP: clamp01(progress * 0.75),
      alexX: lerp(60, 155, clamp01(progress)),
    };
    renderPaperTearTransition(
      ctx,
      () => drawStageById(ctx, from, outArgs),
      () => drawStageById(ctx, to, inArgs),
      progress,
      seed
    );
  } else {
    drawStageById(ctx, args.stageId, args);
    // Show jagged torn-paper cliff warning on the right edge as Alex approaches!
    if (args.exitWalkP > 0.02 && args.stageId < 5) {
      drawCliffEdgeWarning(ctx, args.exitWalkP, args.stageId * 17 + 5, STAGE_ACCENT[args.stageId]);
    }
  }

  ctx.restore();

  // Subtle illustrated paper grain across final frame
  drawPaperGrainOverlay(ctx, Math.floor(args.t * 8));
}
