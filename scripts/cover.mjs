#!/usr/bin/env node
/**
 * Render C2 Studio Poster cover art (9:16 master + 3:4 TikTok/Reels grid crop)
 * directly from a 1-frame Remotion `<CompName>Cover` composition.
 *
 * Usage:
 *   npm run cover -- Ep02AngryZenV2
 *   npm run cover -- Ep02AngryZenV2Cover
 *
 * Outputs:
 *   out/<BaseName>/cover.png      (1080x1920, 9:16 master)
 *   out/<BaseName>/cover_3x4.png  (1080x1440, centered y=240..1680 for TikTok/Reels grid)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const rawArg = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!rawArg) {
  console.error("Usage: npm run cover -- <CompName>  (e.g. npm run cover -- Ep02AngryZenV2)");
  process.exit(1);
}

const isCoverSuffix = rawArg.endsWith("Cover");
const baseName = isCoverSuffix ? rawArg.slice(0, -5) : rawArg;
const compId = isCoverSuffix ? rawArg : `${rawArg}Cover`;

const outDir = path.resolve("out", baseName);
fs.mkdirSync(outDir, { recursive: true });

const cover9x16 = path.join(outDir, "cover.png");
const cover3x4 = path.join(outDir, "cover_3x4.png");

console.log(`Rendering 9:16 cover (${compId}) -> ${cover9x16}`);
execFileSync(
  "npx",
  ["remotion", "still", "src/index.ts", compId, cover9x16, "--frame=0", "--gl=angle"],
  { stdio: "inherit" }
);

console.log(`Cropping 3:4 grid cover (1080x1440, y=240..1680) -> ${cover3x4}`);
execFileSync(
  "ffmpeg",
  ["-y", "-i", cover9x16, "-vf", "crop=1080:1440:0:240", "-loglevel", "error", cover3x4],
  { stdio: "inherit" }
);

console.log(`Done!\n  9:16 -> ${cover9x16}\n  3:4  -> ${cover3x4}`);
