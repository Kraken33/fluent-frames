import {
  CHAR_INK,
  drawModernChar,
  type DrawCharOpts,
  type ModernCharConfig,
} from "../modernChar";
import type { Style2DId } from "./types";

const CHAR_W = 600;
const CHAR_H = 1000;

/**
 * Non-destructive Canvas2D proxy allowing our 6,600-line `modernChar.ts` rig
 * to render cleanly in any of the 4 2D art styles:
 * - `klaus`: full bold #1d1126 ink + warm sunlit rim + cool indigo shadow wash
 * - `kurzgesagt`: 100% lineless outer silhouette, subtle seam tints, crisp navy eyes/brows/mouth
 * - `pop_comic`: punchy bold ink (+12% weight) + crisp comic drop shadow
 * - `indie_hilda`: thin warm plum-umber storybook ink (0.60x width) + warm golden wash
 */
function createStyleCtxProxy(
  rawCtx: CanvasRenderingContext2D,
  styleId: Style2DId
): CanvasRenderingContext2D {
  if (styleId === "klaus") {
    return rawCtx;
  }

  let currentStrokeStyle: string | CanvasGradient | CanvasPattern = rawCtx.strokeStyle;
  let currentLineWidth = rawCtx.lineWidth;

  const isCharInk = (s: unknown): boolean =>
    typeof s === "string" && s.toLowerCase() === CHAR_INK.toLowerCase();

  return new Proxy(rawCtx, {
    get(target, prop) {
      if (prop === "stroke") {
        return (...args: unknown[]) => {
          const ink = isCharInk(currentStrokeStyle);
          if (styleId === "kurzgesagt" && ink) {
            // Skip heavy outer body/head/hair contour strokes (>= 8.6px)
            if (currentLineWidth >= 8.6) {
              return;
            }
            // Soften thin clothing interior seams (INNER_INK ~ 4.6px) into subtle tonal creases
            if (currentLineWidth <= 5.2) {
              target.strokeStyle = "rgba(24, 34, 68, 0.18)";
              target.lineWidth = currentLineWidth * 0.62;
              (target.stroke as (...a: unknown[]) => void)(...args);
              return;
            }
            // Keep eyes, eyebrows, nose, and mouth sharp in sleek editorial navy
            target.strokeStyle = "#182142";
            target.lineWidth = currentLineWidth * 0.78;
            (target.stroke as (...a: unknown[]) => void)(...args);
            return;
          }

          if (styleId === "indie_hilda" && ink) {
            target.strokeStyle = "#4a2f40";
            target.lineWidth = currentLineWidth * 0.62;
            (target.stroke as (...a: unknown[]) => void)(...args);
            return;
          }

          if (styleId === "pop_comic" && ink) {
            target.strokeStyle = "#1b1429";
            target.lineWidth = currentLineWidth * 1.12;
            (target.stroke as (...a: unknown[]) => void)(...args);
            return;
          }

          return (target.stroke as (...a: unknown[]) => void)(...args);
        };
      }

      const val = Reflect.get(target, prop, target);
      if (typeof val === "function") {
        return val.bind(target);
      }
      return val;
    },

    set(target, prop, value) {
      if (prop === "strokeStyle") {
        currentStrokeStyle = value;
      } else if (prop === "lineWidth") {
        currentLineWidth = Number(value);
      }
      return Reflect.set(target, prop, value, target);
    },
  });
}

/**
 * Adjusts Alex's clothing/skin palette gently per style so he harmonizes
 * naturally with each art direction while remaining unmistakably the same host.
 */
export function getStyledAlexConfig(
  base: ModernCharConfig,
  styleId: Style2DId
): ModernCharConfig {
  switch (styleId) {
    case "kurzgesagt":
      return {
        ...base,
        skin: "#ffc9a8",
        hairColor: "#26234a",
        topColor: "#149c8e",
        collarColor: "#fff4d9",
        pantsColor: "#1e2c54",
        accentColor: "#ff7e82",
      };
    case "pop_comic":
      return {
        ...base,
        skin: "#ffd6b8",
        hairColor: "#362018",
        topColor: "#1cb0f6",
        collarColor: "#ffffff",
        pantsColor: "#2c3152",
        accentColor: "#ffd43b",
      };
    case "indie_hilda":
      return {
        ...base,
        skin: "#f2cba9",
        hairColor: "#4a2f2a",
        topColor: "#367367",
        collarColor: "#f7ead4",
        pantsColor: "#3d3b4d",
        accentColor: "#e39b56",
      };
    case "klaus":
    default:
      return base;
  }
}

let cachedOffscreen: HTMLCanvasElement | null = null;
let cachedOffCtx: CanvasRenderingContext2D | null = null;

function getOffscreenCharCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  if (!cachedOffscreen) {
    cachedOffscreen = document.createElement("canvas");
    cachedOffscreen.width = CHAR_W * 2;
    cachedOffscreen.height = CHAR_H * 2;
    cachedOffCtx = cachedOffscreen.getContext("2d")!;
  }
  return { canvas: cachedOffscreen, ctx: cachedOffCtx! };
}

/**
 * Draws the styled 2D character grounded at `(footX, footY)` with total height `heightPx`.
 */
export function drawStyledModernChar(
  targetCtx: CanvasRenderingContext2D,
  baseCfg: ModernCharConfig,
  opts: DrawCharOpts,
  styleId: Style2DId,
  footX: number,
  footY: number,
  heightPx: number,
  useBasePalette = false
): void {
  const { canvas, ctx } = getOffscreenCharCanvas();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(2, 2);

  const styledCfg = useBasePalette ? baseCfg : getStyledAlexConfig(baseCfg, styleId);
  const proxy = createStyleCtxProxy(ctx, styleId);
  drawModernChar(proxy, styledCfg, opts);

  // Style-specific lighting & color harmonization clipped strictly to character alpha
  ctx.globalCompositeOperation = "source-atop";
  if (styleId === "klaus") {
    // Warm top-right sunlit key + soft indigo shadow on bottom-left
    const lightGrad = ctx.createLinearGradient(520, 140, 120, 880);
    lightGrad.addColorStop(0, "rgba(255, 228, 168, 0.24)");
    lightGrad.addColorStop(0.45, "rgba(255, 228, 168, 0.0)");
    lightGrad.addColorStop(1, "rgba(56, 36, 92, 0.22)");
    ctx.fillStyle = lightGrad;
    ctx.fillRect(0, 0, CHAR_W, CHAR_H);
  } else if (styleId === "kurzgesagt") {
    // Crisp editorial rim sheen from warm sunset horizon
    const rimGrad = ctx.createLinearGradient(500, 160, 180, 760);
    rimGrad.addColorStop(0, "rgba(255, 192, 140, 0.20)");
    rimGrad.addColorStop(0.4, "rgba(255, 192, 140, 0.0)");
    rimGrad.addColorStop(1, "rgba(20, 32, 74, 0.18)");
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, CHAR_W, CHAR_H);
  } else if (styleId === "indie_hilda") {
    // Warm storybook golden-hour wash
    const warmGrad = ctx.createLinearGradient(480, 100, 120, 920);
    warmGrad.addColorStop(0, "rgba(255, 221, 158, 0.16)");
    warmGrad.addColorStop(0.55, "rgba(244, 186, 142, 0.04)");
    warmGrad.addColorStop(1, "rgba(82, 47, 68, 0.15)");
    ctx.fillStyle = warmGrad;
    ctx.fillRect(0, 0, CHAR_W, CHAR_H);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.restore();

  const scale = heightPx / 960; // soles sit at y = 960 in design space
  const drawW = CHAR_W * scale;
  const drawH = CHAR_H * scale;
  const drawX = footX - drawW * 0.5;
  const drawY = footY - 960 * scale;

  // Pop-comic graphic sticker offset shadow behind character
  if (styleId === "pop_comic") {
    targetCtx.save();
    targetCtx.filter = "brightness(0) opacity(0.16)";
    targetCtx.drawImage(canvas, drawX + 10, drawY + 8, drawW, drawH);
    targetCtx.restore();
  }

  targetCtx.drawImage(canvas, drawX, drawY, drawW, drawH);
}
