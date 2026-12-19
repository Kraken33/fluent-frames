import * as THREE from "three";

export type AlertScreenConfig = {
  /** Small top banner, e.g. "BUNKER NR. 7 · SYSTEM ARCHE" */
  header: string;
  /** Main title, e.g. "ACHTUNG!" or "KAPAZITÄT" */
  title: string;
  /** Large focal number or value, e.g. "101" */
  bigValue: string;
  /** Subtitle under big value, e.g. "PERSONEN ERKANNT" */
  subtitle: string;
  /** Secondary footer line or countdown, e.g. "PLÄTZE: 100 · 09:42" */
  footer?: string;
  /** Visual state */
  variant?: "normal" | "alert" | "denied" | "terminal";
  /** Optional progress bar [0..1] */
  progress?: number;
};

/**
 * Generates a crisp, HDR-ready Three.js CanvasTexture for in-world 3D monitors,
 * countdown boards, bunker signs, and terminals (localized German text stays 100% sharp).
 */
export function createScreenTexture(
  cfg: AlertScreenConfig,
  width = 1024,
  height = 1280
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  drawScreen(ctx, width, height, cfg);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function updateScreenTexture(
  tex: THREE.CanvasTexture,
  cfg: AlertScreenConfig
): void {
  const canvas = tex.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d")!;
  drawScreen(ctx, canvas.width, canvas.height, cfg);
  tex.needsUpdate = true;
}

function drawScreen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cfg: AlertScreenConfig
) {
  const variant = cfg.variant ?? "normal";
  const palette = {
    normal: {
      bgTop: "#0a222b",
      bgBot: "#041117",
      border: "#4be1e8",
      title: "#9ff5f9",
      big: "#ffffff",
      accent: "#4be1e8",
      footer: "#ffe26a",
    },
    alert: {
      bgTop: "#42090c",
      bgBot: "#1c0305",
      border: "#ff3b30",
      title: "#ff5c52",
      big: "#ffffff",
      accent: "#ff3b30",
      footer: "#ffd84d",
    },
    denied: {
      bgTop: "#8f0e14",
      bgBot: "#5c0609",
      border: "#ff8080",
      title: "#ffffff",
      big: "#ffffff",
      accent: "#ff4444",
      footer: "#ffd8d8",
    },
    terminal: {
      bgTop: "#091710",
      bgBot: "#040c08",
      border: "#45e68b",
      title: "#45e68b",
      big: "#b6ffd4",
      accent: "#45e68b",
      footer: "#7ef5b0",
    },
  }[variant];

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(1, palette.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle CRT scanlines
  ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
  for (let y = 0; y < h; y += 8) {
    ctx.fillRect(0, y, w, 3);
  }

  // Outer glowing frame
  const pad = Math.round(w * 0.045);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = Math.round(w * 0.014);
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // Header strip
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = palette.accent;
  ctx.font = `700 ${Math.round(w * 0.042)}px "SF Pro Display", "Inter", system-ui, sans-serif`;
  ctx.fillText(cfg.header.toUpperCase(), w / 2, h * 0.11);

  // Divider line
  ctx.strokeStyle = palette.border;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(pad * 2, h * 0.16);
  ctx.lineTo(w - pad * 2, h * 0.16);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Title
  ctx.fillStyle = palette.title;
  ctx.font = `900 ${Math.round(w * 0.105)}px "SF Pro Display", "Inter", system-ui, sans-serif`;
  ctx.fillText(cfg.title.toUpperCase(), w / 2, h * 0.28);

  // Big focal value
  ctx.fillStyle = palette.big;
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = 24;
  ctx.font = `900 ${Math.round(w * 0.28)}px "SF Pro Display", "Inter", system-ui, sans-serif`;
  ctx.fillText(cfg.bigValue, w / 2, h * 0.52);
  ctx.shadowBlur = 0;

  // Subtitle
  ctx.fillStyle = "#f2f4f8";
  ctx.font = `800 ${Math.round(w * 0.068)}px "SF Pro Display", "Inter", system-ui, sans-serif`;
  ctx.fillText(cfg.subtitle.toUpperCase(), w / 2, h * 0.69);

  // Optional progress bar
  if (cfg.progress !== undefined) {
    const barW = w * 0.72;
    const barH = h * 0.036;
    const bx = (w - barW) / 2;
    const by = h * 0.76;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(bx, by, barW * Math.max(0, Math.min(1, cfg.progress)), barH);
  }

  // Footer / countdown
  if (cfg.footer) {
    ctx.fillStyle = palette.footer;
    ctx.font = `900 ${Math.round(w * 0.066)}px "SF Mono", "Menlo", monospace`;
    ctx.fillText(cfg.footer, w / 2, h * 0.87);
  }
}
