import React, { useEffect, useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { DrawCharOpts, ModernCharConfig } from "../../engine/modernChar";
import { sampleLipSync } from "../../engine/lipSync";
import type { EpisodeRenderProps, WordTiming } from "../../engine/types";
import { renderBakeryStreet2DFrame } from "../../engine/world2d/bakeryStreet2D";
import { StyledVocabOverlay } from "../../engine/world2d/StyledVocabOverlay";
import { STYLE_2D_ORDER, type Cam2DState } from "../../engine/world2d/types";
import wordsData from "../../../episodes/ep04-scared-bakery/voice/words.json";
import timelineData from "../../../episodes/ep04-scared-bakery/voice/timeline.json";
import mouthData from "../../../episodes/ep04-scared-bakery/voice/mouth.json";

const WORDS = wordsData as WordTiming[];
const MOUTH = mouthData as { fps: number; open: number[]; speaking: number[] };

/** Exact Ep04 A2 audio slice: "Three typing dots appear and disappear for two minutes. At A2, that's nervous." */
export const STYLE_2D_SLICE_START_SEC = 11.8;
export const STYLE_2D_SLICE_DUR_SEC = 4.8;
export const STYLE_2D_SLICE_FRAMES = Math.round(STYLE_2D_SLICE_DUR_SEC * 30); // 144 frames
export const STYLE_2D_COMPARISON_FRAMES =
  STYLE_2D_SLICE_FRAMES * STYLE_2D_ORDER.length; // 576 frames (19.2s)

const ALEX_BASE_CFG: ModernCharConfig = {
  skin: "#f5d0b5",
  hairColor: "#3d2518",
  hairStyle: "spiky_sweep",
  outfitStyle: "hoodie",
  topColor: "#246e68",
  collarColor: "#fff4e2",
  pantsColor: "#283347",
  accentColor: "#f7b267",
  stubble: "light",
  underEyes: false,
  sunglasses: false,
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (p: number) => {
  const c = clamp01(p);
  return c * c * (3 - 2 * c);
};

/**
 * Integrates deterministic world scroll X and walkPhase with dynamic micro-reaction
 * slowdown right on the "nervous." reveal beat (4.008s local = 15.808s Ep04 time).
 */
function evalWalkKinematics(localT: number): {
  worldX: number;
  walkPhase: number;
  speedNorm: number;
} {
  const steps = Math.max(1, Math.round(localT * 60));
  const dt = localT / steps;
  let worldX = 120;
  let walkPhase = 0.4;
  let speedNorm = 1;

  const revealLocal = timelineData.a2_reveal_t - STYLE_2D_SLICE_START_SEC; // ~4.008s

  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    // Base brisk stroll, slight nervous hesitation when dots vanish (~1.3..2.0s),
    // and sharp micro-reaction freeze/hesitate right on "nervous." reveal!
    let s = 1.0;
    if (t >= 1.2 && t <= 2.1) {
      const dip = Math.sin(clamp01((t - 1.2) / 0.9) * Math.PI);
      s -= dip * 0.28;
    }
    if (t >= revealLocal - 0.06 && t <= revealLocal + 0.58) {
      const freeze = Math.sin(clamp01((t - (revealLocal - 0.06)) / 0.64) * Math.PI);
      s -= freeze * 0.82;
    }
    speedNorm = Math.max(0.14, s);
    worldX += 215 * speedNorm * dt;
    walkPhase += 6.1 * speedNorm * dt;
  }

  return { worldX, walkPhase, speedNorm };
}

export const Style2DComparison: React.FC<EpisodeRenderProps> = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const styleIndex = Math.min(
    STYLE_2D_ORDER.length - 1,
    Math.floor(frame / STYLE_2D_SLICE_FRAMES)
  );
  const styleId = STYLE_2D_ORDER[styleIndex];
  const localFrame = frame % STYLE_2D_SLICE_FRAMES;
  const localT = localFrame / fps;
  const epTimeSec = STYLE_2D_SLICE_START_SEC + localT;
  const epFrame = Math.round(epTimeSec * fps);

  const revealSec = timelineData.a2_reveal_t; // 15.808s
  const revealLocal = revealSec - STYLE_2D_SLICE_START_SEC; // 4.008s
  const revealP = clamp01((localT - revealLocal) / 0.42);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { worldX, walkPhase, speedNorm } = evalWalkKinematics(localT);

    // Live 2D virtual camera: gentle breathing + punch-in zoom on reveal + nervous micro-shake
    const preZoomP = smoothstep((localT - 3.1) / 0.95);
    const punchP = smoothstep((localT - revealLocal) / 0.22);
    const zoom = 1.0 + preZoomP * 0.07 + punchP * 0.11;
    const shakeEnv =
      localT >= revealLocal && localT <= revealLocal + 0.42
        ? Math.pow(1 - (localT - revealLocal) / 0.42, 2)
        : 0;
    const cam: Cam2DState = {
      zoom,
      panX: -preZoomP * 14 - punchP * 18,
      panY: -punchP * 12,
      shakeX: Math.sin(localT * 62) * 7 * shakeEnv,
      shakeY: Math.cos(localT * 55) * 4.5 * shakeEnv,
      rollDeg: Math.sin(localT * 1.8) * 0.35 - punchP * 0.75,
    };

    // Real Ep04 viseme lip-sync
    const rawOpen = MOUTH.open[Math.min(MOUTH.open.length - 1, epFrame)] ?? 0;
    const isSpeaking =
      (MOUTH.speaking[Math.min(MOUTH.speaking.length - 1, epFrame)] ?? 0) > 0;
    const lip = sampleLipSync(WORDS, epTimeSec, -0.35);

    // Glance toward phone/chat bubble while reading, then look toward camera for "At A2, that's nervous!"
    const glanceCamP = smoothstep((localT - 2.95) / 0.35);
    const lookX = 0.52 * (1 - glanceCamP) + 0.12 * glanceCamP;
    const lookY = 0.16 * (1 - glanceCamP) - 0.04 * glanceCamP;

    // Nervous micro-reaction body posture
    const recoil =
      localT >= revealLocal
        ? Math.sin(clamp01((localT - revealLocal) / 0.48) * Math.PI)
        : 0;

    const alexOpts: DrawCharOpts = {
      view: "three_quarter",
      facing: 1,
      expr: lip.speaking || isSpeaking ? "talking" : "nervous",
      armPose: "hold_phone",
      walkPhase,
      mouthOpen: Math.max(lip.mouthOpen, rawOpen * 0.45),
      mouthShape: lip.mouthShape,
      lookX,
      lookY,
      headTilt: -0.04 + Math.sin(localT * 3.1) * 0.03 - recoil * 0.06,
      bodyLean: 0.08 * speedNorm - recoil * 0.12,
      sweat: localT >= 1.25,
      tremble: localT >= revealLocal ? 0.55 * (1 - revealP * 0.5) : localT >= 1.25 ? 0.14 : 0,
      squash: recoil * -0.05,
      liveTime: localT,
      liveSeed: 4,
    };

    renderBakeryStreet2DFrame({
      ctx,
      styleId,
      worldX,
      localT,
      revealP,
      cam,
      alexCfg: ALEX_BASE_CFG,
      alexOpts,
    });
  }, [styleId, localT, epFrame, epTimeSec, revealLocal, revealP]);

  // Crisp 4-frame fade/flash cut between the 4 styles
  const transitionOpacity =
    localFrame < 4 ? localFrame / 4 : localFrame > STYLE_2D_SLICE_FRAMES - 4 ? (STYLE_2D_SLICE_FRAMES - localFrame) / 4 : 1;

  return (
    <AbsoluteFill style={{ backgroundColor: "#14101f" }}>
      <AbsoluteFill style={{ opacity: Math.max(0.15, transitionOpacity) }}>
        <canvas
          ref={canvasRef}
          width={1080}
          height={1920}
          style={{ width: 1080, height: 1920, display: "block" }}
        />
        <StyledVocabOverlay
          styleId={styleId}
          epTimeSec={epTimeSec}
          revealSec={revealSec}
          words={WORDS}
          showStyleBanner
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
