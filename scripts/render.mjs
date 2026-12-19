#!/usr/bin/env node
/**
 * Render final vertical video (1080x1920 or 2K 1440x2560) and optionally mux audio.
 * Usage:
 *   npm run render -- PilotDemo
 *   npm run render -- PilotDemo --2k
 *   npm run render -- Ep01Bunker --2k --audio episodes/ep01-bunker/audio/mix.wav
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const args = process.argv.slice(2);
const compId = args.find((a) => !a.startsWith("--")) ?? "PilotDemo";
const is2K = args.includes("--2k");
const audioIdx = args.indexOf("--audio");
const audioPath = audioIdx !== -1 ? args[audioIdx + 1] : null;
const rangeIdx = args.indexOf("--range");
const frameRange =
  rangeIdx !== -1
    ? args[rangeIdx + 1].split("-").map((n) => Number(n))
    : undefined;
const outIdx = args.indexOf("--out");
const outName = outIdx !== -1 ? args[outIdx + 1] : "final.mp4";
const propsIdx = args.indexOf("--props");
const extraProps = propsIdx !== -1 ? JSON.parse(args[propsIdx + 1]) : {};
const concIdx = args.indexOf("--concurrency");
const concurrency = concIdx !== -1 ? Math.max(1, Number(args[concIdx + 1])) : 1;
const scale = is2K ? 1.3333 : 1;

const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browserExecutable = fs.existsSync(macChrome) ? macChrome : undefined;
const chromiumOptions = { gl: "angle" };

const outDir = path.resolve("out", compId);
fs.mkdirSync(outDir, { recursive: true });
const rawVideo = path.join(outDir, audioPath ? "video_silent.mp4" : outName);
const finalVideo = path.join(outDir, outName);

console.log(`Bundling ${compId} (${is2K ? "1440x2560 2K" : "1080x1920 HD"})...`);
const serveUrl = await bundle({
  entryPoint: path.resolve("src/index.ts"),
  publicDir: path.resolve("public"),
});

try {
  const inputProps = { safeZone: "off", subtitles: true, ...extraProps };
  const composition = await selectComposition({
    serveUrl,
    id: compId,
    inputProps,
    browserExecutable,
    chromiumOptions,
  });

  let lastBucket = -1;
  const tStart = Date.now();
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    crf: 16,
    scale,
    concurrency,
    frameRange,
    outputLocation: rawVideo,
    inputProps,
    browserExecutable,
    chromiumOptions,
    onProgress: ({ progress, renderedFrames, encodedFrames }) => {
      const bucket = Math.floor(progress * 20);
      if (bucket > lastBucket) {
        lastBucket = bucket;
        const elapsed = ((Date.now() - tStart) / 1000).toFixed(0);
        console.log(
          `[${elapsed}s] ${(progress * 100).toFixed(0)}% (rendered ${renderedFrames}, encoded ${encodedFrames})`
        );
      }
    },
  });

  if (audioPath) {
    console.log(`Muxing audio from ${audioPath}...`);
    const audioTrim = frameRange
      ? ["-ss", String(frameRange[0] / composition.fps), "-t", String((frameRange[1] - frameRange[0] + 1) / composition.fps)]
      : [];
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i", rawVideo,
        ...audioTrim,
        "-i", path.resolve(audioPath),
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-c:v", "copy",
        "-c:a", "aac",
        "-b:a", "192k",
        "-shortest",
        "-movflags", "+faststart",
        finalVideo,
      ],
      { stdio: "inherit" }
    );
    fs.rmSync(rawVideo, { force: true });
  }

  console.log(`Done: ${path.relative(process.cwd(), finalVideo)}`);
} finally {
  fs.rmSync(serveUrl, { recursive: true, force: true });
}
