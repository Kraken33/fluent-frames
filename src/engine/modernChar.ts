/**
 * Stylized 2.5D Modular Character Rig (Canvas2D, 600x1000 design space, soles at y = 960).
 * Built 100% with asymmetric cubic Bézier curves (NO circles, NO ellipses, NO symmetric rectangles
 * for head, face, or torso!) following feature-animation design rules:
 *
 *  1. Big–Medium–Small Proportions:
 *       - BIG (~53% height): Sculpted trapezoidal oversized hoodie/jacket upper mass (y ~ 345..760)
 *       - MEDIUM (~24% height): Compact expressive angular-curved head (y ~ 115..335)
 *       - SMALL (~21% height): Slim tapered stylized legs & angled wedge sneakers (y ~ 745..960)
 *  2. Straight vs. Curve Contrast on every silhouette (jaw, back, sleeves, hood, hair, legs).
 *  3. Default 3/4 Turn + Silhouette Breakers: swept asymmetric hair tufts, protruding angular nose,
 *     chunky folded hood collar, sleeve cuffs & subtle hem drape.
 *  4. Variable-Weight Line Art: bold outer silhouette ink (10–11 px) + crisp thin interior seams (4–5 px),
 *     plus tonal depth shift separating far limb, torso, and near limb.
 *  5. Modular Joint-Pivoted Hierarchy:
 *       Pelvis -> Legs (hip/knee/ankle pivots)
 *       Pelvis -> Torso (spine pivot) -> Far Arm (shoulder pivot) -> Near Arm (shoulder pivot)
 *       Torso  -> Neck Pivot -> Head -> Hair -> Eyes Node & Mouth Node
 */

export const CHAR_INK = "#1d1126";

export type ModernExpr =
  | "neutral"
  | "deadpan"
  | "relieved_squeeze"
  | "happy_relief"
  | "amazed_smile"
  | "eager_grin"
  | "sinister_grin"
  | "awe_gasp"
  | "warm_smirk"
  | "nervous"
  | "suspicious"
  | "shock"
  | "talking"
  | "angry_panic"
  | "furious_shout"
  | "angry_scowl"
  | "sad_plead"
  | "eyes_closed";

export type ArmPose =
  | "hips"
  | "idle"
  | "plead"
  | "hold_pass"
  | "hold_clipboard"
  | "reach_button"
  | "raise_right"
  | "point"
  | "point_like"
  | "grabbed"
  | "hold_both"
  | "dance"
  | "wave"
  | "hold_phone"
  | "selfie_vlog"
  | "hold_crowbar"
  | "hold_gamepad"
  | "shove_both"
  | "tumble_back"
  | "yank_back"
  | "reach_down"
  | "pat_shoulder"
  | "hold_coffee"
  | "hold_mug"
  | "grip_rail"
  | "pull_overhead"
  | "climb_ladder"
  | "shush";

export type CharPosture = "standing" | "seated" | "crawling" | "kneeling" | "lying";

export type CharView = "front" | "three_quarter" | "back" | "back_three_quarter" | "profile";

export type HairStyle =
  | "spiky_sweep"
  | "spiky_crown"
  | "messy_crop"
  | "side_part"
  | "scientist_part"
  | "bob"
  | "long_hair"
  | "commander_cap"
  | "guard_cap"
  | "scientist_bald"
  | "bun"
  | "beanie";

export type OutfitStyle =
  | "hoodie"
  | "zip_hoodie"
  | "lab_coat"
  | "commander"
  | "guard"
  | "sweater"
  | "dress";

export type BagStyle = "none" | "crossbody" | "backpack";

export type ModernCharConfig = {
  skin: string;
  hairColor: string;
  hairStyle: HairStyle;
  outfitStyle: OutfitStyle;
  topColor: string;
  collarColor: string;
  pantsColor: string;
  accentColor?: string;
  bag?: BagStyle;
  stubble?: "none" | "light" | "full" | "beard";
  underEyes?: boolean;
  glasses?: boolean;
  sunglasses?: boolean;
  balaclava?: boolean;
  wristband?: string | null;
  headScale?: number;
  chestText?: string;
  chestTextMirrored?: boolean;
};

export type MouthShape = {
  /** 0 = closed lips, 1 = wide-open jaw */
  open: number;
  /** 0.5 = narrow pursed (OO/W), 1.0 = neutral, 1.3 = wide stretched (EE) */
  width: number;
  /** 0 = crisp D-shape / flat upper lip, 1 = rounded O-shape */
  round: number;
  /** 0..1 visibility of clean white upper tooth bar inside mouth */
  teeth: number;
  /** 0..1 upper teeth resting over lower lip (F/V bite) */
  fvBite?: number;
  /** -1 = tired/frowning corners, 0 = neutral, +1 = upbeat smiling corners */
  mood?: number;
};

export type DrawCharOpts = {
  view?: CharView;
  facing?: 1 | -1;
  expr?: ModernExpr;
  armPose?: ArmPose;
  blink?: boolean;
  sweat?: boolean;
  mouthOpen?: number;
  /** Optional continuous multi-viseme mouth geometry (overrides static expr mouth while speaking) */
  mouthShape?: MouthShape;
  headTilt?: number;
  headShiftX?: number;
  walkPhase?: number;
  /** Smooth 0..1 blend between standing pose (0) and full 4-phase walk cycle (1). Defaults to 1 when walkPhase > 0. */
  walkBlend?: number;
  /** 0 = normal walk (default), 1 = athletic urgent sprint (bent pumping arms, high heel kick, flight bounce!) */
  runIntensity?: number;
  dancePhase?: number;
  wavePhase?: number;
  seated?: boolean;
  posture?: CharPosture;
  actionPhase?: number;
  tears?: boolean;
  tremble?: number;
  lookX?: number;
  lookY?: number;
  breath?: number;
  squash?: number;
  armOffsetL?: [number, number];
  armOffsetR?: [number, number];
  bodyLean?: number;
  /** Widens (>0) or narrows (<0) standing foot stance while keeping soles flat on the floor */
  stanceWidth?: number;
  /** Explicit knee flex / crouch sink (0..1) while keeping both feet planted flat on the floor */
  kneeBend?: number;
  /** Optional standing step/brace offset `[dx, liftY]` for far/right-side foot */
  footOffsetL?: [number, number];
  /** Optional standing step/brace offset `[dx, liftY]` for near/left-side foot */
  footOffsetR?: [number, number];
  /** Lifts far/right-side heel (0..1) while keeping toe planted on the floor */
  heelLiftL?: number;
  /** Lifts near/left-side heel (0..1) while keeping toe planted on the floor */
  heelLiftR?: number;
  /**
   * Hand & Contact Contract state for `armPose: "hold_mug"` (prop-frame anchor + fixed-length 2-Bone Arm IK):
   * Supports all 4 phases (`approach -> establishment -> hold/sip -> release`) with zero rubber stretching or clipping!
   */
  mugState?: {
    /** Mug center X in 600×1000 design space (prop-frame origin) */
    x: number;
    /** Mug center Y in 600×1000 design space */
    y: number;
    /** Mug tilt in radians (negative tilts rim toward Lukas's mouth when held on right/+X side) */
    tilt?: number;
    /** 0 = open pre-shaped hand, 1 = firm curled finger wrap through/around mug handle */
    grip?: number;
    /** 0 = hand at `handPos` (approach/release), 1 = wrist locked onto mug's local handle anchor */
    attach?: number;
    /** Open hand target `[x, y]` in 600×1000 space when `attach < 1` */
    handPos?: [number, number];
    /** Steam animation phase (seconds) */
    steamPhase?: number;
    /** Ceramic glaze hex color */
    color?: string;
    /** Optional decorative glaze band color (defaults to terracotta `#c96a42`; pass same as `color` for solid mug) */
    bandColor?: string;
    /** Which arm holds the mug: `"near"` (foreground arm across chest, default) or `"far"` (right-side arm keeping chest text 100% open!) */
    handSide?: "near" | "far";
    /** Optional table top line Y in 600×1000 space for crisp contact shadow under mug when resting */
    tableY?: number;
    /** When true, omits the 2D drawn mug & front fingers so a true 3D mug + front-finger card can be sandwiched! */
    hideMug?: boolean;
  };
  /** Vertical camera elevation perspective: -1 (low worm's-eye ~-30°) .. 0 (eye-level) .. +1 (steep top-down ~+60°) */
  cameraPitch?: number;
  /** Fine continuous horizontal camera angle around character (0 = dead front, PI/2 = profile, PI = dead back; zero quantization) */
  cameraYaw?: number;
  /** Continuous signed horizontal head-turn angle in radians (-PI..+PI; 0 = front, +PI/2 = facing right, -PI/2 = facing left, ±PI = back). Eliminates midline mirroring snaps! */
  signedCameraYaw?: number;
  /** Optional continuous head-relative yaw turn in radians (+ turns face right, - turns face left) */
  headYaw?: number;
  /** Optional modular layer mask for hybrid 3D-body + 2D-parts rigs (default: `"all"`). */
  partMask?: "all" | "legs" | "far_arm" | "near_arm" | "head_neck";
  /** When true, skips 2D fake vertical pitch layout shifts (used when mounted on a real 3D torso that already foreshortens). */
  skipPitchLayoutShift?: boolean;
  /** Optional exact horizontal shoulder half-span in 600×1000 px so 2D arms lock 1:1 to 3D shoulder sockets across 360°. */
  shoulderSpanOverride?: number;
  liveTime?: number;
  liveSeed?: number;
};

function shadeHex(hex: string, factor: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = (shift: number) =>
    Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * factor)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(16)}${c(8)}${c(0)}`;
}

/**
 * Hue-shifted painterly skin shading (Klaus / Ricks Clips warmth):
 * Shadows shift subtly warmer/rosier (keeping red slightly higher than green/blue) so shaded
 * cheeks & jawlines look velvety terracotta-peach instead of muddy grey; highlights stay luminous cream!
 */
function shadeSkinHex(hex: string, factor: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const r0 = (n >> 16) & 255;
  const g0 = (n >> 8) & 255;
  const b0 = n & 255;
  const isDark = factor < 1;
  const rF = isDark ? factor + (1 - factor) * 0.14 : factor;
  const gF = isDark ? factor * 0.96 : factor * 0.995;
  const bF = isDark ? factor * 0.93 : factor * 0.985;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${clamp(r0 * rF)}${clamp(g0 * gF)}${clamp(b0 * bF)}`;
}

function createPainterlyFaceFill(
  ctx: CanvasRenderingContext2D,
  skinHex: string,
  turn34: number,
  isProfile: boolean
): CanvasGradient {
  const lx = isProfile ? 26 : -14 + turn34 * 18;
  const ly = -22;
  const grad = ctx.createRadialGradient(lx, ly, 18, 4, 7, 136);
  grad.addColorStop(0.0, shadeSkinHex(skinHex, 1.04));
  grad.addColorStop(0.54, skinHex);
  grad.addColorStop(0.82, shadeSkinHex(skinHex, 0.91));
  grad.addColorStop(1.0, shadeSkinHex(skinHex, 0.79));
  return grad;
}

// --- Preset Protagonist Candidates ---
export const HERO_VARIANTS: Record<"A" | "B" | "C", { name: string; label: string; cfg: ModernCharConfig }> = {
  A: {
    name: "Lukas",
    label: "A · Petrol-Hoodie + Crossbody",
    cfg: {
      skin: "#f6cda8",
      hairColor: "#33221c",
      hairStyle: "spiky_sweep",
      outfitStyle: "hoodie",
      topColor: "#2d8294",
      collarColor: "#8b98a8",
      pantsColor: "#252b3b",
      accentColor: "#f28c28",
      bag: "crossbody",
      stubble: "light",
      underEyes: false,
      glasses: false,
      wristband: "#3ef5a3",
    },
  },
  B: {
    name: "Max",
    label: "B · Terracotta-Hoodie + Rucksack",
    cfg: {
      skin: "#f4c8a2",
      hairColor: "#2a1d1a",
      hairStyle: "spiky_crown",
      outfitStyle: "hoodie",
      topColor: "#cf6236",
      collarColor: "#3e4656",
      pantsColor: "#242836",
      accentColor: "#e8eef5",
      bag: "backpack",
      stubble: "light",
      underEyes: false,
      glasses: false,
      wristband: "#4be1e8",
    },
  },
  C: {
    name: "Finn",
    label: "C · Ocker-Zip-Hoodie + Crossbody",
    cfg: {
      skin: "#f8d2ae",
      hairColor: "#3a281e",
      hairStyle: "messy_crop",
      outfitStyle: "zip_hoodie",
      topColor: "#cc8d2b",
      collarColor: "#7c8496",
      pantsColor: "#222738",
      accentColor: "#ff6b35",
      bag: "crossbody",
      stubble: "light",
      underEyes: false,
      glasses: false,
      wristband: "#3ef5a3",
    },
  },
};

const OUTER_INK = 10.5;
const INNER_INK = 4.6;

// ============================================================================
// MODULAR RIG NODES (Each node owns its own joint pivot & Bézier geometry!)
// ============================================================================

/**
 * SMALL (~21% height): Stylized tapered leg pivoted at the HIP joint `(hipX, hipY)`.
 * Straight vs. Curve contrast: crisp straight inner shin vs subtly curved outer calf,
 * ending in an angular sculpted wedge sneaker (zero circles/ellipses!).
 */
function drawLegNode(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  strideX: number,
  liftY: number,
  soleY: number,
  pantsColor: string,
  facingRight: boolean,
  isFar: boolean,
  cameraPitch = 0,
  footTargetX?: number,
  heelLift = 0,
  skipPitchLayoutShift = false
) {
  const hi = Math.max(0, cameraPitch);
  const lo = Math.max(0, -cameraPitch);
  const dir = facingRight ? 1 : -1;
  const footX = footTargetX !== undefined ? footTargetX : hipX + strideX;
  const clampedHeel = Math.max(0, Math.min(1, heelLift));
  const footY = soleY - 22 - liftY - hi * 14 - clampedHeel * 5;

  // True 2-bone analytical Knee IK: clean upright legs when standing (`L1+L2 ~ 1.006 * restLen`),
  // smoothly bending forward at the knee whenever the hips drop (`squash < 0` / `kneeBend`) or feet step!
  const pitchRestShift = skipPitchLayoutShift ? 0 : hi * 82 - lo * 42;
  const restLen = Math.max(92, (soleY - 22 - hi * 14) - (756 + pitchRestShift));
  const L1 = restLen * 0.503;
  const L2 = restLen * 0.503;
  const dx = footX - hipX;
  const dy = footY - hipY;
  const rawDist = Math.hypot(dx, dy);
  const safeDist = Math.max(1e-4, rawDist);
  const d = Math.max(24, Math.min(L1 + L2 - 0.5, rawDist));
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const ux = dx / safeDist;
  const uy = dy / safeDist;
  // Subtle organic knee curve when standing (~5px), deepening smoothly with crouch/bend (clamped so it never looks rubbery)
  const minBend = facingRight ? 5 : 3;
  const bendMag = Math.min(restLen * 0.24, Math.max(minBend, h * 0.72));
  const kneeX = hipX + ux * a + uy * dir * bendMag;
  const kneeY = hipY + uy * a - ux * dir * bendMag;

  ctx.save();
  // Tapered stylized trouser leg via 2-segment Bézier routed through the solved knee joint
  ctx.fillStyle = isFar ? shadeHex(pantsColor, 0.78) : pantsColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const hipW = 18 + hi * 3;
  ctx.beginPath();
  // Back/outer hip -> back of knee -> back of ankle
  ctx.moveTo(hipX - hipW * dir, hipY - 6);
  ctx.bezierCurveTo(
    hipX - (22 + hi * 2) * dir,
    hipY + (kneeY - hipY) * 0.55,
    kneeX - 16 * dir,
    kneeY - 6,
    kneeX - 14 * dir,
    kneeY + 6
  );
  ctx.bezierCurveTo(
    kneeX - 13 * dir,
    kneeY + (footY - kneeY) * 0.45,
    footX - 12 * dir,
    footY - 24,
    footX - 10 * dir,
    footY + 2
  );
  // Ankle cuff straight across
  ctx.lineTo(footX + 12 * dir, footY + 2);
  // Front/inner shin -> front kneecap -> front thigh back to hip
  ctx.bezierCurveTo(
    footX + 13 * dir,
    footY - 24,
    kneeX + 14 * dir,
    kneeY + (footY - kneeY) * 0.35,
    kneeX + 13 * dir,
    kneeY + 2
  );
  ctx.bezierCurveTo(
    kneeX + 13 * dir,
    kneeY - 12,
    hipX + 16 * dir,
    hipY + (kneeY - hipY) * 0.45,
    hipX + hipW * dir,
    hipY - 6
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Stylized angular wedge sneaker (100% flat on floor when planted; toe-pinned heel pivot when heelLift > 0!)
  ctx.save();
  ctx.translate(footX, footY);
  const soleThick = 19 + lo * 8;
  if (liftY > 2.5) {
    // Mid-stride or reactive step lift: natural ankle tilt in the air
    ctx.rotate(-dir * Math.min(0.26, liftY * 0.0085));
  } else if (clampedHeel > 0.02 && hi <= 0.25) {
    // Toe stays anchored on the floor while the heel lifts cleanly onto the ball of the foot!
    const toePivotX = 28 * dir;
    const toePivotY = soleThick;
    ctx.translate(toePivotX, toePivotY);
    ctx.rotate(dir * clampedHeel * 0.30);
    ctx.translate(-toePivotX, -toePivotY);
  }

  ctx.fillStyle = isFar ? "#1a1e29" : "#252b38";
  if (hi > 0.25) {
    // High / Top-Down Sneaker: foreshortened top-view toe-box extending forward & downward with tongue/laces!
    const toeFwd = (28 + hi * 16) * dir;
    const toeDrop = 19 + hi * 22;
    ctx.beginPath();
    ctx.moveTo(-14 * dir, -4);
    ctx.lineTo(-16 * dir, 14 + hi * 6);
    ctx.bezierCurveTo(-12 * dir, toeDrop + 4, toeFwd * 0.55, toeDrop + 8, toeFwd, toeDrop - 4);
    ctx.bezierCurveTo(toeFwd + 6 * dir, toeDrop - 16, 22 * dir, 0, 12 * dir, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp top-view sneaker laces & white toe-cap trim
    ctx.strokeStyle = "#8a94a8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-10 * dir, 14 + hi * 8);
    ctx.quadraticCurveTo(toeFwd * 0.45, toeDrop + 3, toeFwd - 4 * dir, toeDrop - 6);
    ctx.stroke();

    ctx.strokeStyle = "#d8dce6";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(4 * dir, 4 + hi * 4);
    ctx.lineTo(14 * dir, 7 + hi * 5);
    ctx.moveTo(8 * dir, 11 + hi * 6);
    ctx.lineTo(18 * dir, 14 + hi * 7);
    ctx.stroke();
  } else {
    // Standard / Low-angle Sneaker (thicker grounded sole on low worm's-eye angle!)
    ctx.beginPath();
    ctx.moveTo(-13 * dir, -2);
    ctx.lineTo(-15 * dir, soleThick);
    ctx.lineTo(36 * dir, soleThick);
    ctx.bezierCurveTo(38 * dir, 6, 26 * dir, 0, 12 * dir, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#8a94a8";
    ctx.lineWidth = 4 + lo * 1.5;
    ctx.beginPath();
    ctx.moveTo(-11 * dir, soleThick - 4);
    ctx.lineTo(32 * dir, soleThick - 4);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

/**
 * True seated Bézier leg node (bent ~90° at the knee: thigh resting forward on seat cushion,
 * lower shin dropping cleanly IN FRONT of the bench, angled wedge sneaker planted on the floor).
 */
function drawSeatedLegNode(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  soleY: number,
  pantsColor: string,
  isProfile: boolean,
  facingRight: boolean,
  isFar: boolean
) {
  const dir = facingRight ? 1 : -1;
  ctx.save();
  ctx.fillStyle = isFar ? shadeHex(pantsColor, 0.78) : pantsColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (isProfile) {
    // True side-seated 90° L-bend: unmistakable horizontal thigh extending 135px forward -> crisp knee -> vertical shin to floor!
    const kneeX = hipX + 132 * dir;
    const kneeY = hipY + 8;
    const footX = kneeX + 8 * dir;
    const footY = soleY - 22;

    ctx.beginPath();
    ctx.moveTo(hipX - 24 * dir, hipY - 28);
    // Top of horizontal thigh extending cleanly forward to rounded knee cap
    ctx.bezierCurveTo(hipX + 48 * dir, hipY - 30, kneeX + 24 * dir, kneeY - 28, kneeX + 24 * dir, kneeY + 8);
    // Front/outer shin dropping straight down to ankle
    ctx.bezierCurveTo(kneeX + 24 * dir, kneeY + 86, footX + 16 * dir, footY - 40, footX + 12 * dir, footY + 2);
    // Ankle cuff
    ctx.lineTo(footX - 16 * dir, footY + 2);
    // Back of shin straight up to inner knee crease (90° corner!)
    ctx.bezierCurveTo(footX - 16 * dir, footY - 46, kneeX - 18 * dir, kneeY + 66, kneeX - 18 * dir, kneeY + 28);
    // Flat underside of thigh resting squarely ON TOP of the subway bench seat!
    ctx.lineTo(hipX - 24 * dir, hipY + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle fabric fold at inner knee crease
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(kneeX - 16 * dir, kneeY + 26);
    ctx.lineTo(kneeX + 4 * dir, kneeY + 12);
    ctx.stroke();

    ctx.save();
    ctx.translate(footX, footY);
    ctx.fillStyle = isFar ? "#1a1e29" : "#252b38";
    ctx.beginPath();
    ctx.moveTo(-16 * dir, -2);
    ctx.lineTo(-18 * dir, 19);
    ctx.lineTo(38 * dir, 19);
    ctx.bezierCurveTo(40 * dir, 6, 28 * dir, 0, 12 * dir, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#8a94a8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12 * dir, 15);
    ctx.lineTo(34 * dir, 15);
    ctx.stroke();
    ctx.restore();
  } else {
    const kneeX = hipX + (isFar ? 14 : -14);
    const kneeY = hipY + 42;
    const footX = kneeX + (isFar ? 8 : -8);
    const footY = soleY - 22;

    // Lower shin dropping straight down in front of bench
    ctx.beginPath();
    ctx.moveTo(kneeX - 20, kneeY - 4);
    ctx.bezierCurveTo(kneeX - 22, kneeY + 56, footX - 14, footY - 28, footX - 12, footY + 2);
    ctx.lineTo(footX + 12, footY + 2);
    ctx.bezierCurveTo(footX + 14, footY - 28, kneeX + 22, kneeY + 56, kneeX + 20, kneeY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Foreshortened seated thigh & rounded knee cap overlapping top of shin
    ctx.fillStyle = isFar ? shadeHex(pantsColor, 0.88) : shadeHex(pantsColor, 1.12);
    ctx.beginPath();
    ctx.moveTo(hipX - 24, hipY - 12);
    ctx.bezierCurveTo(hipX - 30, hipY + 24, kneeX - 28, kneeY + 18, kneeX, kneeY + 20);
    ctx.bezierCurveTo(kneeX + 28, kneeY + 18, hipX + 30, hipY + 24, hipX + 24, hipY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Knee fabric crease line
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(kneeX - 12, kneeY + 6);
    ctx.quadraticCurveTo(kneeX, kneeY + 13, kneeX + 12, kneeY + 6);
    ctx.stroke();

    ctx.save();
    ctx.translate(footX, footY);
    const sDir = isFar ? 1 : -1;
    ctx.fillStyle = isFar ? "#1a1e29" : "#252b38";
    ctx.beginPath();
    ctx.moveTo(-14 * sDir, -2);
    ctx.lineTo(-16 * sDir, 19);
    ctx.lineTo(32 * sDir, 19);
    ctx.bezierCurveTo(34 * sDir, 6, 22 * sDir, 0, 10 * sDir, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#8a94a8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-11 * sDir, 15);
    ctx.lineTo(28 * sDir, 15);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Stylized kneeling leg node (100% Bézier): knee firmly planted on the ground (`soleY`),
 * lower shin and angled wedge sneaker tucked cleanly behind.
 */
function drawKneelingLegNode(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  soleY: number,
  pantsColor: string,
  isProfile: boolean,
  isFar: boolean
) {
  ctx.save();
  ctx.fillStyle = isFar ? shadeHex(pantsColor, 0.78) : pantsColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (isProfile) {
    const kneeX = hipX + (isFar ? 38 : 16);
    const kneeY = soleY - 22;
    const footX = hipX - (isFar ? 105 : 128);
    const footY = soleY - 18;

    ctx.beginPath();
    ctx.moveTo(hipX - 24, hipY - 14);
    ctx.bezierCurveTo(hipX + 18, hipY + 34, kneeX + 26, kneeY - 48, kneeX + 22, kneeY + 12);
    ctx.bezierCurveTo(kneeX + 12, kneeY + 24, kneeX - 18, kneeY + 22, footX + 12, footY + 16);
    ctx.lineTo(footX + 6, footY - 18);
    ctx.bezierCurveTo(kneeX - 30, kneeY - 16, kneeX - 26, kneeY - 24, hipX - 28, hipY + 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tucked sneaker resting behind knee
    ctx.save();
    ctx.translate(footX, footY);
    ctx.fillStyle = isFar ? "#1a1e29" : "#252b38";
    ctx.beginPath();
    ctx.moveTo(14, -22);
    ctx.lineTo(14, 18);
    ctx.lineTo(-26, 20);
    ctx.bezierCurveTo(-34, 4, -24, -18, 14, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    const offX = isFar ? 44 : -44;
    const kneeX = hipX + offX;
    const kneeY = soleY - 22;
    ctx.beginPath();
    ctx.moveTo(kneeX - 24, hipY - 10);
    ctx.bezierCurveTo(kneeX - 28, hipY + 55, kneeX - 24, kneeY - 12, kneeX - 20, kneeY + 18);
    ctx.bezierCurveTo(kneeX - 6, kneeY + 26, kneeX + 16, kneeY + 26, kneeX + 24, kneeY + 16);
    ctx.bezierCurveTo(kneeX + 28, kneeY - 14, kneeX + 26, hipY + 55, kneeX + 22, hipY - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Stylized Bézier hot paper coffee cup held inside hands (with cardboard sleeve, lid & rising steam!)
 */
function drawCoffeeCupProp(ctx: CanvasRenderingContext2D, x: number, y: number, phase = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.22, 1.22);
  // Cup body (tapered Bézier trapezoid)
  ctx.fillStyle = "#f2eadb";
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = 6.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-24, -34);
  ctx.lineTo(24, -34);
  ctx.bezierCurveTo(21, -8, 18, 18, 16, 36);
  ctx.lineTo(-16, 36);
  ctx.bezierCurveTo(-18, 18, -21, -8, -24, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm kraft cardboard sleeve
  ctx.fillStyle = "#b5743c";
  ctx.beginPath();
  ctx.moveTo(-21, -12);
  ctx.lineTo(21, -12);
  ctx.lineTo(18, 16);
  ctx.lineTo(-18, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark sip lid
  ctx.fillStyle = "#262b38";
  ctx.beginPath();
  ctx.moveTo(-28, -34);
  ctx.bezierCurveTo(-28, -46, 28, -46, 28, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Two delicate rising Bézier steam curls above lid
  ctx.strokeStyle = "rgba(245, 250, 255, 0.85)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  for (const sx of [-9, 8]) {
    const sw = Math.sin(phase * 3.2 + sx) * 5;
    ctx.beginPath();
    ctx.moveTo(sx, -50);
    ctx.bezierCurveTo(sx - 10 + sw, -66, sx + 10 - sw, -82, sx + sw, -98);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Analytical 2-Bone Fixed-Length Arm IK (Hand & Contact Contract).
 * Enforces strict bone lengths (`upperLen`, `foreLen`) so arms NEVER rubber-stretch past
 * anatomical reach — if a prop target is out of reach, the wrist clamps cleanly to the reach sphere.
 * `elbowSign = 1` bends elbow downward/right of shoulder->wrist; `-1` bends opposite.
 */
export function solveArm2BoneIK(
  shX: number,
  shY: number,
  targetX: number,
  targetY: number,
  upperLen = 128,
  foreLen = 120,
  elbowSign: 1 | -1 = 1
): { elX: number; elY: number; wrX: number; wrY: number; clamped: boolean } {
  const dx = targetX - shX;
  const dy = targetY - shY;
  const rawDist = Math.hypot(dx, dy);
  const safeDist = Math.max(1e-4, rawDist);
  const minR = Math.abs(upperLen - foreLen) + 14;
  const maxR = upperLen + foreLen - 2;
  const clamped = rawDist > maxR || rawDist < minR;
  const d = Math.max(minR, Math.min(maxR, rawDist));

  const ux = dx / safeDist;
  const uy = dy / safeDist;
  const wrX = shX + ux * d;
  const wrY = shY + uy * d;

  const a = (upperLen * upperLen - foreLen * foreLen + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upperLen * upperLen - a * a));
  // Perpendicular to shoulder->wrist: (-uy, ux) points downward when arm reaches +X
  const px = -uy * elbowSign;
  const py = ux * elbowSign;
  return {
    elX: shX + ux * a + px * h,
    elY: shY + uy * a + py * h,
    wrX,
    wrY,
    clamped,
  };
}

/**
 * Stylized Ceramic Mug + Full 4-Phase Hand & Contact Contract (`approach -> establishment -> hold -> release`).
 * Layer order (strictly in the mug's local rotated reference frame):
 *   1. Contact shadow on table (if mug rests near `tableY`)
 *   2. Fixed-length 2-Bone IK sleeve (`drawArmNode` with `omitHand: true`)
 *   3. Back palm / open pre-shaped reaching hand behind handle
 *   4. Ceramic mug body + protruding D-handle + hot coffee + rising Bézier steam curls
 *   5. Wrapped front fingers & thumb curling cleanly OVER the D-handle when `grip > 0`
 */
function drawCeramicMugContact(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  mug: NonNullable<DrawCharOpts["mugState"]>,
  sleeveColor: string,
  skinColor: string,
  isFar: boolean,
  wristband?: string | null
) {
  const mugX = mug.x;
  const mugY = mug.y;
  const tilt = mug.tilt ?? 0;
  const grip = Math.max(0, Math.min(1, mug.grip ?? 1));
  const attach = Math.max(0, Math.min(1, mug.attach ?? 1));
  const steamPhase = mug.steamPhase ?? 0;
  const glaze = mug.color ?? "#e6dfd3";
  const bandColor = mug.bandColor ?? "#c96a42";
  const upperLen = mug.handSide === "far" ? 84 : 128;
  const foreLen = mug.handSide === "far" ? 82 : 120;

  // Prop-frame handle contact anchor (on -X side of mug facing the hero's shoulder!)
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const localAnchorX = -46;
  const localAnchorY = 5;
  const anchorX = mugX + localAnchorX * cosT - localAnchorY * sinT;
  const anchorY = mugY + localAnchorX * sinT + localAnchorY * cosT;

  // Smoothly transition wrist from free approach/release `handPos` to locked prop-frame `anchor`
  const freeX = mug.handPos ? mug.handPos[0] : anchorX - 65;
  const freeY = mug.handPos ? mug.handPos[1] : anchorY + 70;
  const targetWrX = freeX + (anchorX - freeX) * attach;
  const targetWrY = freeY + (anchorY - freeY) * attach;

  // Fixed-length 2-Bone Arm IK (elbow bends naturally downward!)
  const ik = solveArm2BoneIK(shX, shY, targetWrX, targetWrY, upperLen, foreLen, 1);

  // 1. Optional grounded tabletop contact shadow directly under ceramic mug base
  if (mug.tableY !== undefined) {
    const mugBotY = mugY + 42;
    const heightAbove = Math.max(0, mug.tableY - mugBotY);
    if (heightAbove < 95) {
      const a = Math.max(0, 1 - heightAbove / 95);
      const rx = 38 + heightAbove * 0.14;
      const ry = 8 + heightAbove * 0.03;
      ctx.save();
      ctx.fillStyle = `rgba(18, 14, 24, ${(0.34 * a * a).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(mugX - rx, mug.tableY);
      ctx.bezierCurveTo(mugX - rx, mug.tableY - ry, mugX + rx, mug.tableY - ry, mugX + rx, mug.tableY);
      ctx.bezierCurveTo(mugX + rx, mug.tableY + ry, mugX - rx, mug.tableY + ry, mugX - rx, mug.tableY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 2. Sleeve only (fixed bone lengths from 2-Bone IK!)
  drawArmNode(ctx, shX, shY, ik.elX, ik.elY, ik.wrX, ik.wrY, sleeveColor, skinColor, isFar, wristband, true);

  // 3. Original stylized sculpted hand (unchanged during approach/release; fingers appear ONLY on active grip!)
  const foreAng = Math.atan2(ik.wrY - ik.elY, ik.wrX - ik.elX);
  const handAng = foreAng * (1 - attach) + tilt * attach;
  ctx.save();
  ctx.translate(ik.wrX, ik.wrY);
  ctx.rotate(handAng);
  ctx.fillStyle = isFar ? shadeHex(skinColor, 0.86) : skinColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK * 0.88;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (grip < 0.5) {
    // Exact signature sculpted hand from `drawArmNode` (zero protruding claw/open fingers!)
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.lineTo(20, -8);
    ctx.bezierCurveTo(30, -5, 30, 8, 20, 11);
    ctx.lineTo(9, 11);
    ctx.bezierCurveTo(8, 18, 0, 18, -3, 12);
    ctx.lineTo(-4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Neat tucked back-palm directly behind the D-handle while curled fingers wrap over the front!
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(13, -10);
    ctx.bezierCurveTo(22, -8, 22, 9, 13, 11);
    ctx.lineTo(-5, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 4. Stylized Ceramic Mug in its own prop local frame `(mugX, mugY, tilt)`
  // Skip when `mug.hideMug` is true (caller mounts a real 3D ceramic mug + front-finger overlay card!)
  if (mug.hideMug) return;

  ctx.save();
  ctx.translate(mugX, mugY);
  ctx.rotate(tilt);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 4A. Protruding D-shaped ceramic handle on -X side (clean silhouette gap for fingers!)
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(-26, -18);
  ctx.bezierCurveTo(-56, -22, -56, 26, -24, 22);
  ctx.stroke();
  ctx.strokeStyle = glaze;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-26, -18);
  ctx.bezierCurveTo(-54, -21, -54, 25, -24, 21);
  ctx.stroke();

  // 4B. Sculpted ceramic mug body (asymmetric Bézier: slightly tapered curved side vs crisp lip)
  ctx.fillStyle = glaze;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK * 0.82;
  ctx.beginPath();
  ctx.moveTo(-30, -34);
  ctx.bezierCurveTo(-12, -39, 12, -39, 30, -34);
  ctx.bezierCurveTo(32, -4, 30, 26, 24, 39);
  ctx.bezierCurveTo(10, 44, -10, 44, -24, 39);
  ctx.bezierCurveTo(-30, 26, -32, -4, -30, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Decorative ceramic band (skip if `bandColor === glaze` for a clean solid terracotta mug!)
  if (bandColor !== glaze) {
    ctx.fillStyle = bandColor;
    ctx.beginPath();
    ctx.moveTo(-29, 12);
    ctx.bezierCurveTo(-10, 16, 10, 16, 28, 12);
    ctx.lineTo(26, 25);
    ctx.bezierCurveTo(10, 29, -10, 29, -26, 25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.stroke();
  }

  // Crisp glossy ceramic highlight stroke on +X curve
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(16, -24);
  ctx.bezierCurveTo(18, -8, 17, 10, 14, 26);
  ctx.stroke();

  // Warm dark coffee meniscus at top rim
  ctx.fillStyle = "#422417";
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = INNER_INK;
  ctx.beginPath();
  ctx.moveTo(-25, -34);
  ctx.bezierCurveTo(-12, -38, 12, -38, 25, -34);
  ctx.bezierCurveTo(12, -28, -12, -28, -25, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 4C. Delicate rising Bézier steam curls (counter-rotated slightly toward vertical UP!)
  ctx.save();
  ctx.rotate(-tilt * 0.72);
  ctx.strokeStyle = "rgba(255, 250, 240, 0.78)";
  ctx.lineWidth = 4.6;
  ctx.lineCap = "round";
  for (const sx of [-11, 7]) {
    const sw = Math.sin(steamPhase * 2.8 + sx) * 6;
    const rise = ((steamPhase * 18 + Math.abs(sx) * 3) % 16) * 0.4;
    ctx.beginPath();
    ctx.moveTo(sx, -46 - rise);
    ctx.bezierCurveTo(sx - 10 + sw, -64 - rise, sx + 10 - sw, -80 - rise, sx + sw * 0.6, -98 - rise);
    ctx.stroke();
  }
  ctx.restore();

  // 5. CONTACT-CONTRACT LAYERED GRIP: Front curled fingers & thumb wrapping OVER the handle!
  // Drawn strictly inside the mug's local rotated frame -> 0.0 px slide & 0.0 px clipping!
  if (grip > 0.15 && attach > 0.55) {
    const gVis = Math.max(0, Math.min(1, (grip - 0.15) / 0.85)) * Math.max(0, Math.min(1, (attach - 0.55) / 0.45));
    ctx.save();
    ctx.globalAlpha = gVis;
    ctx.fillStyle = isFar ? shadeHex(skinColor, 0.86) : skinColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.72;

    // Curled fingers wrapping cleanly around the outer D-handle vertical bar (crisp skin fill + refined ink!)
    ctx.lineWidth = OUTER_INK * 0.56;
    const fingerYs = [-5, 5.5, 15.5];
    for (let i = 0; i < fingerYs.length; i++) {
      const fy = fingerYs[i];
      const fw = i === 1 ? 17 : 15;
      ctx.beginPath();
      ctx.moveTo(-50, fy - 5);
      ctx.bezierCurveTo(-50 + fw, fy - 5.5, -50 + fw, fy + 5.5, -50, fy + 5);
      ctx.bezierCurveTo(-57, fy + 4.5, -57, fy - 4.5, -50, fy - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Thumb resting firmly ON TOP of the upper handle arch (classic unmistakable mug grip!)
    ctx.beginPath();
    ctx.moveTo(-55, -15);
    ctx.bezierCurveTo(-46, -26, -31, -25, -28, -15);
    ctx.bezierCurveTo(-33, -8, -46, -9, -55, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws ONLY the curled 2D front fingers & thumb (+ subtle steam) in a 180×180 logical canvas
 * centered on a 3D mug's origin so 2D fingers wrap cleanly OVER a real 3D mug's -X D-handle!
 */
export function drawHeldMugFrontFingers(
  ctx: CanvasRenderingContext2D,
  opts: {
    grip: number;
    skinColor: string;
    isFar?: boolean;
    steamPhase?: number;
  }
): void {
  const { grip, skinColor, isFar = true, steamPhase } = opts;
  ctx.save();
  ctx.translate(90, 90);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (steamPhase !== undefined) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 250, 240, 0.72)";
    ctx.lineWidth = 4.2;
    for (const sx of [-11, 7]) {
      const sw = Math.sin(steamPhase * 2.8 + sx) * 6;
      const rise = ((steamPhase * 18 + Math.abs(sx) * 3) % 16) * 0.4;
      ctx.beginPath();
      ctx.moveTo(sx, -44 - rise);
      ctx.bezierCurveTo(sx - 9 + sw, -58 - rise, sx + 9 - sw, -70 - rise, sx + sw * 0.6, -82 - rise);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (grip > 0.15) {
    const gVis = Math.max(0, Math.min(1, (grip - 0.15) / 0.85));
    ctx.globalAlpha = gVis;
    ctx.fillStyle = isFar ? shadeHex(skinColor, 0.86) : skinColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.56;

    // 3 curled fingers wrapping cleanly OVER the 3D mug's -X outer handle bar
    const fingerYs = [-5, 5.5, 15.5];
    for (let i = 0; i < fingerYs.length; i++) {
      const fy = fingerYs[i];
      const fw = i === 1 ? 17 : 15;
      ctx.beginPath();
      ctx.moveTo(-48, fy - 5);
      ctx.bezierCurveTo(-48 + fw, fy - 5.5, -48 + fw, fy + 5.5, -48, fy + 5);
      ctx.bezierCurveTo(-55, fy + 4.5, -55, fy - 4.5, -48, fy - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Thumb resting firmly ON TOP of the upper 3D handle arch
    ctx.beginPath();
    ctx.moveTo(-53, -15);
    ctx.bezierCurveTo(-44, -26, -29, -25, -26, -15);
    ctx.bezierCurveTo(-31, -8, -44, -9, -53, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Macro Close-Up 2.5D Hand & Contact Contract Canvas Renderer (600×420 logical space):
 * Replaces crude 3D cylinder/sphere hands in close-up tabletop mug grabs!
 *   - Mug sits grounded on counter (`mugX = 240, mugY = 266`, D-handle facing RIGHT toward entering hand)
 *   - `reachP` (0..1): stylized sweater sleeve + original sculpted hand arcs cleanly in from right
 *   - `grip`   (0..1): fingers & thumb appear ONLY upon handle contact (0 px slide!)
 *   - `liftP`  (0..1): mug + locked hand rise smoothly together off counter as shadow softens underneath!
 */
export function drawMacroMugReach(
  ctx: CanvasRenderingContext2D,
  opts: {
    reachP: number;
    grip: number;
    liftP: number;
    steamPhase: number;
    sleeveColor: string;
    skinColor: string;
    mugColor?: string;
    /** Optional split-layer mode for sandwiching a REAL 3D mug between the 2D back hand and 2D front fingers! */
    layer?: "all" | "back_hand" | "front_fingers";
  }
): void {
  const {
    reachP,
    grip,
    liftP,
    steamPhase,
    sleeveColor,
    skinColor,
    mugColor = "#c96242",
    layer = "all",
  } = opts;
  const rP = Math.max(0, Math.min(1, reachP));
  const gP = Math.max(0, Math.min(1, grip));
  const lP = Math.max(0, Math.min(1, liftP));

  const tableY = 356;
  const mugX = 236 + lP * 14;
  const mugY = 278 - lP * 54;
  const tilt = lP * 0.09; // gentle natural lift tilt!

  // Prop-frame handle contact anchor on +X side of mug facing entering sleeve from right!
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const anchorX = mugX + 86 * cosT - 10 * sinT;
  const anchorY = mugY + 86 * sinT + 10 * cosT;

  // Curved approach arc from off-frame right (660, 265) -> exact D-handle anchor
  const startX = 650;
  const startY = 258;
  const arcY = Math.sin(rP * Math.PI) * 52;
  const wrX = startX + (anchorX - startX) * rP;
  const wrY = startY + (anchorY - startY) * rP - arcY;

  // Fixed-length forearm entering from right edge
  const shX = wrX + 270;
  const shY = wrY + 28 - lP * 18;
  const elX = wrX + 135;
  const elY = wrY + 18 - lP * 8;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. Grounded elliptical contact shadow on marble counter beneath mug (only when drawing 2D mug)
  if (layer === "all") {
    const shAlpha = Math.max(0, 1 - lP * 0.85) * 0.32;
    const shRx = 72 + lP * 14;
    const shRy = 14 + lP * 4;
    ctx.fillStyle = `rgba(22, 18, 28, ${shAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(mugX - shRx, tableY);
    ctx.bezierCurveTo(mugX - shRx, tableY - shRy, mugX + shRx, tableY - shRy, mugX + shRx, tableY);
    ctx.bezierCurveTo(mugX + shRx, tableY + shRy, mugX - shRx, tableY + shRy, mugX - shRx, tableY);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Stylized hand-inked sweater sleeve entering from right (straight upper edge vs curved underside!)
  if (rP > 0.01 && (layer === "all" || layer === "back_hand")) {
    const ux = wrX - shX, uy = wrY - shY;
    const ul = Math.max(1, Math.hypot(ux, uy));
    const dx = ux / ul, dy = uy / ul;
    const nx = -dy, ny = dx;

    // 2A. Back palm / original sculpted hand (before grip: our exact signature stylized hand!)
    const handAng = Math.atan2(wrY - elY, wrX - elX);
    ctx.save();
    ctx.translate(wrX, wrY);
    ctx.rotate(handAng);
    ctx.fillStyle = skinColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.0;
    if (gP < 0.45) {
      // Exact signature stylized hand from `drawArmNode` (scaled up for macro close-up, zero open claws!)
      ctx.scale(1.65, 1.65);
      ctx.beginPath();
      ctx.moveTo(-4, -10);
      ctx.lineTo(22, -9);
      ctx.bezierCurveTo(32, -6, 32, 8, 22, 11);
      ctx.lineTo(9, 11);
      ctx.bezierCurveTo(8, 18, 0, 18, -3, 12);
      ctx.lineTo(-4, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Clean tucked back-palm directly behind handle while curled fingers wrap over the front!
      ctx.scale(1.65, 1.65);
      ctx.beginPath();
      ctx.moveTo(-6, -11);
      ctx.lineTo(14, -11);
      ctx.bezierCurveTo(23, -8, 23, 10, 14, 12);
      ctx.lineTo(-6, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 2B. Emerald knit sweater sleeve + ribbed cuff
    ctx.fillStyle = sleeveColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 8.5;
    const cuffW = 30;
    const armW = 46;
    ctx.beginPath();
    ctx.moveTo(shX + nx * armW, shY + ny * armW);
    ctx.lineTo(wrX + nx * cuffW, wrY + ny * cuffW);
    ctx.lineTo(wrX - nx * cuffW, wrY - ny * cuffW);
    ctx.bezierCurveTo(
      elX - nx * (armW + 4),
      elY - ny * (armW + 4),
      shX - nx * (armW + 2),
      shY - ny * (armW + 2),
      shX - nx * armW,
      shY - ny * armW
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ribbed cuff accent seam
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wrX - dx * 22 + nx * (cuffW + 1), wrY - dy * 22 + ny * (cuffW + 1));
    ctx.lineTo(wrX - dx * 22 - nx * (cuffW + 1), wrY - dy * 22 - ny * (cuffW + 1));
    ctx.stroke();
  }

  // 3. Sculpted Terracotta Ceramic Mug in its own prop local frame `(mugX, mugY, tilt)`
  if (layer === "back_hand") {
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(mugX, mugY);
  ctx.rotate(tilt);

  if (layer === "all") {
    // 3A. Protruding D-handle on +X side (facing entering hand!)
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(46, -34);
    ctx.bezierCurveTo(106, -40, 106, 46, 42, 40);
    ctx.stroke();
    ctx.strokeStyle = mugColor;
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(46, -34);
    ctx.bezierCurveTo(102, -39, 102, 45, 42, 39);
    ctx.stroke();

    // 3B. Asymmetric Bézier terracotta mug body (tall grounded silhouette)
    ctx.fillStyle = mugColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 11.5;
    ctx.beginPath();
    ctx.moveTo(-58, -66);
    ctx.bezierCurveTo(-22, -74, 22, -74, 58, -66);
    ctx.bezierCurveTo(61, -8, 57, 48, 46, 74);
    ctx.bezierCurveTo(20, 82, -20, 82, -46, 74);
    ctx.bezierCurveTo(-57, 48, -61, -8, -58, -66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft painterly highlight & shadow band on ceramic body
    ctx.fillStyle = "rgba(255, 240, 225, 0.24)";
    ctx.beginPath();
    ctx.moveTo(-40, -52);
    ctx.bezierCurveTo(-42, -10, -40, 34, -32, 60);
    ctx.lineTo(-18, 62);
    ctx.bezierCurveTo(-24, 34, -26, -10, -24, -52);
    ctx.closePath();
    ctx.fill();

    // Warm dark coffee meniscus inside top rim
    ctx.fillStyle = "#3b2014";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(-49, -66);
    ctx.bezierCurveTo(-22, -73, 22, -73, 49, -66);
    ctx.bezierCurveTo(22, -55, -22, -55, -49, -66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Delicate rising Bézier steam curls above mug (shown in both `all` and `front_fingers`!)
  ctx.save();
  ctx.rotate(-tilt * 0.7);
  ctx.strokeStyle = "rgba(255, 252, 244, 0.78)";
  ctx.lineWidth = 6;
  for (const sx of [-18, 14]) {
    const sw = Math.sin(steamPhase * 2.6 + sx) * 9;
    ctx.beginPath();
    ctx.moveTo(sx, -84);
    ctx.bezierCurveTo(sx - 14 + sw, -112, sx + 14 - sw, -138, sx + sw * 0.6, -166);
    ctx.stroke();
  }
  ctx.restore();

  // 4. CONTACT-CONTRACT LAYERED GRIP: Curled fingers + thumb appear ONLY when grasping handle!
  if (gP > 0.15) {
    const gVis = Math.max(0, Math.min(1, (gP - 0.15) / 0.85));
    ctx.save();
    ctx.globalAlpha = gVis;
    ctx.fillStyle = skinColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 5.8;

    // 3 curled fingers wrapping cleanly OVER the +X outer bar of the D-handle
    const fYs = [-8, 11, 29];
    for (let i = 0; i < fYs.length; i++) {
      const fy = fYs[i];
      const fw = i === 1 ? 29 : 25;
      ctx.beginPath();
      ctx.moveTo(92, fy - 9);
      ctx.bezierCurveTo(92 - fw, fy - 10, 92 - fw, fy + 10, 92, fy + 9);
      ctx.bezierCurveTo(104, fy + 8, 104, fy - 8, 92, fy - 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Thumb resting firmly ON TOP of the upper handle arch!
    ctx.beginPath();
    ctx.moveTo(102, -26);
    ctx.bezierCurveTo(86, -45, 58, -44, 52, -27);
    ctx.bezierCurveTo(62, -14, 86, -16, 102, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Articulated stylized arm pivoted at SHOULDER `(shX, shY)` -> ELBOW `(elX, elY)` -> WRIST `(wrX, wrY)`.
 * Proper 2-segment joint normals + smooth rounded shoulder cap that tucks seamlessly into the hoodie,
 * Straight vs. Curve sleeve contrast, cuffed wrist + sculpted angular hand (zero boxy corners!).
 */
function drawArmNode(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  elX: number,
  elY: number,
  wrX: number,
  wrY: number,
  sleeveColor: string,
  skinColor: string,
  isFar: boolean,
  wristband?: string | null,
  omitHand = false
) {
  // Segment 1 (shoulder -> elbow) & Segment 2 (elbow -> wrist) unit normals
  const u1x = elX - shX, u1y = elY - shY;
  const l1 = Math.max(1, Math.hypot(u1x, u1y));
  const d1x = u1x / l1, d1y = u1y / l1;
  const n1x = -d1y, n1y = d1x;

  const u2x = wrX - elX, u2y = wrY - elY;
  const l2 = Math.max(1, Math.hypot(u2x, u2y));
  const d2x = u2x / l2, d2y = u2y / l2;
  const n2x = -d2y, n2y = d2x;

  // Smooth bisector normal at elbow (never pinches on sharp bends like hands-on-hips or plead!)
  let bnx = n1x + n2x;
  let bny = n1y + n2y;
  const bl = Math.hypot(bnx, bny);
  if (bl > 0.2) {
    bnx /= bl;
    bny /= bl;
  } else {
    bnx = n1x;
    bny = n1y;
  }

  const shW = 22;
  const elW = 19;
  const wrW = 14;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. Stylized sculpted hand (pivoted at wrist `(wrX, wrY)`)
  const handAngle = Math.atan2(u2y, u2x);
  if (!omitHand) {
    ctx.save();
    ctx.translate(wrX, wrY);
    ctx.rotate(handAngle);
    ctx.fillStyle = isFar ? shadeHex(skinColor, 0.86) : skinColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.88;
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.lineTo(20, -8);
    ctx.bezierCurveTo(30, -5, 30, 8, 20, 11);
    ctx.lineTo(9, 11);
    ctx.bezierCurveTo(8, 18, 0, 18, -3, 12);
    ctx.lineTo(-4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. Sculpted 2-segment hoodie sleeve with rounded shoulder cap (Straight outer edge vs Curved inner drape!)
  const sOutX = shX + n1x * shW, sOutY = shY + n1y * shW;
  const sInX = shX - n1x * shW, sInY = shY - n1y * shW;
  const eOutX = elX + bnx * elW, eOutY = elY + bny * elW;
  const eInX = elX - bnx * (elW + 4), eInY = elY - bny * (elW + 4);
  const wOutX = wrX + n2x * wrW, wOutY = wrY + n2y * wrW;
  const wInX = wrX - n2x * wrW, wInY = wrY - n2y * wrW;

  ctx.fillStyle = isFar ? shadeHex(sleeveColor, 0.78) : sleeveColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK;
  ctx.beginPath();
  // Smooth rounded shoulder cap curving organically around shoulder pivot!
  ctx.moveTo(sInX, sInY);
  ctx.bezierCurveTo(
    sInX - d1x * 22,
    sInY - d1y * 22,
    sOutX - d1x * 22,
    sOutY - d1y * 22,
    sOutX,
    sOutY
  );
  // Decisive straight-angled outer upper-arm & forearm (Straight!)
  ctx.lineTo(eOutX, eOutY);
  ctx.lineTo(wOutX, wOutY);
  // Crisp cuffed wrist end
  ctx.lineTo(wInX, wInY);
  // Plush curved inner sleeve drape sweeping past elbow back to shoulder (Curve!)
  ctx.bezierCurveTo(
    (wInX + eInX) * 0.5 - n2x * 6,
    (wInY + eInY) * 0.5 - n2y * 6,
    eInX - bnx * 4,
    eInY - bny * 4,
    eInX,
    eInY
  );
  ctx.bezierCurveTo(
    (eInX + sInX) * 0.5 - n1x * 6,
    (eInY + sInY) * 0.5 - n1y * 6,
    sInX - n1x * 3,
    sInY - n1y * 3,
    sInX,
    sInY
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Thin interior cuff seam & clean inside elbow crease (guaranteed inside sleeve!)
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = INNER_INK;
  const cuffX = wrX - d2x * 18;
  const cuffY = wrY - d2y * 18;
  ctx.beginPath();
  ctx.moveTo(cuffX + n2x * wrW, cuffY + n2y * wrW);
  ctx.lineTo(cuffX - n2x * wrW, cuffY - n2y * wrW);
  ctx.moveTo(elX - bnx * 3, elY - bny * 3);
  ctx.lineTo(elX - bnx * (elW - 3), elY - bny * (elW - 3));
  ctx.stroke();

  // Optional biometric wristband
  if (wristband) {
    ctx.save();
    ctx.translate(cuffX, cuffY);
    ctx.rotate(handAngle);
    ctx.fillStyle = "#181d26";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-8, -15);
    ctx.lineTo(8, -15);
    ctx.lineTo(8, 15);
    ctx.lineTo(-8, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = wristband;
    ctx.fillRect(-4, -8, 8, 16);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * BIG (~53% height): Oversized trapezoidal stylized hoodie/coat torso built with asymmetric Béziers!
 * Straight vs. Curve contrast: crisp straight slanted back/shoulder vs lush curved front chest drape,
 * chunky folded hood collar silhouette breaker, diagonal zipper & asymmetric kangaroo pocket.
 */
function drawTorsoNode(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  cx: number,
  topY: number,
  botY: number,
  isProfile: boolean,
  isBack: boolean,
  turn34: number, // 0.0 (dead front) .. 1.0 (profile)
  breath: number,
  cameraPitch = 0,
  isBack34 = false,
  omitCollarLayer = false,
  profileBlend?: number,
  backT = 0.5
) {
  const hi = Math.max(0, cameraPitch);
  const lo = Math.max(0, -cameraPitch);
  const pB = profileBlend ?? (isProfile ? 1 : 0);
  const bExpand = breath * 6;
  // Perspective width shift: smoothly narrows toward profile (pB) + widens shoulders on high top-down!
  const topW = (114 - pB * 38) + bExpand * 0.6 + hi * 22 - lo * 12;
  const botW = (138 - pB * 44) + bExpand - hi * 10 + lo * 12;
  const hemY = botY;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 0. LOW-ANGLE UNDERSIDE HEM SHADOW (visible when looking UP from worm's-eye angle!)
  if (lo > 0.25 && cfg.outfitStyle !== "dress") {
    ctx.fillStyle = shadeHex(cfg.topColor, 0.56);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.9;
    ctx.beginPath();
    ctx.moveTo(cx - botW * 0.90, hemY - 12);
    ctx.bezierCurveTo(
      cx - botW * 0.55,
      hemY + 18 + lo * 22,
      cx + botW * 0.55,
      hemY + 18 + lo * 22,
      cx + botW * 0.90,
      hemY - 12
    );
    ctx.bezierCurveTo(
      cx + botW * 0.45,
      hemY - 4,
      cx - botW * 0.45,
      hemY - 4,
      cx - botW * 0.90,
      hemY - 12
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 1. BIG SILHOUETTE BREAKER: Chunky back hood mass peeking behind the neck/back-shoulder!
  if (cfg.outfitStyle === "hoodie" || cfg.outfitStyle === "zip_hoodie") {
    ctx.fillStyle = cfg.collarColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.beginPath();
    if (isBack || isBack34) {
      const hShift = isBack34 ? -18 : 0;
      // Sculpted trapezoidal hood resting boldly across upper back
      ctx.moveTo(cx - 86 + hShift, topY - 10);
      ctx.bezierCurveTo(cx - 98 + hShift, topY + 62, cx - 44 + hShift, topY + 114, cx + 6 + hShift, topY + 112);
      ctx.bezierCurveTo(cx + 68 + hShift, topY + 110, cx + 96 + hShift, topY + 56, cx + 84 + hShift, topY - 10);
      ctx.bezierCurveTo(cx + 34 + hShift, topY - 34, cx - 38 + hShift, topY - 34, cx - 86 + hShift, topY - 10);
    } else {
      // Asymmetric back-of-hood hump jutting out behind the back shoulder (strong 3/4 silhouette breaker!)
      ctx.moveTo(cx - topW * 0.85, topY + 10);
      ctx.bezierCurveTo(
        cx - topW * 1.18,
        topY - 22,
        cx - topW * 0.78,
        topY - 62,
        cx - topW * 0.14,
        topY - 46
      );
      ctx.lineTo(cx + topW * 0.56, topY - 24);
      ctx.lineTo(cx + topW * 0.62, topY + 26);
      ctx.lineTo(cx - topW * 0.76, topY + 32);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. MAIN TRAPEZOIDAL TORSO MASS (Asymmetric Straight-vs-Curve Bézier silhouette!)
  const torsoPath = () => {
    ctx.beginPath();
    if (cfg.outfitStyle === "dress") {
      ctx.moveTo(cx - topW * 0.76, topY + 8);
      ctx.bezierCurveTo(cx - 10, topY - 12, cx + 22, topY - 10, cx + topW * 0.78, topY + 12);
      ctx.bezierCurveTo(cx + botW * 1.08, topY + 140, cx + botW * 1.24, hemY - 40, cx + botW * 1.16, hemY + 22);
      ctx.bezierCurveTo(cx + 28, hemY + 42, cx - 42, hemY + 38, cx - botW * 1.10, hemY + 18);
      ctx.lineTo(cx - topW * 0.76, topY + 8);
    } else {
      // Top-left back shoulder -> straight crisp angled back -> flared lower hem -> curved front chest!
      ctx.moveTo(cx - topW * 0.82, topY + 12);
      // Straight decisive back/left silhouette edge (Straight!)
      ctx.lineTo(cx - botW * 0.94, hemY - 36);
      // Subtle angled hem notch & wide ribbed waist sweep
      ctx.bezierCurveTo(
        cx - botW * 0.96,
        hemY - 6,
        cx - botW * 0.68,
        hemY + 12,
        cx - botW * 0.25,
        hemY + 14
      );
      ctx.bezierCurveTo(
        cx + botW * 0.36,
        hemY + 16,
        cx + botW * 0.88,
        hemY + 4,
        cx + botW * 0.94,
        hemY - 28
      );
      // Lush sweeping curved front chest/belly edge (Curve!)
      ctx.bezierCurveTo(
        cx + botW * 1.02,
        topY + 215,
        cx + topW * 1.06,
        topY + 82,
        cx + topW * 0.82,
        topY + 14
      );
      // Asymmetric angled shoulder line
      ctx.bezierCurveTo(
        cx + topW * 0.35,
        topY - 8,
        cx - topW * 0.35,
        topY - 8,
        cx - topW * 0.82,
        topY + 12
      );
    }
    ctx.closePath();
  };

  torsoPath();
  ctx.fillStyle = cfg.topColor;
  ctx.fill();

  // Clip interior garment details (thin interior line weight!)
  ctx.save();
  ctx.clip();

  // Ribbed bottom hoodie waistband band (subtle darker value shift!)
  if (cfg.outfitStyle === "hoodie" || cfg.outfitStyle === "zip_hoodie" || cfg.outfitStyle === "sweater") {
    ctx.fillStyle = shadeHex(cfg.topColor, 0.86);
    ctx.beginPath();
    ctx.moveTo(cx - botW * 1.1, hemY - 40);
    ctx.bezierCurveTo(cx, hemY - 28, cx + botW * 0.5, hemY - 30, cx + botW * 1.1, hemY - 42);
    ctx.lineTo(cx + botW * 1.1, hemY + 40);
    ctx.lineTo(cx - botW * 1.1, hemY + 40);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(cx - botW, hemY - 40);
    ctx.bezierCurveTo(cx, hemY - 28, cx + botW * 0.5, hemY - 30, cx + botW, hemY - 42);
    ctx.stroke();
  }

  const centerShift = isBack ? 0 : turn34 * (isProfile ? 58 : 44);
  const px = cx + centerShift;

  if (isBack || isBack34) {
    // Crisp thin center back seam + subtle shoulder fold (slides smoothly with backT!)
    const seamX = isBack34 ? cx - (1 - backT) * 38 : cx;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(seamX, topY + 95);
    ctx.bezierCurveTo(seamX - 2, (topY + hemY) * 0.52, seamX + 2, hemY - 60, seamX, hemY - 40);
    ctx.stroke();
  } else if (cfg.outfitStyle === "hoodie" || cfg.outfitStyle === "zip_hoodie") {
    // Subtle angled front zipper line following chest curve
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    if (cfg.outfitStyle === "zip_hoodie") {
      ctx.beginPath();
      ctx.moveTo(px, topY + 24);
      ctx.bezierCurveTo(px + 10, topY + 145, px + 8, hemY - 120, px - 2, hemY - 40);
      ctx.stroke();
    }

    // Asymmetric curved white hoodie drawstrings breaking vertically across chest!
    ctx.strokeStyle = "#f2efe8";
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(px - 18, topY + 22);
    ctx.bezierCurveTo(px - 26, topY + 68, px - 18, topY + 102, px - 22, topY + 126);
    if (!isProfile) {
      ctx.moveTo(px + 16, topY + 22);
      ctx.bezierCurveTo(px + 24, topY + 62, px + 18, topY + 96, px + 22, topY + 114);
    }
    ctx.stroke();

    // Stylized angled kangaroo pocket (Straight top vs curved side opening!)
    ctx.fillStyle = shadeHex(cfg.topColor, 0.91);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    const pTop = hemY - 160;
    const pBot = hemY - 40;
    ctx.beginPath();
    if (isProfile) {
      ctx.moveTo(cx - 4, pTop);
      ctx.lineTo(cx + 88, pTop - 6);
      ctx.lineTo(cx + 96, pBot);
      ctx.lineTo(cx - 14, pBot);
    } else {
      ctx.moveTo(px - 66, pTop + 4);
      ctx.lineTo(px + 62, pTop - 2);
      ctx.bezierCurveTo(px + 80, pTop + 44, px + 92, pBot - 24, px + 84, pBot);
      ctx.lineTo(px - 88, pBot);
      ctx.bezierCurveTo(px - 92, pBot - 30, px - 78, pTop + 46, px - 66, pTop + 4);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle interior cloth drape fold near chest/armpit
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK * 0.85;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.56, topY + 95);
    ctx.bezierCurveTo(cx - topW * 0.34, topY + 114, cx - topW * 0.20, topY + 132, cx - topW * 0.28, topY + 148);
    ctx.stroke();
  } else if (cfg.outfitStyle === "sweater") {
    // Cozy sculpted knit sweater collar (when chestText is present, render as a clean crewneck/V-neck pullover
    // without a vertical cardigan seam cutting across the printed chest lettering!)
    ctx.fillStyle = cfg.collarColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(px - 42, topY + 2);
    ctx.lineTo(px + 4, topY + (cfg.chestText ? 54 : 76));
    ctx.lineTo(px + 44, topY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!cfg.chestText) {
      ctx.beginPath();
      ctx.moveTo(px + 4, topY + 76);
      ctx.bezierCurveTo(px + 10, topY + 180, px + 6, hemY - 100, px, hemY - 40);
      ctx.stroke();
    } else {
      // Subtle cloth drape creases near armpits so pullover fabric feels organic & three-dimensional
      ctx.strokeStyle = shadeHex(cfg.topColor, 0.62);
      ctx.lineWidth = INNER_INK * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx - topW * 0.56, topY + 96);
      ctx.bezierCurveTo(cx - topW * 0.36, topY + 118, cx - topW * 0.24, topY + 136, cx - topW * 0.30, topY + 154);
      ctx.moveTo(cx + topW * 0.54, topY + 102);
      ctx.bezierCurveTo(cx + topW * 0.36, topY + 122, cx + topW * 0.28, topY + 138, cx + topW * 0.32, topY + 152);
      ctx.stroke();
    }
  }

  // Optional chest emblem/wordmark screen-printed organically into the garment fabric
  // (no harsh sticker outline, respects 3/4 chest foreshortening, soft cloth shading & subtle varsity bar!)
  if (cfg.chestText && !isBack && !isProfile && !isBack34) {
    ctx.save();
    const isTurned = Math.abs(px - cx) > 4;
    const turnDir = px >= cx ? 1 : -1;
    const printX = px + (isTurned ? turnDir * 2 : 0);
    const printY = topY + 132;
    ctx.translate(printX, printY);
    // Subtle perspective foreshortening + cloth tilt matching the torso turn
    if (isTurned) {
      ctx.transform(0.92, turnDir * 0.03, -turnDir * 0.02, 1.0, 0, 0);
    }
    if (cfg.chestTextMirrored) ctx.scale(-1, 1);

    // Subtle tonal varsity chest band printed onto the knit fabric
    ctx.fillStyle = "rgba(255, 250, 240, 0.09)";
    ctx.fillRect(-72, -32, 144, 64);

    // Thin woven-style accent rules above and below the wordmark
    ctx.fillStyle = "rgba(240, 232, 214, 0.42)";
    ctx.fillRect(-58, -24, 116, 2.6);
    ctx.fillRect(-58, 21, 116, 2.6);

    // Soft screen-printed fabric lettering (gradient matches torso key/shadow lighting — zero sticker stroke!)
    const txtGrad = ctx.createLinearGradient(-64, -18, 64, 18);
    txtGrad.addColorStop(0, "rgba(246, 240, 226, 0.88)");
    txtGrad.addColorStop(0.65, "rgba(232, 226, 210, 0.82)");
    txtGrad.addColorStop(1, "rgba(182, 204, 196, 0.72)");
    ctx.font = "800 34px 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Tiny soft cloth-recess shadow (1.5px, fabric-tinted, not a dark sticker outline)
    ctx.fillStyle = shadeHex(cfg.topColor, 0.55);
    ctx.globalAlpha = 0.45;
    ctx.fillText(cfg.chestText, 1.5, 2.0);
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = txtGrad;
    ctx.fillText(cfg.chestText, 0, 0);
    ctx.restore();
  }

  // Bag straps if any
  if (cfg.bag === "crossbody") {
    ctx.strokeStyle = "#181a24";
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.65, topY - 4);
    ctx.bezierCurveTo(cx - 10, topY + 130, cx + 48, hemY - 120, cx + botW * 0.88, hemY - 42);
    ctx.stroke();
  }

  ctx.restore(); // end torso clip

  // Bold variable outer torso silhouette outline!
  torsoPath();
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK;
  ctx.stroke();

  // 3. FRONT FOLDED COLLAR / HOOD RIM (skipped when caller sandwiches Neck between Back/Body and Front Collar!)
  if (!omitCollarLayer) {
    drawHoodieCollarLayer(ctx, cfg, cx, topY, isProfile, isBack, turn34, breath, cameraPitch, isBack34, pB, backT);
  }

  ctx.restore();
}

/**
 * Front hoodie collar rim (or back hood drape on back/back_three_quarter) drawn AS A SEPARATE LAYER
 * AFTER the neck so the neck emerges cleanly from INSIDE the hoodie with ZERO protruding corners!
 */
function drawHoodieCollarLayer(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  cx: number,
  topY: number,
  isProfile: boolean,
  isBack: boolean,
  turn34: number,
  breath: number,
  cameraPitch = 0,
  isBack34 = false,
  profileBlend?: number,
  backT = 0.5
) {
  const hi = Math.max(0, cameraPitch);
  const lo = Math.max(0, -cameraPitch);
  const pB = profileBlend ?? (isProfile ? 1 : 0);
  const bExpand = breath * 6;
  const topW = (114 - pB * 38) + bExpand * 0.6 + hi * 22 - lo * 12;
  const centerShift = isBack ? 0 : turn34 * (44 + pB * 14);
  const px = cx + centerShift;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Non-hoodie outfits (`sweater`, `lab_coat`, `commander`, `guard`, `dress`):
  // Crisp tailored front/back neckline collar rim hiding the neck base cleanly inside the garment!
  if (cfg.outfitStyle !== "hoodie" && cfg.outfitStyle !== "zip_hoodie") {
    const colDrop = hi * 10 - lo * 6;
    const isCrew = cfg.outfitStyle === "sweater" || cfg.outfitStyle === "dress";
    ctx.fillStyle = cfg.outfitStyle === "dress" ? shadeHex(cfg.topColor, 0.90) : cfg.collarColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.88;
    const wSpan = isProfile ? 42 : 58;
    const rimH = isCrew ? 26 : 30;
    const xBase = isBack ? cx : isBack34 ? cx - (1 - backT) * 14 : px * 0.45 + cx * 0.55;
    ctx.beginPath();
    ctx.moveTo(xBase - wSpan, topY - 4 - hi * 4);
    ctx.quadraticCurveTo(xBase, topY + (isBack ? 6 : 12) + colDrop * 0.4, xBase + wSpan, topY - 4 - hi * 4);
    ctx.bezierCurveTo(
      xBase + wSpan * 0.95,
      topY + rimH + colDrop,
      xBase + wSpan * 0.35,
      topY + rimH + 10 + colDrop,
      xBase,
      topY + rimH + 8 + colDrop
    );
    ctx.bezierCurveTo(
      xBase - wSpan * 0.35,
      topY + rimH + 10 + colDrop,
      xBase - wSpan * 0.95,
      topY + rimH + colDrop,
      xBase - wSpan,
      topY - 4 - hi * 4
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (cfg.outfitStyle === "sweater") {
      // Subtle ribbed knit crease along sweater collar rim
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = INNER_INK * 0.85;
      ctx.beginPath();
      ctx.moveTo(xBase - wSpan * 0.65, topY + 12 + colDrop * 0.6);
      ctx.quadraticCurveTo(xBase, topY + 24 + colDrop * 0.7, xBase + wSpan * 0.65, topY + 12 + colDrop * 0.6);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (isBack || isBack34) {
    const hShift = isBack34 ? -(1 - backT) * 34 : 0;
    ctx.fillStyle = cfg.collarColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.94;
    ctx.beginPath();
    ctx.moveTo(cx - 78 + hShift, topY - 4);
    ctx.bezierCurveTo(cx - 88 + hShift, topY + 60, cx - 38 + hShift, topY + 106, cx + 4 + hShift, topY + 104);
    ctx.bezierCurveTo(cx + 62 + hShift, topY + 102, cx + 88 + hShift, topY + 52, cx + 76 + hShift, topY - 4);
    ctx.bezierCurveTo(cx + 30 + hShift, topY - 24, cx - 34 + hShift, topY - 24, cx - 78 + hShift, topY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(cx - 46 + hShift, topY + 42);
    ctx.bezierCurveTo(cx - 12 + hShift, topY + 62, cx + 26 + hShift, topY + 60, cx + 48 + hShift, topY + 38);
    ctx.stroke();
  } else {
    const colDrop = hi * 14 - lo * 8;
    ctx.fillStyle = cfg.collarColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.92;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.66, topY - 8 - hi * 6);
    // Straight upper collar shelf -> curved lower drape wrapping around front throat (hiding neck base!)
    ctx.lineTo(cx + topW * 0.68, topY - 6 - hi * 6);
    ctx.bezierCurveTo(
      cx + topW * 0.80,
      topY + 24 + colDrop,
      cx + topW * 0.42,
      topY + 46 + colDrop,
      px,
      topY + 44 + colDrop
    );
    ctx.bezierCurveTo(
      cx - topW * 0.52,
      topY + 46 + colDrop,
      cx - topW * 0.82,
      topY + 24 + colDrop,
      cx - topW * 0.66,
      topY - 8 - hi * 6
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner thin collar fold crease
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.44, topY + 16 + colDrop * 0.6);
    ctx.bezierCurveTo(cx - 8, topY + 28 + colDrop * 0.7, cx + 26, topY + 26 + colDrop * 0.7, cx + topW * 0.42, topY + 14 + colDrop * 0.6);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Independent Bézier neck node aligned strictly along the torso/spine axis (`neckAngle`).
 * Drawn BETWEEN the lower jacket/hood layer and the upper front collar rim so the neck
 * naturally emerges from INSIDE the jacket with zero corners poking over fabric!
 */
function drawNeckNode(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  neckX: number,
  neckY: number,
  neckAngle: number,
  neckLen: number
) {
  const sc = cfg.headScale ?? 1.0;
  ctx.save();
  ctx.translate(neckX, neckY);
  ctx.rotate(neckAngle);
  ctx.scale(sc, sc);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.fillStyle = shadeHex(cfg.skin, 0.90);
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK * 0.9;
  ctx.beginPath();
  ctx.moveTo(-24, 24);
  ctx.lineTo(-20, -neckLen - 16);
  ctx.lineTo(22, -neckLen - 16);
  ctx.bezierCurveTo(25, -neckLen * 0.4, 27, 6, 25, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * MEDIUM (~24% height): Stylized asymmetric Bézier head pivoted at the NECK BASE `(neckX, neckY)`!
 * ZERO circles or ellipses!
 *   - Straight vs. Curve: crisp angular cheekbone/jawline on front edge vs smooth curved cranium in back.
 *   - Silhouette Breakers: protruding sculpted angular nose, asymmetric ear, swept curved hair locks!
 */
function wrapAnglePi(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function smoothstepRange(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  const t = Math.max(0, Math.min(1, denom === 0 ? 0 : (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Draws a single stylized Bézier eye + matching brow centered at local `(0, 0)` for smooth
 * 3D spherical projection onto the continuous 360° 2.5D head.
 * `side = -1` is screen-left eye (character's anatomical right), `side = +1` is screen-right eye.
 */
function drawSingleEyeAndBrow(
  ctx: CanvasRenderingContext2D,
  side: -1 | 1,
  expr: ModernExpr,
  blink: boolean,
  mouthOpen: number,
  lookX: number,
  lookY: number,
  liveT: number | null
) {
  const lx = lookX * 9;
  const ly = lookY * 7;
  const isLive = liveT !== null;
  const tL = liveT ?? 0;
  const browBreath = isLive ? Math.sin(tL * 1.9) * 1.2 : 0;
  const trembleX = isLive ? Math.sin(tL * 15) * 0.7 : 0;
  const trembleY = isLive ? Math.cos(tL * 18) * 0.55 : 0;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (expr === "relieved_squeeze" || expr === "eyes_closed") {
    const sq = isLive ? Math.sin(tL * 3.4) * 1.1 : 0;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    if (side < 0) {
      ctx.moveTo(-20, -14 + sq * 0.4);
      ctx.lineTo(12 - sq * 0.4, -2);
      ctx.lineTo(-20, 10 - sq * 0.4);
    } else {
      ctx.moveTo(20, -14 + sq * 0.4);
      ctx.lineTo(-12 + sq * 0.4, -2);
      ctx.lineTo(20, 10 - sq * 0.4);
    }
    ctx.stroke();
  } else if (expr === "happy_relief") {
    const smileDrive = Math.max(0, Math.min(1, mouthOpen * 0.85 + 0.15));
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.bezierCurveTo(-8, -14 - smileDrive * 3, 10, -14 - smileDrive * 3, 16, 4);
    ctx.stroke();
    ctx.lineWidth = 6.5;
    const by = -28 - smileDrive * 4 - browBreath;
    ctx.beginPath();
    ctx.moveTo(-16, by + 2);
    ctx.quadraticCurveTo(0, by - 5, 16, by + 2);
    ctx.stroke();
  } else if (expr === "shock" || expr === "awe_gasp" || expr === "amazed_smile") {
    const isAmazed = expr === "amazed_smile";
    const isAwe = expr === "awe_gasp";
    ctx.lineWidth = 6.5;
    const rx = isAmazed ? 20 : isAwe ? 22 : 24;
    const ry = isAmazed ? 22 : isAwe ? 24 : 26;

    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = CHAR_INK;
    ctx.beginPath();
    ctx.moveTo(-rx, -4);
    ctx.bezierCurveTo(-rx, -4 - ry, rx * 0.92, -6 - ry, rx, -4);
    ctx.bezierCurveTo(rx, -4 + ry, -rx * 0.92, -2 + ry, -rx, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const px = lx * 0.55 + (isAmazed ? 0 : trembleX);
    const py = -2 + ly * 0.55 + (isAmazed ? 0 : trembleY);
    const pr = isAmazed ? 9.5 : isAwe ? 7.5 : 6.0;
    ctx.fillStyle = CHAR_INK;
    ctx.beginPath();
    ctx.moveTo(px - pr, py - 1);
    ctx.bezierCurveTo(px - pr, py - pr * 1.15, px + pr, py - pr * 1.15, px + pr, py - 1);
    ctx.bezierCurveTo(px + pr, py + pr * 1.05, px - pr, py + pr * 1.05, px - pr, py - 1);
    ctx.closePath();
    ctx.fill();

    if (isAmazed || isAwe) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px - pr * 0.55, py - pr * 0.65, 4.8, 4.8);
    }

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    if (isAwe) {
      if (side < 0) {
        ctx.moveTo(-20, -34);
        ctx.quadraticCurveTo(0, -49, 20, -36);
      } else {
        ctx.moveTo(-20, -32);
        ctx.quadraticCurveTo(0, -40, 20, -31);
      }
    } else if (isAmazed) {
      ctx.moveTo(-20, -34 - browBreath);
      ctx.quadraticCurveTo(0, -46 - browBreath, 20, -34 - browBreath);
    } else {
      ctx.moveTo(-22, -38);
      ctx.quadraticCurveTo(0, -50, 22, -38);
    }
    ctx.stroke();
  } else if (expr === "deadpan" || expr === "eager_grin" || expr === "angry_scowl" || expr === "sinister_grin") {
    const isEager = expr === "eager_grin";
    const isScowl = expr === "angry_scowl" || expr === "sinister_grin";
    const isSinister = expr === "sinister_grin";

    ctx.save();
    ctx.fillStyle = "#f2f4f8";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6;
    const lidY = isEager ? -9 : isSinister ? -5 : isScowl ? -4 : -6;
    ctx.beginPath();
    ctx.moveTo(-22, lidY);
    ctx.lineTo(22, lidY);
    ctx.bezierCurveTo(22, 16, -22, 16, -22, lidY);
    ctx.closePath();
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = CHAR_INK;
    const px = lx * 0.45;
    ctx.beginPath();
    ctx.moveTo(px - 10, lidY);
    ctx.lineTo(px + 10, lidY);
    ctx.bezierCurveTo(px + 9, 10, px - 9, 10, px - 10, lidY);
    ctx.closePath();
    ctx.fill();
    if (isEager || isSinister) {
      ctx.fillStyle = isSinister ? "#d8f4ff" : "#ffffff";
      ctx.fillRect(px - 4, lidY + 2, 4.2, 4.2);
    }
    ctx.restore();

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    if (isScowl) {
      const innerDown = side < 0 ? 7 : -7;
      ctx.moveTo(-23, lidY - innerDown * 0.5);
      ctx.lineTo(23, lidY + innerDown * 0.5);
    } else {
      ctx.moveTo(-23, lidY);
      ctx.lineTo(23, lidY);
    }
    ctx.stroke();

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    if (isScowl) {
      if (side < 0) {
        ctx.moveTo(-21, -29);
        ctx.lineTo(21, -13);
      } else {
        ctx.moveTo(21, -29);
        ctx.lineTo(-21, -13);
      }
    } else if (isEager) {
      if (side < 0) {
        ctx.moveTo(-19, -26);
        ctx.quadraticCurveTo(0, -37, 19, -28);
      } else {
        ctx.moveTo(-19, -24);
        ctx.quadraticCurveTo(0, -28, 19, -22);
      }
    } else {
      ctx.moveTo(-20, -25);
      ctx.lineTo(20, -25);
    }
    ctx.stroke();
  } else if (blink) {
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(-15 + lx * 0.4, -2 + ly * 0.4);
    ctx.lineTo(15 + lx * 0.4, -2 + ly * 0.4);
    ctx.stroke();
  } else {
    const eh = 13 + (isLive ? Math.sin(tL * 3.1) * 0.9 : 0);
    const cxE = lx;
    const cyE = -4 + ly;
    ctx.fillStyle = CHAR_INK;
    ctx.beginPath();
    ctx.moveTo(cxE - 9, cyE);
    ctx.bezierCurveTo(cxE - 9, cyE - eh, cxE + 9, cyE - eh, cxE + 9, cyE);
    ctx.bezierCurveTo(cxE + 8, cyE + eh * 0.95, cxE - 8, cyE + eh * 0.95, cxE - 9, cyE);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cxE - 4, cyE - eh * 0.55, 4.2, 4.2);

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    if (expr === "suspicious" || expr === "angry_panic" || expr === "furious_shout") {
      const slope = expr === "furious_shout" ? 16 : expr === "angry_panic" ? 13 : 6;
      if (side < 0) {
        ctx.moveTo(-21, -26);
        ctx.lineTo(19, -24 + slope);
      } else {
        ctx.moveTo(21, -26);
        ctx.lineTo(-19, -24 + slope);
      }
    } else if (expr === "warm_smirk") {
      if (side < 0) {
        ctx.moveTo(-16, -27 - browBreath * 0.4);
        ctx.quadraticCurveTo(0, -34 - browBreath * 0.4, 16, -27 - browBreath * 0.4);
      } else {
        ctx.moveTo(-16, -30 - browBreath * 0.4);
        ctx.quadraticCurveTo(0, -38 - browBreath * 0.4, 16, -29 - browBreath * 0.4);
      }
    } else if (expr === "nervous" || expr === "sad_plead") {
      if (side < 0) {
        ctx.moveTo(-19, -20 + browBreath * 0.6);
        ctx.lineTo(19, -32 - browBreath * 0.5);
      } else {
        ctx.moveTo(19, -20 + browBreath * 0.6);
        ctx.lineTo(-19, -32 - browBreath * 0.5);
      }
    } else {
      ctx.moveTo(-16, -26 + browBreath * 0.5);
      ctx.quadraticCurveTo(0, -30 + browBreath * 0.5, 16, -26 + browBreath * 0.5);
    }
    ctx.stroke();
  }
}

/**
 * Continuous 360° anatomical hairline height `y(alpha)` around the skull (`alpha ∈ [-PI, +PI]`),
 * where `alpha = 0` is center forehead, `±PI/2` are temples/sideburns, and `±PI` is the nape (`y ≈ +68`).
 */
function sampleContinuousHairlineY(cfg: ModernCharConfig, alpha: number): number {
  const absA = Math.abs(alpha);
  // 1. Forehead zone (|alpha| <= 1.08 rad ≈ ±62°)
  let frontY: number;
  if (cfg.hairStyle === "messy_crop" || cfg.hairStyle === "spiky_sweep" || cfg.hairStyle === "spiky_crown") {
    // Crisp graphic zigzag bangs anchored strictly to anatomical forehead longitude (wraps smoothly in 3D!)
    const u = (alpha + 1.08) / 2.16; // 0..1 across forehead
    const stops: [number, number][] = [
      [0.00, -40],
      [0.12, -56],
      [0.24, -48],
      [0.37, -59],
      [0.50, -47],
      [0.63, -59],
      [0.76, -48],
      [0.88, -56],
      [1.00, -40],
    ];
    frontY = -48;
    for (let i = 0; i < stops.length - 1; i++) {
      if (u >= stops[i][0] && u <= stops[i + 1][0]) {
        const k = (u - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
        frontY = lerpNum(stops[i][1], stops[i + 1][1], k);
        break;
      }
    }
  } else if (cfg.hairStyle === "side_part" || cfg.hairStyle === "scientist_part") {
    // Sleek asymmetric diagonal part
    const partDip = Math.exp(-Math.pow((alpha + 0.24) / 0.22, 2)) * -11;
    frontY = -51 + alpha * 3.5 + partDip + Math.pow(absA / 1.08, 2) * 10;
  } else {
    // Soft parted bangs for bob / long_hair / bun
    const centerPart = Math.exp(-Math.pow(alpha / 0.24, 2)) * -10;
    frontY = -50 + centerPart + Math.pow(absA / 1.08, 2) * 12;
  }

  if (absA <= 1.08) return frontY;

  // 2. Temple -> Sideburn -> Above-Ear curve (1.08..1.66 rad ≈ 62°..95°)
  if (absA <= 1.40) {
    const k = smoothstepRange(1.08, 1.40, absA);
    return lerpNum(-40, 6, k);
  }
  if (absA <= 1.68) {
    const k = smoothstepRange(1.40, 1.68, absA);
    return lerpNum(6, -12, k);
  }

  // 3. Behind-ear sweep down to back nape (1.68..2.22 rad ≈ 96°..127°)
  const backNapeY = cfg.hairStyle === "long_hair" || cfg.hairStyle === "bob" ? 112 : 68;
  if (absA <= 2.22) {
    const k = smoothstepRange(1.68, 2.22, absA);
    return lerpNum(-12, backNapeY, k);
  }

  // 4. Clean warm back nape (127°..180°, full hair drape for long_hair/bob)
  return backNapeY + Math.cos(absA) * 2.5;
}

/**
 * Continuous 360° exterior hair silhouette (crown crest, side part, bob/long crown, bun, beanie, cap)
 * with ZERO discrete `isProfile` / `isBack` mirror snaps!
 */
function drawContinuousHairExterior(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  theta: number
) {
  if (cfg.hairStyle === "scientist_bald" || cfg.balaclava) return;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absT = Math.abs(theta);

  if (cfg.hairStyle === "beanie") {
    const bCol = cfg.accentColor || "#d99b26";
    const bDark = shadeHex(bCol, 0.78);
    ctx.save();
    ctx.fillStyle = bCol;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.92;
    ctx.beginPath();
    ctx.moveTo(-104, -44);
    ctx.bezierCurveTo(-112, -108, -56, -142, 0, -138);
    ctx.bezierCurveTo(56, -142, 112, -108, 104, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bDark;
    ctx.beginPath();
    ctx.moveTo(-106, -46);
    ctx.bezierCurveTo(-52, -62, 52, -62, 106, -46);
    ctx.lineTo(102, -18);
    ctx.bezierCurveTo(48, -32, -48, -32, -102, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK * 0.85;
    for (const ribAlpha of [-0.72, -0.24, 0.24, 0.72]) {
      const phi = wrapAnglePi(theta + ribAlpha);
      if (Math.cos(phi) < 0.15) continue;
      const rx = 92 * Math.sin(phi);
      ctx.beginPath();
      ctx.moveTo(rx, -48);
      ctx.lineTo(rx - Math.sin(phi) * 3, -24);
      ctx.stroke();
    }

    const tuftAlpha = smoothstepRange(1.48, 1.05, absT);
    if (tuftAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = tuftAlpha;
      const tx = 66 * sinT;
      const tsx = Math.max(0.28, Math.pow(Math.max(0, cosT), 0.6));
      ctx.translate(tx, -22);
      ctx.scale(tsx, 1);
      ctx.fillStyle = cfg.hairColor;
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = INNER_INK * 1.1;
      ctx.beginPath();
      ctx.moveTo(-28, -2);
      ctx.bezierCurveTo(-34, 14, -20, 18, -8, 0);
      ctx.bezierCurveTo(4, 18, 22, 14, 28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (cfg.hairStyle === "commander_cap" || cfg.hairStyle === "guard_cap") {
    const capCol = cfg.hairStyle === "commander_cap" ? "#4a5d3b" : "#1c2436";
    ctx.save();
    ctx.fillStyle = capCol;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.9;
    ctx.beginPath();
    ctx.moveTo(-98, -48);
    ctx.bezierCurveTo(-92, -124, 92, -124, 98, -48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const visorVis = smoothstepRange(2.1, 1.35, absT);
    if (visorVis > 0.02) {
      const tipX = 118 * sinT;
      const span = 62 * Math.max(0.25, Math.abs(cosT)) + 16;
      ctx.fillStyle = "#141822";
      ctx.beginPath();
      ctx.moveTo(tipX - span, -52);
      ctx.lineTo(tipX + span, -48);
      ctx.bezierCurveTo(tipX + span * 0.8, -28, tipX - span * 0.8, -28, tipX - span, -44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (cfg.hairStyle === "side_part" || cfg.hairStyle === "scientist_part") {
    ctx.save();
    const shiftX = -10 * sinT;
    const partShift = 18 * sinT;
    ctx.fillStyle = cfg.hairColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.92;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-64 + shiftX, -94);
    ctx.lineTo(-16 + shiftX + partShift * 0.35, -120);
    ctx.lineTo(38 + shiftX + partShift * 0.25, -119);
    ctx.lineTo(64 + shiftX, -100);
    ctx.lineTo(42 + shiftX, -92);
    ctx.lineTo(-12 + shiftX, -88);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-64 + shiftX, -94);
    ctx.lineTo(-16 + shiftX + partShift * 0.35, -120);
    ctx.lineTo(38 + shiftX + partShift * 0.25, -119);
    ctx.lineTo(64 + shiftX, -100);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (cfg.hairStyle === "long_hair" || cfg.hairStyle === "bob" || cfg.hairStyle === "bun") {
    ctx.save();
    const shiftX = -8 * sinT;
    ctx.fillStyle = cfg.hairColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.95;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-88 + shiftX, -72);
    ctx.quadraticCurveTo(-80 + shiftX, -106, -54 + shiftX, -116);
    ctx.lineTo(-12 + shiftX, -124);
    ctx.lineTo(36 + shiftX, -122);
    ctx.quadraticCurveTo(72 + shiftX, -108, 86 + shiftX, -76);
    ctx.lineTo(20 + shiftX, -76);
    ctx.lineTo(-88 + shiftX, -72);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-88 + shiftX, -72);
    ctx.quadraticCurveTo(-80 + shiftX, -106, -54 + shiftX, -116);
    ctx.lineTo(-12 + shiftX, -124);
    ctx.lineTo(36 + shiftX, -122);
    ctx.quadraticCurveTo(72 + shiftX, -108, 86 + shiftX, -76);
    ctx.stroke();
    // Bun orbits smoothly on back of skull (`alpha = PI`) so it glides from crown-top -> back-of-head!
    if (cfg.hairStyle === "bun") {
      const bunX = -68 * sinT;
      const bunY = -126 + (1 - Math.abs(cosT)) * 10;
      ctx.beginPath();
      ctx.moveTo(bunX - 22, bunY + 14);
      ctx.bezierCurveTo(bunX - 26, bunY - 14, bunX + 26, bunY - 14, bunX + 22, bunY + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Signature stylized crown crest (spiky_sweep / spiky_crown / messy_crop):
  // Symmetric base crest that gently glides & foreshortens across 360° with ZERO 0°/180° flip!
  ctx.save();
  const shiftX = -10 * sinT;
  const tiltTip = 6 * sinT;
  ctx.fillStyle = cfg.hairColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK * 0.95;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(-86 + shiftX, -66);
  ctx.quadraticCurveTo(-84 + shiftX, -102, -52 + shiftX + tiltTip * 0.3, -118);
  ctx.lineTo(-36 + shiftX, -106);
  ctx.quadraticCurveTo(-4 + shiftX + tiltTip, -130, 30 + shiftX + tiltTip * 0.6, -122);
  ctx.lineTo(32 + shiftX, -106);
  ctx.quadraticCurveTo(64 + shiftX + tiltTip * 0.3, -112, 84 + shiftX, -66);
  ctx.lineTo(16 + shiftX, -68);
  ctx.lineTo(-86 + shiftX, -66);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-86 + shiftX, -66);
  ctx.quadraticCurveTo(-84 + shiftX, -102, -52 + shiftX + tiltTip * 0.3, -118);
  ctx.lineTo(-36 + shiftX, -106);
  ctx.quadraticCurveTo(-4 + shiftX + tiltTip, -130, 30 + shiftX + tiltTip * 0.6, -122);
  ctx.lineTo(32 + shiftX, -106);
  ctx.quadraticCurveTo(64 + shiftX + tiltTip * 0.3, -112, 84 + shiftX, -66);
  ctx.stroke();
  ctx.restore();
}

/**
 * True Continuous 360° Parametric 2.5D Head Renderer (`theta ∈ [-PI, +PI]`):
 *  - ZERO 7.5° quantization
 *  - ZERO ±20° mirroring snap across midline
 *  - ZERO discrete topology pops at 82.5° / 101.25° / 161.25°
 * Every contour, ear, hairline/bangs, eye, brow, nose, mouth, beard/stubble, glasses & crown tuft
 * interpolates smoothly like a real 3D cartoon head while preserving 100% crisp 2D Bézier ink art!
 */
function drawContinuousHeadNode(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  neckX: number,
  neckY: number,
  headTilt: number,
  headShiftX: number,
  thetaRaw: number,
  expr: ModernExpr,
  blink: boolean,
  mouthOpen: number,
  lookX: number,
  lookY: number,
  sweat: boolean,
  tears: boolean,
  liveT: number | null,
  omitNeck = false,
  cameraPitch = 0,
  mouthShape?: MouthShape
) {
  const theta = wrapAnglePi(thetaRaw);
  const a = Math.abs(theta); // 0..PI continuous radians
  const dir = theta >= 0 ? 1 : -1;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const sinA = Math.sin(a);
  const profW = sinA * sinA; // Smooth C1 bell: 0 at 0° & 180°, 1 at 90°
  const noseBump = smoothstepRange(1.06, 1.46, a) * (1 - smoothstepRange(1.68, 2.06, a));

  const hi = Math.max(0, cameraPitch);
  const lo = Math.max(0, -cameraPitch);
  const sc = (cfg.headScale ?? 1.0) * (1 + hi * 0.16 - lo * 0.05);

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. NECK NODE
  if (!omitNeck) {
    ctx.save();
    ctx.translate(neckX + headShiftX * 14, neckY);
    ctx.rotate(headTilt);
    ctx.scale(sc, sc);
    ctx.fillStyle = shadeHex(cfg.skin, 0.90);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.9;
    ctx.beginPath();
    ctx.moveTo(-24, 16);
    ctx.lineTo(-22, -26);
    ctx.lineTo(24, -26);
    ctx.bezierCurveTo(26, -8, 28, 6, 26, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. HEAD PIVOT (centered above neck joint)
  ctx.translate(neckX + headShiftX * 14, neckY);
  ctx.rotate(headTilt);
  ctx.scale(sc, sc);
  ctx.translate(0, -112);

  // Back hair drape for bob / long_hair (shifts smoothly behind skull!)
  if (cfg.hairStyle === "long_hair" || cfg.hairStyle === "bob") {
    const hDrop = cfg.hairStyle === "long_hair" ? 138 : 88;
    const dShift = -10 * sinT;
    ctx.fillStyle = cfg.hairColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.beginPath();
    ctx.moveTo(-102 + dShift, -20);
    ctx.bezierCurveTo(-120 + dShift, 40, -114 + dShift, hDrop - 12, -88 + dShift, hDrop);
    ctx.lineTo(88 + dShift, hDrop - 4);
    ctx.bezierCurveTo(114 + dShift, hDrop - 24, 112 + dShift, 34, 100 + dShift, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Continuous 360° ear coordinates (`alpha = ±102° = ±1.78 rad`)
  const earY = (6 + profW * 4) - hi * 20 + lo * 16;
  const ears = ([-1, 1] as const).map((side) => {
    const phi = wrapAnglePi(theta + side * 1.78);
    const ex = 94 * Math.sin(phi);
    const ez = Math.cos(phi); // > 0 = front/side of head, < 0 = tucked behind head
    const outDir = Math.sin(phi) >= 0 ? 1 : -1;
    return { side, ex, ez, outDir };
  });

  const drawEarShape = (ex: number, ez: number, outDir: number, inFront: boolean) => {
    const vis = inFront ? 1 : smoothstepRange(-0.72, -0.05, ez);
    if (vis <= 0.02) return;
    const wEar = inFront ? 19 + ez * 5 : 22 * vis;
    // Direction ear protrudes outward (when on left side, protrudes left; when on right side, protrudes right; when near center in profile, faces away from nose `-dir`)
    const sideBlend = Math.abs(ex) > 22 ? outDir : -dir;
    ctx.save();
    ctx.fillStyle = cfg.balaclava ? "#1e202c" : shadeSkinHex(cfg.skin, inFront ? 0.925 : 0.905);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.85;
    ctx.beginPath();
    ctx.moveTo(ex - sideBlend * 4, earY - 21);
    ctx.bezierCurveTo(
      ex + sideBlend * wEar,
      earY - 23,
      ex + sideBlend * (wEar + 2),
      earY + 23,
      ex - sideBlend * 4,
      earY + 21
    );
    if (inFront) {
      ctx.bezierCurveTo(
        ex - sideBlend * 11,
        earY + 12,
        ex - sideBlend * 11,
        earY - 12,
        ex - sideBlend * 4,
        earY - 21
      );
    } else {
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    if (inFront) {
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = INNER_INK;
      ctx.beginPath();
      ctx.moveTo(ex + sideBlend * 2, earY - 9);
      ctx.bezierCurveTo(
        ex + sideBlend * (wEar * 0.54),
        earY - 6,
        ex + sideBlend * (wEar * 0.54),
        earY + 10,
        ex + sideBlend * 1,
        earY + 9
      );
      ctx.stroke();
    }
    ctx.restore();
  };

  // Draw far / silhouette ears BEHIND head (`ez < 0.16`)
  for (const e of ears) {
    if (e.ez < 0.16) drawEarShape(e.ex, e.ez, e.outDir, false);
  }

  // ---- UNIFIED CONTINUOUS 360° BÉZIER HEAD SILHOUETTE (100% symmetric at 0° & 180°!) ----
  const topX = dir * (-10 * profW);
  const topY = -114;
  const fhX = dir * lerpNum(91, 74, profW);
  const fhY = lerpNum(-46, -48, profW);
  const brX = dir * lerpNum(96, 84, profW);
  const brY = -14;
  const ntX = dir * (lerpNum(95, 86, profW) + noseBump * 19);
  const ntY = 6;
  const nbX = dir * lerpNum(93, 84, profW);
  const nbY = 20;
  const jwX = dir * lerpNum(86, 82, profW);
  const jwY = lerpNum(52, 54, profW);
  const chX = dir * (20 * profW);
  const chY = lerpNum(96, 92, profW);
  const bjX = dir * lerpNum(-86, -44, profW);
  const bjY = lerpNum(52, 76, profW);
  const bcX = dir * lerpNum(-96, -108, profW);
  const bcY = lerpNum(-14, 10, profW);
  const buX = dir * lerpNum(-91, -96, profW);
  const buY = lerpNum(-46, -56, profW);

  const headPath = () => {
    ctx.beginPath();
    // Crown top -> Forehead
    ctx.moveTo(topX, topY);
    ctx.bezierCurveTo(
      topX + dir * lerpNum(54, 48, profW),
      -114,
      fhX + dir * lerpNum(4, -6, profW),
      lerpNum(-82, -88, profW),
      fhX,
      fhY
    );
    // Forehead -> Brow bridge
    ctx.bezierCurveTo(
      lerpNum(fhX, brX, 0.45) + dir * lerpNum(3, 0, profW),
      lerpNum(fhY, brY, 0.45),
      lerpNum(fhX, brX, 0.78) + dir * lerpNum(2, 0, profW),
      lerpNum(fhY, brY, 0.78),
      brX,
      brY
    );
    // Brow -> Nose Tip (smooth curve when noseBump = 0, crisp stylized profile nose when noseBump -> 1)
    ctx.bezierCurveTo(
      lerpNum(brX, ntX, 0.45),
      lerpNum(brY, ntY, 0.45),
      lerpNum(brX, ntX, 0.82),
      lerpNum(brY, ntY, 0.82),
      ntX,
      ntY
    );
    // Nose Tip -> Nose Base / Upper Lip
    ctx.bezierCurveTo(
      ntX + dir * (noseBump * 2),
      lerpNum(ntY, nbY, 0.55),
      nbX + dir * (noseBump * 10),
      nbY,
      nbX,
      nbY
    );
    // Nose Base -> Lower Cheek / Jaw Corner
    ctx.bezierCurveTo(
      lerpNum(nbX, jwX, 0.4),
      lerpNum(nbY, jwY, 0.4),
      lerpNum(nbX, jwX, 0.75),
      lerpNum(nbY, jwY, 0.75),
      jwX,
      jwY
    );
    // Jaw Corner -> Chin Bottom
    ctx.bezierCurveTo(
      jwX - dir * lerpNum(6, 4, profW),
      lerpNum(80, 82, profW),
      chX + dir * lerpNum(42, 34, profW),
      lerpNum(96, 92, profW),
      chX,
      chY
    );
    // Chin Bottom -> Back Jaw / Nape Corner
    ctx.bezierCurveTo(
      lerpNum(chX - dir * 42, chX - dir * 22, profW),
      lerpNum(96, 88, profW),
      lerpNum(bjX + dir * 6, bjX + dir * 18, profW),
      lerpNum(80, 80, profW),
      bjX,
      bjY
    );
    // Back Jaw -> Back Cranium Mid
    ctx.bezierCurveTo(
      lerpNum(bjX - dir * 10, bcX - dir * 4, profW),
      lerpNum(26, 56, profW),
      bcX,
      lerpNum(6, 34, profW),
      bcX,
      bcY
    );
    // Back Cranium Mid -> Upper Back Skull
    ctx.bezierCurveTo(
      bcX,
      lerpNum(-30, -20, profW),
      buX - dir * lerpNum(4, 10, profW),
      lerpNum(-38, -42, profW),
      buX,
      buY
    );
    // Upper Back Skull -> Crown Top
    ctx.bezierCurveTo(
      buX - dir * lerpNum(4, -8, profW),
      lerpNum(-82, -92, profW),
      topX - dir * lerpNum(54, 48, profW),
      -114,
      topX,
      topY
    );
    ctx.closePath();
  };

  // Fill continuous painterly face skin volume
  headPath();
  if (cfg.balaclava) {
    ctx.fillStyle = "#1e202c";
  } else {
    const lx = 22 * sinT;
    const grad = ctx.createRadialGradient(lx, -22, 18, 0, 7, 136);
    grad.addColorStop(0.0, shadeSkinHex(cfg.skin, 1.04));
    grad.addColorStop(0.54, cfg.skin);
    grad.addColorStop(0.82, shadeSkinHex(cfg.skin, 0.91));
    grad.addColorStop(1.0, shadeSkinHex(cfg.skin, 0.79));
    ctx.fillStyle = grad;
  }
  ctx.fill();

  // ---- CLIP ALL INTERIOR HEAD DETAILS (chin wash, beard/stubble, balaclava, facial features, 360° hairline!) ----
  ctx.save();
  ctx.clip();

  if (!cfg.balaclava) {
    const chinWash = ctx.createLinearGradient(0, 32, 0, 102);
    chinWash.addColorStop(0.0, "rgba(118, 52, 46, 0.0)");
    chinWash.addColorStop(0.59, "rgba(118, 52, 46, 0.065)");
    chinWash.addColorStop(1.0, "rgba(86, 36, 42, 0.17)");
    ctx.fillStyle = chinWash;
    ctx.fillRect(-130, 26, 260, 90);
  }

  // Balaclava smooth 360° eye window cutout
  if (cfg.balaclava) {
    const cosM = Math.cos(theta);
    if (cosM > -0.15) {
      const bx = 74 * sinT;
      const bsx = Math.max(0.24, Math.pow(Math.max(0, cosM), 0.68));
      const traceCutout = () => {
        ctx.beginPath();
        ctx.moveTo(bx - 64 * bsx, -22);
        ctx.bezierCurveTo(bx - 38 * bsx, -44, bx + 38 * bsx, -44, bx + 64 * bsx, -22);
        ctx.bezierCurveTo(bx + 68 * bsx, 2, bx + 44 * bsx, 18, bx, 16);
        ctx.bezierCurveTo(bx - 44 * bsx, 18, bx - 68 * bsx, 2, bx - 64 * bsx, -22);
        ctx.closePath();
      };
      traceCutout();
      ctx.fillStyle = cfg.skin;
      ctx.fill();
      traceCutout();
      ctx.strokeStyle = "#0e0f17";
      ctx.lineWidth = 5.5;
      ctx.stroke();
    }
  }

  // Continuous 360° stubble / beard (projected on front jaw hemisphere so nape stays clean at 180°!)
  const facePitchY = hi * 30 - lo * 26;
  const facePitchScaleY = 1 - hi * 0.14 - lo * 0.05;
  if (!cfg.balaclava && cfg.stubble && cfg.stubble !== "none") {
    if (cfg.stubble === "beard") {
      // Beard wraps smoothly around front jaw |alpha| <= 1.52 rad (±87°, ending cleanly at the ear!)
      const frontHemVis = smoothstepRange(2.38, 1.88, a);
      if (frontHemVis > 0.02) {
        ctx.save();
        ctx.fillStyle = cfg.hairColor;
        ctx.beginPath();
        const bSteps = 32;
        let started = false;
        let firstX = 0;
        let lastX = 0;
        for (let i = 0; i <= bSteps; i++) {
          const phi = -Math.PI * 0.5 + (i / bSteps) * Math.PI;
          const alpha = wrapAnglePi(phi - theta);
          if (Math.abs(alpha) > 1.54) continue;
          const px = 114 * Math.sin(phi);
          const cheekY = 22 + Math.cos(alpha) * 14 + facePitchY * 0.6;
          if (!started) {
            ctx.moveTo(px, cheekY);
            firstX = px;
            started = true;
          } else {
            ctx.lineTo(px, cheekY);
          }
          lastX = px;
        }
        if (started) {
          ctx.lineTo(lastX, 118);
          ctx.lineTo(firstX, 118);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (cfg.stubble === "light") {
      ctx.fillStyle = "rgba(52, 32, 41, 0.72)";
      const count = 18;
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        const alpha = -1.25 + u * 2.5;
        const phi = wrapAnglePi(theta + alpha);
        if (Math.cos(phi) < 0.12) continue;
        const sx = 90 * Math.sin(phi);
        const curveY = 64 + Math.cos(alpha * 1.2) * 20 + facePitchY * 0.5;
        const jx = ((i * 29) % 7) - 3;
        const jy = ((i * 19) % 7) - 3;
        ctx.fillRect(sx + jx, curveY + jy, 4.0, 4.0);
        if (i % 2 === 0) {
          ctx.fillRect(sx + jx * 0.6, curveY - 10 + jy, 3.2, 3.2);
        }
      }
    } else if (cfg.stubble === "full") {
      const frontHemVis = smoothstepRange(2.35, 1.85, a);
      if (frontHemVis > 0.02) {
        ctx.save();
        ctx.fillStyle = "rgba(44, 30, 38, 0.28)";
        ctx.beginPath();
        const bSteps = 24;
        let started = false;
        let firstX = 0;
        let lastX = 0;
        for (let i = 0; i <= bSteps; i++) {
          const phi = -Math.PI * 0.5 + (i / bSteps) * Math.PI;
          const alpha = wrapAnglePi(phi - theta);
          if (Math.abs(alpha) > 1.62) continue;
          const px = 114 * Math.sin(phi);
          const sy = 30 + Math.cos(alpha * 1.3) * 8 + facePitchY * 0.5;
          if (!started) {
            ctx.moveTo(px, sy);
            firstX = px;
            started = true;
          } else {
            ctx.lineTo(px, sy);
          }
          lastX = px;
        }
        if (started) {
          ctx.lineTo(lastX, 114);
          ctx.lineTo(firstX, 114);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = "rgba(32, 20, 28, 0.72)";
        ctx.lineCap = "round";
        const rows = [
          { yOff: 44, count: 22, len: 5.5, lw: 3.4 },
          { yOff: 58, count: 26, len: 6.2, lw: 3.8 },
          { yOff: 72, count: 24, len: 6.8, lw: 4.0 },
          { yOff: 84, count: 16, len: 6.0, lw: 3.8 },
        ];
        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          ctx.lineWidth = row.lw;
          for (let i = 0; i < row.count; i++) {
            const u = i / Math.max(1, row.count - 1);
            const alpha = -1.35 + u * 2.7;
            const phi = wrapAnglePi(theta + alpha);
            if (Math.cos(phi) < 0.14) continue;
            const sx = 92 * Math.sin(phi);
            const sy = row.yOff + Math.cos(alpha) * (r < 2 ? 10 : 14) + facePitchY * 0.5;
            // Clean mouth breathing pocket anchored around alpha = 0!
            if (Math.abs(alpha) < 0.36 && sy > 40 + facePitchY * 0.5 && sy < 66 + facePitchY * 0.5) continue;
            const jx = (((i * 37 + r * 17) % 9) - 4) * 1.0;
            const jy = (((i * 23 + r * 31) % 7) - 3) * 0.9;
            ctx.beginPath();
            ctx.moveTo(sx + jx, sy + jy);
            ctx.lineTo(sx + jx + Math.sin(phi) * 1.8, sy + jy + row.len);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
  }

  // ---- CONTINUOUS 360° FACIAL FEATURES (INSIDE HEAD CLIP — ZERO CHEEK OVERFLOW OR POP!) ----
  const faceY = 2 + facePitchY;

  // 1. Interior 3/4 angular nose (cross-fades cleanly out over 54°..69° right as profile silhouette nose emerges!)
  if (!cfg.balaclava) {
    const noseAlpha = smoothstepRange(1.20, 0.94, a);
    if (noseAlpha > 0.02) {
      const nx = 72 * sinT;
      const hook = 15 * sinT; // Exact 0 at 0°, smoothly extends to ±13 at 3/4!
      ctx.save();
      ctx.globalAlpha = noseAlpha;
      ctx.translate(nx, faceY);
      ctx.scale(1, facePitchScaleY);
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = INNER_INK * 1.18;
      ctx.beginPath();
      ctx.moveTo(hook * 0.18, -8);
      ctx.lineTo(hook, 12);
      ctx.lineTo(hook * 0.12, 17);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Per-Eye Spherical Projection (Left & Right eyes glide smoothly around skull curvature!)
  const projectedEyes: Array<{ side: -1 | 1; ex: number; sx: number; cosP: number }> = [];
  for (const side of [-1, 1] as const) {
    if (cfg.balaclava && cosT <= -0.12) continue;
    const alphaEye = side * 0.53; // ±30.4°
    const phi = wrapAnglePi(theta + alphaEye);
    const cosP = Math.cos(phi);
    if (cosP <= -0.06) continue;
    const ex = 68 * Math.sin(phi);
    const sx = Math.max(0.12, Math.pow(Math.max(0, cosP), 0.68));
    const eAlpha = smoothstepRange(-0.06, 0.10, cosP);
    projectedEyes.push({ side, ex, sx, cosP });

    ctx.save();
    ctx.globalAlpha = eAlpha;
    ctx.translate(ex, faceY);
    ctx.scale(sx, facePitchScaleY);
    drawSingleEyeAndBrow(ctx, side, expr, blink, mouthOpen, lookX, lookY, liveT);
    ctx.restore();
  }

  // 3. Mouth Spherical Projection (glides smoothly from front -> 3/4 -> profile front lip!)
  if (!cfg.balaclava) {
    const cosM = Math.cos(theta);
    if (cosM > -0.15) {
      const mAlpha = smoothstepRange(-0.15, 0.06, cosM);
      const mx = 74 * sinT;
      const msx = Math.max(0.32, Math.pow(Math.max(0, cosM), 0.62));
      ctx.save();
      ctx.globalAlpha = mAlpha;
      ctx.translate(mx, faceY);
      ctx.scale(msx, facePitchScaleY);
      drawMouthNode(ctx, expr, mouthOpen, liveT, mouthShape);
      ctx.restore();
    }
  } else if (expr === "shock" || expr === "awe_gasp" || expr === "happy_relief" || expr === "eager_grin") {
    const cosM = Math.cos(theta);
    if (cosM > 0.05) {
      const mx = 74 * sinT;
      const msx = Math.max(0.32, Math.pow(cosM, 0.62));
      ctx.save();
      ctx.translate(mx, faceY);
      ctx.scale(msx, facePitchScaleY);
      ctx.strokeStyle = "rgba(130, 150, 198, 0.34)";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      if (expr === "happy_relief" || expr === "eager_grin") {
        ctx.moveTo(-20, 40);
        ctx.bezierCurveTo(-4, 54, 16, 54, 28, 38);
      } else {
        ctx.moveTo(-14, 46);
        ctx.bezierCurveTo(-4, 38, 10, 38, 18, 46);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Optional Continuous 360° Glasses / Sunglasses (lenses + nose bridge + temple arms to ears!)
  if (cfg.glasses || cfg.sunglasses) {
    ctx.save();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6;
    if (cfg.sunglasses) ctx.fillStyle = "rgba(18, 22, 34, 0.88)";
    for (const pe of projectedEyes) {
      if (pe.cosP < 0.08) continue;
      ctx.save();
      ctx.translate(pe.ex, faceY);
      ctx.scale(pe.sx, facePitchScaleY);
      ctx.beginPath();
      ctx.moveTo(-24, -14);
      ctx.lineTo(24, -14);
      ctx.bezierCurveTo(28, 12, 18, 22, 0, 22);
      ctx.bezierCurveTo(-18, 22, -28, 12, -24, -14);
      ctx.closePath();
      if (cfg.sunglasses) ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Temple arm back to matching ear when side of head is visible
      const ear = ears.find((e) => e.side === pe.side);
      if (ear && ear.ez > 0.20) {
        const edgeX = pe.ex + pe.side * 22 * pe.sx;
        ctx.beginPath();
        ctx.moveTo(edgeX, faceY - 4 * facePitchScaleY);
        ctx.lineTo(ear.ex, earY - 4);
        ctx.stroke();
      }
    }
    if (projectedEyes.length === 2 && projectedEyes[0].cosP > 0.14 && projectedEyes[1].cosP > 0.14) {
      const lEdge = projectedEyes[0].ex + 22 * projectedEyes[0].sx;
      const rEdge = projectedEyes[1].ex - 22 * projectedEyes[1].sx;
      ctx.beginPath();
      ctx.moveTo(lEdge, faceY - 4 * facePitchScaleY);
      ctx.quadraticCurveTo((lEdge + rEdge) * 0.5, faceY - 8 * facePitchScaleY, rEdge, faceY - 4 * facePitchScaleY);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. Continuous 360° Interior Hair Cap, Bangs, Sideburns & Back-of-Head Hair!
  if (!cfg.balaclava && cfg.hairStyle !== "scientist_bald" && cfg.hairStyle !== "beanie") {
    ctx.save();
    const hairPitchScaleY = hi > 0.01 ? 1 + hi * 0.42 : lo > 0.01 ? Math.max(0.68, 1 - lo * 0.28) : 1;
    ctx.shadowColor = "rgba(62, 26, 32, 0.22)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 1.0;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = cfg.hairColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.78;
    ctx.lineJoin = "round";

    const hSteps = 56;
    ctx.beginPath();
    ctx.moveTo(-125, -135);
    ctx.lineTo(125, -135);
    for (let i = hSteps; i >= 0; i--) {
      const phi = -Math.PI * 0.5 + (i / hSteps) * Math.PI;
      const x = 114 * Math.sin(phi);
      const alpha = wrapAnglePi(phi - theta);
      const rawY = sampleContinuousHairlineY(cfg, alpha);
      const y = -108 + (rawY + 108) * hairPitchScaleY;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.stroke();

    // Subtle warm crown sheen
    const crownGlow = ctx.createRadialGradient(-12 + sinT * 14, -88, 10, 0, -82, 86);
    crownGlow.addColorStop(0.0, "rgba(255, 224, 196, 0.105)");
    crownGlow.addColorStop(0.65, "rgba(255, 224, 196, 0.032)");
    crownGlow.addColorStop(1.0, "rgba(255, 224, 196, 0.0)");
    ctx.fillStyle = crownGlow;
    ctx.fillRect(-120, -130, 240, 96);
    ctx.restore();
  }

  // Subtle underside jaw shadow plane on dramatic low-angle shots
  if (lo > 0.25 && !cfg.balaclava) {
    ctx.fillStyle = "rgba(43, 30, 77, 0.20)";
    ctx.beginPath();
    ctx.moveTo(-92, 66);
    ctx.bezierCurveTo(-20, 78 - lo * 14, 20, 78 - lo * 14, 92, 66);
    ctx.lineTo(96, 114);
    ctx.lineTo(-96, 114);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore(); // end head clip

  // Bold outer head silhouette ink (drawn cleanly over clipped features!)
  headPath();
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();

  // Exterior hair crown / bun / beanie / cap
  const hairSway = liveT !== null ? Math.sin(liveT * 2.4 + 0.7) * 0.024 : 0;
  ctx.save();
  if (hairSway !== 0) {
    ctx.translate(0, -82);
    ctx.rotate(hairSway);
    ctx.translate(0, 82);
  }
  if (hi > 0.01) {
    ctx.translate(0, hi * 14);
    ctx.scale(1 + hi * 0.05, 1 + hi * 0.14);
  }
  drawContinuousHairExterior(ctx, cfg, theta);
  ctx.restore();

  // Draw near ear(s) IN FRONT of head silhouette (`ez >= 0.16`)
  for (const e of ears) {
    if (e.ez >= 0.16) drawEarShape(e.ex, e.ez, e.outDir, true);
  }

  // Optional Sweat Drop anchored to temple longitude (`alpha = +0.92 rad`)
  if (sweat) {
    const phiS = wrapAnglePi(theta + 0.92);
    const cosS = Math.cos(phiS);
    if (cosS > 0.05) {
      const sx = 86 * Math.sin(phiS);
      const sy = -44 + (liveT !== null ? Math.sin(liveT * 4.5) * 3.5 : 0);
      ctx.save();
      ctx.globalAlpha = smoothstepRange(0.05, 0.25, cosS);
      ctx.fillStyle = "#8ce4ff";
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 16);
      ctx.bezierCurveTo(sx + 13, sy + 2, sx + 11, sy + 18, sx, sy + 18);
      ctx.bezierCurveTo(sx - 11, sy + 18, sx - 13, sy + 2, sx, sy - 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Optional Tears anchored below each visible eye
  if (tears) {
    ctx.save();
    ctx.fillStyle = "rgba(130, 212, 255, 0.88)";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 3.8;
    for (const pe of projectedEyes) {
      if (pe.cosP < 0.15) continue;
      const tx = pe.ex;
      const ty = faceY + 18 * facePitchScaleY;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.bezierCurveTo(tx + 9 * pe.sx, ty + 16, tx + 7 * pe.sx, ty + 28, tx, ty + 28);
      ctx.bezierCurveTo(tx - 7 * pe.sx, ty + 28, tx - 9 * pe.sx, ty + 16, tx, ty);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore(); // end head pivot
}

/** Modular Head & Face Node (100% Bézier silhouette + modular hair, eyes, mouth sub-nodes!) */
function drawHeadNode(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  neckX: number,
  neckY: number,
  headTilt: number,
  headShiftX: number,
  isProfile: boolean,
  isBack: boolean,
  turn34: number,
  expr: ModernExpr,
  blink: boolean,
  mouthOpen: number,
  lookX: number,
  lookY: number,
  sweat: boolean,
  tears: boolean,
  liveT: number | null,
  neckAngle?: number,
  omitNeck = false,
  halfFace45 = false,
  flipHeadX = false,
  cameraPitch = 0,
  isBack34 = false,
  backT = 0.5,
  hasContinuousYaw = false,
  mouthShape?: MouthShape
) {
  const hi = Math.max(0, cameraPitch);
  const lo = Math.max(0, -cameraPitch);
  // Perspective scale: head looms closer/bigger on high top-down, slightly smaller/receding on low worm's-eye!
  const sc = (cfg.headScale ?? 1.0) * (1 + hi * 0.16 - lo * 0.05);

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const hasSeparateNeck = neckAngle !== undefined;
  const nAng = neckAngle ?? headTilt;
  const neckLen = hasSeparateNeck ? 42 : 0;

  // 1. NECK NODE — skipped when caller already sandwiched drawNeckNode between lower & upper jacket layers!
  if (!omitNeck) {
    ctx.save();
    ctx.translate(neckX + headShiftX * 14, neckY);
    ctx.rotate(nAng);
    ctx.scale(sc, sc);
    ctx.fillStyle = shadeHex(cfg.skin, 0.90);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.9;
    ctx.beginPath();
    if (hasSeparateNeck) {
      ctx.moveTo(-24, 18);
      ctx.lineTo(-20, -neckLen - 14);
      ctx.lineTo(22, -neckLen - 14);
      ctx.bezierCurveTo(25, -neckLen * 0.4, 27, 4, 25, 18);
    } else {
      ctx.moveTo(-24, 16);
      ctx.lineTo(-22, -26);
      ctx.lineTo(24, -26);
      ctx.bezierCurveTo(26, -8, 28, 6, 26, 16);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. INDEPENDENT HEAD NODE — pivoted at the TOP END of the spine-aligned neck!
  const headPivotX = neckX + headShiftX * 14 + Math.sin(nAng) * neckLen * sc;
  const headPivotY = neckY - Math.cos(nAng) * neckLen * sc;
  ctx.translate(headPivotX, headPivotY);
  ctx.rotate(headTilt);
  ctx.scale(sc, sc);
  if (flipHeadX) ctx.scale(-1, 1);

  // Head center sits cleanly ABOVE the upper neck joint
  ctx.translate(0, hasSeparateNeck ? -84 : -112);

  // Back hair drape for bob/long_hair
  if (cfg.hairStyle === "long_hair" || cfg.hairStyle === "bob") {
    const hDrop = cfg.hairStyle === "long_hair" ? 138 : 88;
    ctx.fillStyle = cfg.hairColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.beginPath();
    ctx.moveTo(-104, -20);
    ctx.bezierCurveTo(-124, 40, -116, hDrop - 12, -88, hDrop);
    ctx.lineTo(86, hDrop - 8);
    ctx.bezierCurveTo(108, hDrop - 30, 108, 30, 94, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // ---- BACK 3/4 OVER-THE-SHOULDER VIEW (~101°..161°, smoothly parameterized by backT 0..1!) ----
  if (isBack34) {
    // Far cheek recedes smoothly as head turns from 101° (backT=0) toward 161° dead-back (backT=1)
    const cheekPull = backT * 14;
    ctx.fillStyle = cfg.balaclava ? "#1e202c" : cfg.skin;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.beginPath();
    ctx.moveTo(42, -56);
    ctx.bezierCurveTo(92 - cheekPull * 0.4, -48, 102 - cheekPull * 0.7, -12, 106 - cheekPull, 6);
    ctx.lineTo(94 - cheekPull * 0.6, 18);
    ctx.bezierCurveTo(92 - cheekPull * 0.5, 54, 72 - cheekPull * 0.3, 86, 26, 94);
    ctx.bezierCurveTo(-24, 98, -74, 84, -96, 44);
    ctx.bezierCurveTo(-116, -8, -104, -92, -34, -114);
    ctx.bezierCurveTo(22, -124, 74, -94, 86, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle peeking far eyebrow & eye corner (smoothly tucks away past backT > 0.58!)
    if (!cfg.balaclava && backT < 0.58) {
      const eShift = backT * 14;
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(74 + eShift * 0.3, -16);
      ctx.quadraticCurveTo(86 + eShift * 0.2, -20, 96 - eShift * 0.3, -13);
      ctx.stroke();
      ctx.fillStyle = CHAR_INK;
      ctx.beginPath();
      ctx.moveTo(86 + eShift * 0.1, -3);
      ctx.bezierCurveTo(92, -4, 94, 4, 88, 6);
      ctx.bezierCurveTo(82, 5, 81, -2, 86 + eShift * 0.1, -3);
      ctx.fill();
    }

    // Far ear begins peeking on +X outer edge as head approaches dead-back (backT > 0.62)
    if (backT > 0.62 && !cfg.balaclava) {
      const fAmt = (backT - 0.62) / 0.38;
      ctx.fillStyle = cfg.skin;
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = OUTER_INK * 0.85;
      ctx.beginPath();
      ctx.moveTo(92, -12);
      ctx.bezierCurveTo(96 + fAmt * 26, -18, 96 + fAmt * 28, 22, 92, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Main swept back-of-head hair mass expanding smoothly from ~58% (backT=0) to ~94% (backT=1)
    if (!cfg.balaclava && cfg.hairStyle !== "scientist_bald") {
      const hairEdgeX = 10 + backT * 74;
      ctx.fillStyle = cfg.hairColor;
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = OUTER_INK;
      ctx.beginPath();
      ctx.moveTo(64 + backT * 28, -54);
      ctx.bezierCurveTo(hairEdgeX + 24, -22, hairEdgeX + 8, 12, hairEdgeX, 68);
      ctx.bezierCurveTo(-18, 78, -68, 72, -96, 42);
      ctx.bezierCurveTo(-116, -8, -104, -92, -34, -114);
      ctx.bezierCurveTo(22, -124, 68 + backT * 20, -94, 64 + backT * 28, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Prominent near ear sliding smoothly from center-right (backT=0) toward outer-left edge (backT=1)!
      const nEarX = 28 - backT * 116;
      const nEarY = 4 - hi * 18 + lo * 14;
      ctx.fillStyle = cfg.skin;
      ctx.lineWidth = OUTER_INK * 0.85;
      ctx.beginPath();
      ctx.moveTo(nEarX + 4, nEarY - 16);
      ctx.bezierCurveTo(nEarX - 24, nEarY - 20, nEarX - 26, nEarY + 24, nEarX + 4, nEarY + 22);
      ctx.bezierCurveTo(nEarX + 14, nEarY + 14, nEarX + 14, nEarY - 8, nEarX + 4, nEarY - 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = INNER_INK;
      ctx.beginPath();
      ctx.moveTo(nEarX - 2, nEarY - 6);
      ctx.bezierCurveTo(nEarX - 12, nEarY - 4, nEarX - 12, nEarY + 10, nEarX - 2, nEarY + 11);
      ctx.stroke();

      drawStylizedHairExterior(ctx, cfg, false, true);
    }
    ctx.restore();
    return;
  }

  // ---- BACK VIEW ----
  if (isBack) {
    // Left & right stylized Bézier ears peeking cleanly from back of head
    for (const side of [-1, 1]) {
      ctx.fillStyle = cfg.skin;
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = OUTER_INK * 0.85;
      ctx.beginPath();
      ctx.moveTo(side * 96, -14);
      ctx.bezierCurveTo(side * 124, -22, side * 126, 22, side * 98, 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Asymmetric Bézier back-of-head silhouette (curved crown tapering into neat angular jawline/nape)
    const backHeadPath = () => {
      ctx.beginPath();
      ctx.moveTo(-98, -22);
      ctx.bezierCurveTo(-104, -92, -52, -114, 0, -114);
      ctx.bezierCurveTo(54, -114, 104, -90, 98, -20);
      ctx.lineTo(86, 54);
      ctx.bezierCurveTo(64, 90, 30, 98, 0, 98);
      ctx.bezierCurveTo(-32, 98, -66, 88, -86, 54);
      ctx.closePath();
    };
    backHeadPath();
    ctx.fillStyle = cfg.balaclava
      ? "#1e202c"
      : cfg.hairStyle === "scientist_bald"
        ? cfg.skin
        : cfg.hairColor;
    ctx.fill();

    // Clean warm nape peek at bottom
    if (!cfg.balaclava && cfg.hairStyle !== "scientist_bald") {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = cfg.skin;
      ctx.beginPath();
      ctx.moveTo(-100, 68);
      ctx.bezierCurveTo(-30, 74, 30, 74, 100, 68);
      ctx.lineTo(100, 110);
      ctx.lineTo(-100, 110);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = INNER_INK;
      ctx.beginPath();
      ctx.moveTo(-96, 68);
      ctx.bezierCurveTo(-30, 74, 30, 74, 96, 68);
      ctx.stroke();
      ctx.restore();
    }

    backHeadPath();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.stroke();

    if (!cfg.balaclava) {
      drawStylizedHairExterior(ctx, cfg, false, true);
    }
    ctx.restore();
    return;
  }

  // ---- 3/4 & PROFILE BÉZIER HEAD SILHOUETTE (ZERO circles/ellipses!) ----
  // Straight vs. Curve:
  //   - Back of skull (-X): lush smooth convex curve
  //   - Front cheek & jaw (+X): decisive straight/angular cheekbone tapering to a chiseled chin!
  //   - Silhouette breaker: protruding angular stylized nose integrated on the 3/4 or profile edge!
  const headPath = () => {
    ctx.beginPath();
    if (isProfile) {
      // Top of forehead -> clean brow bridge -> compact stylized profile nose -> crisp chin -> curved back skull!
      ctx.moveTo(74, -48);
      ctx.lineTo(84, -14);
      ctx.lineTo(106, 6);
      ctx.bezierCurveTo(108, 14, 98, 20, 84, 20);
      // Upper lip & decisive straight angular chin/jaw
      ctx.lineTo(82, 56);
      ctx.bezierCurveTo(78, 82, 54, 92, 18, 90);
      // Clean straight underside of jaw back toward ear/nape
      ctx.lineTo(-42, 74);
      // Lush smooth curved back of cranium sweeping over top!
      ctx.bezierCurveTo(-114, 54, -122, -46, -78, -94);
      ctx.bezierCurveTo(-38, -124, 46, -112, 74, -48);
    } else if (halfFace45) {
      // True 45° half-face / deep three-quarter head:
      // Lush rounded cranium in back (-X, resting on ground) + crisp 45° brow/cheek/chin silhouette on +X!
      ctx.moveTo(76, -56);
      // Forehead -> gentle brow dip -> subtle 45° far cheekbone curve -> decisive tapered chin!
      ctx.bezierCurveTo(88, -32, 92, -10, 94, 10);
      ctx.bezierCurveTo(94, 34, 86, 62, 66, 78);
      ctx.bezierCurveTo(46, 94, 18, 96, -8, 88);
      // Clean angular jaw sweeping back beneath the left ear
      ctx.lineTo(-52, 74);
      // Lush curved back of skull sweeping smoothly over the crown
      ctx.bezierCurveTo(-112, 54, -120, -44, -76, -94);
      ctx.bezierCurveTo(-34, -124, 46, -114, 76, -56);
    } else {
      // Dynamic 3/4 asymmetric head (Straight angular front cheek/jaw vs smooth curved back cranium!)
      const fx = 92 + turn34 * 8;
      ctx.moveTo(-98, -28);
      // Lush smooth convex cranium sweeping across top
      ctx.bezierCurveTo(-102, -98, -46, -116, 14, -114);
      ctx.bezierCurveTo(68, -112, fx, -82, fx - 2, -24);
      // Decisive straight-angled front cheek & chiseled 3/4 jawline
      ctx.lineTo(fx - 8, 42);
      ctx.bezierCurveTo(fx - 14, 78, 52, 96, 14, 96);
      // Straight angled under-chin sweeping left to curved back-jaw
      ctx.lineTo(-44, 86);
      ctx.bezierCurveTo(-84, 74, -98, 36, -98, -28);
    }
    ctx.closePath();
  };

  // Fill lush painterly skin volume gradient (or charcoal ski-mask knit when wearing balaclava!)
  headPath();
  ctx.fillStyle = cfg.balaclava ? "#1e202c" : createPainterlyFaceFill(ctx, cfg.skin, turn34, isProfile);
  ctx.fill();

  // Clip interior head details (jaw shade, stubble, beard, sculpted wavy bangs, or balaclava eye cutout)
  ctx.save();
  ctx.clip();

  if (!cfg.balaclava) {
    // Balanced velvety lower-jaw & chin contour wash (sweet-spot Ricks-Clips softness!)
    const chinWash = ctx.createLinearGradient(0, 32, 0, 102);
    chinWash.addColorStop(0.0, "rgba(118, 52, 46, 0.0)");
    chinWash.addColorStop(0.59, "rgba(118, 52, 46, 0.065)");
    chinWash.addColorStop(1.0, "rgba(86, 36, 42, 0.17)");
    ctx.fillStyle = chinWash;
    ctx.fillRect(-130, 26, 260, 90);
  }

  if (cfg.balaclava) {
    // Subtle dark fabric rib seam down the center + asymmetric Bézier eye-window cutout exposing skin
    ctx.strokeStyle = "rgba(110, 128, 175, 0.22)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(isProfile ? 10 : -14, -108);
    ctx.bezierCurveTo(isProfile ? 22 : -4, -30, isProfile ? 24 : 2, 35, isProfile ? 18 : 6, 94);
    ctx.stroke();

    // Asymmetric curved eye cutout (100% Bézier, zero ellipses!)
    const traceCutout = () => {
      ctx.beginPath();
      if (isProfile) {
        ctx.moveTo(22, -32);
        ctx.bezierCurveTo(46, -40, 74, -36, 86, -16);
        ctx.bezierCurveTo(84, 4, 62, 14, 34, 10);
        ctx.bezierCurveTo(18, 6, 14, -18, 22, -32);
      } else {
        const fx = 18 + turn34 * 16;
        ctx.moveTo(fx - 64, -22);
        ctx.bezierCurveTo(fx - 38, -44, fx + 36, -44, fx + 64, -22);
        ctx.bezierCurveTo(fx + 68, 2, fx + 44, 18, fx + 6, 16);
        ctx.bezierCurveTo(fx - 36, 18, fx - 68, 4, fx - 64, -22);
      }
      ctx.closePath();
    };
    traceCutout();
    ctx.fillStyle = cfg.skin;
    ctx.fill();
    traceCutout();
    ctx.strokeStyle = "#0e0f17";
    ctx.lineWidth = 5.5;
    ctx.stroke();
  }

  // Stylized jaw stubble along the angular 3/4 jawline
  if (cfg.stubble === "light") {
    ctx.fillStyle = "rgba(52, 32, 41, 0.72)";
    const count = 18;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const sx = isProfile ? -24 + u * 102 : -70 + u * 148;
      const curveY = isProfile
        ? 72 + Math.sin(u * Math.PI) * 16 - u * 6
        : 64 + Math.sin(u * Math.PI) * 24;
      const jx = ((i * 29) % 7) - 3;
      const jy = ((i * 19) % 7) - 3;
      ctx.fillRect(sx + jx, curveY + jy, 4.0, 4.0);
      if (i % 2 === 0) {
        ctx.fillRect(sx + jx * 0.6, curveY - 10 + jy, 3.2, 3.2);
      }
    }
  } else if (cfg.stubble === "full") {
    // Rich feature-animation dense 5-o'clock stubble: soft sculpted chin/jaw glaze + layered stubble ticks!
    ctx.save();
    ctx.fillStyle = "rgba(44, 30, 38, 0.28)";
    ctx.beginPath();
    if (isProfile || halfFace45) {
      ctx.moveTo(-46, 36);
      ctx.bezierCurveTo(-18, 44, 16, 38, 46, 36);
      ctx.bezierCurveTo(72, 34, 88, 42, 94, 56);
      ctx.lineTo(94, 106);
      ctx.lineTo(-56, 106);
    } else {
      ctx.moveTo(-98, 22);
      ctx.bezierCurveTo(-78, 34, -56, 44, -28, 36);
      ctx.bezierCurveTo(-4, 28, 32, 28, 56, 36);
      ctx.bezierCurveTo(76, 42, 90, 32, 102, 22);
      ctx.lineTo(104, 108);
      ctx.lineTo(-100, 108);
    }
    ctx.closePath();
    ctx.fill();

    // Crisp multi-row stubble grain following the angular jaw & chin (leaves mouth & eyes 100% clear!)
    ctx.strokeStyle = "rgba(32, 20, 28, 0.72)";
    ctx.lineCap = "round";
    const rows = [
      { yOff: 44, count: 22, len: 5.5, lw: 3.4 },
      { yOff: 58, count: 26, len: 6.2, lw: 3.8 },
      { yOff: 72, count: 24, len: 6.8, lw: 4.0 },
      { yOff: 84, count: 16, len: 6.0, lw: 3.8 },
    ];
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      ctx.lineWidth = row.lw;
      for (let i = 0; i < row.count; i++) {
        const u = i / Math.max(1, row.count - 1);
        const sx = isProfile || halfFace45 ? -36 + u * 120 : -84 + u * 172;
        const arch = Math.sin(u * Math.PI);
        const sy = row.yOff + arch * (r < 2 ? 12 : 16);
        // Leave a clean subtle breathing pocket directly on the center mouth area
        if (!isProfile && !halfFace45 && Math.abs(sx - 8) < 34 && sy > 42 && sy < 66) continue;
        if (halfFace45 && Math.abs(sx - 50) < 28 && sy > 36 && sy < 64) continue;
        const jx = (((i * 37 + r * 17) % 9) - 4) * 1.1;
        const jy = (((i * 23 + r * 31) % 7) - 3) * 1.0;
        const tilt = (u - 0.5) * 2.2;
        ctx.beginPath();
        ctx.moveTo(sx + jx, sy + jy);
        ctx.lineTo(sx + jx + tilt, sy + jy + row.len);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (cfg.stubble === "beard") {
    ctx.fillStyle = cfg.hairColor;
    ctx.beginPath();
    ctx.moveTo(-102, 22);
    ctx.bezierCurveTo(-20, 42, 42, 40, 108, 22);
    ctx.lineTo(108, 114);
    ctx.lineTo(-102, 114);
    ctx.closePath();
    ctx.fill();
  }

  // Sculpted interior hair cap + asymmetric wavy bangs with soft hairline cast shadow onto forehead!
  ctx.save();
  if (hi > 0.01) {
    ctx.translate(0, -108);
    ctx.scale(1.0 + hi * 0.04, 1.0 + hi * 0.42);
    ctx.translate(0, 108);
  } else if (lo > 0.01) {
    ctx.translate(0, -108);
    ctx.scale(1.0, Math.max(0.68, 1.0 - lo * 0.28));
    ctx.translate(0, 108);
  }
  if (!cfg.balaclava && cfg.hairStyle !== "scientist_bald") {
    ctx.shadowColor = "rgba(62, 26, 32, 0.24)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 1.2;
    ctx.shadowOffsetY = 7;
  }
  drawStylizedHairInterior(ctx, cfg, isProfile || halfFace45, turn34);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // Subtle warm crown sheen across upper hair mass so hair shares soft 3D head volume
  if (!cfg.balaclava && cfg.hairStyle !== "scientist_bald" && cfg.hairStyle !== "beanie") {
    const crownGlow = ctx.createRadialGradient(-22, -88, 10, -10, -82, 86);
    crownGlow.addColorStop(0.0, "rgba(255, 224, 196, 0.105)");
    crownGlow.addColorStop(0.65, "rgba(255, 224, 196, 0.032)");
    crownGlow.addColorStop(1.0, "rgba(255, 224, 196, 0.0)");
    ctx.fillStyle = crownGlow;
    ctx.fillRect(-120, -130, 240, 96);
  }
  ctx.restore();

  // Subtle underside jaw shadow plane visible ONLY on dramatic low-angle shots!
  if (lo > 0.25 && !cfg.balaclava) {
    ctx.fillStyle = "rgba(43, 30, 77, 0.20)";
    ctx.beginPath();
    ctx.moveTo(-88, 66);
    ctx.bezierCurveTo(-20, 78 - lo * 14, 42, 78 - lo * 14, 96, 62);
    ctx.lineTo(96, 114);
    ctx.lineTo(-96, 114);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore(); // end head clip

  // Bold variable outer head silhouette outline (round joins prevent sharp corner spikes!)
  headPath();
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();

  // SILHOUETTE BREAKER: Sculpted swept exterior hair locks breaking cleanly past the crown (with subtle living micro-sway!)
  const hairSway = liveT !== null ? Math.sin(liveT * 2.4 + 0.7) * 0.024 : 0;
  ctx.save();
  if (hairSway !== 0) {
    ctx.translate(0, -82);
    ctx.rotate(hairSway);
    ctx.translate(0, 82);
  }
  if (hi > 0.01) {
    ctx.translate(0, hi * 14);
    ctx.scale(1 + hi * 0.05, 1 + hi * 0.14);
  }
  drawStylizedHairExterior(ctx, cfg, isProfile, false);
  ctx.restore();

  // SILHOUETTE BREAKER: Stylized near ear (slides smoothly across head with continuous cameraYaw!)
  const earX = isProfile
    ? -36
    : halfFace45
      ? -44
      : hasContinuousYaw
        ? -96 + turn34 * 48
        : -94;
  const earY = (isProfile ? 10 : halfFace45 ? 14 : 6) - hi * 22 + lo * 18;

  // Far ear peeks smoothly on +X side when near dead-front (turn34 < 0.36) so 0° turnaround is seamless!
  if (hasContinuousYaw && !isProfile && !halfFace45 && turn34 < 0.36) {
    const fVis = 1 - turn34 / 0.36;
    const fEarX = 94 - (1 - fVis) * 8;
    ctx.fillStyle = cfg.balaclava ? "#1e202c" : shadeSkinHex(cfg.skin, 0.91);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.85;
    ctx.beginPath();
    ctx.moveTo(fEarX - 4, earY - 20);
    ctx.bezierCurveTo(fEarX + 22 * fVis, earY - 22, fEarX + 24 * fVis, earY + 22, fEarX - 4, earY + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = cfg.balaclava ? "#1e202c" : shadeSkinHex(cfg.skin, 0.925);
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK * 0.85;
  ctx.beginPath();
  ctx.moveTo(earX + 4, earY - 22);
  ctx.bezierCurveTo(earX - 24, earY - 24, earX - 26, earY + 24, earX + 4, earY + 22);
  if (isProfile || halfFace45) {
    ctx.bezierCurveTo(earX + 10, earY + 12, earX + 10, earY - 12, earX + 4, earY - 22);
  }
  ctx.fill();
  ctx.stroke();
  // Thin interior ear fold
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = INNER_INK;
  ctx.beginPath();
  ctx.moveTo(earX - 3, earY - 9);
  ctx.bezierCurveTo(earX - 13, earY - 6, earX - 13, earY + 10, earX - 2, earY + 9);
  ctx.stroke();

  // ---- FACE SUB-NODES (Eyes Node + Nose + Mouth Node!) ----
  // Classic 2D perspective pitch: features shift DOWN + slightly foreshorten on high angle, UP on low angle!
  const facePitchY = hi * 30 - lo * 26;
  const facePitchScaleY = 1 - hi * 0.14 - lo * 0.05;
  ctx.save();
  if (isProfile) {
    // True side-profile alignment: single near eye right behind brow/nose bridge (x=+50) & mouth near front lip edge!
    ctx.translate(46, 2 + facePitchY);
    ctx.scale(0.84, facePitchScaleY);
  } else if (halfFace45) {
    // True 45° half-face foreshortening: near eye full, far eye tucked close to 45° brow edge, crisp 3/4 nose & off-center mouth!
    ctx.translate(42, 2 + facePitchY);
    ctx.scale(0.74, 0.98 * facePitchScaleY);
  } else if (hasContinuousYaw) {
    // Smooth continuous face slide & horizontal foreshortening from 0° dead-front -> 82.5° deep 3/4!
    ctx.translate(turn34 * 44, 4 + facePitchY);
    ctx.scale(1.0 - turn34 * 0.22, facePitchScaleY);
  } else {
    ctx.translate(18 + turn34 * 16, 4 + facePitchY);
    ctx.scale(0.92, facePitchScaleY);
  }

  // Stylized angular 3/4 nose (skip when balaclava covers nose & mouth!)
  if (!isProfile && !cfg.balaclava) {
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK * (halfFace45 ? 1.35 : 1.15);
    ctx.beginPath();
    if (halfFace45) {
      ctx.moveTo(12, -10);
      ctx.lineTo(30, 12);
      ctx.lineTo(12, 19);
    } else {
      ctx.moveTo(10, -8);
      ctx.lineTo(22, 12);
      ctx.lineTo(8, 17);
    }
    ctx.stroke();
  }

  // Eyes Node + Mouth Node (balaclava hides mouth behind knit mask; subtle fabric crease if talking/shocked)
  drawEyesNode(ctx, expr, blink, mouthOpen, lookX, lookY, liveT, isProfile);
  if (!cfg.balaclava) {
    ctx.save();
    if (isProfile) {
      ctx.translate(18, 2);
      ctx.scale(0.68, 0.96);
    } else if (halfFace45) {
      ctx.translate(10, 2);
      ctx.scale(0.82, 0.96);
    }
    drawMouthNode(ctx, expr, mouthOpen, liveT, mouthShape);
    ctx.restore();
  } else if (expr === "shock" || expr === "awe_gasp" || expr === "happy_relief" || expr === "eager_grin") {
    // Expressive subtle knit fabric curve over mouth area so emotions still pop through ski mask!
    ctx.save();
    ctx.strokeStyle = "rgba(130, 150, 198, 0.34)";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    if (expr === "happy_relief" || expr === "eager_grin") {
      ctx.moveTo(-20, 40);
      ctx.bezierCurveTo(-4, 54, 16, 54, 28, 38);
    } else {
      ctx.moveTo(-14, 46);
      ctx.bezierCurveTo(-4, 38, 10, 38, 18, 46);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Optional stylized angular-round glasses
  if (cfg.glasses) {
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6;
    if (isProfile) {
      // Single side-profile lens right over eye + temple arm sweeping straight back to ear!
      ctx.beginPath();
      ctx.moveTo(-16, -14);
      ctx.lineTo(22, -14);
      ctx.bezierCurveTo(26, 12, 16, 22, 3, 22);
      ctx.bezierCurveTo(-12, 22, -20, 12, -16, -14);
      ctx.closePath();
      ctx.stroke();
      // Temple arm back to ear
      ctx.beginPath();
      ctx.moveTo(-17, -4);
      ctx.lineTo(-92, 6);
      ctx.stroke();
    } else {
      for (const gx of [-34, 34]) {
        ctx.beginPath();
        ctx.moveTo(gx - 24, -14);
        ctx.lineTo(gx + 24, -14);
        ctx.bezierCurveTo(gx + 28, 12, gx + 18, 22, gx, 22);
        ctx.bezierCurveTo(gx - 18, 22, gx - 28, 12, gx - 24, -14);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-10, -6);
      ctx.lineTo(10, -6);
      ctx.stroke();
    }
  }

  // Optional comic dark sunglasses (asymmetric Bézier wayfarer shades with crisp specular glint)
  if (cfg.sunglasses) {
    ctx.save();
    for (const gx of [-34, 34]) {
      const traceLens = () => {
        ctx.beginPath();
        ctx.moveTo(gx - 28, -20);
        ctx.bezierCurveTo(gx - 10, -23, gx + 12, -23, gx + 28, -19);
        ctx.bezierCurveTo(gx + 31, -2, gx + 22, 16, gx + 2, 16);
        ctx.bezierCurveTo(gx - 18, 16, gx - 30, 2, gx - 28, -20);
        ctx.closePath();
      };
      traceLens();
      ctx.fillStyle = "#191524";
      ctx.fill();
      ctx.save();
      ctx.clip();
      // Subtle diagonal cyan-white comic glint across dark lens
      ctx.fillStyle = "rgba(180, 215, 255, 0.28)";
      ctx.beginPath();
      ctx.moveTo(gx - 16, -24);
      ctx.lineTo(gx - 4, -24);
      ctx.lineTo(gx - 20, 18);
      ctx.lineTo(gx - 30, 18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      traceLens();
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = 6.5;
      ctx.stroke();
    }
    // Bridge & temple bar
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-8, -12);
    ctx.bezierCurveTo(-3, -15, 3, -15, 8, -12);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Stylized teardrop sweat drop (Bézier!)
  if (sweat) {
    ctx.save();
    ctx.translate(-56, -42);
    ctx.fillStyle = "#b8e7ff";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.bezierCurveTo(10, -2, 14, 10, 0, 16);
    ctx.bezierCurveTo(-14, 10, -10, -2, 0, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Animated glistening Bézier tears welling under eyes & rolling down cheeks!
  if (tears && !isBack) {
    ctx.save();
    const eyeXs = isProfile ? [30] : [-38, 38];
    const dropT = liveT !== null ? liveT : 0.4;
    for (let i = 0; i < eyeXs.length; i++) {
      const ex = eyeXs[i];
      // Translucent tear sheen pooled along lower eyelid
      ctx.fillStyle = "rgba(186, 232, 255, 0.78)";
      ctx.beginPath();
      ctx.moveTo(ex - 16, 8);
      ctx.bezierCurveTo(ex - 6, 18, ex + 8, 18, ex + 16, 8);
      ctx.bezierCurveTo(ex + 6, 12, ex - 6, 12, ex - 16, 8);
      ctx.closePath();
      ctx.fill();

      // Animated sliding teardrop rolling down cheek (deterministic from liveT!)
      const ph = (dropT * 0.72 + i * 0.45) % 1;
      const ty = 14 + ph * 64;
      const tx = ex + (i === 0 ? -4 : 4) * ph;
      const sc = 0.75 + 0.35 * Math.sin(ph * Math.PI);
      const alpha = Math.min(1, ph * 4) * Math.min(1, (1 - ph) * 3.5);
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.translate(tx, ty);
      ctx.scale(sc, sc);
      ctx.fillStyle = "#bce9ff";
      ctx.strokeStyle = "#3a6e99";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.bezierCurveTo(8, -1, 10, 9, 0, 14);
      ctx.bezierCurveTo(-10, 9, -8, -1, 0, -13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Tiny white specular glint on teardrop
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.bezierCurveTo(1, 0, 2, 5, -1, 6);
      ctx.bezierCurveTo(-3, 5, -3, 1, -2, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore(); // end head pivot
}

/** Sculpted refined angular interior hair cap & subtle crisp cut bangs ABOVE eyebrows! */
function drawStylizedHairInterior(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  isProfile: boolean,
  turn34: number
) {
  if (cfg.hairStyle === "scientist_bald" || cfg.balaclava || cfg.hairStyle === "beanie") return;
  ctx.save();
  ctx.fillStyle = cfg.hairColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK * 0.78;
  ctx.lineJoin = "miter";
  ctx.miterLimit = 2.4;

  ctx.beginPath();
  ctx.moveTo(-125, -135);
  ctx.lineTo(125, -135);
  ctx.lineTo(125, -56);

  if (isProfile) {
    // Clean refined side-profile hairline: subtle angled fringe -> sleek sideburn -> smooth nape!
    ctx.lineTo(74, -55);
    ctx.lineTo(54, -48);
    ctx.lineTo(36, -58);
    ctx.lineTo(14, -49);
    ctx.lineTo(-10, -54);
    ctx.lineTo(-22, 8);
    ctx.lineTo(-36, -2);
    ctx.lineTo(-54, 54);
    ctx.lineTo(-76, 86);
    ctx.lineTo(-125, 86);
  } else if (cfg.hairStyle === "messy_crop" || cfg.hairStyle === "spiky_sweep" || cfg.hairStyle === "spiky_crown") {
    // Subtle refined graphic cut bangs: gentler shallower notches (y = -58..-48, full brow clearance!)
    const sh = turn34 * 10;
    ctx.lineTo(84 + sh, -56);
    ctx.lineTo(62 + sh, -48);
    ctx.lineTo(42 + sh, -59);
    ctx.lineTo(18 + sh, -47);
    ctx.lineTo(-4 + sh, -59);
    ctx.lineTo(-32 + sh, -49);
    ctx.lineTo(-58 + sh, -58);
    ctx.lineTo(-88, -32);
    ctx.lineTo(-104, -2);
    ctx.lineTo(-125, -2);
  } else {
    // Side-part / bob / long_hair: sleek refined diagonal part above eyebrows
    ctx.lineTo(78, -54);
    ctx.lineTo(30, -49);
    ctx.lineTo(14, -60);
    ctx.lineTo(-44, -50);
    ctx.lineTo(-90, -34);
    ctx.lineTo(-125, -20);
  }

  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * SILHOUETTE BREAKER: Compact, refined angular hair planes breaking gently past the crown.
 * Clean graphic corners without overly aggressive sawtooth spikes.
 */
function drawStylizedHairExterior(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  isProfile: boolean,
  isBack: boolean
) {
  if (cfg.hairStyle === "scientist_bald" || cfg.balaclava) return;

  if (cfg.hairStyle === "beanie") {
    // Chunky folded knit beanie (100% asymmetric cubic Bézier curves + rib cuff)
    const bCol = cfg.accentColor || "#d99b26";
    const bDark = shadeHex(bCol, 0.78);
    ctx.save();
    // Upper slouched knit crown
    ctx.fillStyle = bCol;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.92;
    ctx.beginPath();
    ctx.moveTo(-104, -44);
    ctx.bezierCurveTo(-112, -108, -56, -142, 4, -138);
    ctx.bezierCurveTo(64, -134, 104, -102, 100, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Chunky folded knit brim cuff
    ctx.fillStyle = bDark;
    ctx.beginPath();
    ctx.moveTo(-108, -46);
    ctx.bezierCurveTo(-52, -62, 52, -62, 104, -44);
    ctx.lineTo(100, -18);
    ctx.bezierCurveTo(48, -32, -48, -32, -104, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Thin interior rib creases on cuff
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK * 0.85;
    for (const rx of [-66, -24, 20, 62]) {
      ctx.beginPath();
      ctx.moveTo(rx, -48);
      ctx.lineTo(rx - 3, -24);
      ctx.stroke();
    }
    // Two small stylized hair tufts peeking cleanly out below front cuff (not on back view)
    if (!isBack) {
      ctx.fillStyle = cfg.hairColor;
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = INNER_INK * 1.1;
      ctx.beginPath();
      ctx.moveTo(-48, -24);
      ctx.bezierCurveTo(-56, -8, -42, -4, -30, -22);
      ctx.bezierCurveTo(-18, -2, 0, -6, 6, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (cfg.hairStyle === "commander_cap" || cfg.hairStyle === "guard_cap") {
    const capCol = cfg.hairStyle === "commander_cap" ? "#4a5d3b" : "#1c2436";
    ctx.fillStyle = capCol;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.9;
    ctx.beginPath();
    ctx.moveTo(-98, -48);
    ctx.bezierCurveTo(-92, -124, 72, -126, 98, -48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#141822";
    ctx.beginPath();
    ctx.moveTo(-18, -54);
    ctx.lineTo(118, -44);
    ctx.bezierCurveTo(112, -26, 48, -28, -18, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (cfg.hairStyle === "side_part" || cfg.hairStyle === "scientist_part") {
    ctx.save();
    ctx.fillStyle = cfg.hairColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.92;
    ctx.lineJoin = "miter";
    ctx.miterLimit = 2.4;
    ctx.beginPath();
    ctx.moveTo(-58, -96);
    ctx.lineTo(-14, -120);
    ctx.lineTo(42, -119);
    ctx.lineTo(62, -104);
    ctx.lineTo(40, -96);
    ctx.lineTo(-10, -90);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-58, -96);
    ctx.lineTo(-14, -120);
    ctx.lineTo(42, -119);
    ctx.lineTo(62, -104);
    ctx.lineTo(40, -96);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (cfg.hairStyle === "long_hair" || cfg.hairStyle === "bob" || cfg.hairStyle === "bun") {
    const flip = isBack ? -1 : 1;
    ctx.save();
    ctx.scale(flip, 1);
    ctx.fillStyle = cfg.hairColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.95;
    ctx.lineJoin = "miter";
    ctx.miterLimit = 2.4;
    ctx.beginPath();
    ctx.moveTo(-88, -72);
    ctx.quadraticCurveTo(-80, -106, -54, -116);
    ctx.lineTo(-12, -124);
    ctx.lineTo(36, -122);
    ctx.quadraticCurveTo(72, -108, 86, -76);
    ctx.lineTo(20, -76);
    ctx.lineTo(-88, -72);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-88, -72);
    ctx.quadraticCurveTo(-80, -106, -54, -116);
    ctx.lineTo(-12, -124);
    ctx.lineTo(36, -122);
    ctx.quadraticCurveTo(72, -108, 86, -76);
    ctx.stroke();
    if (cfg.hairStyle === "bun") {
      ctx.beginPath();
      ctx.moveTo(-60, -112);
      ctx.lineTo(-54, -136);
      ctx.lineTo(-24, -138);
      ctx.lineTo(-16, -118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Refined compact angular crest: sleek, subtler protrusions hugging the crown cleanly!
  const flip = isBack ? -1 : 1;
  ctx.save();
  ctx.scale(flip, 1);
  ctx.fillStyle = cfg.hairColor;
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = OUTER_INK * 0.95;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const shiftX = isProfile ? -8 : 0;
  ctx.beginPath();
  ctx.moveTo(-88 + shiftX, -68);
  // Smooth flowing back-left tuft blending cleanly into skull crown
  ctx.quadraticCurveTo(-88 + shiftX, -104, -54 + shiftX, -120);
  ctx.lineTo(-40 + shiftX, -108);
  // Refined swept center crest
  ctx.quadraticCurveTo(-8 + shiftX, -129, 36 + shiftX, -126);
  ctx.lineTo(28 + shiftX, -108);
  // Smooth right cowlick tapering seamlessly into right temple contour (zero ledge!)
  ctx.lineTo(66 + shiftX, -110);
  ctx.lineTo(62 + shiftX, -96);
  ctx.quadraticCurveTo(84 + shiftX, -86, 86 + shiftX, -66);
  // Close seamlessly inside hair cap (filled only!)
  ctx.lineTo(18 + shiftX, -68);
  ctx.lineTo(-88 + shiftX, -68);
  ctx.closePath();
  ctx.fill();

  // Stroke ONLY the outer crest
  ctx.beginPath();
  ctx.moveTo(-88 + shiftX, -68);
  ctx.quadraticCurveTo(-88 + shiftX, -104, -54 + shiftX, -120);
  ctx.lineTo(-40 + shiftX, -108);
  ctx.quadraticCurveTo(-8 + shiftX, -129, 36 + shiftX, -126);
  ctx.lineTo(28 + shiftX, -108);
  ctx.lineTo(66 + shiftX, -110);
  ctx.lineTo(62 + shiftX, -96);
  ctx.quadraticCurveTo(84 + shiftX, -86, 86 + shiftX, -66);
  ctx.stroke();

  ctx.restore();
}

/** Modular Eyes & Brows Node (ZERO circles/ellipses — expressive Bézier eyes & tapered brows!) */
function drawEyesNode(
  ctx: CanvasRenderingContext2D,
  expr: ModernExpr,
  blink: boolean,
  mouthOpen: number,
  lookX: number,
  lookY: number,
  liveT: number | null,
  singleProfile = false
) {
  const lx = lookX * 9;
  const ly = lookY * 7;
  const isLive = liveT !== null;
  const tL = liveT ?? 0;
  const browBreath = isLive ? Math.sin(tL * 1.9) * 1.2 : 0;
  const trembleX = isLive ? Math.sin(tL * 15) * 0.7 : 0;
  const trembleY = isLive ? Math.cos(tL * 18) * 0.55 : 0;
  const eyeXs = singleProfile ? [2] : [-34, 34];

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (expr === "relieved_squeeze" || expr === "eyes_closed") {
    const sq = isLive ? Math.sin(tL * 3.4) * 1.1 : 0;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    if (singleProfile) {
      ctx.moveTo(-14, -14 + sq * 0.4);
      ctx.lineTo(18 - sq * 0.4, -2);
      ctx.lineTo(-14, 10 - sq * 0.4);
    } else {
      ctx.moveTo(-54, -14 + sq * 0.4);
      ctx.lineTo(-22 + sq * 0.4, -2);
      ctx.lineTo(-54, 10 - sq * 0.4);
      ctx.moveTo(54, -14 + sq * 0.4);
      ctx.lineTo(22 - sq * 0.4, -2);
      ctx.lineTo(54, 10 - sq * 0.4);
    }
    ctx.stroke();
  } else if (expr === "happy_relief") {
    const smileDrive = Math.max(0, Math.min(1, mouthOpen * 0.85 + 0.15));
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 8.5;
    for (const ex of eyeXs) {
      ctx.beginPath();
      ctx.moveTo(ex - 16, 4);
      ctx.bezierCurveTo(ex - 8, -14 - smileDrive * 3, ex + 10, -14 - smileDrive * 3, ex + 16, 4);
      ctx.stroke();
    }
    ctx.lineWidth = 6.5;
    const by = -28 - smileDrive * 4 - browBreath;
    ctx.beginPath();
    for (const ex of eyeXs) {
      ctx.moveTo(ex - 16, by + 2);
      ctx.quadraticCurveTo(ex, by - 5, ex + 16, by + 2);
    }
    ctx.stroke();
  } else if (expr === "shock" || expr === "awe_gasp" || expr === "amazed_smile") {
    const isAmazed = expr === "amazed_smile";
    const isAwe = expr === "awe_gasp";
    ctx.lineWidth = 6.5;
    const shockXs = singleProfile ? [2] : [-30, 32];
    const rx = isAmazed ? 20 : isAwe ? 22 : 24;
    const ry = isAmazed ? 22 : isAwe ? 24 : 26;
    for (const ex of shockXs) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = CHAR_INK;
      ctx.beginPath();
      ctx.moveTo(ex - rx, -4);
      ctx.bezierCurveTo(ex - rx, -4 - ry, ex + rx * 0.92, -6 - ry, ex + rx, -4);
      ctx.bezierCurveTo(ex + rx, -4 + ry, ex - rx * 0.92, -2 + ry, ex - rx, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const px = ex + lx * 0.55 + (isAmazed ? 0 : trembleX) + (singleProfile ? 4 : 0);
      const py = -2 + ly * 0.55 + (isAmazed ? 0 : trembleY);
      const pr = isAmazed ? 9.5 : isAwe ? 7.5 : 6.0;
      ctx.fillStyle = CHAR_INK;
      ctx.beginPath();
      ctx.moveTo(px - pr, py - 1);
      ctx.bezierCurveTo(px - pr, py - pr * 1.15, px + pr, py - pr * 1.15, px + pr, py - 1);
      ctx.bezierCurveTo(px + pr, py + pr * 1.05, px - pr, py + pr * 1.05, px - pr, py - 1);
      ctx.closePath();
      ctx.fill();

      // Bright lively catchlight dot on amazed/awe eyes so they sparkle with realization!
      if (isAmazed || isAwe) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(px - pr * 0.55, py - pr * 0.65, 4.8, 4.8);
      }
    }
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    if (isAwe && !singleProfile) {
      // Asymmetric intrigued/amazed brows: left brow high arched, right brow slightly flatter!
      ctx.moveTo(-50, -34);
      ctx.quadraticCurveTo(-30, -49, -10, -36);
      ctx.moveTo(12, -32);
      ctx.quadraticCurveTo(32, -40, 52, -31);
    } else if (isAmazed) {
      for (const ex of shockXs) {
        ctx.moveTo(ex - 20, -34 - browBreath);
        ctx.quadraticCurveTo(ex, -46 - browBreath, ex + 20, -34 - browBreath);
      }
    } else {
      for (const ex of shockXs) {
        ctx.moveTo(ex - 22, -38);
        ctx.quadraticCurveTo(ex, -50, ex + 22, -38);
      }
    }
    ctx.stroke();
  } else if (expr === "deadpan" || expr === "eager_grin" || expr === "angry_scowl" || expr === "sinister_grin") {
    const isEager = expr === "eager_grin";
    const isScowl = expr === "angry_scowl" || expr === "sinister_grin";
    const isSinister = expr === "sinister_grin";
    for (const ex of eyeXs) {
      ctx.save();
      ctx.fillStyle = "#f2f4f8";
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = 6;
      const lidY = isEager ? -9 : isSinister ? -5 : isScowl ? -4 : -6;
      ctx.beginPath();
      ctx.moveTo(ex - 22, lidY);
      ctx.lineTo(ex + 22, lidY);
      ctx.bezierCurveTo(ex + 22, 16, ex - 22, 16, ex - 22, lidY);
      ctx.closePath();
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = CHAR_INK;
      const px = ex + lx * 0.45 + (singleProfile ? 5 : 0);
      ctx.beginPath();
      ctx.moveTo(px - 10, lidY);
      ctx.lineTo(px + 10, lidY);
      ctx.bezierCurveTo(px + 9, 10, px - 9, 10, px - 10, lidY);
      ctx.closePath();
      ctx.fill();
      if (isEager || isSinister) {
        ctx.fillStyle = isSinister ? "#d8f4ff" : "#ffffff";
        ctx.fillRect(px - 4, lidY + 2, 4.2, 4.2);
      }
      ctx.restore();

      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = 7;
      ctx.beginPath();
      if (isScowl && !singleProfile) {
        const innerDown = ex < 0 ? 7 : -7;
        ctx.moveTo(ex - 23, lidY - innerDown * 0.5);
        ctx.lineTo(ex + 23, lidY + innerDown * 0.5);
      } else {
        ctx.moveTo(ex - 23, lidY);
        ctx.lineTo(ex + 23, lidY);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    if (isScowl) {
      if (singleProfile) {
        ctx.moveTo(-18, -28);
        ctx.lineTo(22, -14);
      } else {
        ctx.moveTo(-54, -29);
        ctx.lineTo(-12, -13);
        ctx.moveTo(54, -29);
        ctx.lineTo(12, -13);
      }
    } else if (isEager && !singleProfile) {
      // Confident cocked-brow eager look!
      ctx.moveTo(-52, -26);
      ctx.quadraticCurveTo(-32, -37, -14, -28);
      ctx.moveTo(14, -24);
      ctx.quadraticCurveTo(32, -28, 52, -22);
    } else {
      for (const ex of eyeXs) {
        ctx.moveTo(ex - 20, -25);
        ctx.lineTo(ex + 20, -25);
      }
    }
    ctx.stroke();
  } else if (blink) {
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    for (const ex of eyeXs) {
      ctx.moveTo(ex - 15 + lx * 0.4, -2 + ly * 0.4);
      ctx.lineTo(ex + 15 + lx * 0.4, -2 + ly * 0.4);
    }
    ctx.stroke();
  } else {
    const eh = 13 + (isLive ? Math.sin(tL * 3.1) * 0.9 : 0);
    const normXs = singleProfile ? [4] : [-32, 34];
    for (const ex of normXs) {
      const cxE = ex + lx;
      const cyE = -4 + ly;
      ctx.fillStyle = CHAR_INK;
      ctx.beginPath();
      ctx.moveTo(cxE - 9, cyE);
      ctx.bezierCurveTo(cxE - 9, cyE - eh, cxE + 9, cyE - eh, cxE + 9, cyE);
      ctx.bezierCurveTo(cxE + 8, cyE + eh * 0.95, cxE - 8, cyE + eh * 0.95, cxE - 9, cyE);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cxE - 4, cyE - eh * 0.55, 4.2, 4.2);
    }

    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    if (expr === "suspicious" || expr === "angry_panic" || expr === "furious_shout") {
      const slope = expr === "furious_shout" ? 16 : expr === "angry_panic" ? 13 : 6;
      ctx.beginPath();
      if (singleProfile) {
        ctx.moveTo(-18, -26);
        ctx.lineTo(22, -24 + slope);
      } else {
        ctx.moveTo(-54, -26);
        ctx.lineTo(-14, -24 + slope);
        ctx.moveTo(54, -26);
        ctx.lineTo(14, -24 + slope);
      }
      ctx.stroke();
    } else if (expr === "warm_smirk") {
      // Calm knowing relaxed brows (one gently lifted!)
      ctx.beginPath();
      if (singleProfile) {
        ctx.moveTo(-16, -29 - browBreath * 0.4);
        ctx.quadraticCurveTo(2, -35 - browBreath * 0.4, 20, -29 - browBreath * 0.4);
      } else {
        ctx.moveTo(-48, -27 - browBreath * 0.4);
        ctx.quadraticCurveTo(-32, -34 - browBreath * 0.4, -16, -27 - browBreath * 0.4);
        ctx.moveTo(18, -30 - browBreath * 0.4);
        ctx.quadraticCurveTo(34, -38 - browBreath * 0.4, 50, -29 - browBreath * 0.4);
      }
      ctx.stroke();
    } else if (expr === "nervous" || expr === "sad_plead") {
      ctx.beginPath();
      if (singleProfile) {
        ctx.moveTo(-18, -20 + browBreath * 0.6);
        ctx.lineTo(20, -32 - browBreath * 0.5);
      } else {
        ctx.moveTo(-52, -20 + browBreath * 0.6);
        ctx.lineTo(-14, -32 - browBreath * 0.5);
        ctx.moveTo(52, -20 + browBreath * 0.6);
        ctx.lineTo(14, -32 - browBreath * 0.5);
      }
      ctx.stroke();
    } else {
      ctx.beginPath();
      for (const ex of normXs) {
        ctx.moveTo(ex - 16, -26 + browBreath * 0.5);
        ctx.quadraticCurveTo(ex, -30 + browBreath * 0.5, ex + 16, -26 + browBreath * 0.5);
      }
      ctx.stroke();
    }
  }
}

/**
 * Smooth, multi-viseme Bézier speaking mouth renderer (MBP, FV, TH, EE, EH, AA, OO).
 * Draws crisp bold-ink outer lip contours with clipped white upper teeth & warm curved tongue
 * plus mood-responsive corner lift/droop so the character keeps their emotion while talking.
 */
function drawVisemeMouth(
  ctx: CanvasRenderingContext2D,
  shape: MouthShape,
  liveT: number | null
) {
  const open = Math.max(0, Math.min(1, shape.open));
  const width = Math.max(0.46, Math.min(1.42, shape.width));
  const round = Math.max(0, Math.min(1, shape.round));
  const teeth = Math.max(0, Math.min(1, shape.teeth));
  const fvBite = Math.max(0, Math.min(1, shape.fvBite ?? 0));
  const mood = Math.max(-1, Math.min(1, shape.mood ?? 0));
  const micro = liveT !== null ? Math.sin(liveT * 11) * 0.45 : 0;

  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = 6.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. Closed / Bilabial pressed lips (M / B / P / rest transition)
  if (open < 0.08 && fvBite < 0.35) {
    const hw = 19.5 * width;
    const baseY = 45.5 - mood * 1.2;
    const cornerDy = -mood * 5.2;
    const midDip = mood * 4.0 + (width < 0.85 ? 1.2 : 0);
    ctx.beginPath();
    ctx.moveTo(-hw, baseY + cornerDy);
    ctx.bezierCurveTo(
      -hw * 0.45,
      baseY + midDip,
      hw * 0.45,
      baseY + midDip,
      hw,
      baseY + cornerDy
    );
    ctx.stroke();
    return;
  }

  // 2. Crisp F / V dental lip-bite (upper teeth resting neatly on tucked lower lip)
  if (fvBite >= 0.45) {
    const hw = 19 * width;
    const topY = 40.5 - mood * 1.0;
    const toothH = 7.2 + fvBite * 2.2;
    const toothW = hw * 0.78;

    // Subtle dark inner lip line + clean white upper teeth tab
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-toothW, topY);
    ctx.lineTo(toothW, topY);
    ctx.bezierCurveTo(toothW * 0.96, topY + toothH, toothW * 0.45, topY + toothH + 1.5, 0, topY + toothH + 1.5);
    ctx.bezierCurveTo(-toothW * 0.45, topY + toothH + 1.5, -toothW * 0.96, topY + toothH, -toothW, topY);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 4.0;
    ctx.stroke();

    // Bold upper lip arch extending slightly past teeth
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(-hw, topY + 2.5 - mood * 2.0);
    ctx.quadraticCurveTo(0, topY - 3.5, hw, topY + 2.5 - mood * 2.0);
    ctx.stroke();

    // Tucked lower lip curve directly beneath teeth
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.72, topY + toothH + 2.2);
    ctx.quadraticCurveTo(0, topY + toothH + 5.2, hw * 0.72, topY + toothH + 2.2);
    ctx.stroke();
    return;
  }

  // 3. Continuous Open Viseme Morph (EE / TH / EH / AA / OO)
  const hw = (19.5 * width + micro * 0.35) * (1 - round * 0.06);
  const topY = 39.5 - mood * 1.4 - open * 2.2 - round * 1.2;
  const openH = 7.5 + open * 22.5;
  const botY = topY + openH;

  // Corner height: flat/lifted for EE/EH/AA, centered vertically for rounded OO
  const cornerFlatY = topY + 3.5 - mood * 3.8 + open * 2.2;
  const cornerRoundY = (topY + botY) * 0.5;
  const cornerY = cornerFlatY + (cornerRoundY - cornerFlatY) * round;

  // Upper lip arch: slight cup on smile/EE, full rounded crest on OO
  const upperCtrlY =
    (topY - 2.0 + mood * 2.8) * (1 - round) + (topY - 2.5) * round;
  const upperCtrlX = hw * (0.58 + round * 0.38);

  // Lower jaw curve: tapered chin fullness on AA/EH, tight round bowl on OO
  const lowerCtrlX = hw * (0.82 - open * 0.08 + round * 0.14);
  const lowerCtrlY = botY + 2.5 + open * 2.5;

  const traceMouth = () => {
    ctx.beginPath();
    ctx.moveTo(-hw, cornerY);
    ctx.bezierCurveTo(-upperCtrlX, upperCtrlY, upperCtrlX, upperCtrlY, hw, cornerY);
    ctx.bezierCurveTo(lowerCtrlX, lowerCtrlY, -lowerCtrlX, lowerCtrlY, -hw, cornerY);
    ctx.closePath();
  };

  // Cavity fill
  traceMouth();
  ctx.fillStyle = "#5c1b29";
  ctx.fill();

  // Clip crisp upper teeth bar + warm sculpted tongue cleanly inside cavity
  ctx.save();
  traceMouth();
  ctx.clip();

  if (teeth > 0.16 && round < 0.68) {
    const teethAlpha = Math.max(0, Math.min(1, (teeth - 0.16) / 0.55)) * (1 - Math.max(0, (round - 0.25) / 0.43));
    if (teethAlpha > 0.05) {
      ctx.save();
      ctx.globalAlpha = teethAlpha;
      ctx.fillStyle = "#ffffff";
      const toothDepth = 5.5 + teeth * 4.2 + (1 - open) * 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw - 4, topY - 4);
      ctx.lineTo(hw + 4, topY - 4);
      ctx.lineTo(hw + 4, topY + toothDepth);
      ctx.quadraticCurveTo(0, topY + toothDepth + 2.5 - mood * 1.4, -hw - 4, topY + toothDepth);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Warm curved tongue peeking from bottom of open vowels (EH / AA / TH — kept clean on pursed OO!)
  if (open > 0.38 && round < 0.60) {
    const tongueVis = Math.max(0, Math.min(1, (open - 0.38) / 0.32)) * (1 - Math.max(0, (round - 0.25) / 0.35));
    if (tongueVis > 0.05) {
      ctx.save();
      ctx.globalAlpha = tongueVis;
      ctx.fillStyle = "#e86e78";
      const tw = hw * 0.72;
      const tPeak = botY - 5.5 - open * 6.5;
      ctx.beginPath();
      ctx.moveTo(-tw, botY + 6);
      ctx.bezierCurveTo(-tw * 0.62, tPeak, tw * 0.62, tPeak, tw, botY + 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();

  // Crisp outer ink outline (zero internal clutter!)
  traceMouth();
  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = 6.5;
  ctx.stroke();
}

/** Modular Mouth Node (100% Bézier curves!) */
function drawMouthNode(
  ctx: CanvasRenderingContext2D,
  expr: ModernExpr,
  mouthOpen: number,
  liveT: number | null,
  mouthShape?: MouthShape
) {
  if (mouthShape) {
    drawVisemeMouth(ctx, mouthShape, liveT);
    return;
  }

  const isLive = liveT !== null;
  const tL = liveT ?? 0;
  const trembleX = isLive ? Math.sin(tL * 15) * 0.7 : 0;

  ctx.strokeStyle = CHAR_INK;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (expr === "relieved_squeeze" || expr === "angry_panic") {
    const clench = isLive ? Math.sin(tL * 6.5) * 2.0 : 0;
    const hw = 30 + clench * 0.7;
    const h = 22 - clench * 0.5;
    const y0 = 34;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-hw, y0 + 2);
    ctx.lineTo(hw, y0 + 2);
    ctx.bezierCurveTo(hw + 4, y0 + h, hw - 6, y0 + h + 2, 0, y0 + h + 2);
    ctx.bezierCurveTo(-hw + 6, y0 + h + 2, -hw - 4, y0 + h, -hw, y0 + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-hw, y0 + h * 0.54);
    ctx.lineTo(hw, y0 + h * 0.54);
    for (const tx of [-14, 0, 14]) {
      ctx.moveTo(tx, y0 + 2);
      ctx.lineTo(tx, y0 + h + 1);
    }
    ctx.stroke();
  } else if (expr === "furious_shout") {
    // Roaring wide open shouting mouth (inverted trapezoid arch with sharp upper tooth row!)
    const shoutAmt = Math.max(0.45, Math.min(1.0, mouthOpen * 0.9 + 0.45));
    const mw = 28 + shoutAmt * 10;
    const topY = 32;
    const botY = 48 + shoutAmt * 22;
    const traceRoar = () => {
      ctx.beginPath();
      ctx.moveTo(-mw * 0.82, topY);
      ctx.quadraticCurveTo(0, topY - 8, mw * 0.82, topY);
      ctx.bezierCurveTo(mw * 1.06, botY, -mw * 1.06, botY, -mw * 0.82, topY);
      ctx.closePath();
    };
    traceRoar();
    ctx.fillStyle = "#4d1220";
    ctx.fill();
    ctx.save();
    traceRoar();
    ctx.clip();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-mw, topY - 6, mw * 2, 12);
    ctx.fillStyle = "#d95b68";
    ctx.beginPath();
    ctx.moveTo(-16, botY + 4);
    ctx.bezierCurveTo(-10, botY - 11, 10, botY - 11, 16, botY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    traceRoar();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6.5;
    ctx.stroke();
  } else if (expr === "angry_scowl") {
    // Cold tight downward grimace with subtle angry corner sneer!
    const q = isLive ? Math.sin(tL * 8) * 1.2 : 0;
    ctx.beginPath();
    ctx.moveTo(-26, 52 + q);
    ctx.bezierCurveTo(-12, 38, 10, 40, 26, 56 - q);
    ctx.stroke();
  } else if (expr === "amazed_smile") {
    // Bright open delighted smile (taller & softer than happy_relief, paired with wide sparkling eyes!)
    const openAmt = Math.max(0.25, Math.min(0.85, mouthOpen * 0.7 + 0.25));
    const mw = 24 + openAmt * 7;
    const topY = 38;
    const botY = 50 + openAmt * 16;
    const traceJoy = () => {
      ctx.beginPath();
      ctx.moveTo(-mw, topY);
      ctx.quadraticCurveTo(0, topY + 7, mw, topY);
      ctx.bezierCurveTo(mw * 0.65, botY, -mw * 0.65, botY, -mw, topY);
      ctx.closePath();
    };
    traceJoy();
    ctx.fillStyle = "#692030";
    ctx.fill();
    ctx.save();
    traceJoy();
    ctx.clip();
    ctx.fillStyle = "#e8707c";
    ctx.beginPath();
    ctx.moveTo(-14, botY + 3);
    ctx.bezierCurveTo(-8, botY - 9, 8, botY - 9, 14, botY + 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    traceJoy();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6.5;
    ctx.stroke();
  } else if (expr === "sinister_grin") {
    // Wide chilling villainous toothy grin curving sharply up at the corners!
    const pulse = isLive ? Math.sin(tL * 3.8) * 1.4 : 0;
    ctx.fillStyle = "#f5f8fc";
    ctx.beginPath();
    ctx.moveTo(-34, 34 - pulse);
    ctx.bezierCurveTo(-16, 44, 16, 44, 34, 34 - pulse);
    ctx.bezierCurveTo(26, 64 + pulse, -26, 64 + pulse, -34, 34 - pulse);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Subtle clenched-teeth horizontal bite line
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-24, 46);
    ctx.quadraticCurveTo(0, 52, 24, 46);
    ctx.stroke();
  } else if (expr === "eager_grin") {
    // Asymmetric sly/eager smirk curving up confidently on one side!
    const pulse = isLive ? Math.sin(tL * 3.2) * 1.4 : 0;
    ctx.beginPath();
    ctx.moveTo(-24, 46);
    ctx.bezierCurveTo(-4, 52 + pulse, 14, 48, 28, 35 - pulse);
    ctx.stroke();
  } else if (expr === "warm_smirk") {
    // Calm, poised, mastermind closed upward smile!
    const pulse = isLive ? Math.sin(tL * 2.2) * 1.2 : 0;
    ctx.beginPath();
    ctx.moveTo(-22, 42);
    ctx.bezierCurveTo(-8, 56 + pulse, 12, 56 + pulse, 24, 40);
    ctx.stroke();
  } else if (expr === "awe_gasp") {
    // Small soft amazed open mouth ("wait... what?!") — much subtler than full shock O!
    const g = isLive ? Math.sin(tL * 3.8) * 1.1 : 0;
    ctx.fillStyle = "#5c1b29";
    ctx.beginPath();
    ctx.moveTo(-12, 46);
    ctx.bezierCurveTo(-12, 34 - g, 12, 34 - g, 12, 46);
    ctx.bezierCurveTo(12, 57 + g, -12, 57 + g, -12, 46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expr === "happy_relief") {
    const openAmt = Math.max(0.22, Math.min(1.0, mouthOpen * 0.85 + 0.22));
    const mw = 28 + openAmt * 10;
    const topY = 36 - openAmt * 2;
    const botY = 50 + openAmt * 22;

    const traceSmile = () => {
      ctx.beginPath();
      ctx.moveTo(-mw, topY);
      ctx.quadraticCurveTo(0, topY + 4, mw, topY);
      ctx.bezierCurveTo(mw * 0.82, botY, -mw * 0.82, botY, -mw, topY);
      ctx.closePath();
    };

    // 1. Fill mouth cavity
    traceSmile();
    ctx.fillStyle = "#5c1b29";
    ctx.fill();

    // 2. Clip teeth & soft tongue cleanly INSIDE mouth cavity (unstroked!)
    ctx.save();
    traceSmile();
    ctx.clip();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-mw - 4, topY - 2, mw * 2 + 8, 8 + openAmt * 3);
    ctx.fillStyle = "#e86e78";
    ctx.beginPath();
    ctx.moveTo(-18, botY + 4);
    ctx.bezierCurveTo(-12, botY - 12, 12, botY - 12, 18, botY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 3. Re-trace ONLY the clean outer smile contour and stroke!
    traceSmile();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6.5;
    ctx.stroke();
  } else if (expr === "nervous" || expr === "eyes_closed") {
    const q1 = isLive ? Math.sin(tL * 4.2) * 1.3 : 0;
    const q2 = isLive ? Math.cos(tL * 3.8) * 1.1 : 0;
    ctx.beginPath();
    ctx.moveTo(-28, 46 + q1 * 0.4);
    ctx.quadraticCurveTo(-18, 35 - q1, -9, 46 + q2 * 0.4);
    ctx.quadraticCurveTo(0, 56 + q1, 9, 45 - q2 * 0.4);
    ctx.quadraticCurveTo(18, 35 + q2, 28, 46 - q1 * 0.4);
    ctx.stroke();
  } else if (expr === "shock") {
    const gasp = isLive ? Math.sin(tL * 4.4) * 1.6 : 0;
    const rx = 18 - gasp * 0.2;
    const ry = 23 + gasp;
    const mx = trembleX * 0.3;
    const my = 48;
    ctx.fillStyle = "#5c1b29";
    ctx.beginPath();
    ctx.moveTo(mx - rx, my);
    ctx.bezierCurveTo(mx - rx, my - ry, mx + rx, my - ry, mx + rx, my);
    ctx.bezierCurveTo(mx + rx, my + ry, mx - rx, my + ry, mx - rx, my);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expr === "talking") {
    const open = Math.max(0, Math.min(1, mouthOpen));
    drawVisemeMouth(
      ctx,
      {
        open,
        width: 1.0 + (1 - open) * 0.14,
        round: open > 0.65 ? 0.32 : 0.16,
        teeth: open > 0.18 ? 0.78 : 0,
        mood: 0,
      },
      liveT
    );
  } else if (expr === "sad_plead") {
    ctx.beginPath();
    ctx.moveTo(-20, 54);
    ctx.quadraticCurveTo(0, 40, 20, 54);
    ctx.stroke();
  } else {
    // Crisp slight asymmetric 3/4 smirk/neutral line
    const curve = isLive ? Math.sin(tL * 1.6 + 0.4) * 1.6 : 0;
    ctx.beginPath();
    ctx.moveTo(-20, 46);
    ctx.quadraticCurveTo(2, 46 + curve, 22, 44);
    ctx.stroke();
  }
}

// ============================================================================
// MAIN MODULAR CHARACTER COMPOSER
// ============================================================================

export function drawModernChar(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  opts: DrawCharOpts = {}
): void {
  const {
    view = "front",
    facing = 1,
    expr = "nervous",
    armPose = "hips",
    blink = false,
    sweat = false,
    mouthOpen = 0.6,
    mouthShape,
    headTilt = 0,
    headShiftX = 0,
    walkPhase = 0,
    walkBlend,
    runIntensity = 0,
    dancePhase = 0,
    wavePhase = 0,
    seated = false,
    posture: postureOpt,
    actionPhase = 0.5,
    tears = false,
    tremble = 0,
    lookX = 0,
    lookY = 0,
    breath = 0,
    squash = 0,
    armOffsetL = [0, 0],
    armOffsetR = [0, 0],
    bodyLean = 0,
    stanceWidth = 0,
    kneeBend = 0,
    footOffsetL = [0, 0],
    footOffsetR = [0, 0],
    heelLiftL = 0,
    heelLiftR = 0,
    mugState,
    cameraPitch = 0,
    cameraYaw,
    signedCameraYaw,
    headYaw = 0,
    partMask = "all",
    skipPitchLayoutShift = false,
    shoulderSpanOverride,
    liveTime,
    liveSeed = 0,
  } = opts;

  const drawAll = partMask === "all";
  const drawLegs = drawAll || partMask === "legs";
  const drawFarArm = drawAll || partMask === "far_arm";
  const drawTorso = drawAll;
  const drawNearArm = drawAll || partMask === "near_arm";
  const drawHeadNeck = drawAll || partMask === "head_neck";

  const pitch = Math.max(-1, Math.min(1, cameraPitch));
  const pitchHi = Math.max(0, pitch);
  const pitchLo = Math.max(0, -pitch);

  // Fully continuous floating-point 360° turnaround (ZERO 7.5° quantization!)
  const hasSignedYaw = signedCameraYaw !== undefined;
  const hasContinuousYaw = hasSignedYaw || cameraYaw !== undefined;
  const absYawRad = hasSignedYaw
    ? Math.min(Math.PI, Math.abs(wrapAnglePi(signedCameraYaw)))
    : cameraYaw !== undefined
      ? Math.max(0, Math.min(Math.PI, cameraYaw))
      : 0;
  const yawDegRaw = (absYawRad * 180) / Math.PI;
  const yawRadSmooth = absYawRad;

  const hasLive = liveTime !== undefined;
  const lt = hasLive ? liveTime + liveSeed * 1.73 : 0;

  const effBreath = hasLive ? breath + Math.sin(lt * 1.75) * 0.18 : breath;
  const effHeadTilt = hasLive ? headTilt + Math.sin(lt * 1.15 + 0.5) * 0.012 : headTilt;
  const effLookX = hasLive ? lookX + Math.sin(lt * 0.95 + 0.8) * 0.08 : lookX;
  const effLookY = hasLive ? lookY + Math.cos(lt * 1.05 + 0.4) * 0.05 : lookY;
  const autoBlink =
    hasLive &&
    expr !== "shock" &&
    expr !== "furious_shout" &&
    expr !== "awe_gasp" &&
    (lt + 1.4) % 3.6 > 3.47;
  const effBlink = blink || autoBlink;

  const posture: CharPosture = postureOpt ?? (seated ? "seated" : "standing");
  const isSeated = posture === "seated";
  const isKneeling = posture === "kneeling";
  const isCrawling = posture === "crawling";
  const isLying = posture === "lying";

  const isProfile = hasContinuousYaw ? yawDegRaw >= 82.5 && yawDegRaw <= 101.25 : view === "profile";
  const isBack = hasContinuousYaw ? yawDegRaw > 161.25 : view === "back";
  const isBack34 = hasContinuousYaw ? yawDegRaw > 101.25 && yawDegRaw <= 161.25 : view === "back_three_quarter";
  const isThreeQuarter = hasContinuousYaw ? yawDegRaw > 0 && yawDegRaw < 82.5 : view === "three_quarter";
  // Continuous turn34, profileBlend, and backT (for legacy 2D body layers; head uses full 360° continuous theta!)
  const turn34 = hasContinuousYaw
    ? isProfile
      ? 1.0
      : isBack
        ? 0.0
        : isBack34
          ? 0.68
          : (yawDegRaw / 82.5) * 0.96
    : isProfile
      ? 1.0
      : isThreeQuarter || isBack34
        ? 0.68
        : 0.34;
  const profileBlend = hasContinuousYaw ? Math.pow(Math.sin(yawRadSmooth), 1.4) : isProfile ? 1 : 0;
  const backT = hasContinuousYaw && isBack34 ? Math.max(0, Math.min(1, (yawDegRaw - 101.25) / 60)) : 0.5;

  // When rendering `partMask === "head_neck"` with `signedCameraYaw`, skip outer canvas mirror flip so
  // headTilt, headShiftX, lookX, hair part & sweat stay 100% un-flipped across 0°!
  const skipOuterFlip = partMask === "head_neck" && hasSignedYaw;

  ctx.save();
  if (!skipOuterFlip && (hasContinuousYaw || isProfile || isThreeQuarter || isBack34) && facing === -1) {
    ctx.translate(600, 0);
    ctx.scale(-1, 1);
  }

  // Optional trembling micro-shiver (for "Дрожа, ты ползёшь" & tearful shock!)
  if (tremble > 0) {
    const shT = hasLive ? lt : actionPhase * 10;
    ctx.translate(Math.sin(shT * 31) * tremble * 4.5, Math.cos(shT * 27) * tremble * 2.5);
  }

  // Grounded sole pivot at `(300, 960)` for whole-body squash/lean
  const soleY = 960;

  // =========================================================================
  // DEDICATED FEATURE-ANIMATION POSTURE: TRUE HANDS-AND-KNEES CRAWLING!
  // Seamless shoulder/collar-tucked neck bridge + lifted head looking forward!
  // =========================================================================
  if (isCrawling) {
    const cyc = walkPhase * Math.PI * 2;
    const armFwd = Math.sin(cyc) * 56;
    const kneeFwd = Math.sin(cyc + Math.PI) * 48;
    const liftNearHand = Math.max(0, Math.cos(cyc)) * 26;
    const liftFarHand = Math.max(0, -Math.cos(cyc)) * 26;
    const bobC = Math.abs(Math.sin(cyc)) * 9;

    // 1. Far crawling knee + shin sliding along ground
    ctx.save();
    ctx.fillStyle = shadeHex(cfg.pantsColor, 0.78);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const fkX = 212 - kneeFwd * 0.6;
    const fkY = soleY - 26;
    ctx.beginPath();
    ctx.moveTo(188, 768 - bobC);
    ctx.bezierCurveTo(222, 818, fkX + 26, fkY - 35, fkX + 18, fkY + 14);
    ctx.bezierCurveTo(fkX - 18, fkY + 22, fkX - 96, fkY + 18, fkX - 114, fkY + 8);
    ctx.lineTo(fkX - 108, fkY - 22);
    ctx.bezierCurveTo(fkX - 50, fkY - 20, fkX - 24, fkY - 24, 160, 788 - bobC);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2. Far reaching hand planting onto puddle surface
    drawArmNode(
      ctx,
      366,
      716 - bobC,
      416 - armFwd * 0.45,
      826 - liftFarHand * 0.5,
      434 - armFwd,
      soleY - 22 - liftFarHand,
      cfg.topColor,
      cfg.skin,
      true,
      cfg.wristband
    );

    // 3. LOWER JACKET LAYER: Hunched forward crawling torso (spine angle = 1.02 rad!)
    const crawlSpine = 1.02;
    const collarX = 270 + Math.sin(crawlSpine) * 154;
    const collarY = 774 - bobC - Math.cos(crawlSpine) * 154;

    ctx.save();
    ctx.translate(270, 774 - bobC);
    ctx.rotate(crawlSpine);
    drawTorsoNode(ctx, cfg, 0, -162, 165, true, false, 1.0, effBreath);
    ctx.restore();

    // 4. MIDDLE LAYER: INDEPENDENT SPINE-ALIGNED NECK (tucked INSIDE the hoodie collar!)
    drawNeckNode(ctx, cfg, collarX + headShiftX * 14, collarY, crawlSpine, 42);

    // 5. UPPER JACKET COLLAR LAYER: Curved front hoodie collar rim wrapping OVER the base of the neck!
    ctx.save();
    ctx.translate(collarX, collarY);
    ctx.rotate(crawlSpine);
    ctx.fillStyle = cfg.collarColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-42, 18);
    ctx.bezierCurveTo(-18, -6, 24, -6, 48, 16);
    ctx.bezierCurveTo(42, 42, 14, 52, -20, 48);
    ctx.bezierCurveTo(-40, 44, -48, 32, -42, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp curved upper collar fold line hugging the neck naturally
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(-30, 14);
    ctx.bezierCurveTo(-8, 28, 18, 28, 36, 16);
    ctx.stroke();
    ctx.restore();

    // 6. Near crawling knee + sneaker cycling cleanly in foreground
    ctx.save();
    ctx.fillStyle = cfg.pantsColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const nkX = 202 + kneeFwd * 0.6;
    const nkY = soleY - 22;
    ctx.beginPath();
    ctx.moveTo(176, 776 - bobC);
    ctx.bezierCurveTo(214, 824, nkX + 28, nkY - 35, nkX + 20, nkY + 14);
    ctx.bezierCurveTo(nkX - 18, nkY + 22, nkX - 98, nkY + 18, nkX - 118, nkY + 10);
    ctx.lineTo(nkX - 112, nkY - 22);
    ctx.bezierCurveTo(nkX - 52, nkY - 18, nkX - 22, nkY - 22, 148, 798 - bobC);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#252b38";
    ctx.beginPath();
    ctx.moveTo(nkX - 102, nkY - 20);
    ctx.lineTo(nkX - 102, nkY + 18);
    ctx.lineTo(nkX - 140, nkY + 18);
    ctx.bezierCurveTo(nkX - 144, nkY, nkX - 134, nkY - 18, nkX - 102, nkY - 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 7. Near reaching arm extending forward into puddles!
    drawArmNode(
      ctx,
      344,
      728 - bobC,
      390 + armFwd * 0.45,
      834 - liftNearHand * 0.5,
      422 + armFwd,
      soleY - 20 - liftNearHand,
      cfg.topColor,
      cfg.skin,
      false,
      null
    );

    // 8. TOP LAYER: INDEPENDENT LIFTED HEAD (`omitNeck: true`, pivoted at top end of spine neck!)
    drawHeadNode(
      ctx,
      cfg,
      collarX,
      collarY,
      effHeadTilt - 0.08,
      headShiftX,
      true,
      false,
      1.0,
      expr,
      effBlink,
      mouthOpen,
      effLookX,
      effLookY,
      sweat,
      tears,
      hasLive ? lt : null,
      crawlSpine,
      true // Neck already drawn cleanly underneath upper jacket collar layer!
    );
    ctx.restore();
    return;
  }

  // =========================================================================
  // DEDICATED FEATURE-ANIMATION POSTURE: SUPINE LYING ON HIS BACK (~45° TO CAMERA!)
  // Both shoulders & chest rest flat on the wet asphalt, near knee gently bent up,
  // head resting on bunched hood & tilting softly LEFT (~45°) toward the viewer!
  // =========================================================================
  if (isLying) {
    const turnP = Math.max(0, Math.min(1, actionPhase));
    const groundY = soleY - 62;
    const breathRise = effBreath * 4.5;
    // Gently fit full supine length (feet + hair spikes) with clean unclipped margins inside 600px card!
    ctx.save();
    ctx.translate(300, soleY);
    ctx.scale(0.93, 0.93);
    ctx.translate(-300, -soleY);
    ctx.translate(-42, 0);

    // 1. Far outstretched leg resting flat on wet asphalt
    ctx.save();
    ctx.fillStyle = shadeHex(cfg.pantsColor, 0.78);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(272, groundY - 24);
    ctx.bezierCurveTo(212, groundY - 34, 152, groundY - 18, 86, groundY + 4);
    ctx.lineTo(94, groundY + 34);
    ctx.bezierCurveTo(156, groundY + 20, 214, groundY + 12, 276, groundY + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Far sneaker resting on side
    ctx.fillStyle = "#1b1f2b";
    ctx.beginPath();
    ctx.moveTo(92, groundY + 2);
    ctx.lineTo(54, groundY + 10);
    ctx.lineTo(62, groundY + 40);
    ctx.bezierCurveTo(78, groundY + 42, 92, groundY + 36, 98, groundY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Near leg lying supine with softly bent knee rising naturally in 3/4 depth!
    ctx.fillStyle = cfg.pantsColor;
    ctx.beginPath();
    ctx.moveTo(286, groundY + 2);
    ctx.bezierCurveTo(234, groundY - 42, 186, groundY - 46, 158, groundY - 14);
    ctx.bezierCurveTo(132, groundY + 14, 118, groundY + 30, 102, groundY + 44);
    ctx.lineTo(134, groundY + 56);
    ctx.bezierCurveTo(156, groundY + 38, 174, groundY + 16, 198, groundY + 10);
    ctx.bezierCurveTo(226, groundY + 22, 258, groundY + 36, 294, groundY + 42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Near sneaker planted on wet pavement
    ctx.fillStyle = "#252b38";
    ctx.beginPath();
    ctx.moveTo(106, groundY + 34);
    ctx.lineTo(74, groundY + 56);
    ctx.lineTo(118, groundY + 62);
    ctx.bezierCurveTo(132, groundY + 56, 134, groundY + 44, 124, groundY + 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 3. Far arm resting relaxed slightly up-back on asphalt behind supine shoulder
    drawArmNode(
      ctx,
      392,
      groundY - 46,
      368,
      groundY - 76,
      324,
      groundY - 72,
      cfg.topColor,
      cfg.skin,
      true,
      cfg.wristband
    );

    // 4. LOWER JACKET LAYER: Bunched olive hood resting on asphalt BEHIND neck & head (like a soft pillow!)
    ctx.save();
    ctx.fillStyle = cfg.collarColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(418, groundY - 48);
    ctx.bezierCurveTo(464, groundY - 62, 514, groundY - 42, 518, groundY + 4);
    ctx.bezierCurveTo(516, groundY + 36, 466, groundY + 42, 424, groundY + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5. MIDDLE LAYER: INDEPENDENT HORIZONTAL SPINE-ALIGNED NECK (ABOVE back hood, UNDERNEATH front chest jacket!)
    const lieCollarX = 434;
    const lieCollarY = groundY - 8 - breathRise * 0.5;
    drawNeckNode(ctx, cfg, lieCollarX + headShiftX * 14, lieCollarY, 1.48, 42);

    // 6. UPPER JACKET LAYER: Broad supine olive-parka chest & curved front collar rim wrapping OVER the base of the neck!
    ctx.save();
    ctx.fillStyle = cfg.topColor;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    // Top-far shoulder -> hip
    ctx.moveTo(432, groundY - 46 - breathRise);
    ctx.bezierCurveTo(380, groundY - 56 - breathRise, 318, groundY - 44, 268, groundY - 26);
    // Waist hem curving cleanly down toward near hip
    ctx.bezierCurveTo(256, groundY + 4, 264, groundY + 36, 286, groundY + 48);
    // Near belly/chest side sweeping back to near shoulder
    ctx.bezierCurveTo(346, groundY + 56, 408, groundY + 48, 444, groundY + 22 - breathRise * 0.5);
    // Smooth concave front collar rim hugging cleanly AROUND the base of the neck!
    ctx.bezierCurveTo(434, groundY + 2 - breathRise * 0.6, 428, groundY - 26 - breathRise, 432, groundY - 46 - breathRise);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Center parka zipper & hood drawstrings running cleanly down his upward-facing chest!
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = INNER_INK;
    ctx.beginPath();
    ctx.moveTo(430, groundY - 12 - breathRise);
    ctx.bezierCurveTo(382, groundY - 4 - breathRise * 0.5, 326, groundY + 4, 272, groundY + 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(346, groundY + 18);
    ctx.lineTo(312, groundY + 22);
    ctx.lineTo(316, groundY + 42);
    ctx.stroke();
    ctx.strokeStyle = "#d9e2ec";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(424, groundY - 20 - breathRise);
    ctx.lineTo(392, groundY - 16 - breathRise);
    ctx.moveTo(426, groundY - 4 - breathRise);
    ctx.lineTo(394, groundY + 2 - breathRise);
    ctx.stroke();
    ctx.restore();

    // 7. Near arm resting naturally beside his body on the wet pavement (softly opening as he turns toward us!)
    drawArmNode(
      ctx,
      416,
      groundY + 16,
      368 + turnP * 10,
      groundY + 56,
      312 + turnP * 24,
      groundY + 62 - turnP * 10,
      cfg.topColor,
      cfg.skin,
      false,
      null
    );

    // 8. TOP LAYER: INDEPENDENT HEAD (`omitNeck: true`) — TRUE 45° HALF-FACE!
    // Scale head 0.78× relative to lying body so when lying card scales 1.48× to full adult length,
    // head diameter matches kneeling Max 1:1 while torso & legs read as full adult proportions!
    drawHeadNode(
      ctx,
      { ...cfg, headScale: (cfg.headScale ?? 1.0) * 0.78 },
      lieCollarX,
      lieCollarY,
      1.36 - 0.14 * turnP + effHeadTilt,
      headShiftX,
      false,
      false,
      0.85,
      expr,
      effBlink,
      mouthOpen,
      -(effLookX - 0.12),
      effLookY,
      sweat,
      tears,
      hasLive ? lt : null,
      1.48,
      true, // Neck already sandwiched cleanly between back hood & front chest jacket!
      true, // True 45° half-face (left ear + foreshortened 3/4 face!)
      true  // Flip local X so back of head + left ear rest on lower-near side, face gazes UP & 45° toward viewer!
    );
    ctx.restore();
    ctx.restore();
    return;
  }

  // Standing postures separate GROUNDED floor-anchored legs (2-bone IK) from pelvis-pivoted upper-body lean/squash
  // so leaning or crouching NEVER tilts sneakers off the floor into thin air!
  const useGroundedStandingIK = posture === "standing" && armPose !== "climb_ladder";

  if (!useGroundedStandingIK && (squash !== 0 || bodyLean !== 0)) {
    ctx.translate(300, soleY);
    if (bodyLean !== 0) ctx.rotate(bodyLean);
    if (squash !== 0) ctx.scale(1 - squash * 0.6, 1 + squash);
    ctx.translate(-300, -soleY);
  }

  const cx =
    armPose === "shove_both" && isProfile
      ? 248
      : isSeated && isProfile
      ? 256
      : 300;
  const runAmt = posture === "standing" ? Math.max(0, Math.min(1, runIntensity)) : 0;
  const effWalkBlend =
    posture === "standing"
      ? walkBlend !== undefined
        ? Math.max(0, Math.min(1, walkBlend))
        : walkPhase > 0
          ? 1
          : 0
      : 0;
  const isMovingLegs = effWalkBlend > 0.01 || runAmt > 0.01;
  // Animator's Survival Kit 4-phase walk bob: dips DOWN on Contact-Down (p ~ 0.12 & 0.62),
  // rises UP on Passing-Up (p ~ 0.37 & 0.87) for natural grounded weight!
  const walkBob =
    isMovingLegs && posture === "standing"
      ? (-Math.sin((walkPhase * 4 - 0.15) * Math.PI) * 11 + 2) * effWalkBlend
      : 0;
  const runBob = runAmt > 0 ? Math.sin((walkPhase * 4 - 0.35) * Math.PI) * 22 + 12 : 0;
  const bob = walkBob * (1 - runAmt) + runBob * runAmt;
  const breathLift = effBreath * 7;

  // ---- BIG–MEDIUM–SMALL VERTICAL PROPORTIONS (adapts to vertical cameraPitch!) ----
  const kneelDrop = isKneeling ? 132 : 0;
  // High top-down foreshortens legs & torso dramatically while head looms forward; low-angle elongates legs!
  const pitchHipShift = !skipPitchLayoutShift && posture === "standing" ? pitchHi * 82 - pitchLo * 42 : 0;
  const pitchTorsoTopShift = !skipPitchLayoutShift && posture === "standing" ? pitchHi * 176 - pitchLo * 34 : 0;
  const pitchTorsoBotShift = !skipPitchLayoutShift && posture === "standing" ? pitchHi * 76 - pitchLo * 38 : 0;
  const hipY = (isSeated && isProfile ? 708 : 756 - bob + (isSeated ? 44 : 0) + kneelDrop * 0.62) + pitchHipShift;
  const torsoTop = (isSeated && isProfile ? 334 : 362 - bob + (isSeated ? 44 : 0)) + kneelDrop - breathLift + pitchTorsoTopShift;
  const torsoBot = (isSeated && isProfile ? 698 : 762 - bob + (isSeated ? 44 : 0)) + kneelDrop * 0.85 + pitchTorsoBotShift;
  // Continuous neck X shift (smooth sin(theta) so crossing 0° or 161° NEVER snaps the head horizontally!)
  const continuousBaseTheta = hasSignedYaw
    ? wrapAnglePi(signedCameraYaw!)
    : hasContinuousYaw
      ? absYawRad
      : 0;
  const continuousHeadTheta = wrapAnglePi(continuousBaseTheta + headYaw + headShiftX * 0.14);
  const neckX = hasContinuousYaw
    ? cx + Math.sin(continuousBaseTheta) * (skipPitchLayoutShift ? 4 : 10)
    : cx + (isBack ? 0 : turn34 * (skipPitchLayoutShift ? 4 : 10));
  const neckY = torsoTop - 4 + (skipPitchLayoutShift ? 0 : pitchHi * 22 - pitchLo * 8);

  // Pelvis displacement in floor space for grounded standing IK (restrained, anatomical ranges!)
  const hipShiftX = useGroundedStandingIK ? Math.sin(bodyLean) * 105 : 0;
  const crouchSink = useGroundedStandingIK
    ? Math.max(0, -squash) * 65 + Math.max(0, kneeBend) * 26 + Math.abs(bodyLean) * 12
    : 0;
  const stretchRise = useGroundedStandingIK ? Math.max(0, squash) * 10 : 0;
  const pelvisY = hipY + crouchSink - stretchRise;

  // ---- 1. LEGS NODE (Grounded 2-Bone IK Standing, 4-Phase Walk, Ladder climb, Kneeling, OR seated!) ----
  const evalWalkLeg = (ph: number, strideAmp: number, liftAmp: number) => {
    const p = ((ph % 1) + 1) % 1;
    // 0..0.56: Grounded stance — foot stays flat on floor pushing linearly backward (+stride -> -stride)
    // with natural heel-off roll during the final 32% of push-off!
    if (p < 0.56) {
      const u = p / 0.56;
      return {
        x: strideAmp * (1 - 2 * u),
        lift: 0,
        heel: u > 0.66 ? ((u - 0.66) / 0.34) * 0.85 : 0,
      };
    }
    // 0.56..1.0: Swing phase — knee bends smoothly through passing position and lands on front heel!
    const u = (p - 0.56) / 0.44;
    const ease = 0.5 - 0.5 * Math.cos(u * Math.PI);
    const lift = Math.pow(Math.sin(u * Math.PI), 0.85) * liftAmp;
    return {
      x: strideAmp * (-1 + 2 * ease),
      lift,
      heel: Math.max(0, 1 - u * 2.4) * 0.55,
    };
  };

  const stride = effWalkBlend > 0.01 && posture === "standing" ? Math.sin(walkPhase * Math.PI * 2) * (isProfile ? 68 : 36) * effWalkBlend : 0;
  if (drawLegs && posture === "standing") {
    if (armPose === "climb_ladder") {
      // Opposite-limb rung stepping: alternating high knee/foot lifts matching hand-over-hand ladder climb!
      const cLeg = Math.sin(actionPhase * Math.PI * 2);
      const liftFar = Math.max(0, cLeg) * 82 + 12;
      const liftNear = Math.max(0, -cLeg) * 82 + 12;
      drawLegNode(ctx, cx + 44, hipY, 10, liftFar, soleY, cfg.pantsColor, true, true, pitch, undefined, 0, skipPitchLayoutShift);
      drawLegNode(ctx, cx - 44, hipY, -10, liftNear, soleY, cfg.pantsColor, !isBack, false, pitch, undefined, 0, skipPitchLayoutShift);
    } else if (isProfile) {
      const stancePx = stanceWidth * 44;
      const nearWalk = evalWalkLeg(walkPhase, 84, 52);
      const farWalk = evalWalkLeg(walkPhase + 0.5, 84, 52);
      const wFarX = (cx - 22 - stancePx) * (1 - effWalkBlend) + (cx + farWalk.x) * effWalkBlend + footOffsetL[0];
      const wNearX = (cx + 26 + stancePx) * (1 - effWalkBlend) + (cx + nearWalk.x) * effWalkBlend + footOffsetR[0];
      const wFarL = farWalk.lift * effWalkBlend + Math.max(0, footOffsetL[1]);
      const wNearL = nearWalk.lift * effWalkBlend + Math.max(0, footOffsetR[1]);
      const wFarHeel = Math.max(heelLiftL, farWalk.heel * effWalkBlend);
      const wNearHeel = Math.max(heelLiftR, nearWalk.heel * effWalkBlend);

      if (runAmt > 0.01) {
        // Authentic 4-phase athletic sprint cycle (stance push-back -> toe-off -> high-heel swing -> knee drive!)
        const evalRunLeg = (ph: number) => {
          const p = ((ph % 1) + 1) % 1;
          if (p < 0.36) {
            const u = p / 0.36;
            return {
              x: 108 - u * 222,
              lift: 0,
              heel: u > 0.60 ? ((u - 0.60) / 0.40) * 0.90 : 0,
            };
          }
          const u = (p - 0.36) / 0.64;
          const ease = 0.5 - 0.5 * Math.cos(u * Math.PI);
          const lift = Math.sin(u * Math.PI) * 86;
          return {
            x: -114 + ease * 222,
            lift,
            heel: Math.max(0, 1 - u * 2.1) * 0.8,
          };
        };
        const nearRun = evalRunLeg(walkPhase);
        const farRun = evalRunLeg(walkPhase + 0.5);
        const farFootX = wFarX * (1 - runAmt) + (cx + farRun.x + footOffsetL[0]) * runAmt;
        const nearFootX = wNearX * (1 - runAmt) + (cx + nearRun.x + footOffsetR[0]) * runAmt;
        const farLift = wFarL * (1 - runAmt) + (farRun.lift + Math.max(0, footOffsetL[1])) * runAmt;
        const nearLift = wNearL * (1 - runAmt) + (nearRun.lift + Math.max(0, footOffsetR[1])) * runAmt;
        drawLegNode(ctx, cx - 8 + hipShiftX, pelvisY, 0, farLift, soleY, cfg.pantsColor, true, true, pitch, farFootX, Math.max(wFarHeel, farRun.heel * runAmt), skipPitchLayoutShift);
        drawLegNode(ctx, cx + 10 + hipShiftX, pelvisY, 0, nearLift, soleY, cfg.pantsColor, true, false, pitch, nearFootX, Math.max(wNearHeel, nearRun.heel * runAmt), skipPitchLayoutShift);
      } else {
        drawLegNode(ctx, cx - 8 + hipShiftX, pelvisY, 0, wFarL, soleY, cfg.pantsColor, true, true, pitch, wFarX, wFarHeel, skipPitchLayoutShift);
        drawLegNode(ctx, cx + 10 + hipShiftX, pelvisY, 0, wNearL, soleY, cfg.pantsColor, true, false, pitch, wNearX, wNearHeel, skipPitchLayoutShift);
      }
    } else {
      const baseHalf = Math.round(44 - profileBlend * 34);
      const stancePx = stanceWidth * 46;
      const standFarX = cx + baseHalf + 4 + stancePx;
      const standNearX = cx - baseHalf - 4 - stancePx;

      // True 3/4 passing walk cycle: bold, readable cartoon A-frame stride crossing cleanly past center!
      const walkHipHalf = Math.round(baseHalf * (1 - 0.58 * effWalkBlend));
      const nearWalk = evalWalkLeg(walkPhase, 94, 52);
      const farWalk = evalWalkLeg(walkPhase + 0.5, 94, 52);

      const farFootX = standFarX * (1 - effWalkBlend) + (cx + 12 + farWalk.x) * effWalkBlend + footOffsetL[0];
      const nearFootX = standNearX * (1 - effWalkBlend) + (cx - 12 + nearWalk.x) * effWalkBlend + footOffsetR[0];
      const farLift = farWalk.lift * effWalkBlend + Math.max(0, footOffsetL[1]);
      const nearLift = nearWalk.lift * effWalkBlend + Math.max(0, footOffsetR[1]);
      const farHeel = Math.max(heelLiftL, farWalk.heel * effWalkBlend);
      const nearHeel = Math.max(heelLiftR, nearWalk.heel * effWalkBlend);

      drawLegNode(ctx, cx + walkHipHalf + hipShiftX * 0.85, pelvisY, 0, farLift, soleY, cfg.pantsColor, true, true, pitch, farFootX, farHeel, skipPitchLayoutShift);
      drawLegNode(ctx, cx - walkHipHalf + hipShiftX * 0.85, pelvisY, 0, nearLift, soleY, cfg.pantsColor, !isBack && !isBack34, false, pitch, nearFootX, nearHeel, skipPitchLayoutShift);
    }
  } else if (drawLegs && isKneeling) {
    drawKneelingLegNode(ctx, cx, hipY, soleY, cfg.pantsColor, isProfile, true);
    drawKneelingLegNode(ctx, cx, hipY, soleY, cfg.pantsColor, isProfile, false);
  } else if (drawLegs && isSeated) {
    // Draw seated legs cleanly BEHIND the front torso/hoodie layer (never overlapping the hoodie front!)
    if (isProfile) {
      drawSeatedLegNode(ctx, cx + 18, hipY - 8, soleY, cfg.pantsColor, true, true, true);
      drawSeatedLegNode(ctx, cx - 2, hipY, soleY, cfg.pantsColor, true, true, false);
    } else {
      drawSeatedLegNode(ctx, cx + 48, hipY - 12, soleY, cfg.pantsColor, false, true, true);
      drawSeatedLegNode(ctx, cx - 48, hipY - 12, soleY, cfg.pantsColor, false, false, false);
    }
  }

  // ---- UPPER-BODY TRANSFORM (pivoted at PELVIS so torso/arms/head lean & squash while feet stay glued to floor!) ----
  if (useGroundedStandingIK) {
    ctx.save();
    ctx.translate(cx + hipShiftX, pelvisY);
    if (bodyLean !== 0) ctx.rotate(bodyLean);
    if (squash !== 0) ctx.scale(1 - squash * 0.48, 1 + squash * 0.82);
    ctx.translate(-cx, -hipY);
  }

  // ---- 2. FAR ARM NODE (pivoted at far shoulder, slightly darker tonal shift for crisp separation!) ----
  const shY = torsoTop + 56;
  const [lxOff, lyOff] = armOffsetL;
  const [rxOff, ryOff] = armOffsetR;
  // Contralateral walk arm swing: bold, charismatic silhouette separation with natural elbow bend!
  const runArm = effWalkBlend > 0.01 ? Math.cos(walkPhase * Math.PI * 2) * 82 * effWalkBlend : 0;
  const armLag = effWalkBlend > 0.01 ? Math.sin(walkPhase * Math.PI * 2) * 24 * effWalkBlend : 0;

  // Far arm sits behind torso on leading (+X) side in 3/4 & profile — angled cleanly outside hem so it reads in silhouette!
  const farShX =
    shoulderSpanOverride !== undefined
      ? cx + Math.round(shoulderSpanOverride)
      : cx + Math.round(96 - profileBlend * 70);
  const dWave = Math.sin(dancePhase * Math.PI * 2);
  const useSprintArms = runAmt > 0.01 && isProfile && (armPose === "idle" || armPose === "hips");
  if (drawFarArm) {
  if (useSprintArms) {
    // Contralateral bent pumping sprint arm (far arm swings opposite near leg — stays strictly inside 600px card!)
    const pump = Math.cos(walkPhase * Math.PI * 2); // +1 = forward drive, -1 = back pull
    const elX = farShX - 4 + pump * 66;
    const elY = shY + 98 - pump * 18;
    const wrX = elX + 74 + pump * 22;
    const wrY = elY - 16 - pump * 62;
    drawArmNode(ctx, farShX, shY, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "hips") {
    drawArmNode(ctx, farShX, shY, farShX + 76 + rxOff * 0.4, shY + 92 + ryOff * 0.4, farShX + 28 + rxOff * 0.2, shY + 194 + ryOff * 0.2, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "plead" || armPose === "raise_right" || armPose === "point") {
    drawArmNode(ctx, farShX, shY, farShX + 76 + rxOff * 0.4, shY + 28 + ryOff * 0.4, farShX + 124 + rxOff, shY - 38 + ryOff, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "point_like") {
    // Expressive horizontal-right pointing gesture aimed toward TikTok/Shorts Follow & Like rail!
    const pulse = Math.sin(actionPhase * Math.PI * 2);
    const elX = farShX + 68 + pulse * 5 + rxOff * 0.4;
    const elY = shY + 34 + ryOff * 0.4;
    const wrX = Math.min(532, farShX + 142 + pulse * 14 + rxOff);
    const wrY = shY + 28 + pulse * 4 + ryOff;
    drawArmNode(ctx, farShX, shY, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, true, cfg.wristband, true);
    // Rig-native bold-ink cartoon pointing hand (tucked fingers + thumb + clear extended index finger)
    const handAngle = Math.atan2(wrY - elY, wrX - elX);
    ctx.save();
    ctx.translate(wrX, wrY);
    ctx.rotate(handAngle);
    ctx.fillStyle = shadeHex(cfg.skin, 0.94);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.88;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(8, -14);
    ctx.bezierCurveTo(18, -23, 25, -17, 19, -8);
    ctx.lineTo(44, -8);
    ctx.bezierCurveTo(54, -8, 54, 4, 44, 4);
    ctx.lineTo(19, 4);
    ctx.bezierCurveTo(25, 10, 22, 19, 11, 18);
    ctx.lineTo(1, 17);
    ctx.bezierCurveTo(-5, 16, -6, 11, -4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp interior crease separating curled fingers from index finger
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(19, 4);
    ctx.quadraticCurveTo(14, 10, 7, 11);
    ctx.stroke();
    ctx.restore();
  } else if (armPose === "hold_pass") {
    // Supporting far arm stays naturally braced at side while near arm proudly holds up the #50 Ausweis!
    drawArmNode(ctx, farShX, shY, farShX + 46 + rxOff * 0.4, shY + 122 + ryOff * 0.4, farShX + 38 + rxOff * 0.6, shY + 232 + ryOff * 0.6, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "hold_both") {
    drawArmNode(ctx, farShX, shY, farShX + 68 + rxOff * 0.4, shY + 42 + ryOff * 0.4, farShX + 86 + rxOff, shY - 18 + ryOff, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "dance") {
    drawArmNode(
      ctx,
      farShX,
      shY,
      farShX + 78 + dWave * 24,
      shY - 14 - dWave * 54,
      farShX + 116 + dWave * 36,
      shY - 102 - dWave * 74,
      cfg.topColor,
      cfg.skin,
      true,
      cfg.wristband
    );
  } else if (armPose === "selfie_vlog") {
    // Far arm gives a relaxed cheerful showcase gesture toward the sunny beach behind him,
    // easing cleanly down to his side as `actionPhase` drops 1 -> 0!
    const up = Math.max(0, Math.min(1, actionPhase));
    drawArmNode(
      ctx,
      farShX,
      shY,
      farShX + 38 + up * 42,
      shY + 114 - up * 56,
      farShX + 28 + up * 88,
      shY + 216 - up * 126,
      cfg.topColor,
      cfg.skin,
      true,
      cfg.wristband
    );
  } else if (armPose === "hold_phone") {
    if (isProfile) {
      drawArmNode(ctx, farShX, shY, farShX + 44, shY + 106, farShX + 126, shY + 72, cfg.topColor, cfg.skin, true, cfg.wristband);
    } else {
      drawArmNode(ctx, farShX, shY, farShX + 28, shY + 104, farShX - 18, shY + 128, cfg.topColor, cfg.skin, true, cfg.wristband);
    }
  } else if (armPose === "hold_crowbar") {
    drawArmNode(ctx, farShX, shY, farShX + 42, shY + 116, farShX + 34, shY + 224, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "hold_gamepad") {
    drawArmNode(ctx, farShX, shY, farShX + 28, shY + 102, cx + 38, shY + 136, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "wave") {
    drawArmNode(ctx, farShX, shY, farShX + 34, shY + 124, farShX + 26, shY + 236, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "shove_both") {
    // Coiled -> explosive two-handed forward shove lunge (clean margin inside 600px card!)
    const thrust = Math.max(0, Math.min(1, actionPhase));
    const ext = 65 + thrust * 115;
    drawArmNode(ctx, farShX, shY, farShX + ext * 0.55, shY + 24 - thrust * 24, farShX + ext, shY + 8 - thrust * 28, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "tumble_back") {
    drawArmNode(ctx, farShX, shY, farShX + 64, shY - 22, farShX + 102, shY - 88, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "yank_back") {
    const yk = Math.max(0, Math.min(1, actionPhase));
    drawArmNode(ctx, farShX, shY, farShX + 54 - yk * 56, shY + 64, farShX + 94 - yk * 102, shY + 44 - yk * 26, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "reach_down") {
    const rd = Math.max(0, Math.min(1, actionPhase));
    drawArmNode(ctx, farShX, shY, farShX + 58 + rd * 24, shY + 98 + rd * 18, farShX + 112 + rd * 34, shY + 178 + rd * 36, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "pat_shoulder") {
    const pat = Math.sin(actionPhase * Math.PI * 4) * 20;
    drawArmNode(ctx, farShX, shY, farShX + 88, shY + 12 + pat * 0.4, farShX + 168, shY + 24 + pat, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "hold_coffee") {
    const ext = 0.65 + Math.max(0, Math.min(1, actionPhase)) * 0.35;
    drawArmNode(ctx, farShX, shY, farShX + 58 * ext, shY + 72, farShX + 132 * ext, shY + 42, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "hold_mug") {
    if (mugState?.handSide === "far") {
      // Far arm emerges naturally BEHIND torso (same crisp shoulder seam & sharp angular elbow as `raise_right`!)
      drawCeramicMugContact(ctx, farShX, shY, mugState, cfg.topColor, cfg.skin, true, cfg.wristband);
    } else {
      // Relaxed supporting far arm hanging naturally at side so foreground mug-holding silhouette stays 100% crisp!
      drawArmNode(ctx, farShX, shY, farShX + 34 + rxOff * 0.4, shY + 118 + ryOff * 0.4, farShX + 22 + rxOff * 0.6, shY + 226 + ryOff * 0.6, cfg.topColor, cfg.skin, true, cfg.wristband);
    }
  } else if (armPose === "grip_rail") {
    drawArmNode(ctx, farShX, shY, farShX + 76, shY + 62, farShX + 154, shY + 52, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "pull_overhead") {
    // Two-handed overhead grab -> forceful downward pull keeping hands locked onto hatch pull-bar (zero awkward triangles!)
    const pull = Math.max(0, Math.min(1, actionPhase));
    const elX = farShX + 44 + pull * 22;
    const elY = shY - 155 + pull * 105;
    const wrX = cx + 56 + pull * 8;
    const wrY = shY - 355 + pull * 145;
    drawArmNode(ctx, farShX, shY, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "shush") {
    // Relaxed supporting far arm tucked slightly back while near hand holds finger to lips in Layer 6
    drawArmNode(ctx, farShX, shY, farShX + 38, shY + 114, farShX + 24, shY + 218, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (armPose === "climb_ladder") {
    // Hand-over-hand ladder descent (reaching up/in onto steel ladder rails & rungs!)
    const cArm = Math.sin(actionPhase * Math.PI * 2);
    const elX = farShX + 58 - cArm * 10;
    const elY = shY - 35 - cArm * 42;
    const wrX = cx + 82;
    const wrY = shY - 160 - cArm * 92;
    drawArmNode(ctx, farShX, shY, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else if (runAmt > 0.01 && isProfile) {
    // Contralateral bent pumping sprint arm (far arm swings opposite near leg!)
    const pump = Math.cos(walkPhase * Math.PI * 2); // +1 = forward drive, -1 = back pull
    const elX = farShX + 16 + pump * 62;
    const elY = shY + 102 - pump * 16;
    const wrX = elX + 76 + pump * 26;
    const wrY = elY - 12 - pump * 58;
    drawArmNode(ctx, farShX, shY, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, true, cfg.wristband);
  } else {
    drawArmNode(
      ctx,
      farShX,
      shY,
      farShX + (isProfile ? 42 : 44) + runArm * 0.58 + rxOff * 0.4,
      shY + 126 - Math.max(0, runArm) * 0.18 + ryOff * 0.4,
      farShX + (isProfile ? 62 : 46) + runArm * 1.12 + armLag + rxOff,
      shY + 240 - Math.max(0, runArm) * 0.55 - Math.abs(runArm) * 0.2 + ryOff,
      cfg.topColor,
      cfg.skin,
      true,
      cfg.wristband
    );
  }
  } // end drawFarArm

  // ---- 3. TORSO NODE (BIG: ~52% height, sculpted asymmetric Bézier trapezoidal hoodie!) ----
  // ---- 3. TORSO BACK/BODY -> NECK -> FRONT GARMENT COLLAR SANDWICH (ALL OUTFITS!) ----
  // Layer 3A: Back hood/garment + main torso mass (collar omitted so neck ALWAYS tucks INSIDE garment!)
  const hasHoodieSandwich = true;
  if (drawTorso) {
    drawTorsoNode(ctx, cfg, cx, torsoTop, torsoBot, isProfile, isBack, turn34, effBreath, pitch, isBack34, hasHoodieSandwich, profileBlend, backT);
  }

  // Layer 3B: Neck tucked cleanly BETWEEN back hood/torso and front folded collar!
  if (hasHoodieSandwich && drawHeadNeck) {
    const neckSc = (cfg.headScale ?? 1.0) * (skipPitchLayoutShift ? 1 : 1 + pitchHi * 0.16 - pitchLo * 0.05);
    ctx.save();
    ctx.translate(neckX + headShiftX * 14, neckY);
    ctx.rotate(effHeadTilt);
    ctx.scale(neckSc, neckSc);
    ctx.fillStyle = shadeHex(cfg.skin, 0.90);
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.9;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-24, skipPitchLayoutShift ? 34 : 22);
    ctx.lineTo(-22, -32);
    ctx.lineTo(24, -32);
    ctx.bezierCurveTo(26, -8, 28, 10, 26, skipPitchLayoutShift ? 34 : 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (hasHoodieSandwich && drawTorso) {
    // Layer 3C: Front folded hoodie collar (or back hood drape) cleanly OVER the neck base!
    drawHoodieCollarLayer(ctx, cfg, cx, torsoTop, isProfile, isBack, turn34, effBreath, pitch, isBack34, profileBlend, backT);
  }

  // ---- 4. NEAR ARM NODE (pivoted at near shoulder, layered cleanly OVER torso!) ----
  const nearShX =
    shoulderSpanOverride !== undefined
      ? cx - Math.round(shoulderSpanOverride)
      : cx - Math.round(92 - profileBlend * 78);
  if (drawNearArm) {
  if (useSprintArms) {
    // Contralateral bent pumping sprint arm (near arm swings opposite far arm — crisp 90° elbow pump!)
    const pump = -Math.cos(walkPhase * Math.PI * 2); // +1 = forward drive, -1 = back pull
    const elX = nearShX - 18 + pump * 88;
    const elY = shY + 102 - pump * 20;
    const wrX = elX + 84 + pump * 30;
    const wrY = elY - 12 - pump * 66;
    drawArmNode(ctx, nearShX, shY + 4, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "hips" || armPose === "point_like") {
    drawArmNode(ctx, nearShX, shY, nearShX - 80 + lxOff * 0.4, shY + 92 + lyOff * 0.4, nearShX - 24 + lxOff * 0.2, shY + 194 + lyOff * 0.2, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "hold_pass") {
    // Hand & Contact Contract: near arm smoothly raises biometric ID card (#50 GÜLTIG) with fingers physically gripping the badge!
    const lift = Math.max(0, Math.min(1, actionPhase > 0 ? actionPhase : 1));
    const elX = nearShX - 68 - lift * 16 + lxOff * 0.4;
    const elY = shY + 114 - lift * 58 + lyOff * 0.4;
    const wrX = nearShX - 58 - lift * 44 + lxOff;
    const wrY = shY + 148 - lift * 184 + lyOff;
    // 1. Arm & palm behind card
    drawArmNode(ctx, nearShX, shY + 4, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, cfg.wristband);
    // 2. Crisp stylized biometric Ausweis card physically anchored to Hero's wrist/hand!
    ctx.save();
    ctx.translate(wrX - 4, wrY - 42);
    ctx.rotate(-0.14 + (1 - lift) * 0.22);
    // Card body
    ctx.fillStyle = "#f4f7fb";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.roundRect(-62, -44, 124, 84, 10);
    ctx.fill();
    // Header navy + glowing emerald stripe
    ctx.fillStyle = "#18334e";
    ctx.fillRect(-58, -40, 116, 22);
    ctx.fillStyle = "#3ef5a3";
    ctx.fillRect(-58, -18, 116, 7);
    // Crisp #50 & emerald check on card face
    ctx.fillStyle = "#152030";
    ctx.font = "900 32px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("#50", -50, 8);
    ctx.fillStyle = "#149c62";
    ctx.font = "900 18px -apple-system, sans-serif";
    ctx.fillText("GÜLTIG ✓", -50, 29);
    // Mini ochre portrait square on right
    ctx.fillStyle = "#d89226";
    ctx.fillRect(22, -4, 28, 34);
    ctx.fillStyle = "#f6cfb0";
    ctx.fillRect(28, -2, 16, 14);
    // Re-stroke crisp card outline
    ctx.beginPath();
    ctx.roundRect(-62, -44, 124, 84, 10);
    ctx.stroke();
    // 3. Wrapped thumb gripping bottom rim of card (leaving #50 GÜLTIG 100% legible!)
    ctx.fillStyle = cfg.skin;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.roundRect(-14, 30, 30, 22, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (armPose === "plead") {
    drawArmNode(ctx, nearShX, shY, nearShX - 76 + lxOff * 0.4, shY + 28 + lyOff * 0.4, nearShX - 118 + lxOff, shY - 38 + lyOff, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "hold_both") {
    drawArmNode(ctx, nearShX, shY, nearShX - 66 + lxOff * 0.4, shY + 42 + lyOff * 0.4, nearShX - 74 + lxOff, shY - 18 + lyOff, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "selfie_vlog") {
    // Near arm stretches out & up holding a smartphone facing Alex to record a beach selfie-vlog,
    // then smoothly drops down to his side as `actionPhase` transitions 1 -> 0!
    const up = Math.max(0, Math.min(1, actionPhase));
    const elX = nearShX - 24 - up * 34;
    const elY = shY + 108 - up * 46;
    const wrX = nearShX - 18 - up * 78;
    const wrY = shY + 210 - up * 172;
    drawArmNode(ctx, nearShX, shY + 4, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, null);

    // Sleek recording smartphone gripped solidly in outstretched selfie hand while raised/lowering!
    if (up > 0.06) {
      ctx.save();
      ctx.translate(wrX - 10, wrY - 26);
      ctx.rotate(-0.22 - (1 - up) * 0.55);
      ctx.fillStyle = "#181d29";
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.roundRect(-22, -46, 44, 92, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#5eead4";
      ctx.fillRect(-15, -37, 26, 72);
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc(-5, -26, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b0e16";
      ctx.fillRect(8, -36, 9, 22);
      ctx.restore();
    }
  } else if (armPose === "hold_phone") {
    if (isProfile) {
      // Draw sleek glowing smartphone PHYSICALLY HELD inside both hands (zero floating 3D boxes!)
      const phX = nearShX + 158;
      const phY = shY + 52;
      // Soft screen glow cone toward face
      ctx.save();
      const grd = ctx.createRadialGradient(phX - 14, phY - 18, 8, phX - 28, phY - 34, 115);
      grd.addColorStop(0, "rgba(130, 215, 255, 0.36)");
      grd.addColorStop(1, "rgba(130, 215, 255, 0.0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(phX - 24, phY - 28, 115, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Tilted smartphone chassis + bright glowing screen face
      ctx.save();
      ctx.translate(phX, phY);
      ctx.rotate(0.46);
      ctx.fillStyle = "#171c26";
      ctx.strokeStyle = CHAR_INK;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(-14, -44, 28, 88, 7);
      ctx.fill();
      ctx.stroke();
      // Glowing cyan-white phone screen facing the seated passenger!
      ctx.fillStyle = "#8ce0ff";
      ctx.fillRect(-12, -36, 9, 72);
      ctx.restore();

      // Near arm reaching cleanly forward so hand wraps directly onto the phone!
      drawArmNode(ctx, nearShX, shY + 6, nearShX + 46, shY + 116, phX - 6, phY + 12, cfg.topColor, cfg.skin, false, null);
    } else {
      drawArmNode(ctx, nearShX, shY + 4, nearShX - 24, shY + 104, nearShX + 26, shY + 128, cfg.topColor, cfg.skin, false, null);
    }
  } else if (armPose === "hold_crowbar") {
    // Near arm gripping a bold red-and-steel curved Bézier crowbar!
    const wrX = nearShX + (isProfile ? 118 : 68) + lxOff * 0.5;
    const wrY = shY + 118 + lyOff * 0.5;
    drawArmNode(ctx, nearShX, shY + 4, nearShX + (isProfile ? 42 : -22), shY + 116, wrX, wrY, cfg.topColor, cfg.skin, false, null);
    ctx.save();
    ctx.translate(wrX, wrY);
    ctx.rotate(isProfile ? -0.35 : -0.52);
    // Steel crowbar shaft + curved J-hook claw
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 22;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-24, 54);
    ctx.lineTo(18, -118);
    ctx.bezierCurveTo(28, -158, 66, -154, 62, -116);
    ctx.stroke();
    ctx.strokeStyle = "#c93838";
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(-22, 46);
    ctx.lineTo(14, -98);
    ctx.stroke();
    ctx.strokeStyle = "#cfd8e6";
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(14, -98);
    ctx.lineTo(18, -118);
    ctx.bezierCurveTo(28, -158, 66, -154, 62, -116);
    ctx.stroke();
    ctx.restore();
  } else if (armPose === "hold_gamepad") {
    // Both hands holding a stylized ergonomic dark gamepad with glowing cyan/magenta LED bar!
    const gpX = cx + (isProfile ? 94 : 6);
    const gpY = shY + 138;
    drawArmNode(ctx, nearShX, shY + 4, nearShX - 18, shY + 112, gpX - 42, gpY + 4, cfg.topColor, cfg.skin, false, null);
    ctx.save();
    ctx.translate(gpX, gpY);
    const tracePad = () => {
      ctx.beginPath();
      ctx.moveTo(-48, -16);
      ctx.bezierCurveTo(-18, -22, 18, -22, 48, -16);
      ctx.bezierCurveTo(64, -8, 68, 28, 52, 36);
      ctx.bezierCurveTo(38, 40, 26, 20, 14, 16);
      ctx.lineTo(-14, 16);
      ctx.bezierCurveTo(-26, 20, -38, 40, -52, 36);
      ctx.bezierCurveTo(-68, 28, -64, -8, -48, -16);
      ctx.closePath();
    };
    tracePad();
    ctx.fillStyle = "#232a3b";
    ctx.fill();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 7.5;
    ctx.stroke();
    // Glowing cyan lightbar across top + neon buttons
    ctx.strokeStyle = "#4ff0ff";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-18, -12);
    ctx.lineTo(18, -12);
    ctx.stroke();
    ctx.fillStyle = "#ff4fd8";
    ctx.fillRect(26, -4, 9, 9);
    ctx.fillStyle = "#4ff0ff";
    ctx.fillRect(38, 4, 9, 9);
    ctx.fillStyle = "#dce6f5";
    ctx.fillRect(-36, -2, 16, 6);
    ctx.fillRect(-31, -7, 6, 16);
    ctx.restore();
  } else if (armPose === "wave") {
    // Active brisk hand-wave reaching forward right in front of someone's face!
    const w = Math.sin(wavePhase * Math.PI * 2);
    const elX = nearShX + (isProfile ? 102 : 76) + w * 14;
    const elY = shY + 10 - Math.abs(w) * 8;
    const wrX = nearShX + (isProfile ? 176 : 142) + w * 50;
    const wrY = shY - 94 - Math.abs(w) * 26;
    drawArmNode(ctx, nearShX, shY + 2, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, null);
    // Crisp cartoon motion arcs beside the waving hand (white core + dark ink stroke for readability on dark glass!)
    ctx.save();
    ctx.lineCap = "round";
    const arcSide = w >= 0 ? -1 : 1;
    const drawArcs = (stroke: string, lw: number) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(wrX + arcSide * 26, wrY - 8, 22, arcSide > 0 ? -0.7 : Math.PI - 0.7, arcSide > 0 ? 0.7 : Math.PI + 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(wrX + arcSide * 42, wrY - 8, 30, arcSide > 0 ? -0.55 : Math.PI - 0.55, arcSide > 0 ? 0.55 : Math.PI + 0.55);
      ctx.stroke();
    };
    drawArcs(CHAR_INK, 9);
    drawArcs("#fff3d1", 4);
    ctx.restore();
  } else if (armPose === "dance") {
    drawArmNode(
      ctx,
      nearShX,
      shY + 4,
      nearShX - 74 + dWave * 24,
      shY - 12 + dWave * 56,
      nearShX - 112 + dWave * 38,
      shY - 96 + dWave * 78,
      cfg.topColor,
      cfg.skin,
      false,
      null
    );
  } else if (armPose === "shove_both") {
    const thrust = Math.max(0, Math.min(1, actionPhase));
    const ext = 58 + thrust * 120;
    drawArmNode(ctx, nearShX, shY + 6, nearShX + ext * 0.52, shY + 34 - thrust * 20, nearShX + ext, shY + 18 - thrust * 24, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "tumble_back") {
    drawArmNode(ctx, nearShX, shY + 4, nearShX - 66, shY - 14, nearShX - 104, shY - 82, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "yank_back") {
    const yk = Math.max(0, Math.min(1, actionPhase));
    drawArmNode(ctx, nearShX, shY + 6, nearShX + 26 - yk * 82, shY + 86 - yk * 16, nearShX + 68 - yk * 144, shY + 64 - yk * 28, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "reach_down") {
    const rd = Math.max(0, Math.min(1, actionPhase));
    drawArmNode(ctx, nearShX, shY + 6, nearShX + (isProfile ? 48 : -24) + rd * 22, shY + 106 + rd * 18, nearShX + (isProfile ? 104 : -14) + rd * 34, shY + 188 + rd * 36, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "pat_shoulder") {
    drawArmNode(ctx, nearShX, shY + 6, nearShX - 38, shY + 116, nearShX - 18, shY + 210, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "hold_coffee") {
    const ext = 0.65 + Math.max(0, Math.min(1, actionPhase)) * 0.35;
    const cupX = isProfile ? nearShX + 148 * ext : cx + 38;
    const cupY = shY + 34;
    drawCoffeeCupProp(ctx, cupX, cupY, hasLive ? lt : actionPhase * 3);
    drawArmNode(ctx, nearShX, shY + 6, nearShX + (isProfile ? 62 * ext : 26), shY + 86, cupX - 10, cupY + 12, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "hold_mug") {
    if (mugState?.handSide === "far") {
      // Near arm relaxes cleanly at hip/side while far/right arm holds the mug on +X side!
      drawArmNode(ctx, nearShX, shY + 4, nearShX - 30 + lxOff * 0.4, shY + 122 + lyOff * 0.4, nearShX - 20 + lxOff * 0.5, shY + 232 + lyOff * 0.5, cfg.topColor, cfg.skin, false, null);
    } else {
      // When mug is lifted near face/collar, defer to Layer 6 (AFTER head) so mug & hand pass cleanly IN FRONT of chin/collar!
      const mugYVal = mugState?.y ?? shY + 62;
      if (mugYVal >= torsoTop + 55) {
        const fallbackMug = {
          x: cx + 88,
          y: shY + 62,
          tilt: 0,
          grip: 1,
          attach: 1,
          steamPhase: hasLive ? lt : actionPhase * 4,
        };
        drawCeramicMugContact(ctx, nearShX, shY + 6, mugState ?? fallbackMug, cfg.topColor, cfg.skin, false, null);
      }
    }
  } else if (armPose === "grip_rail") {
    drawArmNode(ctx, nearShX, shY + 6, nearShX + 68, shY + 70, nearShX + 146, shY + 56, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "pull_overhead") {
    // Near arm gripping hatch pull-bar overhead -> pulling down cleanly with hands staying up on the handle bar!
    const pull = Math.max(0, Math.min(1, actionPhase));
    const elX = nearShX - 46 - pull * 22;
    const elY = shY - 150 + pull * 105;
    const wrX = cx - 54 - pull * 8;
    const wrY = shY - 350 + pull * 145;
    drawArmNode(ctx, nearShX, shY + 4, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, null);
  } else if (armPose === "shush") {
    // Near arm deferred to Layer 6 (FOREGROUND CONTACT LAYER, AFTER head) so shush finger rests cleanly OVER lips!
  } else if (armPose === "climb_ladder") {
    // Hand-over-hand ladder descent (near arm gripping opposite rung!)
    const cArm = Math.sin(actionPhase * Math.PI * 2);
    const elX = nearShX - 58 + cArm * 10;
    const elY = shY - 35 + cArm * 42;
    const wrX = cx - 82;
    const wrY = shY - 160 + cArm * 92;
    drawArmNode(ctx, nearShX, shY + 4, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, null);
  } else if (runAmt > 0.01 && isProfile) {
    // Contralateral bent pumping sprint arm (near arm swings opposite far arm!)
    const pump = -Math.cos(walkPhase * Math.PI * 2); // +1 = forward drive, -1 = back pull
    const elX = nearShX - 8 + pump * 66;
    const elY = shY + 104 - pump * 16;
    const wrX = elX + 78 + pump * 26;
    const wrY = elY - 10 - pump * 58;
    drawArmNode(ctx, nearShX, shY + 4, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, null);
  } else {
    drawArmNode(
      ctx,
      nearShX,
      shY + 4,
      nearShX - (isProfile ? 18 : 34) - runArm * 0.62 + lxOff * 0.4,
      shY + 130 - Math.max(0, -runArm) * 0.18 + lyOff * 0.4,
      nearShX - (isProfile ? -12 : 22) - runArm * 1.15 - armLag + lxOff,
      shY + 244 - Math.max(0, -runArm) * 0.55 - Math.abs(runArm) * 0.2 + lyOff,
      cfg.topColor,
      cfg.skin,
      false,
      null
    );
  }
  } // end drawNearArm

  // ---- 5. HEAD NODE (MEDIUM: ~25% height, pivoted at NECK BASE `(neckX, neckY)`!) ----
  if (drawHeadNeck) {
    if (hasContinuousYaw) {
      drawContinuousHeadNode(
        ctx,
        cfg,
        neckX,
        neckY,
        effHeadTilt,
        headShiftX,
        continuousHeadTheta,
        expr,
        effBlink,
        mouthOpen,
        effLookX,
        effLookY,
        sweat,
        tears,
        hasLive ? lt : null,
        hasHoodieSandwich,
        pitch,
        mouthShape
      );
    } else {
      drawHeadNode(
        ctx,
        cfg,
        neckX,
        neckY,
        effHeadTilt,
        headShiftX,
        isProfile,
        isBack,
        turn34,
        expr,
        effBlink,
        mouthOpen,
        effLookX,
        effLookY,
        sweat,
        tears,
        hasLive ? lt : null,
        undefined,
        hasHoodieSandwich, // Neck already sandwiched cleanly between back hood/body and front collar!
        false,
        false,
        pitch,
        isBack34,
        backT,
        hasContinuousYaw,
        mouthShape
      );
    }
  } // end drawHeadNeck

  // ---- 6. FOREGROUND CONTACT LAYER (lifted near-arm mug/hand or shush finger passing cleanly IN FRONT of chin/lips!) ----
  if (drawNearArm && armPose === "hold_mug" && mugState && mugState.handSide !== "far" && mugState.y < torsoTop + 55) {
    drawCeramicMugContact(ctx, nearShX, shY + 6, mugState, cfg.topColor, cfg.skin, false, null);
  } else if (drawNearArm && armPose === "shush") {
    const sinHead = hasContinuousYaw ? Math.sin(wrapAnglePi(continuousHeadTheta)) : 0;
    const mouthX = neckX + headShiftX * 14 + 66 * sinHead;
    const mouthY = neckY - 62;
    const shushBob = Math.sin(actionPhase * Math.PI * 2) * 3.5;
    const wrX = mouthX - 2;
    const wrY = mouthY + 34 + shushBob;
    const elX = nearShX + 38;
    const elY = shY + 34;
    drawArmNode(ctx, nearShX, shY + 6, elX, elY, wrX, wrY, cfg.topColor, cfg.skin, false, null, true);
    // Sculpted "SHHH!" hand with curled fist + tall crisp upright index finger directly over lips
    ctx.save();
    ctx.translate(wrX, wrY);
    ctx.rotate(effHeadTilt * 0.6 - 0.06);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.fillStyle = cfg.skin;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.86;
    // Curled fingers / palm base
    ctx.beginPath();
    ctx.ellipse(2, 2, 18, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Subtle knuckle fold lines on curled fingers
    ctx.strokeStyle = shadeHex(cfg.skin, 0.72);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(8, -6);
    ctx.lineTo(15, -4);
    ctx.moveTo(9, 2);
    ctx.lineTo(16, 3);
    ctx.stroke();
    // Upright index finger pressing vertically over center of lips
    ctx.fillStyle = cfg.skin;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = OUTER_INK * 0.86;
    ctx.beginPath();
    ctx.moveTo(-7, -4);
    ctx.lineTo(-7, -50);
    ctx.bezierCurveTo(-7, -62, 7, -62, 7, -50);
    ctx.lineTo(7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp side thumb resting neatly against fist
    ctx.beginPath();
    ctx.ellipse(-12, 2, 7, 11, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (useGroundedStandingIK) {
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders ONLY the crisp 2D Bézier facial features (eyes, brows, mouth, blush, sweat, tears,
 * optional glasses/stubble) onto a transparent square canvas (default 512×512) for projection
 * onto a stylized 3D cel-shaded head mesh.
 */
export function drawModernFaceDecal(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  opts: DrawCharOpts = {}
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const {
    expr = "neutral",
    blink = false,
    sweat = false,
    tears = false,
    mouthOpen = 0.5,
    lookX = 0,
    lookY = 0,
    liveTime,
    liveSeed = 0,
  } = opts;

  const hasLive = liveTime !== undefined;
  const lt = hasLive ? liveTime + liveSeed * 1.73 : 0;

  let effBlink = blink;
  if (
    hasLive &&
    !blink &&
    expr !== "shock" &&
    expr !== "awe_gasp" &&
    expr !== "relieved_squeeze" &&
    expr !== "eyes_closed"
  ) {
    const period = 4.2 + (Math.abs(Math.sin(liveSeed * 12.9898)) % 1.8);
    const phase = lt % period;
    if (phase > period - 0.13) effBlink = true;
  }

  // Center of eyes at (w * 0.5, h * 0.42), bold expressive scale matching 2D Lukas proportions!
  const scale = w / 156;
  ctx.translate(w * 0.5, h * 0.42);
  ctx.scale(scale, scale);

  // Subtle warm cheek blush on cheerful / nervous / shocked expressions
  if (
    expr === "happy_relief" ||
    expr === "amazed_smile" ||
    expr === "eager_grin" ||
    expr === "warm_smirk" ||
    expr === "nervous" ||
    expr === "sad_plead"
  ) {
    ctx.save();
    ctx.fillStyle = "rgba(232, 112, 92, 0.22)";
    for (const bx of [-48, 48]) {
      ctx.beginPath();
      ctx.moveTo(bx - 14, 18);
      ctx.bezierCurveTo(bx - 12, 10, bx + 12, 10, bx + 14, 18);
      ctx.bezierCurveTo(bx + 12, 26, bx - 12, 26, bx - 14, 18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Optional subtle chin stubble shadow
  if (cfg.stubble && cfg.stubble !== "none") {
    ctx.save();
    ctx.fillStyle =
      cfg.stubble === "light"
        ? "rgba(45, 32, 30, 0.11)"
        : cfg.stubble === "full"
          ? "rgba(45, 32, 30, 0.22)"
          : "rgba(45, 32, 30, 0.35)";
    ctx.beginPath();
    ctx.moveTo(-48, 36);
    ctx.bezierCurveTo(-42, 74, -18, 86, 0, 86);
    ctx.bezierCurveTo(18, 86, 42, 74, 48, 36);
    ctx.bezierCurveTo(28, 48, -28, 48, -48, 36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Modular Eyes & Brows
  drawEyesNode(ctx, expr, effBlink, mouthOpen, lookX, lookY, hasLive ? lt : null, false);

  // Clean 2D Bézier cartoon nose (keeps face 100% flat 2D instead of 3D-shaded bump!)
  if (!cfg.balaclava) {
    ctx.save();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 5.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(2, 6);
    ctx.quadraticCurveTo(9, 17, 1, 22);
    ctx.stroke();
    ctx.restore();
  }

  // Optional Tears
  if (tears) {
    ctx.save();
    ctx.fillStyle = "rgba(130, 212, 255, 0.85)";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 3.2;
    for (const tx of [-42, 42]) {
      ctx.beginPath();
      ctx.moveTo(tx, 14);
      ctx.bezierCurveTo(tx + 8, 28, tx + 6, 38, tx, 38);
      ctx.bezierCurveTo(tx - 6, 38, tx - 8, 28, tx, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Optional Sweat Drop (temple)
  if (sweat) {
    ctx.save();
    const sx = 66;
    const sy = -36 + (hasLive ? Math.sin(lt * 5) * 2.5 : 0);
    ctx.fillStyle = "#8ce4ff";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 14);
    ctx.bezierCurveTo(sx + 12, sy + 2, sx + 10, sy + 16, sx, sy + 16);
    ctx.bezierCurveTo(sx - 10, sy + 16, sx - 12, sy + 2, sx, sy - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Modular Mouth
  if (!cfg.balaclava) {
    drawMouthNode(ctx, expr, mouthOpen, hasLive ? lt : null);
  }

  // Optional Glasses / Sunglasses
  if (cfg.glasses || cfg.sunglasses) {
    ctx.save();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 6.0;
    ctx.fillStyle = cfg.sunglasses ? "rgba(18, 22, 34, 0.88)" : "rgba(210, 240, 255, 0.16)";
    for (const gx of [-34, 34]) {
      ctx.beginPath();
      ctx.moveTo(gx - 22, -14);
      ctx.lineTo(gx + 22, -14);
      ctx.bezierCurveTo(gx + 24, 14, gx + 14, 18, gx, 18);
      ctx.bezierCurveTo(gx - 14, 18, gx - 24, 14, gx - 22, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.quadraticCurveTo(0, -10, 12, -6);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws a complete 360° flat-2D UV wrap texture for a stylized 3D head mesh (`w = 1200, h = 512`):
 *   - `x = w * 0.5` (`u = 0.5`) is dead-center FRONT (`+Z`)
 *   - `x = 0` & `x = w` (`u = 0, 1`) are dead-center BACK (`-Z`)
 *   - `y = 0` is crown top, `y = h` is chin bottom
 * Paints base skin, cohesive 360° hairline + zigzag forehead bangs + sideburns + back-nape hair,
 * and live animated 2D Bézier facial features (eyes, brows, nose, mouth, sweat, tears, glasses, stubble)
 * with ZERO floating decal gap and 1:1 fidelity to 2D `drawModernChar`!
 */
export function drawModernHeadWrapTexture(
  ctx: CanvasRenderingContext2D,
  cfg: ModernCharConfig,
  opts: DrawCharOpts = {}
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const cx = w * 0.5;

  const {
    expr = "neutral",
    blink = false,
    sweat = false,
    tears = false,
    mouthOpen = 0.55,
    lookX = 0,
    lookY = 0,
    liveTime,
    liveSeed = 0,
  } = opts;

  const hasLive = liveTime !== undefined;
  const lt = hasLive ? liveTime + liveSeed * 1.73 : 0;

  let effBlink = blink;
  if (
    hasLive &&
    !blink &&
    expr !== "shock" &&
    expr !== "awe_gasp" &&
    expr !== "relieved_squeeze" &&
    expr !== "eyes_closed" &&
    expr !== "happy_relief"
  ) {
    const period = 3.6 + (Math.abs(Math.sin(liveSeed * 12.9898)) % 1.4);
    const phase = (lt + 1.4) % period;
    if (phase > period - 0.13) effBlink = true;
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. Base flat skin fill (or dark balaclava) — pure unmuddy flat skin right down to the chin!
  ctx.fillStyle = cfg.balaclava ? "#1e202c" : cfg.skin;
  ctx.fillRect(0, 0, w, h);

  // 2. Cohesive 360° Hairline, Sideburns & Back-of-Head Hair Coverage
  if (!cfg.balaclava && cfg.hairStyle !== "scientist_bald") {
    const hairCol = cfg.hairStyle === "beanie" ? "#262c3d" : cfg.hairColor;
    ctx.fillStyle = hairCol;
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 10;

    // Back-of-head hair sweeping smoothly from u = 0..0.28 and u = 0.72..1.0 down to nape,
    // curving neatly behind the ears (u = 0.25 & u = 0.75) and transitioning into front forehead bangs!
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(w + 20, 0);
    ctx.lineTo(w + 20, h * 0.76);
    // Back-right nape -> sweeps up behind right ear (x = w*0.75 = 900) -> right temple sideburn
    ctx.bezierCurveTo(w * 0.88, h * 0.77, w * 0.81, h * 0.72, w * 0.77, h * 0.56);
    ctx.bezierCurveTo(w * 0.74, h * 0.44, w * 0.73, h * 0.34, w * 0.69, h * 0.30);

    // Front forehead hairline (`x = w*0.69` -> `w*0.31`) tailored to character hairStyle!
    if (cfg.hairStyle === "beanie") {
      // Smooth curved knitted beanie rim across forehead
      ctx.quadraticCurveTo(cx, h * 0.28, w * 0.31, h * 0.26);
    } else if (cfg.hairStyle === "side_part" || cfg.hairStyle === "scientist_part") {
      // Clean asymmetric side-part sweep
      ctx.bezierCurveTo(w * 0.61, h * 0.29, w * 0.54, h * 0.21, w * 0.45, h * 0.25);
      ctx.bezierCurveTo(w * 0.39, h * 0.28, w * 0.35, h * 0.27, w * 0.31, h * 0.26);
    } else if (cfg.hairStyle === "bob" || cfg.hairStyle === "long_hair") {
      // Soft parted framing bangs
      ctx.quadraticCurveTo(w * 0.59, h * 0.30, cx, h * 0.22);
      ctx.quadraticCurveTo(w * 0.41, h * 0.30, w * 0.31, h * 0.26);
    } else {
      // Signature Lukas crisp zigzag spiky bangs (matches 2D `spiky_sweep` / `spiky_crown` / `messy_crop` 1:1!)
      ctx.lineTo(w * 0.655, h * 0.305);
      ctx.lineTo(w * 0.615, h * 0.262);
      ctx.lineTo(w * 0.570, h * 0.310);
      ctx.lineTo(w * 0.525, h * 0.262);
      ctx.lineTo(w * 0.480, h * 0.312);
      ctx.lineTo(w * 0.435, h * 0.264);
      ctx.lineTo(w * 0.390, h * 0.306);
      ctx.lineTo(w * 0.350, h * 0.262);
      ctx.lineTo(w * 0.31, h * 0.27);
    }

    // Left temple sideburn -> sweeps neatly behind left ear (x = w*0.25 = 300) -> back-left nape
    ctx.bezierCurveTo(w * 0.27, h * 0.34, w * 0.26, h * 0.44, w * 0.23, h * 0.56);
    ctx.bezierCurveTo(w * 0.19, h * 0.72, w * 0.12, h * 0.77, -20, h * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle crisp tapered sideburn ticks in front of each ear
    if (cfg.hairStyle !== "beanie" && cfg.hairStyle !== "bun") {
      for (const side of [-1, 1]) {
        const sx = cx + side * w * 0.215;
        ctx.fillStyle = hairCol;
        ctx.beginPath();
        ctx.moveTo(sx - side * 12, h * 0.30);
        ctx.lineTo(sx + side * 14, h * 0.32);
        ctx.lineTo(sx + side * 4, h * 0.45);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 3. Optional subtle chin stubble / beard shadow
  if (cfg.stubble && cfg.stubble !== "none" && !cfg.balaclava) {
    ctx.save();
    ctx.translate(cx, h * 0.54);
    ctx.scale(2.05, 2.05);
    ctx.fillStyle =
      cfg.stubble === "light"
        ? "rgba(45, 32, 30, 0.12)"
        : cfg.stubble === "full"
          ? "rgba(45, 32, 30, 0.24)"
          : "rgba(38, 28, 28, 0.42)";
    ctx.beginPath();
    ctx.moveTo(-54, 34);
    ctx.bezierCurveTo(-48, 76, -20, 88, 0, 88);
    ctx.bezierCurveTo(20, 88, 48, 76, 54, 34);
    ctx.bezierCurveTo(30, 48, -30, 48, -54, 34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 4. Live Animated 2D Bézier Face (Eyes, Brows, Angular Nose, Mouth, Tears, Sweat, Glasses)
  // Scale matched to 1200×512 circumference-to-height ratio (~1:1 square pixels on 3D head surface!)
  ctx.save();
  const faceScale = (w / 1200) * 1.98;
  ctx.translate(cx, h * 0.53);
  ctx.scale(faceScale, faceScale);

  // Optional tired under-eye lines
  if (cfg.underEyes && !cfg.balaclava) {
    ctx.strokeStyle = shadeHex(cfg.skin, 0.68);
    ctx.lineWidth = 3.8;
    for (const ux of [-36, 36]) {
      ctx.beginPath();
      ctx.moveTo(ux - 14, 14);
      ctx.quadraticCurveTo(ux, 20, ux + 14, 14);
      ctx.stroke();
    }
  }

  // Exact modular Eyes & Brows from `modernChar.ts`
  drawEyesNode(ctx, expr, effBlink, mouthOpen, lookX, lookY, hasLive ? lt : null, false);

  // Crisp signature angular Bézier cartoon nose (matches 2D Lukas 1:1!)
  if (!cfg.balaclava) {
    ctx.save();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 5.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(2, 4);
    ctx.lineTo(12, 18);
    ctx.lineTo(1, 22);
    ctx.stroke();
    ctx.restore();
  }

  // Optional Tears
  if (tears) {
    ctx.save();
    ctx.fillStyle = "rgba(130, 212, 255, 0.88)";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 3.4;
    for (const tx of [-38, 38]) {
      ctx.beginPath();
      ctx.moveTo(tx, 14);
      ctx.bezierCurveTo(tx + 8, 28, tx + 6, 40, tx, 40);
      ctx.bezierCurveTo(tx - 6, 40, tx - 8, 28, tx, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Optional Sweat Drop (temple)
  if (sweat) {
    ctx.save();
    const sx = 64;
    const sy = -36 + (hasLive ? Math.sin(lt * 5) * 2.5 : 0);
    ctx.fillStyle = "#8ce4ff";
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 15);
    ctx.bezierCurveTo(sx + 13, sy + 2, sx + 11, sy + 16, sx, sy + 16);
    ctx.bezierCurveTo(sx - 11, sy + 16, sx - 13, sy + 2, sx, sy - 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Exact modular Mouth from `modernChar.ts`
  if (!cfg.balaclava) {
    drawMouthNode(ctx, expr, mouthOpen, hasLive ? lt : null);
  }

  // Optional Glasses / Sunglasses
  if (cfg.glasses || cfg.sunglasses) {
    ctx.save();
    ctx.strokeStyle = CHAR_INK;
    ctx.lineWidth = 5.8;
    ctx.fillStyle = cfg.sunglasses ? "rgba(18, 22, 34, 0.88)" : "rgba(210, 240, 255, 0.16)";
    for (const gx of [-35, 35]) {
      ctx.beginPath();
      ctx.moveTo(gx - 22, -14);
      ctx.lineTo(gx + 22, -14);
      ctx.bezierCurveTo(gx + 24, 14, gx + 14, 18, gx, 18);
      ctx.bezierCurveTo(gx - 14, 18, gx - 24, 14, gx - 22, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.quadraticCurveTo(0, -10, 13, -6);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}
