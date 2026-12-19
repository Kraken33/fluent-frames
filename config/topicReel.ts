import type { ModernExpr } from "../src/engine/modernChar";

/**
 * Shared closed-form timing & physics constants for the vertical Word Picker hook.
 * Mirrored 1:1 in Python procedural audio (`scripts/audio/dsp.py`) so every mechanical
 * click, near-miss wobble tick, lock chime, and exit whoosh lands on the exact frame.
 */
export const REEL_TIMING = {
  TOTAL_STEPS: 14,
  SPIN_DUR: 1.55,
  WOBBLE_DUR: 0.30,
  LOCK_TIME: 1.85,
  EXIT_START: 2.30,
  EXIT_DUR: 0.25,
  OVERSHOOT: 0.36,
  DECEL_POWER: 2.4,
  WOBBLE_DECAY: 9.0,
  WOBBLE_FREQ: 2.5,
} as const;

export type ReelTiming = {
  readonly TOTAL_STEPS: number;
  readonly SPIN_DUR: number;
  readonly WOBBLE_DUR: number;
  readonly LOCK_TIME: number;
  readonly EXIT_START: number;
  readonly EXIT_DUR: number;
  readonly OVERSHOOT: number;
  readonly DECEL_POWER: number;
  readonly WOBBLE_DECAY: number;
  readonly WOBBLE_FREQ: number;
};

/**
 * Pure frame-deterministic reel position `f(t)` in slot-index units.
 * Travels from `0` through `TOTAL_STEPS + OVERSHOOT` (near-miss peek into next word)
 * and elastic-settles onto `TOTAL_STEPS` at `LOCK_TIME`.
 */
export function evalReelPos(
  tSec: number,
  timing: ReelTiming = REEL_TIMING
): number {
  if (tSec <= 0) return 0;
  if (tSec < timing.SPIN_DUR) {
    const u = tSec / timing.SPIN_DUR;
    return (
      (timing.TOTAL_STEPS + timing.OVERSHOOT) *
      (1 - Math.pow(1 - u, timing.DECEL_POWER))
    );
  }
  if (tSec < timing.LOCK_TIME) {
    const u = (tSec - timing.SPIN_DUR) / timing.WOBBLE_DUR;
    return (
      timing.TOTAL_STEPS +
      timing.OVERSHOOT *
        Math.exp(-timing.WOBBLE_DECAY * u) *
        Math.cos(timing.WOBBLE_FREQ * Math.PI * u)
    );
  }
  return timing.TOTAL_STEPS;
}

/**
 * Stateless instantaneous reel velocity (slots / second) via central finite difference.
 * Used to drive vertical-only motion blur and tactile side-pointer deflection.
 */
export function evalReelVel(
  tSec: number,
  timing: ReelTiming = REEL_TIMING
): number {
  if (tSec <= 0 || tSec >= timing.LOCK_TIME) return 0;
  const dt = 1 / 120;
  const a = evalReelPos(Math.max(0, tSec - dt), timing);
  const b = evalReelPos(Math.min(timing.LOCK_TIME, tSec + dt), timing);
  return (b - a) / (2 * dt);
}

export type TopicBadgeIcon =
  | "battery"
  | "steam"
  | "sparkle"
  | "utensils"
  | "bolt_drop"
  | "snowflake"
  | "sun_flame"
  | "inbox_99"
  | "question"
  | "raincloud"
  | "clock"
  | "crown"
  | "wallet"
  | "shell"
  | "zzz"
  | "thermometer"
  | "lightning"
  | "alarm"
  | "trophy"
  | "gauge";

export type TopicExprOpts = {
  sweat?: boolean;
  tears?: boolean;
  mouthOpen?: number;
  headTilt?: number;
  underEyes?: boolean;
  sunglasses?: boolean;
  lookX?: number;
  lookY?: number;
};

export type TopicReelEntry = {
  id: string;
  word: string;
  accentColor: string;
  bgTint: string;
  expr: ModernExpr;
  exprOpts?: TopicExprOpts;
  badgeIcon: TopicBadgeIcon;
  levels: {
    a1: string;
    a2: string;
    b1: string;
    b2: string;
    c1: string;
  };
  irl: string;
};

/**
 * Reusable 20-topic A1 -> C1 -> IRL bank.
 * Incorporates editorial cleanups:
 *   - #3 HAPPY preserves ep03 order: delighted (A2) -> thrilled (B1)
 *   - #12 RICH uses cultural IRL twist: "Must be nice."
 *   - #13 POOR matches A1 tier ("poor"; "broke" is B1)
 *   - #17 SURPRISED matches A1 tier ("surprised"; "shocked" is A2)
 */
export const TOPIC_REEL: readonly TopicReelEntry[] = [
  {
    id: "tired",
    word: "TIRED",
    accentColor: "#7FA8D6",
    bgTint: "#2A3950",
    expr: "deadpan",
    exprOpts: { headTilt: -0.08, underEyes: true, mouthOpen: 0.15 },
    badgeIcon: "battery",
    levels: {
      a1: "tired",
      a2: "exhausted",
      b1: "drained",
      b2: "running on fumes",
      c1: "dead on my feet",
    },
    irl: "I'm cooked.",
  },
  {
    id: "angry",
    word: "ANGRY",
    accentColor: "#E85D4A",
    bgTint: "#4A2324",
    expr: "furious_shout",
    exprOpts: { mouthOpen: 0.78, headTilt: 0.05 },
    badgeIcon: "steam",
    levels: {
      a1: "angry",
      a2: "frustrated",
      b1: "furious",
      b2: "fuming",
      c1: "beside myself",
    },
    irl: "Per my last email.",
  },
  {
    id: "happy",
    word: "HAPPY",
    accentColor: "#F2B84B",
    bgTint: "#4C3B1E",
    expr: "amazed_smile",
    exprOpts: { mouthOpen: 0.55, headTilt: -0.04 },
    badgeIcon: "sparkle",
    levels: {
      a1: "happy",
      a2: "delighted",
      b1: "thrilled",
      b2: "ecstatic",
      c1: "over the moon",
    },
    irl: "Core memory unlocked.",
  },
  {
    id: "hungry",
    word: "HUNGRY",
    accentColor: "#EF8A3C",
    bgTint: "#4B2E1E",
    expr: "eager_grin",
    exprOpts: { mouthOpen: 0.72, headTilt: 0.04 },
    badgeIcon: "utensils",
    levels: {
      a1: "hungry",
      a2: "starving",
      b1: "famished",
      b2: "ravenous",
      c1: "could eat a horse",
    },
    irl: "I'm hangry.",
  },
  {
    id: "scared",
    word: "SCARED",
    accentColor: "#A68CE6",
    bgTint: "#31264A",
    expr: "shock",
    exprOpts: { sweat: true, mouthOpen: 0.65, headTilt: -0.06 },
    badgeIcon: "bolt_drop",
    levels: {
      a1: "scared",
      a2: "nervous",
      b1: "terrified",
      b2: "petrified",
      c1: "scared out of my wits",
    },
    irl: "My soul left my body.",
  },
  {
    id: "cold",
    word: "COLD",
    accentColor: "#6CCFF6",
    bgTint: "#1E3A4B",
    expr: "angry_panic",
    exprOpts: { mouthOpen: 0.35, headTilt: -0.05 },
    badgeIcon: "snowflake",
    levels: {
      a1: "cold",
      a2: "chilly",
      b1: "freezing",
      b2: "bone-chilling",
      c1: "chilled to the bone",
    },
    irl: "I can't feel my face.",
  },
  {
    id: "hot",
    word: "HOT",
    accentColor: "#F26B3A",
    bgTint: "#4F261A",
    expr: "awe_gasp",
    exprOpts: { sweat: true, mouthOpen: 0.75, headTilt: 0.07 },
    badgeIcon: "sun_flame",
    levels: {
      a1: "hot",
      a2: "humid",
      b1: "boiling",
      b2: "scorching",
      c1: "sweltering",
    },
    irl: "I'm literally melting.",
  },
  {
    id: "busy",
    word: "BUSY",
    accentColor: "#E67E66",
    bgTint: "#442829",
    expr: "nervous",
    exprOpts: { sweat: true, headTilt: 0.08, mouthOpen: 0.32 },
    badgeIcon: "inbox_99",
    levels: {
      a1: "busy",
      a2: "packed",
      b1: "swamped",
      b2: "snowed under",
      c1: "up to my eyeballs",
    },
    irl: "Let's circle back.",
  },
  {
    id: "confused",
    word: "CONFUSED",
    accentColor: "#5EC4B8",
    bgTint: "#1E3D3E",
    expr: "suspicious",
    exprOpts: { headTilt: 0.11, lookX: -0.2 },
    badgeIcon: "question",
    levels: {
      a1: "confused",
      a2: "puzzled",
      b1: "baffled",
      b2: "perplexed",
      c1: "completely at a loss",
    },
    irl: "The math ain't mathing.",
  },
  {
    id: "sad",
    word: "SAD",
    accentColor: "#6B96D4",
    bgTint: "#203048",
    expr: "sad_plead",
    exprOpts: { tears: true, headTilt: -0.09 },
    badgeIcon: "raincloud",
    levels: {
      a1: "sad",
      a2: "upset",
      b1: "heartbroken",
      b2: "devastated",
      c1: "utterly crushed",
    },
    irl: "Right in the feels.",
  },
  {
    id: "bored",
    word: "BORED",
    accentColor: "#9BA7BA",
    bgTint: "#2C3340",
    expr: "deadpan",
    exprOpts: { headTilt: 0.05, lookY: -0.25 },
    badgeIcon: "clock",
    levels: {
      a1: "bored",
      a2: "restless",
      b1: "uninspired",
      b2: "zoning out",
      c1: "bored to tears",
    },
    irl: "I'm losing brain cells.",
  },
  {
    id: "rich",
    word: "RICH",
    accentColor: "#E7BE5E",
    bgTint: "#3E341F",
    expr: "sinister_grin",
    exprOpts: { sunglasses: true, headTilt: -0.05 },
    badgeIcon: "crown",
    levels: {
      a1: "rich",
      a2: "well-off",
      b1: "wealthy",
      b2: "affluent",
      c1: "rolling in it",
    },
    irl: "Must be nice.",
  },
  {
    id: "poor",
    word: "POOR",
    accentColor: "#D98A6C",
    bgTint: "#3F2B25",
    expr: "nervous",
    exprOpts: { sweat: true, mouthOpen: 0.4, headTilt: -0.06 },
    badgeIcon: "wallet",
    levels: {
      a1: "poor",
      a2: "tight on cash",
      b1: "broke",
      b2: "strapped",
      c1: "flat broke",
    },
    irl: "Card declined.",
  },
  {
    id: "shy",
    word: "SHY",
    accentColor: "#E88FA6",
    bgTint: "#452936",
    expr: "relieved_squeeze",
    exprOpts: { headTilt: -0.08, lookX: 0.25 },
    badgeIcon: "shell",
    levels: {
      a1: "shy",
      a2: "timid",
      b1: "self-conscious",
      b2: "bashful",
      c1: "tongue-tied",
    },
    irl: "Social battery at 0%.",
  },
  {
    id: "lazy",
    word: "LAZY",
    accentColor: "#89B6A5",
    bgTint: "#253A36",
    expr: "eyes_closed",
    exprOpts: { headTilt: 0.09 },
    badgeIcon: "zzz",
    levels: {
      a1: "lazy",
      a2: "sluggish",
      b1: "unmotivated",
      b2: "idle",
      c1: "can't be bothered",
    },
    irl: "Bed rotting.",
  },
  {
    id: "sick",
    word: "SICK",
    accentColor: "#8CC68E",
    bgTint: "#263B2C",
    expr: "sad_plead",
    exprOpts: { sweat: true, underEyes: true, headTilt: 0.06 },
    badgeIcon: "thermometer",
    levels: {
      a1: "sick",
      a2: "under the weather",
      b1: "unwell",
      b2: "feverish",
      c1: "knocked out flat",
    },
    irl: "Fighting for my life.",
  },
  {
    id: "surprised",
    word: "SURPRISED",
    accentColor: "#F5C257",
    bgTint: "#45371E",
    expr: "awe_gasp",
    exprOpts: { mouthOpen: 0.85, headTilt: -0.04 },
    badgeIcon: "lightning",
    levels: {
      a1: "surprised",
      a2: "shocked",
      b1: "stunned",
      b2: "speechless",
      c1: "thunderstruck",
    },
    irl: "My jaw hit the floor.",
  },
  {
    id: "late",
    word: "LATE",
    accentColor: "#EB6B56",
    bgTint: "#492422",
    expr: "angry_panic",
    exprOpts: { sweat: true, mouthOpen: 0.65, headTilt: 0.08 },
    badgeIcon: "alarm",
    levels: {
      a1: "late",
      a2: "behind schedule",
      b1: "running late",
      b2: "delayed",
      c1: "cutting it razor-close",
    },
    irl: "I'm 5 minutes away.",
  },
  {
    id: "proud",
    word: "PROUD",
    accentColor: "#6FD19C",
    bgTint: "#1E3C31",
    expr: "happy_relief",
    exprOpts: { headTilt: -0.06, mouthOpen: 0.35 },
    badgeIcon: "trophy",
    levels: {
      a1: "proud",
      a2: "pleased",
      b1: "beaming",
      b2: "accomplished",
      c1: "on top of the world",
    },
    irl: "Nailed it.",
  },
  {
    id: "stressed",
    word: "STRESSED",
    accentColor: "#DF755D",
    bgTint: "#452624",
    expr: "angry_scowl",
    exprOpts: { sweat: true, underEyes: true, headTilt: 0.04 },
    badgeIcon: "gauge",
    levels: {
      a1: "stressed",
      a2: "tense",
      b1: "overwhelmed",
      b2: "burnt out",
      c1: "at my wit's end",
    },
    irl: "I'm spiraling.",
  },
] as const;

export function getTopicById(id: string): TopicReelEntry {
  const found = TOPIC_REEL.find((entry) => entry.id === id);
  return found ?? TOPIC_REEL[0];
}
