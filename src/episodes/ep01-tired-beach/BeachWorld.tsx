import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { applyKlausWorldShader } from "../../engine/klausShade";
import { NOINK } from "../../engine/ink";

export type BeachPhase = "hook" | "a1" | "a2" | "b1" | "b2" | "c1" | "outro";

type BeachWorldProps = {
  t: number;
  phase: BeachPhase;
  /** 0..1 tropical cocktail fill level (drains to 0 at B1 "drained", refills at Outro!) */
  cocktailLevel: number;
  /** 0..1 comedic rattle when cocktail hits empty in B1 */
  slurpShake: number;
  /** How many office coffee mugs have invaded the beach (0 -> 1 -> 3 -> 7!) */
  mugCount: number;
  /** 0..1 drop animation of towering "URGENT!" office folder stack slamming onto bamboo table in B1 */
  folderDropP: number;
  /** 0..1 pop-in of B2 "EMPTY / FUMES" car fuel gauge & rising cartoon fumes */
  fuelGaugeP: number;
  /** 0..1 pop-in of C1 "0% ENERGY / DEAD" flashing empty battery sign */
  deadBatteryP: number;
  /** Floating cartoon "Zzz" + dizzy stars above Alex's head in C1 before the boss ping */
  showZzz: boolean;
  /** Whether the smartphone is resting on the beach cooler stand (hidden while Alex holds it in the selfie hook!) */
  showTablePhone: boolean;
  /** 0..1 red boss notification popup on beach cooler smartphone during C1 */
  bossPingP: number;
  /** Whether the bamboo tiki torch is lit (B2 twilight / C1 3 AM night) */
  torchLit: boolean;
  /** 0..1 sideways scuttle progress of the little red beach crab */
  crabP: number;
  /** Whether the second coconut drink appears on the table (B2/C1/Outro) */
  showCoconut: boolean;
};

function makeSandTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#e8c488";
  ctx.fillRect(0, 0, 512, 512);
  // Subtle painterly wind ripples across golden sand
  for (let i = 0; i < 28; i++) {
    const y = i * 19;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(255, 240, 200, 0.24)" : "rgba(180, 134, 74, 0.18)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y - 10, 340, y + 10, 512, y);
    ctx.stroke();
  }
  // Tiny warm sand grain flecks (deterministic)
  for (let i = 0; i < 420; i++) {
    const x = (i * 97 + 19) % 512;
    const y = (i * 173 + 41) % 512;
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,248,225,0.35)" : "rgba(155,112,58,0.25)";
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeStripeTex(colA: string, colB: string, count = 8): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const sw = 512 / count;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fillRect(i * sw, 0, sw + 1, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBambooTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#c99a54";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    ctx.fillStyle = i % 2 === 0 ? "rgba(245,212,140,0.22)" : "rgba(115,78,34,0.20)";
    ctx.fillRect(x, 0, 26, 256);
    ctx.fillStyle = "rgba(68,42,18,0.45)";
    ctx.fillRect(x + 29, 0, 3, 256);
  }
  // Bamboo nodes
  for (const ny of [64, 192]) {
    ctx.fillStyle = "rgba(92,58,24,0.36)";
    ctx.fillRect(0, ny, 256, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function drawSkyCanvas(ctx: CanvasRenderingContext2D, phase: BeachPhase, t: number) {
  const w = 1024;
  const h = 512;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (phase === "hook" || phase === "a1") {
    g.addColorStop(0, "#1d8fe1");
    g.addColorStop(0.55, "#59c3f5");
    g.addColorStop(1, "#c8f2ff");
  } else if (phase === "a2") {
    g.addColorStop(0, "#249ce6");
    g.addColorStop(0.58, "#72d3f7");
    g.addColorStop(1, "#ffebc4");
  } else if (phase === "b1") {
    // Warm golden hour tropical sunset
    g.addColorStop(0, "#3b4280");
    g.addColorStop(0.42, "#c85a68");
    g.addColorStop(0.76, "#ff914d");
    g.addColorStop(1, "#ffe08a");
  } else if (phase === "b2") {
    // Rich violet-magenta twilight
    g.addColorStop(0, "#10173a");
    g.addColorStop(0.50, "#342a66");
    g.addColorStop(0.84, "#8a3f68");
    g.addColorStop(1, "#e6735c");
  } else if (phase === "c1") {
    // Deep starlit 3 AM tropical night
    g.addColorStop(0, "#05091a");
    g.addColorStop(0.60, "#0f1c42");
    g.addColorStop(1, "#1c2c59");
  } else {
    // Outro: fresh glowing golden sunrise
    g.addColorStop(0, "#2e7fd6");
    g.addColorStop(0.50, "#75c6f2");
    g.addColorStop(0.82, "#ffb978");
    g.addColorStop(1, "#fff0bd");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Sun or stars + crescent moon
  if (phase === "c1" || phase === "b2") {
    ctx.fillStyle = "rgba(255, 250, 224, 0.85)";
    for (let i = 0; i < 55; i++) {
      const sx = ((i * 137 + 41) % (w - 40)) + 20;
      const sy = ((i * 67 + 23) % 270) + 18;
      const r = i % 4 === 0 ? 3.2 : 1.8;
      const tw = 0.65 + 0.35 * Math.sin(t * 2.5 + i);
      ctx.globalAlpha = tw;
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.globalAlpha = 1;

    // Crescent moon
    ctx.fillStyle = "#fff1c2";
    ctx.beginPath();
    ctx.arc(730, 128, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = phase === "c1" ? "#0b1433" : "#212154";
    ctx.beginPath();
    ctx.arc(748, 118, 34, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sunX = phase === "b1" ? 512 : phase === "a2" ? 620 : phase === "outro" ? 512 : 340;
    const sunY = phase === "b1" ? 360 : phase === "outro" ? 345 : 155;
    const sunR = phase === "b1" || phase === "outro" ? 68 : 48;
    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 2.8);
    halo.addColorStop(0, "rgba(255, 246, 200, 0.92)");
    halo.addColorStop(0.45, "rgba(255, 210, 125, 0.36)");
    halo.addColorStop(1, "rgba(255, 190, 100, 0.0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff8dc";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft stylized painterly clouds drifting slowly across horizon
  const drift = (t * 8) % 1024;
  const cloudCol =
    phase === "c1"
      ? "rgba(56, 78, 130, 0.35)"
      : phase === "b2"
      ? "rgba(210, 110, 125, 0.42)"
      : phase === "b1"
      ? "rgba(255, 185, 135, 0.62)"
      : "rgba(255, 255, 255, 0.80)";
  ctx.fillStyle = cloudCol;
  const clouds = [
    [160, 195, 1.05],
    [480, 145, 0.85],
    [820, 210, 1.15],
  ];
  for (const [cx0, cy, sc] of clouds) {
    const cx = ((cx0 + drift) % (w + 220)) - 110;
    ctx.beginPath();
    ctx.arc(cx, cy, 34 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 34 * sc, cy - 12 * sc, 42 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 76 * sc, cy, 32 * sc, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant tropical volcanic island silhouette on left horizon
  ctx.fillStyle =
    phase === "c1"
      ? "#0b142e"
      : phase === "b2"
      ? "#2a244f"
      : phase === "b1"
      ? "#6e3e59"
      : "#3f87a6";
  ctx.beginPath();
  ctx.moveTo(60, h);
  ctx.quadraticCurveTo(175, h - 98, 285, h - 52);
  ctx.quadraticCurveTo(345, h - 30, 410, h);
  ctx.closePath();
  ctx.fill();
}

function drawOceanCanvas(ctx: CanvasRenderingContext2D, phase: BeachPhase, t: number) {
  const w = 512;
  const h = 512;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (phase === "hook" || phase === "a1" || phase === "a2") {
    g.addColorStop(0, "#0b6e99");
    g.addColorStop(0.55, "#15aabf");
    g.addColorStop(1, "#5ce1e6");
  } else if (phase === "b1") {
    g.addColorStop(0, "#3b3a6e");
    g.addColorStop(0.5, "#9c4d68");
    g.addColorStop(1, "#e8925a");
  } else if (phase === "b2") {
    g.addColorStop(0, "#0d1a42");
    g.addColorStop(0.55, "#233c70");
    g.addColorStop(1, "#4c5b8c");
  } else if (phase === "c1") {
    g.addColorStop(0, "#060e26");
    g.addColorStop(0.6, "#0d214a");
    g.addColorStop(1, "#183966");
  } else {
    g.addColorStop(0, "#107ba8");
    g.addColorStop(0.55, "#24b8c9");
    g.addColorStop(1, "#79e3df");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Shimmering animated water wave glints
  const glintCol =
    phase === "b1" || phase === "outro"
      ? "rgba(255, 224, 145, 0.45)"
      : phase === "c1" || phase === "b2"
      ? "rgba(180, 215, 255, 0.28)"
      : "rgba(255, 255, 255, 0.36)";
  ctx.fillStyle = glintCol;
  for (let i = 0; i < 48; i++) {
    const row = i % 16;
    const y = 26 + row * 30;
    const baseX = ((i * 113 + row * 37) % 440) + 16;
    const x = baseX + Math.sin(t * 1.8 + i) * 14;
    const len = 32 + (i % 4) * 16;
    ctx.fillRect(x, y, len, 4);
  }
}

function drawBeachPhoneScreen(
  ctx: CanvasRenderingContext2D,
  phase: BeachPhase,
  bossPingP: number,
  t: number
) {
  const w = 256;
  const h = 420;

  if (phase === "c1" && bossPingP > 0.05) {
    // Dramatic vivid RED incoming boss alert!
    const pulse = 0.85 + 0.15 * Math.sin(t * 16);
    ctx.fillStyle = "#2b060c";
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = `rgba(235, 36, 48, ${pulse.toFixed(2)})`;
    ctx.fillRect(14, 48, w - 28, 320);

    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 7;
    ctx.strokeRect(18, 52, w - 36, 312);

    ctx.fillStyle = "#fff5f5";
    ctx.font = "900 22px Arial Black, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("INCOMING • 3 AM", w / 2, 112);

    ctx.fillStyle = "#ffe24a";
    ctx.font = "900 32px Arial Black, sans-serif";
    ctx.fillText("BOSS:", w / 2, 182);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 28px Arial Black, sans-serif";
    ctx.fillText("Quick call?", w / 2, 232);

    // Accept / Decline circles
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(78, 312, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#991b1b";
    ctx.beginPath();
    ctx.arc(178, 312, 24, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Calm sunny Vacation Mode screen
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#0f4c5c");
  g.addColorStop(1, "#1e8899");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(18, 56, w - 36, 290);

  ctx.fillStyle = "#ffe24a";
  ctx.font = "900 24px Arial Black, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("VACATION", w / 2, 146);
  ctx.fillText("MODE", w / 2, 182);

  ctx.fillStyle = "#d9fbff";
  ctx.font = "700 18px sans-serif";
  ctx.fillText("Do Not Disturb", w / 2, 236);

  // Stylized tiny sun icon on screen
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(w / 2, 294, 24, 0, Math.PI * 2);
  ctx.fill();
}

function makeUrgentNoteTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffe24a";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#1d1126";
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.fillStyle = "#d62828";
  ctx.font = "900 44px Arial Black, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("URGENT!", 128, 118);
  ctx.fillStyle = "#1d1126";
  ctx.font = "900 28px Arial Black, sans-serif";
  ctx.fillText("DUE 6 PM", 128, 174);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawFuelGaugeCanvas(ctx: CanvasRenderingContext2D, t: number) {
  const w = 320;
  const h = 240;
  ctx.fillStyle = "#141826";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Semicircular fuel arc
  const cx = 160;
  const cy = 158;
  const r = 92;
  ctx.lineWidth = 18;
  ctx.lineCap = "round";
  // Red EMPTY zone
  ctx.strokeStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, Math.PI * 1.28);
  ctx.stroke();
  // Gray remaining track
  ctx.strokeStyle = "#475569";
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.32, Math.PI * 2.0);
  ctx.stroke();

  // E & F labels
  ctx.fillStyle = "#ff4d4d";
  ctx.font = "900 34px Arial Black, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("E", 52, 168);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText("F", 268, 168);

  // Trembling needle pegged on EMPTY (left!)
  const jitter = Math.sin(t * 28) * 0.055;
  const ang = Math.PI + 0.08 + jitter;
  ctx.strokeStyle = "#ffe24a";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * 78, cy + Math.sin(ang) * 78);
  ctx.stroke();
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  // Blinking red fuel warning icon + caption
  const blink = Math.sin(t * 10) > -0.2;
  ctx.fillStyle = blink ? "#ff3b3b" : "#5c1616";
  ctx.beginPath();
  ctx.arc(cx, 114, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffe24a";
  ctx.font = "900 28px Arial Black, sans-serif";
  ctx.fillText("EMPTY • FUMES!", cx, 214);
}

function drawDeadBatteryCanvas(ctx: CanvasRenderingContext2D, t: number) {
  const w = 320;
  const h = 240;
  const pulse = Math.sin(t * 11) > -0.15;
  ctx.fillStyle = "#1a0a14";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = pulse ? "#ff3b3b" : "#881337";
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Battery shell
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 10;
  ctx.strokeRect(48, 42, 206, 98);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(256, 70, 18, 42);

  // Blinking tiny red 0% sliver
  if (pulse) {
    ctx.fillStyle = "#ff3333";
    ctx.fillRect(62, 56, 22, 70);
  }

  // Big bold "0%" inside battery
  ctx.fillStyle = "#ffe24a";
  ctx.font = "900 54px Arial Black, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("0%", 160, 110);

  // Footer
  ctx.fillStyle = "#ff5c5c";
  ctx.font = "900 26px Arial Black, sans-serif";
  ctx.fillText("DEAD ON MY FEET", 160, 198);
}

function drawZzzCanvas(ctx: CanvasRenderingContext2D, t: number) {
  const w = 320;
  const h = 180;
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";

  const items = [
    { txt: "Z", x: 105, y: 128, sz: 44, ph: 0.0 },
    { txt: "z", x: 168, y: 92, sz: 54, ph: 1.2 },
    { txt: "Z", x: 235, y: 64, sz: 62, ph: 2.4 },
  ];
  for (const it of items) {
    const dy = Math.sin(t * 3.4 + it.ph) * 10;
    ctx.font = `900 ${it.sz}px Arial Black, sans-serif`;
    ctx.strokeStyle = "#1d1126";
    ctx.lineWidth = 10;
    ctx.strokeText(it.txt, it.x, it.y + dy);
    ctx.fillStyle = "#ffe24a";
    ctx.fillText(it.txt, it.x, it.y + dy);
  }
}

export const BeachWorld: React.FC<BeachWorldProps> = ({
  t,
  phase,
  cocktailLevel,
  slurpShake,
  mugCount,
  folderDropP,
  fuelGaugeP,
  deadBatteryP,
  showZzz,
  showTablePhone,
  bossPingP,
  torchLit,
  crabP,
  showCoconut,
}) => {
  const mats = useMemo(() => {
    const sandTex = makeSandTex();
    const umbrellaTex = makeStripeTex("#e63946", "#fff5e4", 10);
    const towelTex = makeStripeTex("#1ab2c4", "#fff8ec", 8);
    const bambooTex = makeBambooTex();

    const sandMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.94, metalness: 0.0 })
    );
    const woodMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#b57d47", roughness: 0.85 })
    );
    const bambooMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ map: bambooTex, roughness: 0.82 })
    );
    const towelMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ map: towelTex, roughness: 0.90 })
    );
    const umbrellaMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({
        map: umbrellaTex,
        roughness: 0.78,
        side: THREE.DoubleSide,
      })
    );
    const poleMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#e8dfc8", roughness: 0.55 })
    );
    const palmTrunkMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#8c5c38", roughness: 0.90 })
    );
    const palmLeafMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({
        color: "#2d8a4e",
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const coconutMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#5c3820", roughness: 0.88 })
    );
    const coolerMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#19a7b8", roughness: 0.55 })
    );
    const coolerLidMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#f7f1e3", roughness: 0.52 })
    );
    const glassMat = new THREE.MeshStandardMaterial({
      color: "#d9f6ff",
      transparent: true,
      opacity: 0.36,
      roughness: 0.15,
      metalness: 0.08,
    });
    const drinkMat = new THREE.MeshStandardMaterial({
      color: "#ff7b3b",
      emissive: new THREE.Color("#ff9947"),
      emissiveIntensity: 0.25,
      roughness: 0.25,
    });
    const limeMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#65c43b", roughness: 0.65 })
    );
    const strawMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#ff477e", roughness: 0.45 })
    );
    const miniUmbrellaMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#ffd166", roughness: 0.55, side: THREE.DoubleSide })
    );
    const phoneBodyMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#1f2433", roughness: 0.42 })
    );
    const crabMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#e63946", roughness: 0.55 })
    );
    const foamMat = new THREE.MeshBasicMaterial({
      color: "#eefcff",
      transparent: true,
      opacity: 0.72,
    });
    const flameOuterMat = new THREE.MeshStandardMaterial({
      color: "#ff7b1c",
      emissive: new THREE.Color("#ff6a00"),
      emissiveIntensity: 1.55,
      roughness: 0.3,
    });
    const flameInnerMat = new THREE.MeshStandardMaterial({
      color: "#fff099",
      emissive: new THREE.Color("#ffe066"),
      emissiveIntensity: 1.75,
      roughness: 0.2,
    });

    // Dynamic canvases
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const skyCtx = skyCanvas.getContext("2d")!;
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false });

    const oceanCanvas = document.createElement("canvas");
    oceanCanvas.width = 512;
    oceanCanvas.height = 512;
    const oceanCtx = oceanCanvas.getContext("2d")!;
    const oceanTex = new THREE.CanvasTexture(oceanCanvas);
    oceanTex.colorSpace = THREE.SRGBColorSpace;
    const oceanMat = new THREE.MeshStandardMaterial({
      map: oceanTex,
      emissiveMap: oceanTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.42,
      roughness: 0.32,
      metalness: 0.08,
    });

    const phoneCanvas = document.createElement("canvas");
    phoneCanvas.width = 256;
    phoneCanvas.height = 420;
    const phoneCtx = phoneCanvas.getContext("2d")!;
    const phoneTex = new THREE.CanvasTexture(phoneCanvas);
    phoneTex.colorSpace = THREE.SRGBColorSpace;
    const phoneScreenMat = new THREE.MeshStandardMaterial({
      map: phoneTex,
      emissiveMap: phoneTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.62,
      roughness: 0.22,
    });

    // Word-connected mnemonic materials (mugs, folders, urgent sticky, fuel gauge, 0% battery, Zzz!)
    const mugWhiteMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#f6efe4", roughness: 0.45 })
    );
    const mugAccentMat = applyKlausWorldShader(
      new THREE.MeshStandardMaterial({ color: "#d64545", roughness: 0.5 })
    );
    const coffeeMat = new THREE.MeshStandardMaterial({ color: "#2d180e", roughness: 0.25 });
    const folderColors = ["#e8be72", "#d9534f", "#385a8c", "#4d8c68", "#f0e5d1", "#d98236"];
    const folderMats = folderColors.map((hex) =>
      applyKlausWorldShader(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82 }))
    );
    const urgentTex = makeUrgentNoteTex();
    const urgentMat = new THREE.MeshStandardMaterial({ map: urgentTex, roughness: 0.72 });

    const gaugeCanvas = document.createElement("canvas");
    gaugeCanvas.width = 320;
    gaugeCanvas.height = 240;
    const gaugeCtx = gaugeCanvas.getContext("2d")!;
    const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
    gaugeTex.colorSpace = THREE.SRGBColorSpace;
    const gaugeMat = new THREE.MeshStandardMaterial({
      map: gaugeTex,
      emissiveMap: gaugeTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.48,
      roughness: 0.35,
    });

    const battCanvas = document.createElement("canvas");
    battCanvas.width = 320;
    battCanvas.height = 240;
    const battCtx = battCanvas.getContext("2d")!;
    const battTex = new THREE.CanvasTexture(battCanvas);
    battTex.colorSpace = THREE.SRGBColorSpace;
    const battMat = new THREE.MeshStandardMaterial({
      map: battTex,
      emissiveMap: battTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.52,
      roughness: 0.35,
    });

    const zzzCanvas = document.createElement("canvas");
    zzzCanvas.width = 320;
    zzzCanvas.height = 180;
    const zzzCtx = zzzCanvas.getContext("2d")!;
    const zzzTex = new THREE.CanvasTexture(zzzCanvas);
    zzzTex.colorSpace = THREE.SRGBColorSpace;
    const zzzMat = new THREE.MeshBasicMaterial({
      map: zzzTex,
      transparent: true,
      depthWrite: false,
    });

    const fumeMat = new THREE.MeshBasicMaterial({
      color: "#cbd5e1",
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const steamMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    return {
      sandTex,
      umbrellaTex,
      towelTex,
      bambooTex,
      sandMat,
      woodMat,
      bambooMat,
      towelMat,
      umbrellaMat,
      poleMat,
      palmTrunkMat,
      palmLeafMat,
      coconutMat,
      coolerMat,
      coolerLidMat,
      glassMat,
      drinkMat,
      limeMat,
      strawMat,
      miniUmbrellaMat,
      phoneBodyMat,
      crabMat,
      foamMat,
      flameOuterMat,
      flameInnerMat,
      skyCtx,
      skyTex,
      skyMat,
      oceanCtx,
      oceanTex,
      oceanMat,
      phoneCtx,
      phoneTex,
      phoneScreenMat,
      mugWhiteMat,
      mugAccentMat,
      coffeeMat,
      folderMats,
      urgentTex,
      urgentMat,
      gaugeCtx,
      gaugeTex,
      gaugeMat,
      battCtx,
      battTex,
      battMat,
      zzzCtx,
      zzzTex,
      zzzMat,
      fumeMat,
      steamMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      mats.sandTex.dispose();
      mats.umbrellaTex.dispose();
      mats.towelTex.dispose();
      mats.bambooTex.dispose();
      mats.skyTex.dispose();
      mats.oceanTex.dispose();
      mats.phoneTex.dispose();
      mats.urgentTex.dispose();
      mats.gaugeTex.dispose();
      mats.battTex.dispose();
      mats.zzzTex.dispose();
      mats.folderMats.forEach((m) => m.dispose());
      Object.values(mats).forEach((m) => {
        if (m instanceof THREE.Material) m.dispose();
      });
    };
  }, [mats]);

  // Synchronous per-frame canvas updates (Remotion-deterministic)
  drawSkyCanvas(mats.skyCtx, phase, t);
  mats.skyTex.needsUpdate = true;

  drawOceanCanvas(mats.oceanCtx, phase, t);
  mats.oceanTex.needsUpdate = true;

  drawBeachPhoneScreen(mats.phoneCtx, phase, bossPingP, t);
  mats.phoneTex.needsUpdate = true;
  mats.phoneScreenMat.emissiveIntensity = phase === "c1" && bossPingP > 0.1 ? 0.50 : 0.42;

  if (fuelGaugeP > 0.01) {
    drawFuelGaugeCanvas(mats.gaugeCtx, t);
    mats.gaugeTex.needsUpdate = true;
  }
  if (deadBatteryP > 0.01) {
    drawDeadBatteryCanvas(mats.battCtx, t);
    mats.battTex.needsUpdate = true;
  }
  if (showZzz) {
    drawZzzCanvas(mats.zzzCtx, t);
    mats.zzzTex.needsUpdate = true;
  }

  // Gentle surf & palm sway
  const surfZ = -2.35 + Math.sin(t * 1.45) * 0.28;
  const palmSway = Math.sin(t * 1.35) * 0.045;
  const flameScale = torchLit ? 0.92 + 0.18 * Math.sin(t * 17.0) : 0;

  // Cocktail drink fill height & B1 empty-slurp rattle
  const drinkH = Math.max(0.008, cocktailLevel * 0.24);
  const rattleX = slurpShake > 0 ? Math.sin(t * 48) * 0.016 * slurpShake : 0;
  const rattleRot = slurpShake > 0 ? Math.sin(t * 44) * 0.09 * slurpShake : 0;

  // Deterministic floating sun motes / twilight fireflies
  const motes = useMemo(() => {
    const arr: { x: number; y: number; z: number; s: number; ph: number }[] = [];
    for (let i = 0; i < 24; i++) {
      arr.push({
        x: ((i * 73) % 44) * 0.1 - 2.2,
        y: 0.45 + ((i * 41) % 24) * 0.1,
        z: -1.4 + ((i * 29) % 22) * 0.1,
        s: 0.014 + (i % 3) * 0.005,
        ph: i * 1.1,
      });
    }
    return arr;
  }, []);

  // Crab scuttling across the sandy foreground in B1/B2
  const crabVisible = crabP > 0.01 && crabP < 0.99;
  const crabX = -1.6 + crabP * 3.2;
  const crabBob = Math.abs(Math.sin(t * 14)) * 0.025;

  return (
    <group>
      {/* Distant Sky Backdrop (sun/moon/clouds/volcanic island) */}
      <mesh position={[0, 4.4, -20]} material={mats.skyMat}>
        <planeGeometry args={[42, 20]} />
      </mesh>

      {/* Animated Turquoise Ocean Surface (cleanly recessed below sand at y = -0.06, zero coplanar z-fight!) */}
      <mesh
        position={[0, -0.06, -11.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.oceanMat}
      >
        <planeGeometry args={[36, 18.8]} />
      </mesh>

      {/* Rolling White Shoreline Surf Foam Strip */}
      <mesh
        position={[0, 0.014, surfZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.foamMat}
      >
        <planeGeometry args={[20, 0.55]} />
      </mesh>

      {/* Golden Sandy Beach Floor (stops cleanly at z = -2.25) */}
      <mesh
        position={[0, 0, 2.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.sandMat}
      >
        <planeGeometry args={[20, 8.9]} />
      </mesh>

      {/* Soft Curved Sand Dune Rise on Left & Right Edges */}
      <mesh position={[-3.2, -0.35, -0.6]} scale={[1.8, 0.55, 1.5]} receiveShadow material={mats.sandMat}>
        <sphereGeometry args={[1.4, 24, 16]} />
      </mesh>
      <mesh position={[3.4, -0.32, -0.8]} scale={[1.9, 0.52, 1.5]} receiveShadow material={mats.sandMat}>
        <sphereGeometry args={[1.4, 24, 16]} />
      </mesh>

      {/* Cozy Wooden Slatted Beach Lounge Chair + Striped Turquoise Towel (cleanly behind Alex at z = -0.82!) */}
      <group position={[0.02, 0, -0.82]} rotation={[0, 0.14, 0]}>
        {/* Frame legs */}
        <mesh position={[-0.42, 0.20, 0.24]} castShadow receiveShadow material={mats.woodMat}>
          <boxGeometry args={[0.07, 0.40, 0.07]} />
        </mesh>
        <mesh position={[0.42, 0.20, 0.24]} castShadow receiveShadow material={mats.woodMat}>
          <boxGeometry args={[0.07, 0.40, 0.07]} />
        </mesh>
        <mesh position={[-0.42, 0.20, -0.42]} castShadow receiveShadow material={mats.woodMat}>
          <boxGeometry args={[0.07, 0.40, 0.07]} />
        </mesh>
        <mesh position={[0.42, 0.20, -0.42]} castShadow receiveShadow material={mats.woodMat}>
          <boxGeometry args={[0.07, 0.40, 0.07]} />
        </mesh>
        {/* Seat base + reclined wooden backrest */}
        <mesh position={[0, 0.40, -0.06]} castShadow receiveShadow material={mats.woodMat}>
          <boxGeometry args={[0.96, 0.08, 0.86]} />
        </mesh>
        <mesh
          position={[0, 0.88, -0.52]}
          rotation={[-0.36, 0, 0]}
          castShadow
          receiveShadow
          material={mats.woodMat}
        >
          <boxGeometry args={[0.96, 1.04, 0.08]} />
        </mesh>
        {/* Plush Striped Turquoise Beach Towel Cushion */}
        <mesh position={[0, 0.46, -0.04]} castShadow receiveShadow material={mats.towelMat}>
          <boxGeometry args={[0.84, 0.06, 0.78]} />
        </mesh>
        <mesh
          position={[0, 0.90, -0.46]}
          rotation={[-0.36, 0, 0]}
          castShadow
          receiveShadow
          material={mats.towelMat}
        >
          <boxGeometry args={[0.84, 0.94, 0.06]} />
        </mesh>
      </group>

      {/* Cheerful Red & Cream Striped Beach Umbrella (back-right framing!) */}
      <group position={[1.45, 0, -1.25]} rotation={[0.08, -0.2, 0.16]}>
        <mesh position={[0, 1.38, 0]} castShadow material={mats.poleMat}>
          <cylinderGeometry args={[0.038, 0.042, 2.8, 12]} />
        </mesh>
        <mesh position={[0, 2.55, 0]} castShadow material={mats.umbrellaMat}>
          <coneGeometry args={[1.55, 0.56, 12, 1, true]} />
        </mesh>
        <mesh position={[0, 2.86, 0]} material={mats.poleMat}>
          <sphereGeometry args={[0.06, 10, 10]} />
        </mesh>
      </group>

      {/* Stylized Curved Tropical Palm Tree (back-left framing with swaying fronds!) */}
      <group position={[-1.75, 0, -1.75]} rotation={[0, 0.35, -0.14]}>
        {[0, 1, 2, 3, 4, 5, 6].map((seg) => (
          <mesh
            key={seg}
            position={[Math.pow(seg, 1.55) * 0.045, 0.25 + seg * 0.44, 0]}
            rotation={[0, 0, -seg * 0.055]}
            castShadow
            material={mats.palmTrunkMat}
          >
            <cylinderGeometry args={[0.13 - seg * 0.008, 0.16 - seg * 0.008, 0.48, 10]} />
          </mesh>
        ))}
        {/* Palm Crown + Coconuts + 6 Arching Fronds */}
        <group position={[0.92, 3.18, 0]} rotation={[0, 0, palmSway]}>
          {[
            [-0.14, -0.14, 0.08],
            [0.12, -0.16, 0.10],
            [0.0, -0.18, -0.12],
          ].map(([cx, cy, cz], ci) => (
            <mesh key={ci} position={[cx, cy, cz]} castShadow material={mats.coconutMat}>
              <sphereGeometry args={[0.11, 10, 10]} />
            </mesh>
          ))}
          {[0, 1, 2, 3, 4, 5].map((fi) => {
            const ang = (fi / 6) * Math.PI * 2 + 0.3;
            return (
              <group key={fi} rotation={[0, ang, 0]}>
                <mesh
                  position={[0.68, 0.08, 0]}
                  rotation={[0, 0, -0.22 + Math.sin(t * 1.6 + fi) * 0.04]}
                  castShadow
                  material={mats.palmLeafMat}
                >
                  <boxGeometry args={[1.38, 0.04, 0.34]} />
                </mesh>
                <mesh
                  position={[1.48, -0.26, 0]}
                  rotation={[0, 0, -0.68 + Math.sin(t * 1.6 + fi) * 0.05]}
                  castShadow
                  material={mats.palmLeafMat}
                >
                  <boxGeometry args={[0.85, 0.035, 0.24]} />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>

      {/* Bamboo Beach Side Table (foreground-left: keeps cocktail & B1 folders both 100% in-frame with zero overlap!) */}
      <group position={[-0.38, 0, 0.26]}>
        {/* Bamboo legs */}
        {[
          [-0.28, -0.16],
          [0.28, -0.16],
          [-0.28, 0.16],
          [0.28, 0.16],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.36, lz]} castShadow receiveShadow material={mats.bambooMat}>
            <cylinderGeometry args={[0.028, 0.032, 0.72, 10]} />
          </mesh>
        ))}
        {/* Bamboo tabletop */}
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow material={mats.bambooMat}>
          <boxGeometry args={[0.74, 0.06, 0.48]} />
        </mesh>

        {/* Tall Tropical Cocktail Glass on LEFT side of table (world x = -0.50: always in-frame, zero folder overlap!) */}
        <group position={[-0.12 + rattleX, 0.75, 0.08]} rotation={[0, 0, rattleRot]}>
          {/* Glass base & body */}
          <mesh position={[0, 0.015, 0]} material={mats.glassMat}>
            <cylinderGeometry args={[0.064, 0.064, 0.03, 16]} />
          </mesh>
          <mesh position={[0, 0.16, 0]} castShadow material={mats.glassMat}>
            <cylinderGeometry args={[0.082, 0.058, 0.28, 16]} />
          </mesh>
          {/* Animated Tropical Sunrise Liquid inside glass */}
          {cocktailLevel > 0.01 && (
            <mesh position={[0, 0.035 + drinkH * 0.5, 0]} material={mats.drinkMat}>
              <cylinderGeometry
                args={[0.056 + cocktailLevel * 0.020, 0.054, drinkH, 16]}
              />
            </mesh>
          )}
          {/* Pink Drinking Straw */}
          <mesh position={[-0.03, 0.22, 0]} rotation={[0, 0, 0.22]} material={mats.strawMat}>
            <cylinderGeometry args={[0.010, 0.010, 0.36, 8]} />
          </mesh>
          {/* Green Lime Wheel on rim */}
          <mesh position={[0.078, 0.29, 0.01]} rotation={[0, 0.3, 0.5]} material={mats.limeMat}>
            <cylinderGeometry args={[0.042, 0.042, 0.014, 14]} />
          </mesh>
          {/* Mini Paper Cocktail Umbrella (angled left away from folder pile!) */}
          <group position={[-0.025, 0.31, -0.02]} rotation={[0.1, 0, 0.32]}>
            <mesh position={[0, -0.04, 0]} material={mats.woodMat}>
              <cylinderGeometry args={[0.005, 0.005, 0.22, 6]} />
            </mesh>
            <mesh position={[0, 0.06, 0]} material={mats.miniUmbrellaMat}>
              <coneGeometry args={[0.090, 0.045, 10, 1, true]} />
            </mesh>
          </group>
        </group>

        {/* Second Coconut Drink appears in B2/Outro on far-left rear corner */}
        {showCoconut && (
          <group position={[-0.24, 0.85, -0.10]}>
            <mesh castShadow material={mats.coconutMat}>
              <sphereGeometry args={[0.095, 14, 12]} />
            </mesh>
            <mesh position={[0.02, 0.11, 0]} rotation={[0, 0, -0.25]} material={mats.strawMat}>
              <cylinderGeometry args={[0.009, 0.009, 0.20, 8]} />
            </mesh>
          </group>
        )}

        {/* B1 ONLY ("manager drops another stack of files"): Cleanly placed on RIGHT side of table (world x = -0.18, 0.12m clear of cocktail!) */}
        {folderDropP > 0.01 && (() => {
          const p = Math.min(1, folderDropP);
          const dropY =
            p < 0.82
              ? 2.45 * Math.pow(1 - p / 0.82, 2)
              : Math.sin(((p - 0.82) / 0.18) * Math.PI) * 0.08;
          return (
            <group position={[0.20, 0.76 + dropY, -0.07]} rotation={[0, 0.18, 0]}>
              {mats.folderMats.map((fMat, fi) => (
                <mesh
                  key={fi}
                  position={[((fi % 3) - 1) * 0.012, fi * 0.050, ((fi % 2) - 0.5) * 0.012]}
                  rotation={[0, (fi - 2.5) * 0.09, 0]}
                  castShadow
                  receiveShadow
                  material={fMat}
                >
                  <boxGeometry args={[0.25, 0.046, 0.20]} />
                </mesh>
              ))}
              {/* Bright Yellow "URGENT! DUE 6 PM" Sticky Note facing camera on front of pile */}
              <mesh
                position={[0.02, 0.18, 0.115]}
                rotation={[0, 0.12, -0.05]}
                material={mats.urgentMat}
              >
                <planeGeometry args={[0.18, 0.18]} />
              </mesh>
            </group>
          );
        })()}
      </group>

      {/* Word-Connected Coffee Mugs (STRICTLY only in sections mentioning coffee: A1=1, A2=3, B2=7!) */}
      {mugCount > 0 && (() => {
        const mugSpecs: { pos: [number, number, number]; rot: [number, number, number]; filled: boolean; steam?: boolean }[] = [
          // #1: A1 ("first coffee of the day") cleanly on right side of bamboo table!
          { pos: [-0.26, 0.81, 0.34], rot: [0, 0.4, 0], filled: phase === "a1" || phase === "a2", steam: phase === "a1" },
          // #2 & #3: A2 ("three coffees deep")
          { pos: [-0.42, 0.81, 0.40], rot: [0, -0.6, 0], filled: phase === "a2" },
          { pos: [0.22, 0.74, 0.44], rot: [0, 0.9, 0], filled: phase === "a2" },
          // #4, #5, #6, #7: B2 ("seven empty mugs")
          { pos: [-0.26, 0.94, 0.34], rot: [0.12, 1.2, 0.15], filled: false },
          { pos: [-0.42, 0.94, 0.40], rot: [-0.08, -0.5, -0.12], filled: false },
          { pos: [-0.26, 0.81, 0.16], rot: [0, 0.2, 0], filled: false },
          { pos: [0.18, 0.72, 0.26], rot: [Math.PI / 2, 0.3, 0.5], filled: false },
        ];
        return (
          <group>
            {mugSpecs.slice(0, mugCount).map((m, mi) => (
              <group key={mi} position={m.pos} rotation={m.rot}>
                <mesh castShadow receiveShadow material={mats.mugWhiteMat}>
                  <cylinderGeometry args={[0.055, 0.048, 0.12, 14]} />
                </mesh>
                {/* Decorative red coffee-mug band */}
                <mesh position={[0, -0.015, 0]} material={mats.mugAccentMat}>
                  <cylinderGeometry args={[0.056, 0.053, 0.028, 14]} />
                </mesh>
                {/* Handle */}
                <mesh position={[0.058, 0, 0]} rotation={[0, 0, 0]} material={mats.mugWhiteMat}>
                  <torusGeometry args={[0.032, 0.009, 8, 12, Math.PI]} />
                </mesh>
                {/* Dark coffee inside when filled */}
                {m.filled && (
                  <mesh position={[0, 0.056, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.coffeeMat}>
                    <circleGeometry args={[0.046, 12]} />
                  </mesh>
                )}
                {/* Soft rising hot coffee steam on Mug #1 in A1 */}
                {m.steam &&
                  [0, 1, 2].map((si) => {
                    const cyc = ((t * 0.9 + si * 0.33) % 1);
                    return (
                      <mesh
                        key={si}
                        position={[Math.sin(t * 3 + si) * 0.025, 0.10 + cyc * 0.24, 0]}
                        scale={[1 + cyc * 0.8, 1 + cyc * 0.8, 1]}
                        material={mats.steamMat}
                        layers={NOINK}
                      >
                        <sphereGeometry args={[0.022 * (1 - cyc * 0.6), 8, 8]} />
                      </mesh>
                    );
                  })}
              </group>
            ))}
          </group>
        );
      })()}

      {/* B2 ("RUNNING ON FUMES"): Stylized 3D Car Fuel Gauge Signpost ("E" EMPTY) + Rising Cartoon Fume Puffs! */}
      {fuelGaugeP > 0.01 && (
        <group
          position={[-0.56, 0, -0.78]}
          rotation={[0, 0.22, 0]}
          scale={[fuelGaugeP, fuelGaugeP, fuelGaugeP]}
        >
          {/* Wooden beach signpost pole */}
          <mesh position={[0, 0.74, 0]} castShadow material={mats.woodMat}>
            <cylinderGeometry args={[0.026, 0.030, 1.48, 10]} />
          </mesh>
          {/* Dashboard gauge board */}
          <mesh position={[0, 1.48, 0]} castShadow material={mats.phoneBodyMat}>
            <boxGeometry args={[0.48, 0.36, 0.042]} />
          </mesh>
          <mesh position={[0, 1.48, 0.026]} material={mats.gaugeMat}>
            <planeGeometry args={[0.44, 0.32]} />
          </mesh>
          {/* Soft rising cartoon exhaust "fumes" drifting up from empty tank! */}
          {[0, 1, 2, 3, 4].map((fi) => {
            const cyc = (t * 0.55 + fi * 0.2) % 1;
            const fx = Math.sin(t * 2.2 + fi * 1.4) * 0.09 + (fi - 2) * 0.035;
            const fy = 1.68 + cyc * 0.46;
            const r = 0.042 + cyc * 0.050;
            return (
              <mesh
                key={fi}
                position={[fx, fy, 0.04]}
                scale={[1.2, 0.9, 1]}
                material={mats.fumeMat}
                layers={NOINK}
              >
                <sphereGeometry args={[r * (1 - cyc * 0.45), 10, 8]} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* C1 ("DEAD ON MY FEET"): Flashing 3D "0% ENERGY / DEAD" Empty Battery Post Sign! */}
      {deadBatteryP > 0.01 && (
        <group
          position={[-0.56, 0, -0.78]}
          rotation={[0, 0.22, 0]}
          scale={[deadBatteryP, deadBatteryP, deadBatteryP]}
        >
          <mesh position={[0, 0.74, 0]} castShadow material={mats.woodMat}>
            <cylinderGeometry args={[0.026, 0.030, 1.48, 10]} />
          </mesh>
          <mesh position={[0, 1.48, 0]} castShadow material={mats.phoneBodyMat}>
            <boxGeometry args={[0.48, 0.36, 0.042]} />
          </mesh>
          <mesh position={[0, 1.48, 0.026]} material={mats.battMat}>
            <planeGeometry args={[0.44, 0.32]} />
          </mesh>
        </group>
      )}

      {/* C1 Pre-Ping Comic Floating "Z z Z" Above Alex's Head ("barely sit upright") */}
      {showZzz && (
        <mesh position={[0.16, 1.90, -0.34]} material={mats.zzzMat} layers={NOINK}>
          <planeGeometry args={[0.58, 0.32]} />
        </mesh>
      )}

      {/* Retro Turquoise Beach Cooler (foreground-right, framed cleanly inside 9:16!) + Upright Smartphone */}
      <group position={[0.45, 0, 0.30]} rotation={[0, -0.36, 0]}>
        <mesh position={[0, 0.31, 0]} castShadow receiveShadow material={mats.coolerMat}>
          <boxGeometry args={[0.52, 0.62, 0.38]} />
        </mesh>
        <mesh position={[0, 0.64, 0]} castShadow receiveShadow material={mats.coolerLidMat}>
          <boxGeometry args={[0.56, 0.08, 0.42]} />
        </mesh>

        {/* Upright Beach Smartphone on Stand (hidden while Alex holds it in the selfie hook!) */}
        {showTablePhone && (
          <group position={[-0.04, 0.84, 0.02]} rotation={[-0.14, -0.18, 0]}>
            <mesh castShadow material={mats.phoneBodyMat}>
              <boxGeometry args={[0.24, 0.36, 0.032]} />
            </mesh>
            {/* Screen offset >= 0.02m proud of phone body to avoid z-fighting! */}
            <mesh position={[0, 0, 0.022]} material={mats.phoneScreenMat}>
              <planeGeometry args={[0.21, 0.32]} />
            </mesh>
          </group>
        )}
      </group>

      {/* Bamboo Tiki Torch on Right Midground (visible inside 9:16; flickers warmly at twilight/night!) */}
      <group position={[0.74, 0, -0.82]}>
        <mesh position={[0, 0.72, 0]} castShadow material={mats.bambooMat}>
          <cylinderGeometry args={[0.032, 0.040, 1.44, 10]} />
        </mesh>
        {/* Woven torch cup */}
        <mesh position={[0, 1.44, 0]} castShadow material={mats.coconutMat}>
          <cylinderGeometry args={[0.098, 0.052, 0.24, 12]} />
        </mesh>
        {torchLit && (
          <group position={[0, 1.66, 0]} scale={[flameScale, flameScale * 1.15, flameScale]}>
            <mesh material={mats.flameOuterMat} layers={NOINK}>
              <coneGeometry args={[0.095, 0.28, 10]} />
            </mesh>
            <mesh position={[0, -0.02, 0]} scale={[0.58, 0.68, 0.58]} material={mats.flameInnerMat} layers={NOINK}>
              <coneGeometry args={[0.095, 0.25, 10]} />
            </mesh>
          </group>
        )}
      </group>

      {/* Cute Animated 3D Red Beach Crab Scuttling in the Sand (B1/B2 comedic beat!) */}
      {crabVisible && (
        <group position={[crabX * 0.55, 0.09 + crabBob, 0.38]} scale={[1.3, 1.3, 1.3]} rotation={[0, 0.15, 0]}>
          {/* Oval shell */}
          <mesh scale={[1.25, 0.65, 0.95]} castShadow material={mats.crabMat}>
            <sphereGeometry args={[0.09, 12, 10]} />
          </mesh>
          {/* Raised pincers */}
          <mesh position={[-0.12, 0.06, 0.05]} rotation={[0, 0, 0.45 + Math.sin(t * 16) * 0.2]} material={mats.crabMat}>
            <sphereGeometry args={[0.042, 8, 8]} />
          </mesh>
          <mesh position={[0.12, 0.06, 0.05]} rotation={[0, 0, -0.45 - Math.sin(t * 16) * 0.2]} material={mats.crabMat}>
            <sphereGeometry args={[0.042, 8, 8]} />
          </mesh>
          {/* Cute little eye stalks */}
          <mesh position={[-0.04, 0.07, 0.06]} material={mats.phoneBodyMat}>
            <sphereGeometry args={[0.018, 8, 8]} />
          </mesh>
          <mesh position={[0.04, 0.07, 0.06]} material={mats.phoneBodyMat}>
            <sphereGeometry args={[0.018, 8, 8]} />
          </mesh>
        </group>
      )}

      {/* Subtle Floating Sun Sparkles / Twilight Fireflies (NOINK so zero dark ink rings!) */}
      {motes.map((m, i) => {
        const y = m.y + Math.sin(t * 0.9 + m.ph) * 0.12;
        const x = m.x + Math.cos(t * 0.6 + m.ph) * 0.08;
        return (
          <mesh key={i} position={[x, y, m.z]} layers={NOINK}>
            <sphereGeometry args={[m.s, 6, 6]} />
            <meshBasicMaterial
              color={phase === "c1" || phase === "b2" ? "#ffe078" : "#fff9e0"}
              transparent
              opacity={phase === "c1" || phase === "b2" ? 0.58 : 0.28}
            />
          </mesh>
        );
      })}
    </group>
  );
};
