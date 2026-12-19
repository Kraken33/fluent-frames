import type { MouthShape } from "./modernChar";
import type { WordTiming } from "./types";

export type VisemeId = "REST" | "MBP" | "FV" | "TH" | "EE" | "EH" | "AA" | "OO";

type VisemePreset = {
  open: number;
  width: number;
  round: number;
  teeth: number;
  fvBite: number;
  weight: number;
};

const VISEME_PRESETS: Record<VisemeId, VisemePreset> = {
  REST: { open: 0.0, width: 0.92, round: 0.0, teeth: 0.0, fvBite: 0.0, weight: 1.0 },
  MBP:  { open: 0.0, width: 0.80, round: 0.0, teeth: 0.0, fvBite: 0.0, weight: 0.72 },
  FV:   { open: 0.24, width: 0.92, round: 0.0, teeth: 0.95, fvBite: 1.0, weight: 0.82 },
  TH:   { open: 0.34, width: 1.02, round: 0.08, teeth: 0.88, fvBite: 0.28, weight: 0.85 },
  EE:   { open: 0.36, width: 1.28, round: 0.05, teeth: 0.92, fvBite: 0.0, weight: 1.45 },
  EH:   { open: 0.62, width: 1.08, round: 0.22, teeth: 0.78, fvBite: 0.0, weight: 1.65 },
  AA:   { open: 0.95, width: 1.04, round: 0.34, teeth: 0.65, fvBite: 0.0, weight: 1.85 },
  OO:   { open: 0.68, width: 0.56, round: 0.96, teeth: 0.0, fvBite: 0.0, weight: 1.75 },
};

const lerp = (a: number, b: number, p: number) => a + (b - a) * Math.max(0, Math.min(1, p));
const smoothstep = (p: number) => {
  const c = Math.max(0, Math.min(1, p));
  return c * c * (3 - 2 * c);
};

/**
 * Deterministic lightweight English grapheme-to-viseme tokenizer.
 * Produces classic 2D animation mouth shapes (MBP, FV, TH, EE, EH, AA, OO)
 * with realistic vowel-longer-than-consonant timing weights.
 */
function wordToVisemes(rawWord: string): VisemeId[] {
  const clean = rawWord.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!clean) return ["EH"];

  // Common English abbreviations / CEFR labels spoken aloud
  const specials: Record<string, VisemeId[]> = {
    a1: ["EE", "OO", "EH"],
    a2: ["EE", "OO"],
    b1: ["MBP", "EE", "OO", "EH"],
    b2: ["MBP", "EE", "OO"],
    c1: ["EE", "OO", "EH"],
    am: ["EE", "EH", "MBP"],
    pm: ["MBP", "EE", "EH", "MBP"],
    "9": ["EE", "AA", "EE"],
    "2": ["EE", "OO"],
    "6": ["EE", "EE"],
    "11": ["EE", "EH", "FV", "EH"],
    "3": ["TH", "EE"],
    "5": ["FV", "AA", "FV"],
    "01": ["OO", "EH"],
    you: ["EE", "OO"],
    one: ["OO", "AA", "EE"],
    the: ["TH", "EH"],
    my: ["MBP", "AA", "EE"],
    i: ["AA", "EE"],
    im: ["AA", "MBP"],
    so: ["EE", "OO"],
    no: ["EE", "OO"],
    to: ["EE", "OO"],
    of: ["AA", "FV"],
    have: ["EH", "AA", "FV"],
    fumes: ["FV", "OO", "MBP", "EE"],
    tired: ["EE", "AA", "EH"],
    exhausted: ["EH", "OO", "EE", "EH"],
    drained: ["EE", "EE", "EH"],
    dead: ["EE", "EH", "EE"],
    feet: ["FV", "EE"],
  };
  if (specials[clean]) return specials[clean];

  const out: VisemeId[] = [];
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    const pair = clean.slice(i, i + 2);
    let v: VisemeId | null = null;
    let step = 1;

    if (pair === "th") {
      v = "TH";
      step = 2;
    } else if (pair === "ph") {
      v = "FV";
      step = 2;
    } else if (
      pair === "oo" ||
      pair === "ou" ||
      pair === "ow" ||
      pair === "ew" ||
      pair === "ue" ||
      pair === "oa" ||
      pair === "oh" ||
      pair === "sh" ||
      pair === "ch" ||
      pair === "qu" ||
      pair === "wh"
    ) {
      v = "OO";
      step = 2;
    } else if (pair === "ee" || pair === "ea" || pair === "ie" || pair === "ey" || pair === "ai" || pair === "ay") {
      v = "EE";
      step = 2;
    } else if (pair === "au" || pair === "aw" || pair === "ar" || pair === "ah") {
      v = "AA";
      step = 2;
    } else if (pair === "er" || pair === "ir" || pair === "ur" || pair === "or") {
      v = "EH";
      step = 2;
    } else if (ch === "m" || ch === "b" || ch === "p") {
      v = "MBP";
    } else if (ch === "f" || ch === "v") {
      v = "FV";
    } else if (ch === "w" || ch === "o" || ch === "u") {
      v = "OO";
    } else if (ch === "a") {
      v = "AA";
    } else if (ch === "e") {
      // Skip silent trailing 'e' on longer words
      if (i === clean.length - 1 && clean.length > 2) {
        v = null;
      } else {
        v = "EH";
      }
    } else if (ch === "i" || ch === "y") {
      v = "EE";
    } else if (ch === "l" || ch === "r" || ch === "h" || ch === "k" || ch === "g") {
      v = "EH";
    } else {
      // s, z, t, d, n, c, j, x
      v = "EE";
    }

    if (v && out[out.length - 1] !== v) {
      out.push(v);
    }
    i += step;
  }

  // Cap dense consonant clusters so fast words stay crisp & readable at 30fps (max ~5 visemes/word)
  if (out.length > 5) {
    const picked: VisemeId[] = [];
    for (let k = 0; k < 5; k++) {
      const idx = Math.round((k / 4) * (out.length - 1));
      const v = out[idx];
      if (picked[picked.length - 1] !== v) picked.push(v);
    }
    return picked;
  }

  return out.length > 0 ? out : ["EH"];
}

type TimedViseme = {
  s: number;
  e: number;
  v: VisemeId;
};

const timelineCache = new WeakMap<WordTiming[], TimedViseme[]>();

function buildVisemeTimeline(words: WordTiming[]): TimedViseme[] {
  const cached = timelineCache.get(words);
  if (cached) return cached;

  const segs: TimedViseme[] = [];
  for (const w of words) {
    const dur = Math.max(0.06, w.e - w.s);
    const visemes = wordToVisemes(w.w);
    // Short words (< 0.14s) look much cleaner with at most 2 mouth shapes
    const trimmed = dur < 0.14 && visemes.length > 2 ? [visemes[0], visemes[visemes.length - 1]] : visemes;
    const weights = trimmed.map((v) => VISEME_PRESETS[v].weight);
    const totalW = weights.reduce((a, b) => a + b, 0);
    let cursor = w.s;
    for (let i = 0; i < trimmed.length; i++) {
      const segDur = (weights[i] / totalW) * dur;
      segs.push({ s: cursor, e: cursor + segDur, v: trimmed[i] });
      cursor += segDur;
    }
  }

  timelineCache.set(words, segs);
  return segs;
}

function blendPreset(a: VisemePreset, b: VisemePreset, p: number, mood: number): MouthShape {
  const sp = smoothstep(p);
  return {
    open: lerp(a.open, b.open, sp),
    width: lerp(a.width, b.width, sp),
    round: lerp(a.round, b.round, sp),
    teeth: lerp(a.teeth, b.teeth, sp),
    fvBite: lerp(a.fvBite, b.fvBite, sp),
    mood,
  };
}

export type LipSyncSample = {
  /** True while actively speaking (including brief natural co-articulation lead/tail) */
  speaking: boolean;
  /** Scalar 0..1 openness for compatibility with eyes/cheeks */
  mouthOpen: number;
  /** Continuous multi-viseme mouth geometry for `drawModernChar` */
  mouthShape?: MouthShape;
};

/**
 * Samples smooth, phoneme-synced multi-viseme mouth parameters at time `t`
 * directly from `words.json` word timestamps.
 */
export function sampleLipSync(
  words: WordTiming[],
  t: number,
  mood = 0
): LipSyncSample {
  const segs = buildVisemeTimeline(words);
  if (segs.length === 0) return { speaking: false, mouthOpen: 0 };

  // Find active or nearest segment (binary search for speed)
  let lo = 0;
  let hi = segs.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t < segs[mid].s) {
      hi = mid - 1;
    } else if (t > segs[mid].e) {
      lo = mid + 1;
    } else {
      idx = mid;
      break;
    }
  }

  const TRANS = 0.036; // ~1.1 frames at 30fps: snappy cartoon articulation with smooth tween

  // Case A: Inside a speech segment
  if (idx >= 0) {
    const cur = segs[idx];
    const curP = VISEME_PRESETS[cur.v];
    const prev = idx > 0 ? segs[idx - 1] : null;
    const next = idx < segs.length - 1 ? segs[idx + 1] : null;
    const prevConnected = prev !== null && cur.s - prev.e < 0.08;
    const nextConnected = next !== null && next.s - cur.e < 0.08;

    const segDur = cur.e - cur.s;
    const halfBlend = Math.min(TRANS, segDur * 0.42);

    let shape: MouthShape;
    if (t - cur.s < halfBlend) {
      const fromP = prevConnected ? VISEME_PRESETS[prev!.v] : VISEME_PRESETS.REST;
      const p = 0.5 + 0.5 * ((t - cur.s) / Math.max(0.001, halfBlend));
      shape = blendPreset(fromP, curP, p, mood);
    } else if (cur.e - t < halfBlend) {
      const toP = nextConnected ? VISEME_PRESETS[next!.v] : VISEME_PRESETS.REST;
      const p = 0.5 * (1 - (cur.e - t) / Math.max(0.001, halfBlend));
      shape = blendPreset(curP, toP, p, mood);
    } else {
      shape = {
        open: curP.open,
        width: curP.width,
        round: curP.round,
        teeth: curP.teeth,
        fvBite: curP.fvBite,
        mood,
      };
    }

    return {
      speaking: true,
      mouthOpen: shape.open,
      mouthShape: shape,
    };
  }

  // Case B: Brief gap between segments (`hi` is previous segment, `lo` is next segment)
  const prev = hi >= 0 ? segs[hi] : null;
  const next = lo < segs.length ? segs[lo] : null;
  const distPrev = prev ? t - prev.e : Infinity;
  const distNext = next ? next.s - t : Infinity;

  // Co-articulate smoothly across micro-gaps (< 0.12s) between consecutive words
  if (prev && next && next.s - prev.e < 0.12) {
    const gap = Math.max(0.001, next.s - prev.e);
    const p = (t - prev.e) / gap;
    const midRest: VisemePreset = {
      open: 0.10,
      width: 0.94,
      round: 0.1,
      teeth: 0.2,
      fvBite: 0.0,
      weight: 1,
    };
    const shape =
      p < 0.5
        ? blendPreset(VISEME_PRESETS[prev.v], midRest, p * 2, mood)
        : blendPreset(midRest, VISEME_PRESETS[next.v], (p - 0.5) * 2, mood);
    return { speaking: true, mouthOpen: shape.open, mouthShape: shape };
  }

  // Smooth release tail right after a word ends
  if (distPrev <= 0.055 && prev) {
    const p = distPrev / 0.055;
    const shape = blendPreset(VISEME_PRESETS[prev.v], VISEME_PRESETS.REST, 0.5 + 0.5 * p, mood);
    return { speaking: true, mouthOpen: shape.open, mouthShape: shape };
  }

  // Smooth anticipation opening right before a word starts
  if (distNext <= 0.045 && next) {
    const p = 1 - distNext / 0.045;
    const shape = blendPreset(VISEME_PRESETS.REST, VISEME_PRESETS[next.v], 0.5 * p, mood);
    return { speaking: true, mouthOpen: shape.open, mouthShape: shape };
  }

  return { speaking: false, mouthOpen: 0 };
}
