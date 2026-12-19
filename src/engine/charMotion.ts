import type { DrawCharOpts } from "./modernChar";

/**
 * Deterministic Procedural Character Acting & Micro-Motion Engine (`charMotion.ts`)
 * =================================================================================
 * Built for Remotion + `modernChar.ts` (100% deterministic from time `t`, zero mutable state):
 *  - Classical Disney principles tuned for restrained, grounded 2.5D storytelling:
 *      * Anticipation (2–4 frame reverse wind-up before primary beats)
 *      * Follow-Through / Overlapping Action (head & gaze lag 4–6 frames behind torso)
 *      * Damped Overshoot Spring (natural weight settle, zero rubbery wobbling)
 *  - Human FACS / Nonverbal Micro-Life:
 *      * Crisp Eye Saccades (2–3 frame rapid snap + steady fixation, never robotic sine drift)
 *      * Character Personality Tempos (`calm`, `nervous`, `confident`, `frozen`)
 *      * One-Shot Story Beats: `beatSigh`, `beatStartle`, `beatNod`, `beatHeadShake`,
 *        `beatDoubleBlink`, `beatBreathHold`, `beatLeanIn`
 */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / Math.max(b - a, 1e-6));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutSine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(x));
const easeInOutCubic = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/**
 * Principle #7 (Arc): Smooth bell-shaped arc offset that is 0 at p=0 and p=1,
 * peaking at `depth` around p=0.5 so head turns and arm sweeps travel along
 * organic curved arcs rather than flat straight lines.
 */
export function arcDip(p: number, depth = 1.0): number {
  const t = clamp01(p);
  return Math.sin(t * Math.PI) * depth;
}

export type PoseKey = {
  /** Start time in seconds when transition INTO this key completes (or hold begins) */
  t: number;
  /** Target scalar value at this key pose */
  v: number;
  /** Optional theatrical hold duration (seconds) after reaching `t` before moving toward next key */
  hold?: number;
  /** Transition curve used to arrive at this key from the previous key */
  ease?: "easeInOut" | "easeOut" | "overshoot" | "anticipation";
};

/**
 * Principles #4, #6, #9 (Pose-to-Pose + Slow In/Out + Theatrical Holds):
 * Evaluates a deterministic scalar timeline of key poses with crisp holds and Disney easing,
 * eliminating mushy continuous sine drift.
 */
export function poseToPose(t: number, keys: PoseKey[]): number {
  if (keys.length === 0) return 0;
  if (t <= keys[0].t) return keys[0].v;

  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    const holdEnd = a.t + (a.hold ?? 0);
    if (t <= holdEnd) return a.v;
    if (t < b.t) {
      const span = Math.max(b.t - holdEnd, 1e-4);
      const localT = t - holdEnd;
      const p = clamp01(localT / span);
      let k: number;
      switch (b.ease ?? "easeInOut") {
        case "easeOut":
          k = easeOutCubic(p);
          break;
        case "overshoot":
          k = dampedOvershoot(p * 0.72, 2.2, 5.8);
          break;
        case "anticipation":
          k = anticipationCurve(p, 0.24, 0.76, 0.20);
          break;
        default:
          k = easeInOutCubic(p);
      }
      return a.v + (b.v - a.v) * k;
    }
  }
  return keys[keys.length - 1].v;
}

/** Deterministic pseudo-random in [0, 1) from integer index + seed */
function hash01(i: number, seed = 0): number {
  const s = Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Damped spring overshoot curve (Disney follow-through settle).
 * Returns 0 for t <= 0, peaks softly past 1.0, and settles cleanly to 1.0.
 */
export function dampedOvershoot(t: number, freq = 2.6, decay = 5.5): number {
  if (t <= 0) return 0;
  const w = freq * Math.PI * 2;
  return 1 - Math.exp(-decay * t) * (Math.cos(w * t) + (decay / w) * Math.sin(w * t));
}

/**
 * Classic 2–4 frame anticipation curve: dips slightly negative (`-windupAmt`) before
 * surging cleanly to `1.0`.
 */
export function anticipationCurve(
  localT: number,
  windupDur = 0.12,
  actionDur = 0.28,
  windupAmt = 0.22
): number {
  if (localT <= 0) return 0;
  if (localT < windupDur) {
    const p = localT / windupDur;
    return -Math.sin(p * Math.PI) * windupAmt;
  }
  const p = clamp01((localT - windupDur) / Math.max(actionDur, 1e-4));
  return easeOutCubic(p);
}

export type GazeWaypoint = {
  t: number;
  x: number;
  y: number;
};

/**
 * Realistic human eye saccades: eyes snap rapidly (~0.08 s / 2–3 frames) to each new target
 * and then HOLD steady until the next waypoint (eliminates robotic floating pupils!).
 */
export function eyeSaccade(
  t: number,
  waypoints: GazeWaypoint[],
  snapDur = 0.08
): { lookX: number; lookY: number } {
  if (waypoints.length === 0) return { lookX: 0, lookY: 0 };
  if (t <= waypoints[0].t) return { lookX: waypoints[0].x, lookY: waypoints[0].y };

  let prev = waypoints[0];
  for (let i = 1; i < waypoints.length; i++) {
    const cur = waypoints[i];
    if (t < cur.t) return { lookX: prev.x, lookY: prev.y };
    if (t < cur.t + snapDur) {
      const p = easeOutCubic((t - cur.t) / snapDur);
      return {
        lookX: prev.x + (cur.x - prev.x) * p,
        lookY: prev.y + (cur.y - prev.y) * p,
      };
    }
    prev = cur;
  }
  return { lookX: prev.x, lookY: prev.y };
}

export type CharMotionLayer = Partial<DrawCharOpts>;

export type PersonalityPreset = "calm" | "nervous" | "confident" | "frozen";

/**
 * Restrained, personality-tuned idle baseline (breathing, asynchronous blinks, crisp eye saccades).
 * Uses `liveTime: undefined` so `modernChar.ts` doesn't stack competing auto-oscillations.
 */
export function idlePersonality(
  t: number,
  preset: PersonalityPreset = "calm",
  seed = 1
): CharMotionLayer {
  if (preset === "frozen") {
    return { breath: 0, headTilt: 0, blink: false };
  }

  // Non-integer frequencies prevent mechanical looping
  const breathHz = preset === "nervous" ? 0.42 : preset === "confident" ? 0.20 : 0.27;
  const breathAmp = preset === "nervous" ? 0.24 : preset === "confident" ? 0.16 : 0.20;
  const breath = Math.sin(t * breathHz * Math.PI * 2 + seed * 1.7) * breathAmp;

  // Deterministic natural blink schedule (varies per cycle)
  const avgBlinkSec = preset === "nervous" ? 2.6 : preset === "confident" ? 5.2 : 3.9;
  const cycleIdx = Math.floor(t / avgBlinkSec);
  const cycleStart = cycleIdx * avgBlinkSec;
  const blinkAt = cycleStart + (0.35 + hash01(cycleIdx, seed) * 0.55) * avgBlinkSec;
  const blink = t >= blinkAt && t <= blinkAt + 0.12;

  // Crisp periodic saccadic eye glances (snap in 0.08 s, hold still!)
  const gazePeriod = preset === "nervous" ? 1.55 : preset === "confident" ? 3.4 : 2.5;
  const gIdx = Math.floor(t / gazePeriod);
  const gLocal = t - gIdx * gazePeriod;
  const targetFor = (idx: number) => {
    const r1 = hash01(idx * 3, seed + 5);
    const r2 = hash01(idx * 3 + 1, seed + 11);
    const spreadX = preset === "nervous" ? 0.65 : preset === "confident" ? 0.25 : 0.38;
    const spreadY = preset === "nervous" ? 0.28 : 0.16;
    // Bias toward center so character looks grounded, not darting wildly
    const x = r1 < 0.45 ? 0 : (r1 - 0.5) * 2 * spreadX;
    const y = r2 < 0.55 ? 0 : (r2 - 0.5) * 2 * spreadY;
    return { x, y };
  };
  const prevG = targetFor(Math.max(0, gIdx - 1));
  const curG = targetFor(gIdx);
  const snapP = easeOutCubic(gLocal / 0.08);
  const lookX = prevG.x + (curG.x - prevG.x) * snapP;
  const lookY = prevG.y + (curG.y - prevG.y) * snapP;

  // Very subtle head micro-settle (zero rubbery bobbing)
  const headTilt = Math.sin(t * 0.65 + seed * 2.3) * (preset === "nervous" ? 0.014 : 0.008);

  return { breath, blink, lookX, lookY, headTilt };
}

/**
 * ONE-SHOT BEAT: Deep Realistic Sigh (`localT = t - startSec`).
 * Inhale (chest + shoulders lift, eyes close near peak) -> brief pause -> long weighted exhale + gentle tilt!
 */
export function beatSigh(localT: number, duration = 1.9, intensity = 1.0): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const p = localT / duration;

  let breath = 0;
  let shoulderY = 0;
  let headTilt = 0;
  let blink = false;
  let lookY = 0;

  if (p < 0.38) {
    // Smooth inhale
    const k = easeInOutSine(p / 0.38);
    breath = k * 1.15 * intensity;
    shoulderY = -k * 10 * intensity;
    headTilt = -k * 0.03 * intensity;
    if (p > 0.26) blink = true;
  } else if (p < 0.48) {
    // Brief breath hold at peak
    breath = 1.15 * intensity;
    shoulderY = -10 * intensity;
    headTilt = -0.03 * intensity;
    blink = true;
  } else {
    // Weighted exhale with follow-through head drop, shoulder release & softening knees
    const k = easeOutCubic((p - 0.48) / 0.52);
    const recover = smoothstep(0.80, 1.0, p);
    breath = (1.15 - k * 1.65) * (1 - recover * 0.7) * intensity;
    shoulderY = (-10 + k * 18) * (1 - recover * 0.65) * intensity;
    headTilt = (-0.03 + k * 0.10) * (1 - recover * 0.55) * intensity;
    lookY = Math.sin(k * Math.PI) * 0.38 * intensity;
    if (p < 0.68) blink = true;
  }

  const kneeSoften = p >= 0.48 ? easeOutCubic((p - 0.48) / 0.52) * (1 - smoothstep(0.82, 1.0, p) * 0.6) * 0.30 * intensity : 0;

  return {
    breath,
    headTilt,
    lookY,
    blink: blink || undefined,
    armOffsetL: [0, shoulderY],
    armOffsetR: [0, shoulderY],
    kneeBend: kneeSoften,
  };
}

/**
 * ONE-SHOT BEAT: Crisp Startle / Flinch (`localT = t - startSec`).
 * 2-frame snappy jump + wide eyes + damped spring settle with delayed head follow-through!
 */
export function beatStartle(localT: number, duration = 0.75, intensity = 1.0): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const snap = easeOutCubic(localT / 0.07);
  const decay = 1 - smoothstep(0.10, duration, localT);
  const spring = Math.exp(-6.2 * localT) * Math.sin(localT * 18);

  // Head lags ~0.08 s behind torso (Disney overlapping action!)
  const headLag = localT > 0.06 ? Math.exp(-5.5 * (localT - 0.06)) * Math.sin((localT - 0.06) * 14) : 0;

  return {
    breath: (snap * 0.85 * decay) * intensity,
    squash: (snap * 0.045 * decay + spring * 0.015) * intensity,
    bodyLean: (-snap * 0.055 * decay) * intensity,
    headTilt: (-snap * 0.05 * decay + headLag * 0.04) * intensity,
    armOffsetL: [-12 * snap * decay * intensity, -22 * snap * decay * intensity],
    armOffsetR: [12 * snap * decay * intensity, -22 * snap * decay * intensity],
    kneeBend: snap * 0.34 * decay * intensity,
    stanceWidth: snap * 0.18 * decay * intensity,
    blink: false,
  };
}

/**
 * ONE-SHOT BEAT: Restrained Natural Nod (`count` = 1 slow confirm or 2 quick nods).
 * Includes 2–3 frame upward anticipation + damped follow-through!
 */
export function beatNod(
  localT: number,
  count = 1,
  duration = 0.65,
  intensity = 1.0
): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const p = localT / duration;
  const env = Math.sin(p * Math.PI);
  // Subtle upward anticipation in first 14%, then smooth downward nod pulse(s)
  const wave =
    p < 0.14
      ? -Math.sin((p / 0.14) * Math.PI) * 0.35
      : Math.sin(((p - 0.14) / 0.86) * Math.PI * count) * env;

  return {
    headTilt: wave * 0.085 * intensity,
    lookY: wave * 0.26 * intensity,
    breath: -wave * 0.14 * intensity,
  };
}

/**
 * ONE-SHOT BEAT: Disbelief / "No" Head Shake with eyes staying locked forward.
 */
export function beatHeadShake(
  localT: number,
  duration = 0.85,
  intensity = 1.0
): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const p = localT / duration;
  const env = Math.sin(p * Math.PI);
  const osc = Math.sin(p * Math.PI * 3.5) * env;
  return {
    headShiftX: osc * 0.85 * intensity,
    headTilt: osc * 0.045 * intensity,
    // Eyes counter-track slightly so character maintains eye contact!
    lookX: -osc * 0.42 * intensity,
  };
}

/**
 * ONE-SHOT BEAT: Nervous / Confused Double Blink (classic human processing micro-expression).
 */
export function beatDoubleBlink(localT: number): CharMotionLayer {
  if (localT < 0 || localT > 0.38) return {};
  const blink = (localT >= 0.0 && localT <= 0.11) || (localT >= 0.24 && localT <= 0.35);
  return blink ? { blink: true } : {};
}

/**
 * ONE-SHOT BEAT: Horror / Shock Breath-Hold (rigid freeze with optional frightened eye darts & micro-tremble).
 */
export function beatBreathHold(
  localT: number,
  duration = 1.6,
  trembleAmt = 0.25
): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const dart = eyeSaccade(localT, [
    { t: 0.0, x: 0, y: 0 },
    { t: 0.45, x: -0.55, y: 0.08 },
    { t: 0.95, x: 0.55, y: 0.05 },
    { t: 1.35, x: 0, y: 0 },
  ]);
  return {
    breath: 0,
    headTilt: 0,
    blink: false,
    tremble: trembleAmt,
    lookX: dart.lookX,
    lookY: dart.lookY,
  };
}

/**
 * ONE-SHOT BEAT: Purposeful Lean-In / Pull-Back with 2-frame anticipation & delayed head tilt.
 */
export function beatLeanIn(
  localT: number,
  duration = 1.2,
  dir: 1 | -1 = 1,
  intensity = 1.0
): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const inCurve = anticipationCurve(localT, 0.10, 0.32, 0.18);
  const outFade = 1 - smoothstep(duration - 0.32, duration, localT);
  const amt = inCurve * outFade * intensity;
  // Head settles 0.10 s after torso (overlapping action)
  const headAmt = anticipationCurve(Math.max(0, localT - 0.10), 0.08, 0.30, 0.12) * outFade * intensity;

  return {
    bodyLean: dir * amt * 0.075,
    headTilt: dir * headAmt * 0.065,
    headShiftX: dir * headAmt * 0.35,
  };
}

/**
 * ONE-SHOT BEAT: Natural Head Turn Along an Arc (Principles #2, #5, #7, #8).
 * Eyes snap 2–3 frames BEFORE the head moves ("eyes lead the head"), head travels along a
 * subtle downward neck arc (`arcDip`) with an optional classic midpoint blink, torso shifts
 * 3–4 frames late, and the head settles with a soft damped overshoot.
 */
export function beatHeadTurnArc(
  localT: number,
  fromDir: -1 | 0 | 1 = -1,
  toDir: -1 | 0 | 1 = 1,
  duration = 0.55,
  blinkThrough = true,
  intensity = 1.0
): CharMotionLayer {
  if (localT < 0) return {};
  const delta = toDir - fromDir;
  const eyeLead = 0.08; // 2–3 frames before head starts

  // 1. Eyes snap fast at localT = 0..0.08s and lock onto destination
  const eyeP = easeOutCubic(localT / 0.08);
  const lookX = (fromDir + delta * eyeP) * 0.72 * intensity;

  // 2. Head starts slightly after eyes with subtle anticipation + soft overshoot settle
  const headT = Math.max(0, localT - eyeLead);
  const headDur = Math.max(0.18, duration - eyeLead);
  const headP = clamp01(headT / headDur);
  const headMove =
    headT <= 0
      ? 0
      : headT < headDur
      ? anticipationCurve(headT, headDur * 0.18, headDur * 0.82, 0.14)
      : dampedOvershoot((headT - headDur) * 2.4 + 0.55, 2.0, 6.5);
  const headPos = fromDir + delta * headMove;

  // 3. Organic downward neck arc at midpoint of turn
  const dip = arcDip(headP, Math.abs(delta) * 0.5);
  const blink = blinkThrough && headP > 0.30 && headP < 0.62;

  // 4. Torso & shoulders lag 0.12s behind head (overlapping action)
  const torsoT = Math.max(0, localT - eyeLead - 0.10);
  const torsoP = easeInOutCubic(torsoT / (headDur * 1.1));
  const torsoPos = fromDir + delta * torsoP;

  return {
    lookX,
    lookY: dip * 0.28 * intensity,
    headShiftX: headPos * 0.78 * intensity,
    headTilt: (dip * 0.095 + delta * headMove * 0.025) * intensity,
    bodyLean: torsoPos * 0.045 * intensity,
    armOffsetL: [torsoPos * 6 * intensity, dip * 6 * intensity],
    armOffsetR: [torsoPos * 6 * intensity, dip * 6 * intensity],
    blink: blink || undefined,
  };
}

/**
 * ONE-SHOT BEAT: Classic Disney Double-Take (Principles #1, #2, #5, #9, #10).
 * Phase 1 (0..0.28s): Casual look toward anomaly.
 * Phase 2 (0.28..0.44s): 4–5 frame frozen realization hold ("wait... what?!").
 * Phase 3 (0.44..0.58s): 4-frame anticipation crouch/coil (`squash < 0`, reverse lean).
 * Phase 4 (0.58..1.35s): Snappy recoil snap + lifted arms + 3-frame delayed head spring settle!
 */
export function beatDoubleTake(
  localT: number,
  dir: 1 | -1 = 1,
  duration = 1.45,
  intensity = 1.0
): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};

  // Phase 1 & 2: Casual glance + frozen hold
  if (localT < 0.44) {
    const p = easeInOutCubic(localT / 0.24);
    return {
      lookX: dir * p * 0.62 * intensity,
      headShiftX: dir * easeInOutCubic(Math.max(0, localT - 0.06) / 0.24) * 0.42 * intensity,
      headTilt: dir * p * 0.025 * intensity,
      breath: 0, // breath holds during realization
    };
  }

  // Phase 3: Tight anticipation coil (0.44..0.58s) — knees flex down while both feet stay flat!
  if (localT < 0.58) {
    const k = Math.sin(((localT - 0.44) / 0.14) * Math.PI);
    return {
      lookX: dir * 0.78 * intensity,
      headShiftX: dir * (0.42 - k * 0.22) * intensity,
      headTilt: -dir * k * 0.05 * intensity,
      bodyLean: -dir * k * 0.045 * intensity,
      squash: -k * 0.038 * intensity,
      kneeBend: k * 0.34 * intensity,
      armOffsetL: [-8 * k * intensity, 10 * k * intensity],
      armOffsetR: [8 * k * intensity, 10 * k * intensity],
      blink: localT < 0.52 ? true : false,
    };
  }

  // Phase 4: Snappy double-take shock + reactive half-step back brace + delayed head/arm follow-through!
  const dt = localT - 0.58;
  const rem = Math.max(0.25, duration - 0.58);
  const snap = easeOutCubic(dt / 0.09);
  const fade = 1 - smoothstep(rem * 0.58, rem, dt);
  const torsoSpring = Math.exp(-5.5 * dt) * Math.sin(dt * 16);
  const headLag = dt > 0.08 ? Math.exp(-5.0 * (dt - 0.08)) * Math.sin((dt - 0.08) * 14) : 0;
  const armLag = dt > 0.11 ? Math.exp(-4.8 * (dt - 0.11)) * Math.sin((dt - 0.11) * 12) : 0;

  // Back foot takes a crisp 0.18s reactive brace step outward and plants solidly on the floor,
  // then steps back cleanly during recovery!
  const stepOutP = clamp01(dt / 0.18);
  const stepRetP = clamp01((dt - rem * 0.62) / Math.max(0.18, rem * 0.34));
  const stepDx = (easeOutCubic(stepOutP) * (1 - easeInOutCubic(stepRetP))) * 26 * intensity;
  const stepLift = (arcDip(stepOutP, 15) + arcDip(stepRetP, 11)) * intensity;
  const backStep: [number, number] = [-dir * stepDx, stepLift];

  return {
    expr: "shock",
    blink: false,
    lookX: dir * 0.88 * intensity,
    lookY: -0.10 * snap * fade * intensity,
    squash: (snap * 0.042 * fade + torsoSpring * 0.014) * intensity,
    bodyLean: (-dir * snap * 0.085 * fade + dir * torsoSpring * 0.018) * intensity,
    headShiftX: (dir * 0.58 * snap * fade + dir * headLag * 0.22) * intensity,
    headTilt: (-dir * 0.07 * snap * fade + dir * headLag * 0.055) * intensity,
    armOffsetL: [
      (-18 * snap * fade - armLag * 6) * intensity,
      (-28 * snap * fade + armLag * 10) * intensity,
    ],
    armOffsetR: [
      (18 * snap * fade + armLag * 6) * intensity,
      (-28 * snap * fade + armLag * 10) * intensity,
    ],
    kneeBend: (0.18 * snap * fade + Math.max(0, -torsoSpring) * 0.08) * intensity,
    footOffsetR: dir === 1 ? backStep : [0, 0],
    footOffsetL: dir === -1 ? backStep : [0, 0],
    // Front foot stays 100% planted flat on the floor (zero floating!)
    breath: snap * 0.75 * fade * intensity,
  };
}

/**
 * ONE-SHOT BEAT: Purposeful Point / Reach Gesture with Anticipation, Curved Arm Arc & Overlap
 * (Principles #2, #5, #7). Pulls back 3–4 frames before sweeping along a natural shoulder arc,
 * while torso leads and head settles 3 frames later.
 */
export function beatPointGesture(
  localT: number,
  dir: 1 | -1 = 1,
  duration = 1.5,
  intensity = 1.0
): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const windup = 0.13;
  const reach = 0.28;
  const outFade = 1 - smoothstep(duration - 0.34, duration, localT);

  // Arm sweep with anticipation pull-back + curved vertical shoulder arc + damped settle
  let ext = 0;
  let arcY = 0;
  if (localT < windup) {
    const p = localT / windup;
    ext = -Math.sin(p * Math.PI) * 0.28;
    arcY = Math.sin(p * Math.PI) * 14; // dips slightly down while coiling back
  } else if (localT < windup + reach) {
    const p = (localT - windup) / reach;
    ext = easeOutCubic(p);
    arcY = -arcDip(p, 26); // sweeps upward along a clean curved arc
  } else {
    const settleT = localT - (windup + reach);
    ext = dampedOvershoot(settleT * 2.2 + 0.58, 2.2, 6.2);
    arcY = Math.exp(-6.0 * settleT) * Math.sin(settleT * 14) * 8;
  }

  const e = ext * outFade * intensity;
  // Torso leans slightly into gesture; head follows 0.10s (3 frames) later
  const torsoE = anticipationCurve(localT, 0.11, 0.32, 0.14) * outFade * intensity;
  const headE = anticipationCurve(Math.max(0, localT - 0.10), 0.08, 0.28, 0.10) * outFade * intensity;
  const eyeP = easeOutCubic(localT / 0.08) * outFade;

  const activeArm: [number, number] = [dir * e * 38, -e * 28 + arcY * outFade * intensity];
  const counterArm: [number, number] = [-dir * e * 10, e * 8];
  const lungeAmt = Math.max(0, torsoE);

  return {
    lookX: dir * eyeP * 0.72 * intensity,
    bodyLean: dir * torsoE * 0.068,
    headShiftX: dir * headE * 0.42,
    headTilt: dir * headE * 0.055,
    squash: (localT < windup ? -0.022 * Math.sin((localT / windup) * Math.PI) : 0.012 * e),
    armOffsetR: dir === 1 ? activeArm : counterArm,
    armOffsetL: dir === -1 ? activeArm : counterArm,
    // Subtle lunge knee bend + trailing heel lifts cleanly onto ball of foot while front foot stays flat!
    kneeBend: (localT < windup ? 0.16 * Math.sin((localT / windup) * Math.PI) : 0.18 * lungeAmt),
    heelLiftR: dir === 1 ? lungeAmt * 0.52 : 0,
    heelLiftL: dir === -1 ? lungeAmt * 0.52 : 0,
  };
}

/**
 * ONE-SHOT BEAT: Grounded Standing Weight Shift (Principles #1, #5, #8, #11).
 * Transfers weight gently from one foot to the other with a subtle mid-shift dip (`squash`),
 * torso lean, delayed counter-balancing head tilt, and trailing shoulders.
 */
export function beatWeightShift(
  localT: number,
  dir: 1 | -1 = 1,
  duration = 1.4,
  intensity = 1.0
): CharMotionLayer {
  if (localT < 0 || localT > duration) return {};
  const moveDur = duration * 0.45;
  const outFade = 1 - smoothstep(duration - 0.38, duration, localT);

  const p = clamp01(localT / moveDur);
  const shift = easeInOutCubic(p) * outFade;
  const dip = arcDip(p, 1.0) * outFade;
  // Head counter-balances 4 frames later
  const headShift = easeInOutCubic(clamp01((localT - 0.12) / moveDur)) * outFade;
  const armShift = easeInOutCubic(clamp01((localT - 0.16) / moveDur)) * outFade;

  return {
    bodyLean: dir * shift * 0.052 * intensity,
    squash: -dip * 0.028 * intensity,
    headShiftX: dir * headShift * 0.24 * intensity,
    headTilt: -dir * headShift * 0.042 * intensity, // subtle counter-balance tilt keeps eyes level!
    armOffsetL: [dir * armShift * 8 * intensity, dip * 7 * intensity],
    armOffsetR: [dir * armShift * 8 * intensity, dip * 7 * intensity],
    kneeBend: (dip * 0.34 + shift * 0.14) * intensity,
    // Unloaded trailing foot softens onto ball of foot while weighted foot stays dead-flat!
    heelLiftL: dir === -1 ? shift * 0.48 * intensity : 0,
    heelLiftR: dir === 1 ? shift * 0.48 * intensity : 0,
  };
}

/**
 * Cleanly composes base `DrawCharOpts` with any number of procedural `CharMotionLayer`s.
 * Additive numeric channels sum naturally; explicit `blink`, `expr`, `mouthOpen`, `tremble` override cleanly.
 */
export function composeCharMotion(
  base: DrawCharOpts,
  ...layers: CharMotionLayer[]
): DrawCharOpts {
  const out: DrawCharOpts = { ...base };
  let armLX = base.armOffsetL?.[0] ?? 0;
  let armLY = base.armOffsetL?.[1] ?? 0;
  let armRX = base.armOffsetR?.[0] ?? 0;
  let armRY = base.armOffsetR?.[1] ?? 0;
  let footLX = base.footOffsetL?.[0] ?? 0;
  let footLY = base.footOffsetL?.[1] ?? 0;
  let footRX = base.footOffsetR?.[0] ?? 0;
  let footRY = base.footOffsetR?.[1] ?? 0;

  for (const l of layers) {
    if (!l) continue;
    if (l.breath !== undefined) out.breath = (out.breath ?? 0) + l.breath;
    if (l.headTilt !== undefined) out.headTilt = (out.headTilt ?? 0) + l.headTilt;
    if (l.headShiftX !== undefined) out.headShiftX = (out.headShiftX ?? 0) + l.headShiftX;
    if (l.lookX !== undefined) out.lookX = Math.max(-1, Math.min(1, (out.lookX ?? 0) + l.lookX));
    if (l.lookY !== undefined) out.lookY = Math.max(-1, Math.min(1, (out.lookY ?? 0) + l.lookY));
    if (l.bodyLean !== undefined) out.bodyLean = (out.bodyLean ?? 0) + l.bodyLean;
    if (l.squash !== undefined) out.squash = (out.squash ?? 0) + l.squash;
    if (l.stanceWidth !== undefined) out.stanceWidth = (out.stanceWidth ?? 0) + l.stanceWidth;
    if (l.kneeBend !== undefined) out.kneeBend = Math.max(0, Math.min(1, (out.kneeBend ?? 0) + l.kneeBend));
    if (l.heelLiftL !== undefined) out.heelLiftL = Math.max(0, Math.min(1, (out.heelLiftL ?? 0) + l.heelLiftL));
    if (l.heelLiftR !== undefined) out.heelLiftR = Math.max(0, Math.min(1, (out.heelLiftR ?? 0) + l.heelLiftR));
    if (l.tremble !== undefined) out.tremble = Math.max(out.tremble ?? 0, l.tremble);
    if (l.armOffsetL) {
      armLX += l.armOffsetL[0];
      armLY += l.armOffsetL[1];
    }
    if (l.armOffsetR) {
      armRX += l.armOffsetR[0];
      armRY += l.armOffsetR[1];
    }
    if (l.footOffsetL) {
      footLX += l.footOffsetL[0];
      footLY += l.footOffsetL[1];
    }
    if (l.footOffsetR) {
      footRX += l.footOffsetR[0];
      footRY += l.footOffsetR[1];
    }
    if (l.blink !== undefined) out.blink = l.blink;
    if (l.expr !== undefined) out.expr = l.expr;
    if (l.mouthOpen !== undefined) out.mouthOpen = l.mouthOpen;
  }

  if (armLX !== 0 || armLY !== 0) out.armOffsetL = [armLX, armLY];
  if (armRX !== 0 || armRY !== 0) out.armOffsetR = [armRX, armRY];
  if (footLX !== 0 || footLY !== 0) out.footOffsetL = [footLX, footLY];
  if (footRX !== 0 || footRY !== 0) out.footOffsetR = [footRX, footRY];
  return out;
}

/**
 * Exact foot-to-floor locked walking helper for `fullChar3d.ts` (`strideLen = 0.24 m` -> `0.96 m` per full 2-step cycle).
 * Guarantees:
 *   1. Character `yaw` always points straight along travel vector `atan2(dx, dz)` (zero sideways crab-drifting).
 *   2. `walkPhase = distanceTraveled / 0.96` (feet plant cleanly on floor tiles with zero jerking or ice-skating).
 *   3. `walkPhase = 0` whenever stationary (`c <= 0` or `c >= 1`, or `totalDist <= 0.05`).
 */
export const WALK_STRIDE_METERS = 0.96;

export function walkAlong(
  from: [number, number, number],
  to: [number, number, number],
  progress: number,
  restYaw?: number
): { pos: [number, number, number]; yaw: number; walkPhase: number; walking: boolean } {
  const c = Math.max(0, Math.min(1, progress));
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const totalDist = Math.hypot(dx, dz);
  const pos: [number, number, number] = [from[0] + dx * c, from[1] + dy * c, from[2] + dz * c];
  const walkYaw = totalDist > 1e-4 ? Math.atan2(dx, dz) : restYaw ?? 0;
  const walking = c > 0.002 && c < 0.998 && totalDist > 0.05;
  const yaw = walking ? walkYaw : restYaw !== undefined ? restYaw : walkYaw;
  const walkPhase = walking ? (totalDist * c) / WALK_STRIDE_METERS : 0;
  return { pos, yaw, walkPhase, walking };
}
