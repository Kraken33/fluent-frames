import type { ModernCharConfig } from "../../engine/modernChar";

/**
 * Recurring channel host Alex — Kyoto Zen Garden Edition!
 * Exact same facial identity (spiky dark-brown hair, warm skin, light stubble)
 * dressed in a serene deep forest-teal Zen sweater with warm ivory collar so he
 * pops crisply against pastel pink cherry blossoms, raked white gravel, and warm cedar wood.
 */
export const ALEX_ZEN_CFG: ModernCharConfig = {
  skin: "#f5d0b5",
  hairColor: "#3d2518",
  hairStyle: "spiky_sweep",
  outfitStyle: "sweater",
  topColor: "#1f6a60",
  collarColor: "#fff4dc",
  pantsColor: "#263242",
  accentColor: "#f7b267",
  stubble: "light",
  underEyes: false,
  sunglasses: false,
};

export const ALEX_ZEN_SHADES_CFG: ModernCharConfig = {
  ...ALEX_ZEN_CFG,
  sunglasses: true,
};

/**
 * Translucent crimson comic "astral rage" silhouette that appears literally BESIDE
 * calm-meditating Alex during C1 ("beside myself") as an unforgettable visual mnemonic!
 */
export const ALEX_RAGE_AURA_CFG: ModernCharConfig = {
  skin: "#ff8578",
  hairColor: "#5e0e14",
  hairStyle: "spiky_sweep",
  outfitStyle: "sweater",
  topColor: "#d92638",
  collarColor: "#ffd866",
  pantsColor: "#4a0e18",
  accentColor: "#ffe24a",
  stubble: "light",
  underEyes: true,
  sunglasses: false,
};
