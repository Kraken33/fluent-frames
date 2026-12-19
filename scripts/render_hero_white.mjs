#!/usr/bin/env node
/**
 * Clean White-Background Hero Reference Renderer (1080x1080, 3x supersampled Bezier rig)
 * =====================================================================================
 * Renders ONLY the episode's exact protagonist from `cast.ts` cleanly centered on a
 * pure `#ffffff` white background — zero dark scene lighting, zero background clutter,
 * zero scoreboard/layout templates — ready as the sole character reference for `image-generator`.
 *
 * Usage:
 *   node scripts/render_hero_white.mjs \
 *     --cast src/episodes/ep14-bunker-69/cast.ts \
 *     --export HERO_69_CFG \
 *     --expr amazed_smile \
 *     --armPose hips \
 *     --out out/Ep14Bunker69/hero_white_ref.png
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import * as esbuild from "esbuild";

const args = process.argv.slice(2);
const getArg = (flag, def = "") => {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : def;
};

const outPath = path.resolve(getArg("--out", "out/hero_white_ref.png"));
const castPath = path.resolve(getArg("--cast", "src/episodes/ep14-bunker-69/cast.ts"));
const castExport = getArg("--export", "HERO_CFG");
const expr = getArg("--expr", "shock");
const armPose = getArg("--armPose", "idle");
const mouthOpen = Number(getArg("--mouthOpen", "0.35"));
const size = Number(getArg("--size", "1080"));

fs.mkdirSync(path.dirname(outPath), { recursive: true });
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hero-white-"));
const entryJs = path.join(tmpDir, "entry.ts");
const bundleJs = path.join(tmpDir, "bundle.js");
const htmlFile = path.join(tmpDir, "index.html");

const cfgJson = JSON.stringify({ expr, armPose, mouthOpen, size });

fs.writeFileSync(
  entryJs,
  `
import { drawModernChar } from "${path.resolve("src/engine/modernChar.ts").replace(/\\/g, "/")}";
import { ${castExport} as HERO_CFG } from "${castPath.replace(/\\/g, "/")}";

const CFG = ${cfgJson};

function renderHeroWhite() {
  const S = CFG.size;
  const c = document.getElementById("cv") as HTMLCanvasElement;
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;

  // Pure white studio background (#ffffff)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, S, S);

  // Render hero at 3x supersampled resolution (modernChar uses 600x1000 logical coords -> 1800x3000!)
  const hc = document.createElement("canvas");
  hc.width = 1800;
  hc.height = 3000;
  const hctx = hc.getContext("2d")!;
  hctx.scale(3, 3);
  drawModernChar(hctx, HERO_CFG, {
    view: "front",
    expr: CFG.expr,
    armPose: CFG.armPose,
    mouthOpen: CFG.mouthOpen,
    walkPhase: 0,
    facing: 1,
    flat2D: true,
    hideHands: false,
  });

  // Auto-trim transparent bounds so the full character sits centered with clean white padding
  const img = hctx.getImageData(0, 0, hc.width, hc.height).data;
  let minX = hc.width, minY = hc.height, maxX = 0, maxY = 0;
  for (let y = 0; y < hc.height; y += 2) {
    for (let x = 0; x < hc.width; x += 2) {
      if (img[(y * hc.width + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const bw = Math.max(1, maxX - minX + 16);
  const bh = Math.max(1, maxY - minY + 16);
  const pad = S * 0.08;
  const scale = Math.min((S - pad * 2) / bw, (S - pad * 2) / bh);
  const dw = bw * scale;
  const dh = bh * scale;
  const dx = (S - dw) / 2;
  const dy = (S - dh) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(hc, Math.max(0, minX - 8), Math.max(0, minY - 8), bw, bh, dx, dy, dw, dh);
}

renderHeroWhite();
`
);

await esbuild.build({
  entryPoints: [entryJs],
  bundle: true,
  outfile: bundleJs,
  format: "iife",
  platform: "browser",
});

fs.writeFileSync(
  htmlFile,
  `<!doctype html><html><body style="margin:0;overflow:hidden;background:#ffffff"><canvas id="cv"></canvas><script src="bundle.js"></script></body></html>`
);

const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
execFileSync(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  `--window-size=${size},${size}`,
  `--screenshot=${outPath}`,
  `file://${htmlFile}`,
]);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log("Rendered clean white-BG hero reference:", outPath);
