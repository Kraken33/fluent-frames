#!/usr/bin/env node
/**
 * Fast macOS still renderer for visual inspection.
 * Usage:
 *   npm run stills -- PilotDemo 15,90 0.5
 *   npm run stills -- PilotDemo 90 0.5 --safe-zones
 */
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const args = process.argv.slice(2);
const safeZonesFlag = args.includes("--safe-zones");
const positional = args.filter((a) => !a.startsWith("--"));

const [compId = "PilotDemo", framesArg = "15,90", scaleArg = "0.5"] = positional;
const frames = framesArg.split(",").map((s) => Number(s.trim()));
const scale = Number(scaleArg);

const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browserExecutable = fs.existsSync(macChrome) ? macChrome : undefined;
const chromiumOptions = { gl: "angle" };

const outDir = path.resolve("out", compId, "stills");
fs.mkdirSync(outDir, { recursive: true });

console.log(`Bundling for ${compId}...`);
const serveUrl = await bundle({
  entryPoint: path.resolve("src/index.ts"),
  publicDir: path.resolve("public"),
});

try {
  const inputProps = {
    safeZone: safeZonesFlag ? "combined" : "off",
    subtitles: true,
  };

  const composition = await selectComposition({
    serveUrl,
    id: compId,
    inputProps,
    browserExecutable,
    chromiumOptions,
  });

  const onBrowserLog = (l) => {
    if (l.type === "error" || l.type === "warning") console.log(`[browser ${l.type}]`, l.text.slice(0, 500));
  };

  for (const frame of frames) {
    const t0 = Date.now();
    const suffix = safeZonesFlag ? "_safe" : "";
    const output = path.join(outDir, `f_${String(frame).padStart(4, "0")}${suffix}.jpg`);
    await renderStill({
      composition,
      serveUrl,
      frame,
      output,
      imageFormat: "jpeg",
      jpegQuality: 90,
      scale,
      inputProps,
      browserExecutable,
      chromiumOptions,
      timeoutInMilliseconds: 180000,
      onBrowserLog,
    });
    console.log(`Rendered ${path.relative(process.cwd(), output)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
} finally {
  fs.rmSync(serveUrl, { recursive: true, force: true });
}
