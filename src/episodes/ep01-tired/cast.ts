import type { ModernCharConfig } from "../../engine/modernChar";

/**
 * Recurring English Channel Protagonist — Alex (fresh morning look, Hook -> B1).
 * Warm youthful stylized 2D character with spiky dark-brown hair, slate-blue casual
 * office sweater over crisp collar, and high contrast against warm wood/indigo office walls.
 */
export const ALEX_FRESH_CFG: ModernCharConfig = {
  skin: "#f6cfb0",
  hairColor: "#2f1c13",
  hairStyle: "spiky_crown",
  outfitStyle: "sweater",
  topColor: "#2d6ea3",
  collarColor: "#eef3fa",
  pantsColor: "#1d2433",
  accentColor: "#ff9b3d",
  bag: "none",
  stubble: "light",
  underEyes: false,
  glasses: false,
  wristband: null,
};

/**
 * Late-night exhausted Alex (B2 11:00 PM -> C1 3:00 AM):
 * Exact same character identity + outfit, now with heavy tired under-eye dark circles!
 */
export const ALEX_WRECKED_CFG: ModernCharConfig = {
  ...ALEX_FRESH_CFG,
  underEyes: true,
};
