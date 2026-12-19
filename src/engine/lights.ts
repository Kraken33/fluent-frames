import type { LightMood } from "./types";

type C3 = [number, number, number];

export type LightPreset = {
  az: number;
  el: number;
  lit: C3;
  shade: C3;
  lift: C3;
  lambert: number;
  sideK: number;
  term: number;
  charTint: C3;
  charShade: number;
  charGrad: number;
  bodyGrad: number;
  sideTint: C3;
  blob: C3;
  actorShadow: boolean;
  top: string;
  hor: string;
  skyCurve: C3;
  fog: string;
  fogNear: number;
  fogFar: number;
  sunDisc: string;
  sunCol: string;
  sunI: number;
  sky: string;
  ground: string;
  hemiI: number;
  bias: number;
  normalBias: number;
};

/**
 * Scene lighting presets tuned for two-tone 3D worlds + 2D character billboards.
 * - day: crisp outdoor daylight (street reveal / everyday scenes)
 * - golden: backlit dramatic sunset
 * - bunkerAlert: dark dystopian interior with red alarm accents
 * - labCold: sterile observation room / monitor glow
 */
export const LIGHTS: Record<LightMood, LightPreset> = {
  day: {
    az: 75,
    el: 48,
    lit: [1.58, 1.5, 1.33],
    shade: [0.3, 0.29, 0.36],
    lift: [0.05, 0.06, 0.11],
    lambert: 0.35,
    sideK: 0.84,
    term: 0.2,
    charTint: [1.0, 0.94, 0.92],
    charShade: 0.86,
    charGrad: 0.07,
    bodyGrad: 0.2,
    sideTint: [0.92, 0.9, 0.96],
    blob: [0.62, 0.58, 0.58],
    actorShadow: false,
    top: "#3e7fd2",
    hor: "#b8d0ec",
    skyCurve: [0.0, 0.5, 0.6],
    fog: "#b8d0ec",
    fogNear: 25,
    fogFar: 300,
    sunDisc: "#000000",
    sunCol: "#fff3e0",
    sunI: 2.8,
    sky: "#dcecff",
    ground: "#b49a78",
    hemiI: 0.55,
    bias: -0.00025,
    normalBias: 0.015,
  },
  golden: {
    az: 6,
    el: 7,
    lit: [1.5, 0.68, 0.24],
    shade: [0.15, 0.15, 0.3],
    lift: [0.04, 0.06, 0.17],
    lambert: 0.35,
    sideK: 0.82,
    term: 0.07,
    charTint: [1.0, 0.78, 0.56],
    charShade: 0.88,
    charGrad: 0.1,
    bodyGrad: 0.25,
    sideTint: [0.85, 0.8, 0.95],
    blob: [0.75, 0.74, 0.9],
    actorShadow: true,
    top: "#6a4f8c",
    hor: "#ffd08a",
    skyCurve: [0.05, 0.6, 1.0],
    fog: "#efb489",
    fogNear: 50,
    fogFar: 380,
    sunDisc: "#ffcf9e",
    sunCol: "#ffab5e",
    sunI: 5.5,
    sky: "#d8b0b8",
    ground: "#8a6a60",
    hemiI: 0.5,
    bias: -0.0006,
    normalBias: 0.03,
  },
  bunkerAlert: {
    az: 35,
    el: 32,
    lit: [1.28, 0.72, 0.58],
    shade: [0.16, 0.14, 0.2],
    lift: [0.05, 0.02, 0.03],
    lambert: 0.38,
    sideK: 0.8,
    term: 0.15,
    charTint: [1.0, 0.84, 0.78],
    charShade: 0.8,
    charGrad: 0.12,
    bodyGrad: 0.26,
    sideTint: [0.78, 0.74, 0.86],
    blob: [0.32, 0.24, 0.28],
    actorShadow: false,
    top: "#1a0b0e",
    hor: "#4a1718",
    skyCurve: [0.0, 0.4, 0.9],
    fog: "#1d1216",
    fogNear: 12,
    fogFar: 65,
    sunDisc: "#000000",
    sunCol: "#ff6b4a",
    sunI: 2.2,
    sky: "#3b1b1d",
    ground: "#161214",
    hemiI: 0.45,
    bias: -0.0003,
    normalBias: 0.02,
  },
  labCold: {
    az: 55,
    el: 55,
    lit: [1.18, 1.28, 1.42],
    shade: [0.18, 0.24, 0.34],
    lift: [0.03, 0.05, 0.09],
    lambert: 0.35,
    sideK: 0.85,
    term: 0.18,
    charTint: [0.92, 0.96, 1.0],
    charShade: 0.84,
    charGrad: 0.08,
    bodyGrad: 0.2,
    sideTint: [0.8, 0.88, 1.0],
    blob: [0.35, 0.42, 0.52],
    actorShadow: false,
    top: "#0b1524",
    hor: "#1b2e47",
    skyCurve: [0.0, 0.4, 0.8],
    fog: "#121f33",
    fogNear: 14,
    fogFar: 80,
    sunDisc: "#000000",
    sunCol: "#cfe6ff",
    sunI: 2.4,
    sky: "#223b5a",
    ground: "#101824",
    hemiI: 0.5,
    bias: -0.0003,
    normalBias: 0.02,
  },
};
