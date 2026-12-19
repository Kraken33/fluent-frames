import type { ModernCharConfig } from "../../engine/modernChar";

/**
 * Recurring channel host Alex — Tropical Beach Edition!
 * Exact same facial identity (spiky dark-brown hair, warm skin, light stubble)
 * dressed in a vibrant coral-sunset beach shirt so he pops crisply against
 * the turquoise ocean and golden/twilight beach skies.
 */
export const ALEX_BEACH_SHADES_CFG: ModernCharConfig = {
  skin: "#f5d0b5",
  hairColor: "#3d2518",
  hairStyle: "spiky_sweep",
  outfitStyle: "sweater",
  topColor: "#f06449",
  collarColor: "#fff4dc",
  pantsColor: "#1f3c5c",
  accentColor: "#ffd166",
  stubble: "light",
  underEyes: false,
  sunglasses: true,
};

export const ALEX_BEACH_CFG: ModernCharConfig = {
  ...ALEX_BEACH_SHADES_CFG,
  sunglasses: false,
};

export const ALEX_BEACH_TIRED_CFG: ModernCharConfig = {
  ...ALEX_BEACH_CFG,
  underEyes: true,
};
