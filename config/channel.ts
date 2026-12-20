/**
 * Global channel configuration for English A1 -> C1 2.5D animated Shorts.
 * Cross-posted across TikTok, Instagram Reels, and YouTube Shorts + companion flashcard app.
 */

export const VIDEO_SPEC = {
  width: 1080,
  height: 1920,
  fps: 30,
  export2KScale: 1.3333,
  /** Strictly > 60s for TikTok Creator Rewards eligibility */
  targetMinSeconds: 62,
  targetIdealMaxSeconds: 78,
  hardMaxSeconds: 110,
} as const;

export const AUDIO_SPEC = {
  sampleRate: 48000,
  targetLufs: -15.0,
  truePeakCeilingDb: -1.2,
  voiceDuckDb: -3.5,
} as const;

/**
 * UI safe-zone margins in pixels at 1080x1920 reference resolution.
 */
export const SAFE_ZONES = {
  youtubeShorts: { top: 200, bottom: 390, left: 60, right: 170 },
  tiktok: { top: 230, bottom: 440, left: 60, right: 185 },
  instagramReels: { top: 230, bottom: 430, left: 60, right: 170 },
  combined: { top: 230, bottom: 440, left: 70, right: 185 },
} as const;

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1";

export const CEFR_ORDER: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1"];

export const CEFR_THEME: Record<
  CefrLevel,
  { bg: string; border: string; text: string; glow: string; label: string }
> = {
  A1: {
    bg: "#3b4559",
    border: "#8c9bb8",
    text: "#ffffff",
    glow: "rgba(140, 155, 184, 0.35)",
    label: "BEGINNER",
  },
  A2: {
    bg: "#267365",
    border: "#52e3c2",
    text: "#ffffff",
    glow: "rgba(82, 227, 194, 0.40)",
    label: "ELEMENTARY",
  },
  B1: {
    bg: "#1f5fa8",
    border: "#5cb8ff",
    text: "#ffffff",
    glow: "rgba(92, 184, 255, 0.45)",
    label: "INTERMEDIATE",
  },
  B2: {
    bg: "#9c4a1a",
    border: "#ff9b3d",
    text: "#ffffff",
    glow: "rgba(255, 155, 61, 0.52)",
    label: "UPPER-INT",
  },
  C1: {
    bg: "#7a1f8c",
    border: "#ffd84d",
    text: "#ffe875",
    glow: "rgba(255, 216, 77, 0.62)",
    label: "ADVANCED",
  },
};

export const CHANNEL_META = {
  language: "en-US",
  brand: "LEVEL UP ENGLISH",
  style: "2D expressive characters in Klaus 2.5D worlds",
} as const;

/**
 * Retention Format v2 ("Word Picker + A1 -> C1 -> IRL") defaults.
 * Backwards-compatible alongside legacy 5-tier episodes (ep01-ep03).
 */
export const RETENTION_V2 = {
  /** Target runtime window in seconds (strict hard floor > 60s for TikTok Creator Rewards) */
  targetDurationRangeSec: [63, 68],
  /** Calibrated to ~2.65 wps gross with 0.18s silence clamping */
  targetWordCountRange: [168, 178],
  /** Inter-word silence clamp threshold passed via build_voice_elevenlabs.py --clamp-gaps */
  clampGapsSec: 0.18,
  /** 0-1.95s editorial frosted-glass Word Picker + 1.45-3.15s macro-loop handoff (voice at 0.05s, <=4 words before 1.40s lock) */
  hookDurationSec: 3.15,
  /** Maximum timestamp (seconds) by which the first new vocab tier (A2) must land (~8.15s target) */
  firstNewVocabMaxSec: 8.5,
  /** Mid-video concrete real-world stakes pivot window (never generic "wait till the end") */
  midPivotWindowSec: [29, 34],
  /** 3.5s redacted "[ ████████ ]" tease window before the ~90% reveal */
  redactedTeaseWindowSec: [55, 58.5],
  /** Cultural/real-life native bonus tier label (never cannibalizing C1 synonyms) */
  bonusTierLabel: "IRL",
  /** Zero spoken subscribe/like CTA; silent safe-zone prompt pill in final 3s + hard cut with 0ms dead tail */
  spokenOutroCta: false,
  /** 5 CEFR cards (A1-C1) + 1 bonus IRL card (5-card legacy packs remain supported) */
  packCardCount: 6,
} as const;

/**
 * Retention Format v3 ("Skip-A1 + Context -> Word -> Construction Mini-Skits") defaults.
 * Preserves natural, lively unclamped voiceover pacing (ZERO artificial quiz pauses or gap clamping)
 * and pairs universal everyday-life mini-skits with Cloze-Sentence Slot-In cards and 3D hero props.
 * Backwards-compatible alongside legacy v1/v2 episodes (ep01-ep03, ep02-angry-zen-v2).
 */
export const RETENTION_V3 = {
  /** Target runtime window in seconds (strict >60s floor, <=75s TikTok Creator Rewards ceiling) */
  targetDurationRangeSec: [66, 71],
  /** Calibrated for natural unclamped Qwen3/ElevenLabs cadence (~2.34 wps -> 66-71s, zero quiz pauses) */
  targetWordCountRange: [158, 166],
  /** NEVER strip or clamp natural voiceover pauses in v3 (null = disabled) */
  clampGapsSec: null,
  /** ZERO artificial quiz/trainer silence pauses — keep natural lively flow */
  artificialGuessPauses: false,
  /** Skip A1 immediately after Word Picker lock (everyone knows A1); jump straight to A2 -> IRL */
  skippedLevels: ["A1"] as readonly CefrLevel[],
  /** Proven 0-1.85s editorial Word Picker + instant A1 strike-through handoff */
  hookDurationSec: 3.6,
  /** Maximum timestamp (seconds) by which the first upgrade skit (A2) must begin */
  firstNewVocabStartMaxSec: 5.5,
  /** Maximum timestamp (seconds) by which the first upgrade word (A2) slots into the Cloze card */
  firstNewVocabRevealMaxSec: 13.0,
  /** Top card presentation mode: Cloze construction with blank slot -> word snaps in at revealSec */
  cardMode: "cloze-slot-in" as const,
  /** Earlier mid-video stakes pivot window directly intercepting the ~24s AVD cliff */
  midPivotWindowSec: [24, 30],
  /** Redacted "[ ████████ ]" tease window holding viewers into the final IRL payoff */
  redactedTeaseWindowSec: [55, 62],
  /** Minimum fraction of total runtime before the golden IRL payoff unlocks */
  irlUnlockMinPct: 0.84,
  /** Maximum CEFR complexity for all narration, setups, and glosses (never explain C1 with C1) */
  narrationCefrCeiling: "B1" as CefrLevel,
  /** Mandatory universal everyday-life scenarios (ban niche corporate/office defaultism) */
  scenarioScope: "universal-everyday",
  /** Tier-1 production: single ironic 3D world + dynamic cuts + reusable NPCs + concrete hero props */
  productionTier: "tier1-single-world-skits",
  /** Zero spoken subscribe/like CTA; silent safe-zone prompt pill in final 3s + 0ms hard cut */
  spokenOutroCta: false,
  /** Cultural/real-life native bonus tier label (never cannibalizing C1 synonyms) */
  bonusTierLabel: "IRL",
  /** 4 upgrade CEFR cards (A2-C1) + 1 bonus IRL card (legacy 5/6-card packs remain supported) */
  packCardCount: 5,
} as const;
