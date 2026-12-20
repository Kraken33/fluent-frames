import { autoViewFromCamera } from "./liveChar";
import type { DrawCharOpts, ModernCharConfig } from "./modernChar";

/**
 * Reusable Tier-1 Secondary NPC Cast (`NPC_CAST`):
 * Visually distinct everyday characters designed to contrast clearly with recurring hero Alex
 * (`spiky_sweep` hair + teal sweater) across universal mini-skits without editing `modernChar.ts`.
 *
 * Performance tip: instantiate NPC cards with `createLiveCharCard(NPC_CAST.roommate, 0.10, false, 2)`
 * (`supersample = 2` cuts Canvas2D redraw & GPU upload time by ~55%) and only invoke `.update(...)`
 * on frames where the NPC is visible in the active shot!
 */
export const NPC_CAST = {
  /** Casual hoodie + beanie roommate (pizza thief, Wi-Fi unplugger, couch buddy) */
  roommate: {
    skin: "#e8b896",
    hairColor: "#2d1e17",
    hairStyle: "beanie",
    outfitStyle: "hoodie",
    topColor: "#d96b38",
    collarColor: "#f8ecd8",
    pantsColor: "#2c3140",
    accentColor: "#ffd166",
    stubble: "none",
    underEyes: false,
    sunglasses: false,
    bag: "none",
  },
  /** Expressive bun + glasses + crossbody bestie (cancels plans, gossips, reacts) */
  bestie: {
    skin: "#d19a72",
    hairColor: "#221814",
    hairStyle: "bun",
    outfitStyle: "zip_hoodie",
    topColor: "#6b5ca5",
    collarColor: "#fff6e8",
    pantsColor: "#22293d",
    accentColor: "#f4a261",
    stubble: "none",
    underEyes: false,
    glasses: true,
    sunglasses: false,
    bag: "crossbody",
  },
  /** Street stranger with shades + backpack (line-cutter, passerby, bus-stop crowd) */
  stranger: {
    skin: "#f2d2be",
    hairColor: "#6e513a",
    hairStyle: "messy_crop",
    outfitStyle: "sweater",
    topColor: "#3d5a80",
    collarColor: "#e5ecf4",
    pantsColor: "#1f2735",
    accentColor: "#ee6c4d",
    stubble: "light",
    underEyes: false,
    sunglasses: true,
    bag: "backpack",
  },
  /** Warm bob-hair neighbor / friend in sage knitwear (everyday conversation partner) */
  neighbor: {
    skin: "#e0b48f",
    hairColor: "#592c1e",
    hairStyle: "bob",
    outfitStyle: "sweater",
    topColor: "#5f7d4e",
    collarColor: "#faf0dc",
    pantsColor: "#3d312a",
    accentColor: "#e9c46a",
    stubble: "none",
    underEyes: false,
    sunglasses: false,
    bag: "none",
  },
} as const satisfies Record<string, ModernCharConfig>;

export type NpcPresetName = keyof typeof NPC_CAST;

export type ActorCardTransform = {
  /** Grounded actor group world position `[x, y, z]` */
  groupPos: [number, number, number];
  /** Local plane center `[0, centerY, 0]` keeping soles grounded at `y = 0` for any `scale` */
  cardLocalPos: [number, number, number];
  /** Scaled `PlaneGeometry` `[width, height]` matching hero baseline `[1.30, 2.16]` at `scale = 1.0` */
  planeArgs: [number, number];
  /** Scaled soft contact-shadow blob `[width, height]` matching baseline `[1.05, 0.65]` */
  shadowArgs: [number, number];
  /** Y-axis billboard rotation toward the live camera */
  cardYawY: number;
  /** Ready-to-spread `DrawCharOpts` orientation fields including continuous `signedCameraYaw` */
  drawOrientation: Pick<
    DrawCharOpts,
    "view" | "facing" | "cameraYaw" | "signedCameraYaw" | "cameraPitch"
  >;
};

const BASE_CARD_W = 1.30;
const BASE_CARD_H = 2.16;
const BASE_CARD_CENTER_Y = 1.06;
const BASE_SHADOW_W = 1.05;
const BASE_SHADOW_H = 0.65;

/**
 * Computes grounded 3D billboard geometry & continuous 2D view orientation for any hero or NPC actor.
 * Wraps `autoViewFromCamera` with `signedCameraYaw` (preventing midline head-flip pops during
 * shot-reverse-shot cross-cuts) and proportional height scaling grounded strictly at `y = 0`.
 *
 * Example usage inside a scene component:
 * ```ts
 * const buddy = computeActorCardTransform([0.92, 0, -0.68], -0.45, camPos, 0.96);
 * buddyCard.update({ expr: "warm_smirk", armPose: "hips", ...buddy.drawOrientation });
 * ```
 */
export function computeActorCardTransform(
  pos: [number, number, number],
  facingYaw: number,
  camPos: [number, number, number],
  scale = 1.0
): ActorCardTransform {
  const safeScale = Math.max(0.5, Math.min(1.5, scale));
  const v = autoViewFromCamera(pos, facingYaw, camPos, 1.8 * safeScale);
  return {
    groupPos: pos,
    cardLocalPos: [0, BASE_CARD_CENTER_Y * safeScale, 0],
    planeArgs: [BASE_CARD_W * safeScale, BASE_CARD_H * safeScale],
    shadowArgs: [BASE_SHADOW_W * safeScale, BASE_SHADOW_H * safeScale],
    cardYawY: v.cardYawY,
    drawOrientation: {
      view: v.view,
      facing: v.facing,
      cameraYaw: v.cameraYaw,
      signedCameraYaw: v.signedYaw,
      cameraPitch: v.cameraPitch,
    },
  };
}
