export type Style2DId = "klaus" | "kurzgesagt" | "pop_comic" | "indie_hilda";

export type Style2DTheme = {
  id: Style2DId;
  index: number;
  badgeTitle: string;
  badgeSubtitle: string;
  /** Sky gradient stops from top (0) to horizon (1) */
  skyStops: [string, string, string];
  /** Distant skyline / hills palette */
  farTint: string;
  farHighlight: string;
  /** Midground street & bakery palette */
  wallCream: string;
  wallBlush: string;
  wallMint: string;
  wallShadow: string;
  awningA: string;
  awningB: string;
  windowGlow: string;
  windowFrame: string;
  foliageLight: string;
  foliageDark: string;
  trunk: string;
  /** Ground sidewalk & curb */
  sidewalkTop: string;
  sidewalkBottom: string;
  curbColor: string;
  roadColor: string;
  shadowColor: string;
  /** Foreground pass-by silhouette */
  fgColor: string;
  fgAccent: string;
  /** Linework settings */
  inkColor: string;
  worldInkWidth: number;
  midInkWidth: number;
  /** Atmospheric & grain toggles */
  sunbeams: boolean;
  grainAlpha: number;
  halftone: boolean;
  /** Stylized HUD tokens */
  hud: {
    cardBg: string;
    cardBorder: string;
    cardBorderWidth: number;
    cardRadius: number;
    cardShadow: string;
    cardText: string;
    cardMuted: string;
    pillBg: string;
    pillBorder: string;
    pillActiveBg: string;
    pillActiveText: string;
    pillActiveBorder: string;
    slotBlankBg: string;
    slotBlankBorder: string;
    slotFilledBg: string;
    slotFilledText: string;
    subBg: string;
    subText: string;
    subAccentBg: string;
    subAccentText: string;
    subStroke: string;
    subShadow: string;
    fontFamily: string;
    backdropBlur: string;
  };
};

export const STYLE_2D_ORDER: Style2DId[] = [
  "klaus",
  "kurzgesagt",
  "pop_comic",
  "indie_hilda",
];

export const STYLE_2D_THEMES: Record<Style2DId, Style2DTheme> = {
  klaus: {
    id: "klaus",
    index: 1,
    badgeTitle: "1 · KLAUS / 2D-МУЛЬТСЕРИАЛ",
    badgeSubtitle: "Чёткий контур героя + живописный безконтурный фон",
    skyStops: ["#6e79b8", "#e8a598", "#ffe4b8"],
    farTint: "#8d7ea8",
    farHighlight: "#dca9b3",
    wallCream: "#fce6cf",
    wallBlush: "#f4b9b8",
    wallMint: "#b9dfd2",
    wallShadow: "#5b4f7d",
    awningA: "#e36d78",
    awningB: "#fff4e4",
    windowGlow: "#ffeaac",
    windowFrame: "#8c5c6a",
    foliageLight: "#7cb88b",
    foliageDark: "#3e6263",
    trunk: "#6a4c57",
    sidewalkTop: "#ecd9c9",
    sidewalkBottom: "#c4a9b2",
    curbColor: "#a28496",
    roadColor: "#544c6b",
    shadowColor: "rgba(56, 38, 84, 0.36)",
    fgColor: "#332447",
    fgAccent: "#674b78",
    inkColor: "#1d1126",
    worldInkWidth: 4.5,
    midInkWidth: 0,
    sunbeams: true,
    grainAlpha: 0.03,
    halftone: false,
    hud: {
      cardBg: "rgba(29, 20, 44, 0.84)",
      cardBorder: "rgba(255, 224, 184, 0.42)",
      cardBorderWidth: 2,
      cardRadius: 24,
      cardShadow: "0 14px 36px rgba(24, 13, 42, 0.48)",
      cardText: "#fff9f0",
      cardMuted: "#d5c7e6",
      pillBg: "rgba(33, 23, 51, 0.78)",
      pillBorder: "rgba(255, 230, 198, 0.25)",
      pillActiveBg: "#248277",
      pillActiveText: "#ffffff",
      pillActiveBorder: "#6cf2d3",
      slotBlankBg: "rgba(108, 242, 211, 0.16)",
      slotBlankBorder: "#6cf2d3",
      slotFilledBg: "#27a592",
      slotFilledText: "#ffffff",
      subBg: "rgba(28, 18, 43, 0.84)",
      subText: "#fff7ec",
      subAccentBg: "#f5b841",
      subAccentText: "#1d1126",
      subStroke: "0 3px 0 rgba(20, 11, 34, 0.9)",
      subShadow: "0 10px 26px rgba(20, 10, 34, 0.45)",
      fontFamily: "'Avenir Next', 'Nunito', 'Inter', system-ui, sans-serif",
      backdropBlur: "blur(10px)",
    },
  },

  kurzgesagt: {
    id: "kurzgesagt",
    index: 2,
    badgeTitle: "2 · KURZGESAGT / EDITORIAL",
    badgeSubtitle: "Чистый безконтурный вектор, градиенты и мягкое зерно",
    skyStops: ["#1a2b5c", "#3a6b9c", "#ff9e7d"],
    farTint: "#31497d",
    farHighlight: "#5e7fb0",
    wallCream: "#ffebd2",
    wallBlush: "#ff7e82",
    wallMint: "#45c4b0",
    wallShadow: "#24345c",
    awningA: "#ff5c77",
    awningB: "#fff3d6",
    windowGlow: "#ffe270",
    windowFrame: "#2b3d6b",
    foliageLight: "#3ed6a4",
    foliageDark: "#14877d",
    trunk: "#2c3e6b",
    sidewalkTop: "#ffd8be",
    sidewalkBottom: "#f2a68d",
    curbColor: "#c96f74",
    roadColor: "#1d2a4d",
    shadowColor: "rgba(20, 29, 61, 0.34)",
    fgColor: "#162142",
    fgAccent: "#294278",
    inkColor: "#1c2340",
    worldInkWidth: 0,
    midInkWidth: 0,
    sunbeams: false,
    grainAlpha: 0.055,
    halftone: false,
    hud: {
      cardBg: "rgba(20, 31, 64, 0.92)",
      cardBorder: "rgba(69, 196, 176, 0.0)",
      cardBorderWidth: 0,
      cardRadius: 28,
      cardShadow: "0 18px 40px rgba(10, 17, 40, 0.42)",
      cardText: "#ffffff",
      cardMuted: "#9db4e0",
      pillBg: "rgba(26, 40, 82, 0.88)",
      pillBorder: "rgba(255, 255, 255, 0.0)",
      pillActiveBg: "#2cd4b2",
      pillActiveText: "#101b3b",
      pillActiveBorder: "transparent",
      slotBlankBg: "rgba(44, 212, 178, 0.18)",
      slotBlankBorder: "#2cd4b2",
      slotFilledBg: "#2cd4b2",
      slotFilledText: "#0f1a38",
      subBg: "rgba(20, 31, 64, 0.90)",
      subText: "#ffffff",
      subAccentBg: "#ff7e82",
      subAccentText: "#ffffff",
      subStroke: "none",
      subShadow: "0 12px 28px rgba(10, 17, 40, 0.38)",
      fontFamily: "'Futura', 'Avenir Next', 'Montserrat', system-ui, sans-serif",
      backdropBlur: "none",
    },
  },

  pop_comic: {
    id: "pop_comic",
    index: 3,
    badgeTitle: "3 · ПОП-КОМИКС / DUOLINGO",
    badgeSubtitle: "Контрастный минимализм, много воздуха и сочный контур",
    skyStops: ["#69d2ff", "#b5ecff", "#fff7db"],
    farTint: "#a2ddf8",
    farHighlight: "#d6f2ff",
    wallCream: "#fffaf0",
    wallBlush: "#ff8ba7",
    wallMint: "#6ce5c4",
    wallShadow: "#3d2f63",
    awningA: "#ff5964",
    awningB: "#ffffff",
    windowGlow: "#ffe761",
    windowFrame: "#1b1429",
    foliageLight: "#58cc02",
    foliageDark: "#2ea01b",
    trunk: "#8f563b",
    sidewalkTop: "#fff4dc",
    sidewalkBottom: "#f5dcb0",
    curbColor: "#d9b782",
    roadColor: "#505a7d",
    shadowColor: "rgba(27, 20, 41, 0.24)",
    fgColor: "#1b1429",
    fgAccent: "#ff5964",
    inkColor: "#1b1429",
    worldInkWidth: 6.0,
    midInkWidth: 4.0,
    sunbeams: false,
    grainAlpha: 0,
    halftone: true,
    hud: {
      cardBg: "#ffffff",
      cardBorder: "#1b1429",
      cardBorderWidth: 4.5,
      cardRadius: 24,
      cardShadow: "0 9px 0 #1b1429",
      cardText: "#1b1429",
      cardMuted: "#5e5673",
      pillBg: "#ffffff",
      pillBorder: "#1b1429",
      pillActiveBg: "#58cc02",
      pillActiveText: "#ffffff",
      pillActiveBorder: "#1b1429",
      slotBlankBg: "#e9fff0",
      slotBlankBorder: "#1b1429",
      slotFilledBg: "#58cc02",
      slotFilledText: "#ffffff",
      subBg: "#ffffff",
      subText: "#1b1429",
      subAccentBg: "#ffd43b",
      subAccentText: "#1b1429",
      subStroke: "none",
      subShadow: "0 7px 0 #1b1429",
      fontFamily: "'Fredoka', 'Nunito', 'Avenir Next', system-ui, sans-serif",
      backdropBlur: "none",
    },
  },

  indie_hilda: {
    id: "indie_hilda",
    index: 4,
    badgeTitle: "4 · ИНДИ / HILDA & GRAVITY FALLS",
    badgeSubtitle: "Тонкий цветной контур, тёплая палитра и уютные детали",
    skyStops: ["#5b7b8c", "#d99e82", "#f6d9a7"],
    farTint: "#7f8f8f",
    farHighlight: "#c4b6a1",
    wallCream: "#f3e2c7",
    wallBlush: "#d98b7c",
    wallMint: "#8eb5a3",
    wallShadow: "#6a4c5e",
    awningA: "#c45b4d",
    awningB: "#f5e8cf",
    windowGlow: "#f9d68b",
    windowFrame: "#543847",
    foliageLight: "#7fa872",
    foliageDark: "#456b58",
    trunk: "#694649",
    sidewalkTop: "#e6d2b5",
    sidewalkBottom: "#c4a98f",
    curbColor: "#8f7168",
    roadColor: "#574a57",
    shadowColor: "rgba(69, 44, 62, 0.30)",
    fgColor: "#3e2838",
    fgAccent: "#6b4757",
    inkColor: "#4a2f40",
    worldInkWidth: 3.0,
    midInkWidth: 2.2,
    sunbeams: true,
    grainAlpha: 0.045,
    halftone: false,
    hud: {
      cardBg: "#faf0de",
      cardBorder: "#4a2f40",
      cardBorderWidth: 3,
      cardRadius: 18,
      cardShadow: "0 8px 0 rgba(74, 47, 64, 0.35), 0 14px 28px rgba(45, 25, 38, 0.25)",
      cardText: "#3b2333",
      cardMuted: "#735364",
      pillBg: "#f5e6cc",
      pillBorder: "#4a2f40",
      pillActiveBg: "#3d7a6e",
      pillActiveText: "#fff8eb",
      pillActiveBorder: "#3b2333",
      slotBlankBg: "rgba(61, 122, 110, 0.14)",
      slotBlankBorder: "#3d7a6e",
      slotFilledBg: "#3d7a6e",
      slotFilledText: "#fff9ed",
      subBg: "#faf0de",
      subText: "#3b2333",
      subAccentBg: "#d97a4a",
      subAccentText: "#fffaf0",
      subStroke: "none",
      subShadow: "0 5px 0 rgba(74, 47, 64, 0.42)",
      fontFamily: "'Georgia', 'Palatino', 'Avenir Next', serif",
      backdropBlur: "none",
    },
  },
};

export type Cam2DState = {
  zoom: number;
  panX: number;
  panY: number;
  shakeX: number;
  shakeY: number;
  rollDeg: number;
};
