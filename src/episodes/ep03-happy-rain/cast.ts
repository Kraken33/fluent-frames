import type { ModernCharConfig } from "../../engine/modernChar";

/**
 * Recurring channel host Alex — Rainy Noir Bus Stop Edition!
 * Same signature facial identity (spiky dark-brown hair, warm skin, light stubble)
 * dressed in a vibrant saffron-yellow rain zip-hoodie with deep navy collar & pants
 * so his sunny silhouette pops dramatically against moody rainy indigo-slate blues!
 */
export const ALEX_RAIN_CFG: ModernCharConfig = {
  skin: "#f5d0b5",
  hairColor: "#3d2518",
  hairStyle: "spiky_sweep",
  outfitStyle: "zip_hoodie",
  topColor: "#eab308",
  collarColor: "#1d2a44",
  pantsColor: "#1f293d",
  accentColor: "#ff5c4d",
  stubble: "light",
  underEyes: false,
  sunglasses: false,
};

export const ALEX_RAIN_SHADES_CFG: ModernCharConfig = {
  ...ALEX_RAIN_CFG,
  sunglasses: true,
};
