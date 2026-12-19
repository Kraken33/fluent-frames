import { Config } from "@remotion/cli/config";

// Keep Chromium WebGL hardware acceleration on macOS (Metal via ANGLE)
Config.setChromiumOpenGlRenderer("angle");
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
