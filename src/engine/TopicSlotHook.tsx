import React, { useId, useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import {
  evalReelPos,
  evalReelVel,
  REEL_TIMING,
  TOPIC_REEL,
  type ReelTiming,
  type TopicBadgeIcon,
  type TopicReelEntry,
} from "../../config/topicReel";
import { CAM_CURVES } from "./camCraft";
import { drawModernChar, type ModernCharConfig } from "./modernChar";

export const DEFAULT_PICKER_HERO_CFG: ModernCharConfig = {
  skin: "#f5d0b5",
  hairColor: "#3d2518",
  hairStyle: "spiky_sweep",
  outfitStyle: "sweater",
  topColor: "#1f6a60",
  collarColor: "#fff4dc",
  pantsColor: "#263242",
  accentColor: "#f7b267",
  stubble: "light",
  underEyes: false,
  sunglasses: false,
};

export type TopicSlotHookProps = {
  /** Target topic ID from TOPIC_REEL (e.g. "hungry", "angry", "tired") */
  targetId: string;
  /** Character config used to render the 20 cached head+collar portraits */
  heroCfg?: ModernCharConfig;
  /** Optional custom timing override (defaults to shared REEL_TIMING) */
  timing?: ReelTiming;
  /** Optional small editorial eyebrow label inside the glass picker (default: "TODAY'S WORD") */
  eyebrowLabel?: string;
};

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

const easeOutBackSoft = (x: number) => {
  const t = clamp01(x);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

// Module-level portrait cache: renders each topic ONCE to a 240x240 offscreen canvas.
// Remotion multi-worker safe (deterministic pure draw, zero network / delayRender overhead).
const PORTRAIT_CACHE = new Map<string, string>();
const PORTRAIT_SIZE = 240;

function getPortraitCacheKey(topicId: string, cfg: ModernCharConfig): string {
  return [
    topicId,
    cfg.skin,
    cfg.hairColor,
    cfg.hairStyle,
    cfg.outfitStyle,
    cfg.topColor,
    cfg.collarColor,
    cfg.accentColor ?? "",
    cfg.stubble ?? "",
    cfg.glasses ? "g1" : "g0",
  ].join("|");
}

function getOrRenderPortrait(
  topic: TopicReelEntry,
  heroCfg: ModernCharConfig
): string {
  if (typeof document === "undefined") return "";
  const key = getPortraitCacheKey(topic.id, heroCfg);
  const cached = PORTRAIT_CACHE.get(key);
  if (cached !== undefined) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = PORTRAIT_SIZE;
  canvas.height = PORTRAIT_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Warm Klaus-style painterly backdrop tint behind portrait bust
  const grad = ctx.createRadialGradient(
    PORTRAIT_SIZE * 0.42,
    PORTRAIT_SIZE * 0.32,
    18,
    PORTRAIT_SIZE * 0.5,
    PORTRAIT_SIZE * 0.55,
    PORTRAIT_SIZE * 0.78
  );
  grad.addColorStop(0, topic.accentColor + "52");
  grad.addColorStop(0.55, topic.bgTint);
  grad.addColorStop(1, "#141824");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

  // Subtle editorial top warm rim glow inside portrait tile
  const rim = ctx.createLinearGradient(0, 0, 0, PORTRAIT_SIZE);
  rim.addColorStop(0, "rgba(255, 248, 236, 0.14)");
  rim.addColorStop(0.45, "rgba(255, 248, 236, 0.0)");
  rim.addColorStop(1, "rgba(10, 12, 20, 0.28)");
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

  const mergedCfg: ModernCharConfig = {
    ...heroCfg,
    underEyes: topic.exprOpts?.underEyes ?? heroCfg.underEyes,
    sunglasses: topic.exprOpts?.sunglasses ?? heroCfg.sunglasses,
  };

  // Crop cleanly to head + hoodie/sweater collar bust: x: 150..450, y: 95..395 in 600x1000 space
  const scale = PORTRAIT_SIZE / 300;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-150, -95);
  drawModernChar(ctx, mergedCfg, {
    view: "three_quarter",
    cameraYaw: 0.28,
    expr: topic.expr,
    armPose: "idle",
    sweat: topic.exprOpts?.sweat ?? false,
    tears: topic.exprOpts?.tears ?? false,
    mouthOpen: topic.exprOpts?.mouthOpen ?? 0.35,
    headTilt: topic.exprOpts?.headTilt ?? 0,
    lookX: topic.exprOpts?.lookX ?? 0.12,
    lookY: topic.exprOpts?.lookY ?? 0,
  });
  ctx.restore();

  const dataUrl = canvas.toDataURL("image/png");
  PORTRAIT_CACHE.set(key, dataUrl);
  return dataUrl;
}

/**
 * Clean minimal geometric inline SVG icon badges (zero raw emojis, crisp at 2K).
 */
const TopicBadgeSvg: React.FC<{ icon: TopicBadgeIcon; color: string }> = ({
  icon,
  color,
}) => {
  const stroke = "#FFFDF8";
  const sw = 2.1;

  const renderGlyph = () => {
    switch (icon) {
      case "battery":
        return (
          <>
            <rect
              x="4"
              y="8"
              width="14"
              height="8"
              rx="2"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
            />
            <line
              x1="20"
              y1="10.5"
              x2="20"
              y2="13.5"
              stroke={stroke}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <rect x="6.5" y="10.2" width="3" height="3.6" rx="0.6" fill={color} />
          </>
        );
      case "steam":
        return (
          <>
            <path
              d="M7 18 C5.5 14, 9 12, 7.5 8"
              fill="none"
              stroke={color}
              strokeWidth={sw}
              strokeLinecap="round"
            />
            <path
              d="M12 19 C10.5 14.5, 14 12, 12.5 6.5"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
              strokeLinecap="round"
            />
            <path
              d="M17 18 C15.5 14, 19 12, 17.5 8"
              fill="none"
              stroke={color}
              strokeWidth={sw}
              strokeLinecap="round"
            />
          </>
        );
      case "sparkle":
        return (
          <>
            <path
              d="M12 3.5 L14.1 9.9 L20.5 12 L14.1 14.1 L12 20.5 L9.9 14.1 L3.5 12 L9.9 9.9 Z"
              fill={color}
              stroke={stroke}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          </>
        );
      case "utensils":
        return (
          <>
            <path
              d="M7.5 5 V10.5 C7.5 12, 10.5 12, 10.5 10.5 V5 M9 5 V19"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
              strokeLinecap="round"
            />
            <path
              d="M15.5 5 C17.5 5, 18.2 8, 17 11.5 L16 12.5 V19"
              fill="none"
              stroke={color}
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );
      case "bolt_drop":
        return (
          <>
            <path
              d="M12 4.5 C12 4.5 6.5 11 6.5 14.8 A5.5 5.5 0 0 0 17.5 14.8 C17.5 11 12 4.5 12 4.5 Z"
              fill={color + "44"}
              stroke={stroke}
              strokeWidth={sw}
              strokeLinejoin="round"
            />
            <circle cx="10.2" cy="14.5" r="1.2" fill={stroke} />
          </>
        );
      case "snowflake":
        return (
          <>
            <line x1="12" y1="4" x2="12" y2="20" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
            <line x1="5" y1="8" x2="19" y2="16" stroke={color} strokeWidth={sw} strokeLinecap="round" />
            <line x1="19" y1="8" x2="5" y2="16" stroke={color} strokeWidth={sw} strokeLinecap="round" />
            <circle cx="12" cy="12" r="2.2" fill={stroke} />
          </>
        );
      case "sun_flame":
        return (
          <>
            <circle cx="12" cy="12" r="4.2" fill={color} stroke={stroke} strokeWidth={1.8} />
            <path
              d="M12 3.5 V5.5 M12 18.5 V20.5 M3.5 12 H5.5 M18.5 12 H20.5 M6 6 L7.5 7.5 M16.5 16.5 L18 18 M18 6 L16.5 7.5 M7.5 16.5 L6 18"
              stroke={stroke}
              strokeWidth={1.9}
              strokeLinecap="round"
            />
          </>
        );
      case "inbox_99":
        return (
          <>
            <rect
              x="4.5"
              y="6"
              width="15"
              height="12"
              rx="2.5"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
            />
            <path
              d="M5.5 8 L12 13 L18.5 8"
              fill="none"
              stroke={stroke}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="18" cy="6.5" r="3" fill={color} />
          </>
        );
      case "question":
        return (
          <>
            <path
              d="M8.8 8.8 C8.8 6.5 10.6 5.2 12.4 5.2 C14.5 5.2 15.8 6.6 15.8 8.4 C15.8 10.2 13.8 11 12.4 12.2 C12 12.6 12 13.4 12 14.2"
              fill="none"
              stroke={stroke}
              strokeWidth={2.3}
              strokeLinecap="round"
            />
            <circle cx="12" cy="18" r="1.4" fill={color} />
          </>
        );
      case "raincloud":
        return (
          <>
            <path
              d="M7.5 14 H17 A3.2 3.2 0 0 0 17.2 7.8 A4.5 4.5 0 0 0 8.6 6.8 A3.3 3.3 0 0 0 7.5 14 Z"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
              strokeLinejoin="round"
            />
            <line x1="9" y1="17" x2="8" y2="19.5" stroke={color} strokeWidth={2.1} strokeLinecap="round" />
            <line x1="13" y1="17" x2="12" y2="19.5" stroke={color} strokeWidth={2.1} strokeLinecap="round" />
            <line x1="17" y1="17" x2="16" y2="19.5" stroke={color} strokeWidth={2.1} strokeLinecap="round" />
          </>
        );
      case "clock":
        return (
          <>
            <circle cx="12" cy="12" r="7.5" fill="none" stroke={stroke} strokeWidth={sw} />
            <path
              d="M12 7.5 V12 L15.5 13.8"
              fill="none"
              stroke={color}
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );
      case "crown":
        return (
          <path
            d="M4.5 17 L6 8.5 L10 12 L12 6.5 L14 12 L18 8.5 L19.5 17 Z"
            fill={color + "55"}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        );
      case "wallet":
        return (
          <>
            <rect
              x="4.5"
              y="6.5"
              width="15"
              height="11"
              rx="2.5"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
            />
            <path
              d="M14.5 10.5 H19.5 V13.5 H14.5 A1.5 1.5 0 0 1 14.5 10.5 Z"
              fill={color}
            />
          </>
        );
      case "shell":
        return (
          <path
            d="M12 18.5 C7 18.5 4.5 15 4.5 11.2 C4.5 7.4 7.8 5.2 12 5.2 C16.2 5.2 19.5 7.4 19.5 11.2 C19.5 15 17 18.5 12 18.5 Z M12 18.5 V6 M12 18.5 L7.5 8 M12 18.5 L16.5 8"
            fill="none"
            stroke={stroke}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case "zzz":
        return (
          <>
            <path d="M5.5 13 H10.5 L5.5 18.5 H10.5" fill="none" stroke={stroke} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13 6.5 H18.5 L13 12.5 H18.5" fill="none" stroke={color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case "thermometer":
        return (
          <>
            <path
              d="M10 13.4 V6.5 A2 2 0 0 1 14 6.5 V13.4 A3.6 3.6 0 1 1 10 13.4 Z"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
              strokeLinejoin="round"
            />
            <circle cx="12" cy="16.2" r="1.7" fill={color} />
            <line x1="12" y1="10" x2="12" y2="15" stroke={color} strokeWidth={2} strokeLinecap="round" />
          </>
        );
      case "lightning":
        return (
          <path
            d="M13.5 3.8 L6.2 13 H11.8 L10.5 20.2 L17.8 11 H12.2 Z"
            fill={color}
            stroke={stroke}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        );
      case "alarm":
        return (
          <>
            <circle cx="12" cy="13" r="6.5" fill="none" stroke={stroke} strokeWidth={sw} />
            <path d="M5.5 6.5 L8 4.8 M18.5 6.5 L16 4.8" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
            <path d="M12 9.5 V13 L14.5 14.5" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          </>
        );
      case "trophy":
        return (
          <>
            <path
              d="M7 5.5 H17 V10 C17 13 14.8 14.8 12 14.8 C9.2 14.8 7 13 7 10 Z"
              fill={color + "44"}
              stroke={stroke}
              strokeWidth={sw}
              strokeLinejoin="round"
            />
            <path d="M12 14.8 V18.5 M8.5 18.5 H15.5" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          </>
        );
      case "gauge":
        return (
          <>
            <path
              d="M5.5 16.5 A7 7 0 1 1 18.5 16.5"
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
              strokeLinecap="round"
            />
            <line x1="12" y1="15" x2="16.2" y2="10.2" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
            <circle cx="12" cy="15" r="1.6" fill={stroke} />
          </>
        );
    }
  };

  return (
    <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true">
      {renderGlyph()}
    </svg>
  );
};

/**
 * Sleek, editorial frosted-glass vertical Word Picker / Dial intro hook.
 * Warm animated Klaus-2.5D art style — zero casino chrome, zero flashing bulbs,
 * zero full-frame white flashes.
 */
export const TopicSlotHook: React.FC<TopicSlotHookProps> = ({
  targetId,
  heroCfg = DEFAULT_PICKER_HERO_CFG,
  timing = REEL_TIMING,
  eyebrowLabel = "TODAY'S WORD",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rawId = useId();
  const blurFilterId = useMemo(
    () => `reel-vblur-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`,
    [rawId]
  );

  const t = frame / fps;
  const exitEnd = timing.EXIT_START + timing.EXIT_DUR;

  // Render all 20 cached portraits once on mount (pure module-level Map cache)
  const portraits = useMemo(
    () => TOPIC_REEL.map((topic) => getOrRenderPortrait(topic, heroCfg)),
    [heroCfg]
  );

  const targetIndex = useMemo(() => {
    const idx = TOPIC_REEL.findIndex((entry) => entry.id === targetId);
    return idx >= 0 ? idx : 0;
  }, [targetId]);

  // Completely unmount after exit finishes (zero DOM/GPU cost for rest of episode)
  if (t >= exitEnd) {
    return null;
  }

  const N = TOPIC_REEL.length;
  const pos = evalReelPos(t, timing);
  const vel = evalReelVel(t, timing);
  const absVel = Math.abs(vel);

  // Vertical-only motion blur applied ONLY to the 3–5 visible tiles during fast motion
  const blurY = clamp(absVel * 0.5, 0, 12);
  const applyMotionBlur = blurY >= 0.35;

  // Lock state & localized warm-accent rim glow (NO full-frame white flash)
  const isLocked = t >= timing.LOCK_TIME;
  const lockAge = Math.max(0, t - timing.LOCK_TIME);
  const lockPopRaw = isLocked ? easeOutBackSoft(lockAge / 0.19) : 0;
  // Gentle 1.0 -> 1.08 scale pop on locked center tile
  const lockTileScale = isLocked ? 1 + 0.08 * clamp(lockPopRaw, 0, 1.15) : 1;
  // Clean diagonal red slash across the chosen A1 word (1.40s -> 1.58s)
  const slashProgress = isLocked ? clamp01(lockAge / 0.18) : 0;
  // Subtle localized warm rim intensity around the center window & housing lip
  const rimGlowStrength = isLocked
    ? clamp01(1 - Math.max(0, lockAge - 0.18) * 1.4) * 0.5 + 0.5
    : 0;

  // Exit zoom-through (1.65s -> 1.95s): scale 1.0 -> 2.1, opacity 1 -> 0
  const isExiting = t >= timing.EXIT_START;
  const exitP = isExiting
    ? clamp01((t - timing.EXIT_START) / timing.EXIT_DUR)
    : 0;
  const exitEase = CAM_CURVES.leave(exitP);
  const containerScale = 1 + 1.1 * exitEase;
  const containerOpacity = 1 - exitEase;

  // Light backdrop dim (<= 0.14 alpha) so the unique 3D room behind stays bright & recognizable from Frame 0
  const dimAlpha = 0.12 * (1 - exitEase);

  // Minimalist side pointer tick deflection on integer crossings (pure function of pos & vel)
  let pointerDeg = 0;
  if (!isLocked && absVel > 0.25) {
    const speedNorm = clamp(absVel / 12, 0.25, 1);
    if (vel > 0) {
      const frac = pos - Math.floor(pos);
      pointerDeg = -17 * speedNorm * Math.exp(-frac * 7.5);
    } else {
      const frac = Math.ceil(pos) - pos;
      pointerDeg = 14 * speedNorm * Math.exp(-frac * 7.5);
    }
  }

  const targetTopic = TOPIC_REEL[targetIndex];

  // Center integer slot & visible 3–5 tile window around `pos`
  const centerSlot = Math.round(pos);
  const visibleSlots = [-2, -1, 0, 1, 2].map((d) => centerSlot + d);

  // Geometry constants inside the 640x480 frosted glass picker
  const VIEWPORT_H = 384;
  const VIEWPORT_CENTER_Y = VIEWPORT_H / 2;
  const ROW_STEP_Y = 128;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        fontFamily:
          '"Montserrat", "Inter", "Helvetica Neue", system-ui, sans-serif',
      }}
    >
      {/* Hidden inline SVG filter for vertical-only directional reel blur */}
      <svg
        width={0}
        height={0}
        style={{ position: "absolute", pointerEvents: "none" }}
        aria-hidden="true"
      >
        <defs>
          <filter
            id={blurFilterId}
            x="-5%"
            y="-35%"
            width="110%"
            height="170%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={`0 ${blurY.toFixed(2)}`}
            />
          </filter>
        </defs>
      </svg>

      {/* Light ambient dim (<= 0.14 alpha) preserving bright 3D room behind from Frame 0 */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: `rgba(12, 15, 24, ${dimAlpha.toFixed(4)})`,
        }}
      />

      {/* Editorial Frosted-Glass Vertical Word Picker (640x480, centered at x=540, y=540..1020) */}
      <div
        style={{
          position: "absolute",
          left: 220,
          top: 540,
          width: 640,
          height: 480,
          transform: `scale(${containerScale.toFixed(4)})`,
          transformOrigin: "50% 50%",
          opacity: containerOpacity,
          borderRadius: 34,
          background:
            "linear-gradient(168deg, rgba(24, 29, 44, 0.78) 0%, rgba(15, 19, 30, 0.84) 100%)",
          backdropFilter: "blur(18px) saturate(1.25)",
          WebkitBackdropFilter: "blur(18px) saturate(1.25)",
          border: isLocked
            ? `2px solid ${targetTopic.accentColor}CC`
            : "1.5px solid rgba(255, 248, 236, 0.22)",
          boxShadow: isLocked
            ? `0 24px 64px rgba(8, 10, 18, 0.48), 0 0 38px ${targetTopic.accentColor}${Math.round(
                rimGlowStrength * 110
              )
                .toString(16)
                .padStart(2, "0")}, inset 0 1px 0 rgba(255, 248, 236, 0.28)`
            : "0 24px 60px rgba(8, 10, 18, 0.42), inset 0 1px 0 rgba(255, 248, 236, 0.22)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Subtle editorial header lip */}
        <div
          style={{
            height: 56,
            padding: "0 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid rgba(255, 248, 236, 0.10)",
            background: "rgba(255, 250, 242, 0.03)",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: isLocked ? targetTopic.accentColor : "#F5D08A",
                boxShadow: isLocked
                  ? `0 0 10px ${targetTopic.accentColor}`
                  : "0 0 8px rgba(245, 208, 138, 0.55)",
              }}
            />
            <span
              style={{
                fontSize: 15,
                fontWeight: 800,
                letterSpacing: "0.20em",
                color: "rgba(255, 246, 234, 0.72)",
              }}
            >
              {eyebrowLabel}
            </span>
          </div>
          <span
            style={{
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: "0.14em",
              color: isLocked
                ? targetTopic.accentColor
                : "rgba(255, 246, 234, 0.44)",
            }}
          >
            {isLocked ? "A1 • REPLACE" : "A1 → IRL"}
          </span>
        </div>

        {/* Curved 3-row Dial Viewport */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: VIEWPORT_H,
            overflow: "hidden",
          }}
        >
          {/* Highlighted Center Selection Window */}
          <div
            style={{
              position: "absolute",
              left: 24,
              right: 24,
              top: VIEWPORT_CENTER_Y - 64,
              height: 128,
              borderRadius: 22,
              background: isLocked
                ? `linear-gradient(90deg, ${targetTopic.accentColor}22 0%, rgba(255, 249, 240, 0.11) 50%, ${targetTopic.accentColor}1E 100%)`
                : "rgba(255, 250, 242, 0.075)",
              border: isLocked
                ? `2px solid ${targetTopic.accentColor}D8`
                : "1.5px solid rgba(255, 248, 236, 0.22)",
              boxShadow: isLocked
                ? `0 0 26px ${targetTopic.accentColor}4D, inset 0 0 18px ${targetTopic.accentColor}24`
                : "inset 0 1px 0 rgba(255, 255, 255, 0.14)",
            }}
          />

          {/* Visible 3–5 Curved Dial Rows */}
          {visibleSlots.map((slot) => {
            const offset = slot - pos;
            if (Math.abs(offset) > 2.05) return null;

            const topicIdx =
              (((targetIndex - timing.TOTAL_STEPS + slot) % N) + N) % N;
            const topic = TOPIC_REEL[topicIdx];
            const portraitUrl = portraits[topicIdx];

            // Curved cylindrical projection along the dial arc
            const yOffset = Math.sin(offset * 0.72) * (ROW_STEP_Y / Math.sin(0.72));
            const dist = Math.abs(offset);
            const isCenterLockedTile =
              isLocked && slot === timing.TOTAL_STEPS;

            const rowScale =
              (1 - clamp(dist * 0.13, 0, 0.28)) *
              (isCenterLockedTile ? lockTileScale : 1);
            const rowOpacity = clamp(1 - dist * 0.56, 0.14, 1);
            const isHighlighted = dist < 0.45;
            const wordLen = topic.word.length;
            const wordFontSize = wordLen >= 9 ? 44 : wordLen >= 7 ? 49 : 54;

            return (
              <div
                key={slot}
                style={{
                  position: "absolute",
                  left: 36,
                  right: 48,
                  top: VIEWPORT_CENTER_Y + yOffset - 56,
                  height: 112,
                  display: "flex",
                  alignItems: "center",
                  gap: 24,
                  padding: "0 18px",
                  transform: `scale(${rowScale.toFixed(4)})`,
                  transformOrigin: "50% 50%",
                  opacity: rowOpacity,
                  filter: applyMotionBlur ? `url(#${blurFilterId})` : undefined,
                  willChange: "transform",
                }}
              >
                {/* Cached Head+Collar Portrait + Minimal Geometric SVG Badge */}
                <div
                  style={{
                    position: "relative",
                    width: 96,
                    height: 96,
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      width: 96,
                      height: 96,
                      borderRadius: 22,
                      overflow: "hidden",
                      border: isHighlighted
                        ? `2.5px solid ${topic.accentColor}E6`
                        : "2px solid rgba(255, 248, 236, 0.22)",
                      boxShadow: isHighlighted
                        ? `0 6px 18px rgba(8, 10, 18, 0.45), 0 0 14px ${topic.accentColor}40`
                        : "0 4px 12px rgba(8, 10, 18, 0.32)",
                      background: topic.bgTint,
                    }}
                  >
                    {portraitUrl ? (
                      <img
                        src={portraitUrl}
                        alt={topic.word}
                        width={96}
                        height={96}
                        style={{
                          width: 96,
                          height: 96,
                          display: "block",
                          objectFit: "cover",
                        }}
                      />
                    ) : null}
                  </div>

                  {/* Minimal geometric inline SVG badge */}
                  <div
                    style={{
                      position: "absolute",
                      right: -7,
                      bottom: -6,
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      background: "rgba(18, 22, 34, 0.94)",
                      border: `1.8px solid ${topic.accentColor}D9`,
                      boxShadow: "0 4px 10px rgba(0, 0, 0, 0.42)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <TopicBadgeSvg
                      icon={topic.badgeIcon}
                      color={topic.accentColor}
                    />
                  </div>
                </div>

                {/* Editorial Word Label + Optional Diagonal Red Slash on Lock */}
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                  }}
                >
                  <div
                    style={{
                      position: "relative",
                      display: "inline-block",
                      alignSelf: "flex-start",
                    }}
                  >
                    <span
                      style={{
                        fontFamily:
                          '"Arial Black", "Montserrat", "Inter", system-ui, sans-serif',
                        fontSize: wordFontSize,
                        fontWeight: 900,
                        letterSpacing: "0.025em",
                        lineHeight: 1.02,
                        color: isHighlighted
                          ? "#FFFDF9"
                          : "rgba(244, 240, 232, 0.68)",
                        textShadow: isHighlighted
                          ? "0 3px 14px rgba(0, 0, 0, 0.42)"
                          : "none",
                      }}
                    >
                      {topic.word}
                    </span>

                    {/* Clean diagonal red slash across chosen A1 word at LOCK_TIME */}
                    {isCenterLockedTile && slashProgress > 0 && (
                      <div
                        style={{
                          position: "absolute",
                          left: "-5%",
                          top: "52%",
                          width: "110%",
                          height: 9,
                          transform: "translateY(-50%) rotate(-6deg)",
                          transformOrigin: "50% 50%",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${(slashProgress * 100).toFixed(1)}%`,
                            height: "100%",
                            borderRadius: 999,
                            background:
                              "linear-gradient(90deg, #E83E3A 0%, #FF5852 100%)",
                            border: "2px solid rgba(18, 12, 16, 0.85)",
                            boxSizing: "border-box",
                            boxShadow: "0 0 14px rgba(232, 62, 58, 0.65)",
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <span
                    style={{
                      marginTop: 5,
                      fontSize: 16,
                      fontWeight: 700,
                      letterSpacing: "0.08em",
                      color: isCenterLockedTile
                        ? "#FFB399"
                        : isHighlighted
                        ? "rgba(255, 244, 228, 0.62)"
                        : "rgba(255, 244, 228, 0.34)",
                    }}
                  >
                    {isCenterLockedTile
                      ? "STOP SAYING THIS →"
                      : `A1 • ${topic.levels.a1.toUpperCase()}`}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Subtle Top & Bottom Frosted Glass Curvature Vignette */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 110,
              background:
                "linear-gradient(180deg, rgba(18, 22, 34, 0.92) 0%, rgba(18, 22, 34, 0.42) 55%, rgba(18, 22, 34, 0) 100%)",
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 110,
              background:
                "linear-gradient(0deg, rgba(16, 20, 31, 0.94) 0%, rgba(16, 20, 31, 0.44) 55%, rgba(16, 20, 31, 0) 100%)",
              pointerEvents: "none",
            }}
          />

          {/* Minimalist Left Hairline Index Tick */}
          <div
            style={{
              position: "absolute",
              left: 10,
              top: VIEWPORT_CENTER_Y - 2,
              width: 10,
              height: 4,
              borderRadius: 999,
              background: isLocked
                ? targetTopic.accentColor
                : "rgba(255, 248, 236, 0.55)",
            }}
          />

          {/* Sleek Minimalist Right Side Pointer Tick (deflects on integer crossings) */}
          <div
            style={{
              position: "absolute",
              right: 12,
              top: VIEWPORT_CENTER_Y - 12,
              width: 24,
              height: 24,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transform: `rotate(${pointerDeg.toFixed(2)}deg)`,
              transformOrigin: "85% 50%",
            }}
          >
            <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M3 10 L16 4.5 C17.1 4.0 18 4.8 18 6 V14 C18 15.2 17.1 16.0 16 15.5 Z"
                fill={isLocked ? targetTopic.accentColor : "#FFF8EE"}
                stroke="rgba(14, 17, 26, 0.72)"
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        {/* Clean Bottom Editorial Hairline Footer */}
        <div
          style={{
            height: 40,
            padding: "0 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255, 248, 236, 0.08)",
            background: "rgba(12, 15, 24, 0.28)",
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "0.14em",
              color: "rgba(255, 246, 234, 0.42)",
            }}
          >
            20 EVERYDAY WORDS
          </span>
          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "0.10em",
              color: isLocked
                ? "rgba(255, 246, 234, 0.78)"
                : "rgba(255, 246, 234, 0.42)",
            }}
          >
            {isLocked ? "LOCKED" : "SELECTING..."}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
