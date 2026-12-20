/**
 * Reusable Sketchbook Paper-Tear + Cliff-Edge Transition Engine
 * for Indie / Hilda & Gravity Falls 2D Game-Stage episodes.
 *
 * Gives every stage a tactile illustrated "comic page / sketchbook level" feel:
 * - `drawCliffEdgeWarning`: draws a jagged torn-paper cliff along the right edge
 *   as the hero walks right toward the exit, with subtle shadow and ink cracks.
 * - `renderPaperTearTransition`: rips the outgoing stage away along a jagged
 *   deckle-paper tear path with fibrous paper bevel, drop shadow over the incoming
 *   stage, and tumbling paper scraps + comic rip burst!
 * - `drawStageStamp`: draws giant in-scene graphic level typography (A1, A2, B1,
 *   B2, C1, IRL) layered naturally behind the characters.
 */

const W = 1080;
const H = 1920;
const INK = "#4a2f40";
const PAPER_RIM = "#faf0de";
const PAPER_INNER = "#e6d2b3";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeInOutCubic = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

function seededNoise(i: number, seed: number): number {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Generates deterministic jagged deckle-paper vertices from top (y=-40) to bottom (y=H+40). */
function buildJaggedTearPoints(
  baseX: number,
  slantPx: number,
  ampPx: number,
  seed: number,
  steps = 38
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const y = -40 + u * (H + 80);
    const n1 = seededNoise(i * 1.7, seed) - 0.5;
    const n2 = seededNoise(i * 4.3 + 19, seed + 7) - 0.5;
    const zig = (i % 2 === 0 ? 1 : -1) * 0.35;
    const x = baseX + (u - 0.5) * slantPx + (n1 * 1.15 + n2 * 0.55 + zig) * ampPx;
    pts.push({ x, y });
  }
  return pts;
}

/**
 * Draws the subtle "level cliff edge" on the right side of the frame right before
 * the character steps across and rips the page open.
 */
export function drawCliffEdgeWarning(
  ctx: CanvasRenderingContext2D,
  approachP: number,
  seed: number,
  accentColor = "#f5c556"
): void {
  const p = clamp01(approachP);
  if (p <= 0.01) return;

  const edgeX = W - 18 - p * 86;
  const pts = buildJaggedTearPoints(edgeX, -50, 26 + p * 12, seed, 34);

  ctx.save();
  // Dark void peeking behind the right torn edge
  ctx.beginPath();
  ctx.moveTo(W + 40, -40);
  for (let i = 0; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.lineTo(W + 40, H + 40);
  ctx.closePath();

  const voidGrad = ctx.createLinearGradient(edgeX - 20, 0, W, 0);
  voidGrad.addColorStop(0, "rgba(26, 15, 29, 0.94)");
  voidGrad.addColorStop(1, "rgba(18, 10, 22, 0.98)");
  ctx.fillStyle = voidGrad;
  ctx.fill();

  // Subtle glowing energy rim peeking from the next level
  ctx.save();
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.25 + p * 0.55;
  ctx.lineWidth = 6 + p * 6;
  ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach((pt, idx) =>
    idx === 0 ? ctx.moveTo(pt.x + 8, pt.y) : ctx.lineTo(pt.x + 8, pt.y)
  );
  ctx.stroke();
  ctx.restore();

  // Torn thick paper fiber edge on the left side of the cliff
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const pt = pts[i];
    const fiber = 14 + seededNoise(i * 3.1, seed + 4) * 14;
    ctx.lineTo(pt.x - fiber, pt.y);
  }
  ctx.closePath();
  ctx.fillStyle = PAPER_RIM;
  ctx.fill();

  // Warm ink outline along the deckle tear
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach((pt, idx) =>
    idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
  );
  ctx.stroke();

  // Spreading comic hairline stress cracks creeping leftward into the current page
  ctx.strokeStyle = "rgba(74, 47, 64, 0.72)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let c = 0; c < 4; c++) {
    const idx = Math.floor(8 + c * 6);
    const origin = pts[Math.min(pts.length - 1, idx)];
    const crackLen = (35 + c * 18) * p;
    ctx.beginPath();
    ctx.moveTo(origin.x - 10, origin.y);
    ctx.lineTo(origin.x - crackLen * 0.5, origin.y + (c % 2 === 0 ? -16 : 18) * p);
    ctx.lineTo(origin.x - crackLen, origin.y + (c % 2 === 0 ? 12 : -14) * p);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renders the full-screen Paper-Tear Cliff Transition between `drawOutgoing`
 * and `drawIncoming` over `progress ∈ [0, 1]`.
 */
export function renderPaperTearTransition(
  ctx: CanvasRenderingContext2D,
  drawOutgoing: () => void,
  drawIncoming: () => void,
  progress: number,
  seed: number
): void {
  const p = clamp01(progress);
  if (p <= 0.001) {
    drawOutgoing();
    return;
  }
  if (p >= 0.999) {
    drawIncoming();
    return;
  }

  // 1. Draw the brand-new incoming game stage underneath!
  ctx.save();
  drawIncoming();
  ctx.restore();

  // 2. Compute sweeping jagged tear boundary sweeping right -> left across screen
  const e = easeInOutCubic(p);
  const tearX = W + 60 - e * (W + 260);
  const slant = -130 - e * 90;
  const pts = buildJaggedTearPoints(tearX, slant, 34, seed, 40);

  // Drop shadow cast by the peeling old page onto the incoming world
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-120, -60);
  for (const pt of pts) ctx.lineTo(pt.x + 26, pt.y + 10);
  ctx.lineTo(-120, H + 60);
  ctx.closePath();
  ctx.fillStyle = "rgba(25, 13, 28, 0.38)";
  ctx.fill();
  ctx.restore();

  // 3. Draw outgoing stage clipped to the shrinking left page (with slight peel tilt!)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-120, -60);
  for (const pt of pts) ctx.lineTo(pt.x, pt.y);
  ctx.lineTo(-120, H + 60);
  ctx.closePath();
  ctx.clip();

  // Subtle physical page-peel pull to the left
  ctx.translate(-e * 38, -e * 12);
  ctx.rotate(-e * 0.025);
  drawOutgoing();
  ctx.restore();

  // 4. Deckle cream paper fiber lip along the torn boundary
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const pt = pts[i];
    const w = 18 + seededNoise(i * 2.9, seed + 11) * 20;
    ctx.lineTo(pt.x - w, pt.y);
  }
  ctx.closePath();
  ctx.fillStyle = PAPER_RIM;
  ctx.fill();

  // Secondary inner fibrous highlight strip
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (i === 0) ctx.moveTo(pt.x - 4, pt.y);
    else ctx.lineTo(pt.x - 4, pt.y);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const pt = pts[i];
    const w = 10 + seededNoise(i * 5.1, seed + 3) * 10;
    ctx.lineTo(pt.x - w, pt.y);
  }
  ctx.closePath();
  ctx.fillStyle = PAPER_INNER;
  ctx.fill();

  // Warm plum ink line tracing the jagged rip
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach((pt, idx) =>
    idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
  );
  ctx.stroke();

  // 5. Tumbling torn sketchbook paper scraps bursting from the tear seam!
  const scrapCount = 16;
  for (let i = 0; i < scrapCount; i++) {
    const nA = seededNoise(i * 3.7, seed + 23);
    const nB = seededNoise(i * 7.1, seed + 41);
    const sy = 260 + nA * (H - 520);
    const idx = Math.min(pts.length - 1, Math.max(0, Math.floor((sy / H) * pts.length)));
    const sx = pts[idx].x + (nB - 0.3) * 150 * Math.sin(p * Math.PI);
    const driftY = (nA - 0.5) * 120 * p;
    const rot = (nB * 6.28) + p * (i % 2 === 0 ? 5.2 : -4.8);
    const size = 16 + nB * 22;
    const alpha = Math.sin(p * Math.PI) * 0.95;

    ctx.save();
    ctx.translate(sx, sy + driftY);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i % 3 === 0 ? "#f2dfc0" : PAPER_RIM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-size * 0.6, -size * 0.4);
    ctx.lineTo(size * 0.5, -size * 0.55);
    ctx.lineTo(size * 0.65, size * 0.3);
    ctx.lineTo(-size * 0.35, size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export type StageStampOptions = {
  code: string; // "A1" | "A2" | "B1" | "B2" | "C1" | "IRL"
  subtitle: string;
  x?: number;
  y?: number;
  fill: string;
  stroke: string;
  shadow: string;
  subtitleFill?: string;
  alpha?: number;
  scale?: number;
  tiltDeg?: number;
  crossedOutP?: number; // For A1 red X stamp!
};

/**
 * Draws the bold graphic level label ("A1", "A2", "B1", "B2", "C1", "IRL")
 * directly embedded into the stage artwork behind the hero!
 */
export function drawStageStamp(
  ctx: CanvasRenderingContext2D,
  opts: StageStampOptions
): void {
  const {
    code,
    subtitle,
    x = 540,
    y = 700,
    fill,
    stroke,
    shadow,
    subtitleFill = fill,
    alpha = 0.92,
    scale = 1,
    tiltDeg = -2.5,
    crossedOutP = 0,
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 220px 'Avenir Next', 'Nunito', system-ui, sans-serif";

  // Hard storybook offset shadow
  ctx.fillStyle = shadow;
  ctx.fillText(code, 10, 12);

  // Crisp ink outline + vibrant fill
  ctx.lineWidth = 14;
  ctx.lineJoin = "round";
  ctx.strokeStyle = stroke;
  ctx.strokeText(code, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(code, 0, 0);

  // Stylized stage subtitle ribbon underneath
  if (subtitle) {
    ctx.font = "900 30px 'Avenir Next', 'Nunito', system-ui, sans-serif";
    const metrics = ctx.measureText(subtitle);
    const pw = metrics.width + 44;
    const ph = 46;
    const py = 122;

    ctx.fillStyle = stroke;
    ctx.beginPath();
    ctx.roundRect(-pw / 2 + 4, py - ph / 2 + 5, pw, ph, 12);
    ctx.fill();

    ctx.fillStyle = PAPER_RIM;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-pw / 2, py - ph / 2, pw, ph, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = subtitleFill;
    ctx.fillText(subtitle, 0, py + 2);
  }

  // Optional animated hand-drawn crimson X stamp for skipped A1!
  if (crossedOutP > 0.01) {
    const cp = clamp01(crossedOutP);
    const s = 1.45 - 0.45 * clamp01(cp * 2.2);
    ctx.save();
    ctx.scale(s, s);
    ctx.strokeStyle = "#d93b3b";
    ctx.lineWidth = 24;
    ctx.lineCap = "round";
    // Slash 1
    const p1 = clamp01(cp * 2);
    ctx.beginPath();
    ctx.moveTo(-175, -105);
    ctx.lineTo(-175 + 350 * p1, -105 + 210 * p1);
    ctx.stroke();
    // Slash 2
    const p2 = clamp01((cp - 0.35) * 2.2);
    if (p2 > 0) {
      ctx.beginPath();
      ctx.moveTo(175, -105);
      ctx.lineTo(175 - 350 * p2, -105 + 210 * p2);
      ctx.stroke();
    }
    // Tilted "SKIP!" rubber stamp tag
    if (cp > 0.55) {
      const sp = clamp01((cp - 0.55) / 0.35);
      ctx.save();
      ctx.rotate(-0.18);
      ctx.globalAlpha = sp;
      ctx.fillStyle = "#d93b3b";
      ctx.strokeStyle = "#fff5e6";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(-115, -34, 230, 68, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff8ee";
      ctx.font = "900 40px 'Avenir Next', 'Nunito', sans-serif";
      ctx.fillText("SKIPPED!", 0, 3);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
}
