export type WordTiming = {
  /** Spoken word (German, preserving capitalization and punctuation) */
  w: string;
  /** Start time in seconds */
  s: number;
  /** End time in seconds */
  e: number;
  /** Optional emphasis highlight (e.g. twist words or numbers) */
  accent?: boolean;
};

export type LightMood = "day" | "golden" | "bunkerAlert" | "labCold";

export type SafeZoneMode = "off" | "combined" | "youtubeShorts" | "tiktok" | "instagramReels";

export type EpisodeRenderProps = {
  /** Dev helper: overlay platform UI safe zones in Studio or test stills */
  safeZone?: SafeZoneMode;
  /** Toggle burned-in German kinetic subtitles (default: true) */
  subtitles?: boolean;
};

export type Vec3 = [number, number, number];

export type CameraPose = {
  pos: Vec3;
  look: Vec3;
  fov?: number;
  roll?: number;
};

export type ShotDefinition = {
  id: string;
  startFrame: number;
  endFrame: number;
  mood: LightMood;
  label?: string;
};
