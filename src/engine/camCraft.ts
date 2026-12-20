import * as THREE from "three";

/**
 * Cinematic Camera, Motion-Designer Curves & Time-Remap Engine (`camCraft.ts`)
 * ==============================================================================
 * Synthesizes battle-tested patterns from:
 *  - `Vincentwei1021/video-shotcraft` (Apache-2.0): Dual-Clock Bullet-Time Orbit,
 *    3-Step Jump-Cut Punch-In, Crash-Zoom Punch (elastic & impact slam),
 *    Global Hit-Stop Freeze, Deterministic Handheld Drift, Stateless `lagged` & `velocityAt`.
 *  - `hughminhphan/motion-kit` (MIT): Hand-shaped AE speed-graph cubic-Bézier curves
 *    (`land`, `heavy`, `whip`, `reveal`, `leave`, `wind`, `drift`), distance+weight timing
 *    (`durFromDist`), uneven cause-effect reactions (`reactOffsetSec`), and spherical
 *    Orbital 3D Camera interpolation (true arcs + alive trailing drift, never dead stops!).
 *
 * 100% pure deterministic functions of time/frame (zero mutable state; Remotion multi-tab safe).
 */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ============================================================================
// 1. MOTION-DESIGNER CUBIC-BÉZIER CURVES & TIMING (from motion-kit, MIT)
// ============================================================================

export type EaseFn = (p: number) => number;

/** Exact cubic-Bézier ease solver (identical to CSS cubic-bezier & AE speed-graph handles). */
export function bez(x1: number, y1: number, x2: number, y2: number): EaseFn {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  const solve = (x: number): number => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      const d = dx(t);
      if (Math.abs(e) < 1e-6) return t;
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 28; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) * 0.5;
    }
    return t;
  };

  return (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : sy(solve(p)));
}

/**
 * Hand-shaped After Effects speed-graph curves (70–90% handle influence).
 * Pick by motion intent instead of generic `power3.out` or `smoothstep` defaults!
 */
export const CAM_CURVES = {
  /** Arrives at speed, long confident settle (entrances, hero arrivals) */
  land: bez(0.1, 0.75, 0.15, 1),
  /** Slow push-off, decisive arrival (heavy doors, 3D cameras, large reveals) */
  heavy: bez(0.75, 0, 0.18, 1),
  /** AE Easy Ease 85% influence: hang → snap → hang (whip pans, dramatic reframes) */
  whip: bez(0.85, 0, 0.15, 1),
  /** Fast initial travel, gentle finish (masked reveals, HUD titles) */
  reveal: bez(0.22, 1, 0.36, 1),
  /** Accelerates cleanly out of frame, never settles (exits; use ~0.65× entrance duration) */
  leave: bez(0.55, 0, 0.9, 0.35),
  /** Symmetric anticipation counter-move */
  wind: bez(0.45, 0, 0.55, 1),
  /** Subtle continuous camera breath / alive drift */
  drift: bez(0.4, 0, 0.6, 1),
  /** Crisp punchy ease-in for crash-zoom rushes */
  rushIn: bez(0.68, 0, 0.92, 0.25),
} as const;

export type CamCurveName = keyof typeof CAM_CURVES;

/**
 * Computes natural duration (seconds) from travel distance (`distanceUnits`) and mass (`weight`):
 *   - `weight`: 0.7 light (UI badge), 1.0 normal (character/prop), 1.35 heavy (3D camera/door).
 * Sub-linear (`sqrt`) scaling matches hand-timed motion design instead of uniform 0.5 s habits.
 */
export function durFromDist(distancePx: number, weight = 1.0): number {
  const frames60 = (9 + 1.15 * Math.sqrt(Math.max(0, distancePx))) * weight;
  return frames60 / 60;
}

/**
 * Uneven cause-and-effect reaction delays in seconds (0, 2, 4.5, 7.5, 11, 15 frames @ 30fps).
 * Replaces robotic even staggers (`i * 0.08`) with organic cascading reactions.
 */
const REACT_FRAMES_60 = [0, 4, 9, 15, 22, 30];
export function reactOffsetSec(index: number, scale = 1.0): number {
  const f60 =
    index < REACT_FRAMES_60.length
      ? REACT_FRAMES_60[index]
      : REACT_FRAMES_60[REACT_FRAMES_60.length - 1] + 8 * (index - REACT_FRAMES_60.length + 1);
  return (f60 * scale) / 60;
}

// ============================================================================
// 2. STATELESS MOTION HELPERS (from video-shotcraft, Apache-2.0)
// ============================================================================

/**
 * Pure stateless follow-through: samples any leading state function `delayFrames` earlier.
 * Zero mutable state across frames — safe for parallel Remotion renders!
 */
export function lagged<T>(stateAt: (f: number) => T, frame: number, delayFrames: number): T {
  return stateAt(frame - delayFrames);
}

/**
 * Central-difference velocity & speed sampler on any pure 2D/3D trajectory `posAt(frame)`.
 * Drive camera shake, lean, or motion emphasis directly from real movement speed!
 */
export function velocityAt(
  posAt: (f: number) => [number, number, number],
  frame: number,
  dt = 0.5
): { vx: number; vy: number; vz: number; speed: number } {
  const a = posAt(frame - dt);
  const b = posAt(frame + dt);
  const vx = (b[0] - a[0]) / (2 * dt);
  const vy = (b[1] - a[1]) / (2 * dt);
  const vz = (b[2] - a[2]) / (2 * dt);
  return { vx, vy, vz, speed: Math.hypot(vx, vy, vz) };
}

/**
 * Closed-form damped oscillation for recoil/settle tails (`tFrames` = frames after impact).
 */
export function dampedSettle(tFrames: number, freqPerFrame = 0.14, dampingPerFrame = 0.18): number {
  return tFrames <= 0 ? 0 : Math.exp(-dampingPerFrame * tFrames) * Math.sin(2 * Math.PI * freqPerFrame * tFrames);
}

/**
 * Deterministic handheld camera breath/drift using layered incommensurate frequencies.
 * Keeps holds alive without any random state (`amp` in Three.js world units, e.g. `0.012..0.025`).
 */
export function handheld(
  t: number,
  amp = 0.014,
  freqScale = 1.0
): [number, number, number] {
  const f = t * 30 * freqScale;
  return [
    amp * (Math.sin(f * 0.11) + 0.58 * Math.sin(f * 0.29 + 1.7) + 0.25 * Math.sin(f * 0.67 + 0.4)),
    amp * (Math.sin(f * 0.17 + 0.9) + 0.52 * Math.sin(f * 0.39 + 3.1) + 0.22 * Math.sin(f * 0.81 + 2.2)),
    amp * 0.35 * Math.sin(f * 0.13 + 2.4),
  ];
}

// ============================================================================
// 3. DUAL-CLOCK TIME REMAP: BULLET-TIME & GLOBAL HIT-STOP (video-shotcraft)
// ============================================================================

/**
 * Dual-Clock Bullet-Time remapper (from `tension-camera-moves.md`).
 * World animation (character, dust, props) consumes the returned `worldTime`,
 * while the 3D camera consumes real `t` to orbit smoothly around the frozen moment!
 *   - Smooth `rampDur` brake into complete stillness (`freezeDur`) → smooth `rampDur` resume.
 */
export function bulletTimeClock(
  t: number,
  freezeStart: number,
  freezeDur: number,
  rampDur = 0.27
): { worldTime: number; freezeFactor: number } {
  const tBrakeEnd = freezeStart + rampDur;
  const tResumeStart = tBrakeEnd + freezeDur;
  const tResumeEnd = tResumeStart + rampDur;

  if (t <= freezeStart) {
    return { worldTime: t, freezeFactor: 0 };
  }
  if (t <= tBrakeEnd) {
    // Speed ramps smoothly from 1 -> 0 via cosine: integral = u - (1/2) * (u - sin(pi*u)/pi)
    const u = (t - freezeStart) / Math.max(rampDur, 1e-4);
    const integral = rampDur * (0.5 * u + Math.sin(Math.PI * u) / (2 * Math.PI));
    const freezeFactor = 0.5 - 0.5 * Math.cos(Math.PI * u);
    return { worldTime: freezeStart + integral, freezeFactor };
  }
  if (t <= tResumeStart) {
    return { worldTime: freezeStart + rampDur * 0.5, freezeFactor: 1 };
  }
  if (t <= tResumeEnd) {
    const u = (t - tResumeStart) / Math.max(rampDur, 1e-4);
    const integral = rampDur * (0.5 * u - Math.sin(Math.PI * u) / (2 * Math.PI));
    const freezeFactor = 0.5 + 0.5 * Math.cos(Math.PI * u);
    return { worldTime: freezeStart + rampDur * 0.5 + integral, freezeFactor };
  }
  const frozenTotal = freezeDur + rampDur;
  return { worldTime: t - frozenTotal, freezeFactor: 0 };
}

/**
 * Global Hit-Stop Freeze remapper (from `impact-feedback.md`).
 * Freezes world frame for `freezeFrames` (2–4 frames) on each impact frame so punches,
 * crashes, and twist revelations feel genuinely heavy!
 */
export function hitStopClock(
  frame: number,
  hitRealFrames: number[],
  freezeFrames = 3
): { worldFrame: number; isFrozen: boolean } {
  let frozenAccum = 0;
  let isFrozen = false;
  for (const hf of hitRealFrames) {
    if (frame >= hf && frame < hf + freezeFrames) {
      frozenAccum += frame - hf;
      isFrozen = true;
    } else if (frame >= hf + freezeFrames) {
      frozenAccum += freezeFrames;
    }
  }
  return { worldFrame: frame - frozenAccum, isFrozen };
}

// ============================================================================
// 4. SPHERICAL ORBIT CAMERA + CINEMATIC DEVICES (Three.js)
// ============================================================================

export type CamPose = {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  roll?: number;
};

export type OrbitKey = {
  /** Keyframe time in seconds */
  t: number;
  /** World look-at target */
  target: [number, number, number];
  /** Distance from target (interpolated geometrically so zoom speed feels constant!) */
  distance: number;
  /** Horizontal orbit angle in radians (0 = +Z front, +PI/2 = +X right) */
  azimuth: number;
  /** Vertical elevation angle in radians (0 = level, + = looking down, - = low worm's-eye) */
  elevation: number;
  /** Vertical FOV in degrees */
  fov?: number;
  /** Optional Dutch tilt roll in radians */
  roll?: number;
  /** Curve used to arrive at this key from the previous key */
  curve?: CamCurveName | EaseFn;
};

/** Converts spherical orbit parameters into a concrete 3D `CamPose`. */
export function orbitToPose(
  target: [number, number, number],
  distance: number,
  azimuth: number,
  elevation: number,
  fov = 38,
  roll = 0
): CamPose {
  const cosE = Math.cos(elevation);
  const px = target[0] + distance * cosE * Math.sin(azimuth);
  const py = target[1] + distance * Math.sin(elevation);
  const pz = target[2] + distance * cosE * Math.cos(azimuth);
  return { pos: [px, py, pz], look: [...target], fov, roll };
}

/**
 * Evaluates a Spherical Orbital 3D Camera (from `motion-kit` §7):
 *   - Interpolates target, GEOMETRIC distance, azimuth, elevation, FOV, and roll so arcs stay true arcs.
 *   - Adds optional alive micro-drift (`driftAzimuth`, `handheldAmp`) so camera holds NEVER feel dead!
 */
export function evalOrbitCamera(
  t: number,
  keys: OrbitKey[],
  opts?: {
    handheldAmp?: number;
    handheldFreq?: number;
    /** Subtle continuous orbital drift in rad/s so holds remain cinematically alive */
    aliveDriftAz?: number;
  }
): CamPose {
  if (keys.length === 0) {
    return { pos: [0, 1.2, 3], look: [0, 1.1, 0], fov: 38, roll: 0 };
  }

  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (t >= keys[i].t && t <= keys[i + 1].t) {
      a = keys[i];
      b = keys[i + 1];
      break;
    }
  }
  if (t <= keys[0].t) {
    a = keys[0];
    b = keys[0];
  } else if (t >= keys[keys.length - 1].t) {
    a = keys[keys.length - 1];
    b = keys[keys.length - 1];
  }

  const span = b.t - a.t;
  const rawP = span > 1e-5 ? clamp01((t - a.t) / span) : 1;
  const ease =
    typeof b.curve === "function"
      ? b.curve
      : b.curve
      ? CAM_CURVES[b.curve]
      : CAM_CURVES.heavy;
  const p = ease(rawP);

  const target: [number, number, number] = [
    a.target[0] + (b.target[0] - a.target[0]) * p,
    a.target[1] + (b.target[1] - a.target[1]) * p,
    a.target[2] + (b.target[2] - a.target[2]) * p,
  ];
  // Geometric distance interpolation (perceptually uniform dolly zoom speed!)
  const dA = Math.max(0.15, a.distance);
  const dB = Math.max(0.15, b.distance);
  const distance = dA * Math.pow(dB / dA, p);
  const azimuth = a.azimuth + (b.azimuth - a.azimuth) * p + (opts?.aliveDriftAz ?? 0) * t;
  const elevation = a.elevation + (b.elevation - a.elevation) * p;
  const fov = (a.fov ?? 38) + ((b.fov ?? 38) - (a.fov ?? 38)) * p;
  const roll = (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * p;

  const pose = orbitToPose(target, distance, azimuth, elevation, fov, roll);
  if (opts?.handheldAmp && opts.handheldAmp > 0) {
    const [dx, dy, dz] = handheld(t, opts.handheldAmp, opts.handheldFreq ?? 1.0);
    pose.pos[0] += dx;
    pose.pos[1] += dy;
    pose.pos[2] += dz;
    pose.look[0] += dx * 0.55;
    pose.look[1] += dy * 0.55;
  }
  return pose;
}

/**
 * Crash-Zoom Punch (from `video-shotcraft/crash-zoom-punch.md`):
 *   - 6-frame `3.5%` anticipation pull-back -> 6-frame rapid `rushIn` crash-zoom
 *   - Two landing modes:
 *       * `"elastic"`: subtle 4% overshoot recovery ("look at this!")
 *       * `"impact"`: hard stop + high-frequency decaying shake (`exp(-t/1.8)`) ("THIS IS IT!")
 */
export function crashZoomPunch(
  localT: number,
  wideDist: number,
  closeDist: number,
  opts?: {
    mode?: "elastic" | "impact";
    windupDur?: number;
    rushDur?: number;
    shakeAmp?: number;
  }
): {
  distance: number;
  shake: [number, number];
  impactFlash: number;
  progress: number;
} {
  const mode = opts?.mode ?? "impact";
  const windupDur = opts?.windupDur ?? 0.20; // 6 frames @ 30fps
  const rushDur = opts?.rushDur ?? 0.20;     // 6 frames @ 30fps
  const shakeAmp = opts?.shakeAmp ?? 0.032;

  if (localT <= 0) {
    return { distance: wideDist, shake: [0, 0], impactFlash: 0, progress: 0 };
  }
  // Phase 1: 6-frame subtle anticipation pull-back (+3.8% further before plunging in!)
  if (localT < windupDur) {
    const p = Math.sin((localT / windupDur) * Math.PI);
    return {
      distance: wideDist * (1 + 0.04 * p),
      shake: [0, 0],
      impactFlash: 0,
      progress: 0,
    };
  }
  // Phase 2: 6-frame rapid ease-in rush
  if (localT < windupDur + rushDur) {
    const p = CAM_CURVES.rushIn((localT - windupDur) / rushDur);
    const targetPeak = mode === "elastic" ? closeDist * 0.94 : closeDist;
    const distance = wideDist * Math.pow(targetPeak / wideDist, p);
    return { distance, shake: [0, 0], impactFlash: 0, progress: p };
  }
  // Phase 3: Landing (Elastic settle OR Impact slam shake)
  const postT = localT - (windupDur + rushDur);
  const postFrames = postT * 30;
  if (mode === "elastic") {
    const rec = CAM_CURVES.land(clamp01(postT / 0.22));
    const distance = closeDist * (0.94 + 0.06 * rec);
    return { distance, shake: [0, 0], impactFlash: Math.exp(-postFrames / 2.2) * 0.35, progress: 1 };
  }
  // Impact slam: decaying high-frequency camera shake (tau ~ 1.8 frames!)
  const env = Math.exp(-postFrames / 2.0);
  const sx = env * shakeAmp * Math.sin(postFrames * 2.9 + 0.4);
  const sy = env * shakeAmp * Math.cos(postFrames * 3.7 + 1.1);
  const impactFlash = postFrames < 3 ? 1 - postFrames / 3 : 0;
  return { distance: closeDist, shake: [sx, sy], impactFlash, progress: 1 };
}

/**
 * 3-Step Jump-Cut Punch-In (from `video-shotcraft/rhythm-interrupt-moves.md`):
 * Zero-interpolation Godard step-zooms (`1.0× -> 1.48× -> 2.15×`) locked on the exact
 * same target center, paired with a 2-frame brightness tick so it reads as intentional
 * rhythmic escalation rather than dropped frames!
 */
export function jumpCutPunchIn(
  localT: number,
  stepTimes: [number, number] = [0.55, 1.05],
  zoomFactors: [number, number, number] = [1.0, 1.48, 2.12]
): {
  zoom: number;
  stepIndex: number;
  /** 0..1 brightness dip impulse for 2 frames right on each jump-cut frame */
  tickPulse: number;
} {
  let stepIndex = 0;
  let framesSinceJump = 999;

  if (localT >= stepTimes[1]) {
    stepIndex = 2;
    framesSinceJump = (localT - stepTimes[1]) * 30;
  } else if (localT >= stepTimes[0]) {
    stepIndex = 1;
    framesSinceJump = (localT - stepTimes[0]) * 30;
  }

  const tickPulse = framesSinceJump >= 0 && framesSinceJump < 2.1 ? 1 - framesSinceJump / 2.1 : 0;
  return { zoom: zoomFactors[stepIndex], stepIndex, tickPulse };
}

/**
 * Applies a `CamPose` cleanly to any Three.js PerspectiveCamera (including optional Dutch `roll`).
 */
export function applyCamPose(camera: THREE.Camera, pose: CamPose): void {
  camera.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  camera.lookAt(pose.look[0], pose.look[1], pose.look[2]);
  if (pose.roll && Math.abs(pose.roll) > 1e-5) {
    camera.rotateZ(pose.roll);
  }
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const pCam = camera as THREE.PerspectiveCamera;
    pCam.fov = pose.fov;
    pCam.updateProjectionMatrix();
  }
}

// ============================================================================
// 5. RETENTION V3: GUESS-BEFORE-REVEAL PUNCH & MINI-SKIT SHOT LIST
// ============================================================================

export type GuessRevealCamOpts = {
  /** Duration of slow anticipation creep-in before `revealSec` (default: 0.55s) */
  anticipationDur?: number;
  /** Intensity tier 0..4 (A1/A2 -> C1) or 5 (IRL), scaling punch & micro-shake (default: 1) */
  tierIdx?: number;
  /** Optional subtle pullback wind-up in the final 0.15s right before BAM (default: false) */
  windupPull?: boolean;
};

export type GuessRevealCamDelta = {
  /** Multiplicative camera distance factor (< 1 pushes in, > 1 pulls out) */
  distMul: number;
  /** Additive vertical FOV delta in degrees */
  fovDelta: number;
  /** Additive world-space XY micro-shake `[dx, dy]` */
  shake: [number, number];
  /** Additive Dutch roll kick in radians */
  rollDelta: number;
  /** 0..1 brief bloom/impact impulse peaking during the first 3 frames after `revealSec` */
  impactFlash: number;
};

/**
 * Pure additive camera anticipation -> BAM payoff helper for Retention v3 Guess-Before-Reveal beats:
 *  - Anticipation (`[revealSec - anticipationDur, revealSec)`): slow creeping push-in (`1.0 -> 0.955`),
 *    `-1.5°` FOV tighten, subtle rising handheld breath, and optional micro-windup pull in final `0.15s`.
 *  - BAM Payoff (`t >= revealSec`): elastic snap-in scaled by `tierIdx` (`3%` low -> `8%` C1, `6.5%` IRL),
 *    `4–5`-frame decaying micro-shake, subtle Dutch kick on B2/C1, and a 3-frame `impactFlash`
 *    (plug into `PostStack` `bloomIntensity + delta.impactFlash * 0.05`).
 */
export function guessRevealCamOffset(
  t: number,
  revealSec: number,
  opts?: GuessRevealCamOpts
): GuessRevealCamDelta {
  const anticipationDur = Math.max(0.15, opts?.anticipationDur ?? 0.55);
  const tierIdx = Math.max(0, Math.min(5, Math.round(opts?.tierIdx ?? 1)));
  const windupPull = Boolean(opts?.windupPull);

  const dt = t - revealSec;

  // Before anticipation window: zero offset
  if (dt < -anticipationDur) {
    return { distMul: 1, fovDelta: 0, shake: [0, 0], rollDelta: 0, impactFlash: 0 };
  }

  // Phase 1: Anticipation creep-in leading directly into revealSec
  if (dt < 0) {
    const p = clamp01((dt + anticipationDur) / anticipationDur);
    const eased = CAM_CURVES.wind(p);
    let distMul = 1 - 0.045 * eased;
    if (windupPull && dt > -0.15) {
      const wp = Math.sin(((dt + 0.15) / 0.15) * Math.PI);
      distMul *= 1 + 0.02 * wp;
    }
    const hhAmp = 0.004 + 0.006 * eased;
    const [hx, hy] = handheld(t, hhAmp, 1.35);
    return {
      distMul,
      fovDelta: -1.5 * eased,
      shake: [hx, hy],
      rollDelta: 0,
      impactFlash: 0,
    };
  }

  // Phase 2: BAM Payoff elastic punch + decaying 4-5 frame micro-shake
  const postFrames = dt * 30;
  const punchDepthTable = [0.030, 0.042, 0.056, 0.068, 0.080, 0.065];
  const shakeAmpTable = [0.006, 0.009, 0.013, 0.017, 0.022, 0.015];
  const punchDepth = punchDepthTable[tierIdx] ?? 0.045;
  const shakeAmp = shakeAmpTable[tierIdx] ?? 0.010;

  // Immediate elastic snap-in from anticipation depth -> punch peak -> smooth settle back to 1.0
  const settleEnv = Math.exp(-dt * 4.2);
  const elasticBounce = Math.exp(-dt * 11.0) * Math.cos(dt * 24.0);
  const distMul = 1 - (punchDepth * settleEnv + 0.018 * elasticBounce);

  const shakeEnv = Math.exp(-postFrames / 2.2);
  const sx = shakeEnv * shakeAmp * Math.sin(postFrames * 2.9 + 0.4);
  const sy = shakeEnv * shakeAmp * Math.cos(postFrames * 3.7 + 1.1);

  // Subtle Dutch roll kick on high-intensity tiers (B2=3, C1=4)
  const rollAmp = tierIdx === 4 ? 0.012 : tierIdx === 3 ? 0.008 : 0;
  const rollDelta = rollAmp * Math.exp(-dt * 6.5) * (tierIdx % 2 === 0 ? 1 : -1);

  const impactFlash = postFrames < 3.0 ? 1 - postFrames / 3.0 : 0;
  const fovDelta = -1.5 * settleEnv;

  return {
    distMul,
    fovDelta,
    shake: [sx, sy],
    rollDelta,
    impactFlash,
  };
}

/**
 * Composes a `GuessRevealCamDelta` cleanly onto any base `CamPose` without mutating it.
 */
export function applyCamOffset(base: CamPose, delta: GuessRevealCamDelta): CamPose {
  const dx = base.pos[0] - base.look[0];
  const dy = base.pos[1] - base.look[1];
  const dz = base.pos[2] - base.look[2];
  return {
    pos: [
      base.look[0] + dx * delta.distMul + delta.shake[0],
      base.look[1] + dy * delta.distMul + delta.shake[1],
      base.look[2] + dz * delta.distMul,
    ],
    look: [
      base.look[0] + delta.shake[0] * 0.45,
      base.look[1] + delta.shake[1] * 0.45,
      base.look[2],
    ],
    fov: base.fov + delta.fovDelta,
    roll: (base.roll ?? 0) + delta.rollDelta,
  };
}

/**
 * Discrete hard-cut mini-skit shot definition for Tier-1 multi-angle staging.
 *
 * 2D Billboard Safety Rule (Single-World Skits):
 *   Keep camera azimuth within `±55°` of the scene's front `+Z` arc (`pos[2] > 0.6` looking toward `-Z`)
 *   so Y-axis billboarded 2D character cards stay framed against decorated `-Z` world geometry (never empty void).
 *   For over-the-shoulder (OTS) cross-cuts, separate characters by `>= 0.75m` in X and `>= 0.35m` in Z
 *   so `1.30m`-wide billboard planes never Z-clip, and keep staging inside `x ∈ [-4.2, +4.2], z ∈ [-3.2, +1.5]`
 *   for the `2048×2048` directional shadow frustum.
 */
export type SkitShot = {
  /** Optional human-readable shot ID (e.g. "a2-prop-cu", "b1-ots-buddy", "b2-bam") */
  id?: string;
  /** Shot start time in seconds (inclusive) */
  start: number;
  /** Shot end time in seconds (exclusive; final shot holds cleanly past `end`) */
  end: number;
  /** Starting camera pose at `start` */
  from: CamPose;
  /** Optional ending camera pose at `end` for push-in / pan / drift (defaults to `from`) */
  to?: CamPose;
  /** Motion-designer curve name or custom ease function across the shot (default: `"drift"`) */
  curve?: CamCurveName | EaseFn;
  /** Optional explicit 3D autofocus point for `PostStack` DOF (defaults to interpolated `pose.look`) */
  focusTarget?: [number, number, number];
  /** Optional subtle handheld camera breath amplitude in world meters (default: 0) */
  handheldAmp?: number;
  /** Optional handheld frequency multiplier (default: 1.0) */
  handheldFreq?: number;
};

export type EvaluatedShot = {
  pose: CamPose;
  shot: SkitShot;
  shotIndex: number;
  /** 0..1 normalized progress through the active shot */
  progress: number;
  /** Exact camera-to-focusTarget distance along camera forward axis (plug directly into `PostStack` `focus`) */
  focusDist: number;
};

/**
 * Evaluates a discrete hard-cut `SkitShot[]` timeline at time `t` (seconds).
 * Computes smooth intra-shot motion (`from -> to`), optional handheld drift, and exact
 * forward-axis `focusDist` so hero, NPC, and prop close-ups stay razor-sharp on every cut.
 */
export function evalShotList(t: number, shots: SkitShot[]): EvaluatedShot {
  if (shots.length === 0) {
    const fallbackShot: SkitShot = {
      id: "default",
      start: 0,
      end: 1,
      from: { pos: [0, 1.48, 2.6], look: [0, 1.42, -0.3], fov: 46, roll: 0 },
    };
    return {
      pose: fallbackShot.from,
      shot: fallbackShot,
      shotIndex: 0,
      progress: 0,
      focusDist: 2.9,
    };
  }

  let shotIndex = shots.length - 1;
  if (t < shots[0].start) {
    shotIndex = 0;
  } else {
    for (let i = 0; i < shots.length; i++) {
      if (t >= shots[i].start && t < shots[i].end) {
        shotIndex = i;
        break;
      }
      if (i < shots.length - 1 && t >= shots[i].end && t < shots[i + 1].start) {
        shotIndex = i;
        break;
      }
    }
  }

  const shot = shots[shotIndex];
  const span = Math.max(1e-4, shot.end - shot.start);
  const rawP = clamp01((t - shot.start) / span);
  const ease =
    typeof shot.curve === "function"
      ? shot.curve
      : shot.curve
      ? CAM_CURVES[shot.curve]
      : CAM_CURVES.drift;
  const p = ease(rawP);

  const a = shot.from;
  const b = shot.to ?? shot.from;
  const pose: CamPose = {
    pos: [
      a.pos[0] + (b.pos[0] - a.pos[0]) * p,
      a.pos[1] + (b.pos[1] - a.pos[1]) * p,
      a.pos[2] + (b.pos[2] - a.pos[2]) * p,
    ],
    look: [
      a.look[0] + (b.look[0] - a.look[0]) * p,
      a.look[1] + (b.look[1] - a.look[1]) * p,
      a.look[2] + (b.look[2] - a.look[2]) * p,
    ],
    fov: a.fov + (b.fov - a.fov) * p,
    roll: (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * p,
  };

  if (shot.handheldAmp && shot.handheldAmp > 0) {
    const [dx, dy, dz] = handheld(t, shot.handheldAmp, shot.handheldFreq ?? 1.0);
    pose.pos[0] += dx;
    pose.pos[1] += dy;
    pose.pos[2] += dz;
    pose.look[0] += dx * 0.55;
    pose.look[1] += dy * 0.55;
  }

  const target = shot.focusTarget ?? pose.look;
  const ldx = pose.look[0] - pose.pos[0];
  const ldy = pose.look[1] - pose.pos[1];
  const ldz = pose.look[2] - pose.pos[2];
  const lLen = Math.max(1e-4, Math.hypot(ldx, ldy, ldz));
  const focusDist = Math.max(
    0.4,
    ((target[0] - pose.pos[0]) * ldx +
      (target[1] - pose.pos[1]) * ldy +
      (target[2] - pose.pos[2]) * ldz) /
      lLen
  );

  return { pose, shot, shotIndex, progress: rawP, focusDist };
}
