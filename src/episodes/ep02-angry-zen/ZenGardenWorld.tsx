import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { applyKlausWorldShader } from "../../engine/klausShade";
import { NOINK } from "../../engine/ink";

export type ZenPhase = "hook" | "a1" | "a2" | "b1" | "b2" | "c1" | "outro";

type ZenGardenWorldProps = {
  t: number;
  phase: ZenPhase;
  /** 0..1 pop-in for A1 "TRAIN DEPARTED 00:02 AGO" mini transit sign */
  a1SignP: number;
  /** 0..1 pop-in for A2 "DELAYED +20 MIN" transit board */
  a2SignP: number;
  /** 0..1 B1 yellow cab zoom & splash beat */
  b1CabP: number;
  /** 0..1 B1 water splash burst right when "splashes" is spoken */
  b1SplashP: number;
  /** 0..1 B2 teapot boil/rattle & billowing steam clouds ("fuming") */
  b2SteamP: number;
  /** 0..1 C1 glowing red boss email notification on right stone-stand phone */
  bossPingP: number;
  /** Whether the stone garden lantern firebox is lit (B2 sunset, C1 twilight, Outro) */
  lanternLit: boolean;
};

function makeRakedGravelTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#e6dfd2";
  ctx.fillRect(0, 0, 512, 512);

  // Classic karesansui raked Zen gravel grooves
  for (let i = 0; i < 32; i++) {
    const y = i * 16 + 4;
    ctx.strokeStyle = "rgba(154, 144, 128, 0.36)";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y - 9, 340, y + 9, 512, y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 252, 245, 0.48)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y - 3);
    ctx.bezierCurveTo(170, y - 12, 340, y + 6, 512, y - 3);
    ctx.stroke();
  }

  // Deterministic subtle stone gravel grain flecks
  for (let i = 0; i < 520; i++) {
    const x = (i * 89 + 17) % 512;
    const y = (i * 157 + 29) % 512;
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.40)" : "rgba(128,120,108,0.26)";
    ctx.fillRect(x, y, 2.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function makeCedarWoodTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#8a5330";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14; i++) {
    const y = i * 18;
    ctx.fillStyle = i % 2 === 0 ? "rgba(176,112,66,0.24)" : "rgba(62,32,16,0.22)";
    ctx.fillRect(0, y, 256, 12);
    ctx.strokeStyle = "rgba(52,26,12,0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y + 14);
    ctx.bezierCurveTo(85, y + 12, 170, y + 16, 256, y + 14);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeTatamiTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#c9bd82";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? "rgba(155,142,88,0.25)" : "rgba(240,232,188,0.22)";
    ctx.fillRect(0, y, 256, 3);
  }
  // Traditional dark indigo woven border trim
  ctx.strokeStyle = "#1f324a";
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.strokeStyle = "#d9b15c";
  ctx.lineWidth = 3;
  ctx.strokeRect(21, 21, 214, 214);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSteamPuffTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);

  // Soft billowing layered cloud silhouette with subtle warm-cream Klaus edge tint
  const puffs = [
    { x: 128, y: 128, r: 74, a: 0.92 },
    { x: 86, y: 138, r: 52, a: 0.85 },
    { x: 170, y: 134, r: 54, a: 0.85 },
    { x: 112, y: 88, r: 50, a: 0.88 },
    { x: 152, y: 94, r: 46, a: 0.82 },
  ];
  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x - 10, p.y - 12, p.r * 0.15, p.x, p.y, p.r);
    g.addColorStop(0, `rgba(255, 253, 248, ${p.a})`);
    g.addColorStop(0.62, `rgba(246, 236, 228, ${p.a * 0.82})`);
    g.addColorStop(0.88, `rgba(225, 206, 202, ${p.a * 0.35})`);
    g.addColorStop(1, "rgba(225, 206, 202, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBambooTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#6c914b";
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(162,196,112,0.25)" : "rgba(56,80,34,0.22)";
    ctx.fillRect(i * 22, 0, 16, 256);
  }
  for (const ny of [64, 160, 236]) {
    ctx.fillStyle = "rgba(48,68,26,0.55)";
    ctx.fillRect(0, ny, 128, 6);
    ctx.fillStyle = "rgba(195,222,148,0.35)";
    ctx.fillRect(0, ny - 3, 128, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function drawZenSkyCanvas(ctx: CanvasRenderingContext2D, phase: ZenPhase, t: number) {
  const w = 1024;
  const h = 512;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (phase === "hook" || phase === "a1") {
    g.addColorStop(0, "#68a8de");
    g.addColorStop(0.50, "#b8daf5");
    g.addColorStop(0.84, "#fce1e8");
    g.addColorStop(1, "#fff1e0");
  } else if (phase === "a2") {
    g.addColorStop(0, "#5098d8");
    g.addColorStop(0.54, "#a2d4f5");
    g.addColorStop(1, "#f7ebd4");
  } else if (phase === "b1") {
    g.addColorStop(0, "#4c5491");
    g.addColorStop(0.42, "#d17278");
    g.addColorStop(0.76, "#ffa25c");
    g.addColorStop(1, "#ffe59e");
  } else if (phase === "b2") {
    g.addColorStop(0, "#1c1f4a");
    g.addColorStop(0.45, "#6b3869");
    g.addColorStop(0.78, "#d95b59");
    g.addColorStop(1, "#ff9e61");
  } else if (phase === "c1") {
    g.addColorStop(0, "#080d24");
    g.addColorStop(0.55, "#142048");
    g.addColorStop(1, "#2a3363");
  } else {
    // Outro: fresh glowing sakura sunrise
    g.addColorStop(0, "#4f8ed4");
    g.addColorStop(0.52, "#b5d2f2");
    g.addColorStop(0.82, "#ffd1dc");
    g.addColorStop(1, "#ffebc2");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Stars & crescent moon in C1 twilight
  if (phase === "c1") {
    for (let i = 0; i < 64; i++) {
      const sx = (i * 173 + 29) % w;
      const sy = (i * 71 + 13) % 240;
      const tw = 0.45 + 0.55 * Math.sin(t * 2.2 + i * 1.5);
      ctx.fillStyle = `rgba(255, 248, 224, ${(0.28 + 0.65 * tw).toFixed(2)})`;
      const r = i % 5 === 0 ? 2.8 : 1.7;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#fff3cc";
    ctx.beginPath();
    ctx.arc(790, 122, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0c1434";
    ctx.beginPath();
    ctx.arc(804, 114, 30, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Painterly glowing sun disc
    const sunX = phase === "b2" ? 730 : phase === "b1" ? 680 : 740;
    const sunY = phase === "b2" ? 295 : phase === "b1" ? 245 : 155;
    const rg = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 155);
    rg.addColorStop(0, phase === "b2" ? "rgba(255,210,145,0.92)" : "rgba(255,250,232,0.92)");
    rg.addColorStop(0.45, phase === "b1" || phase === "b2" ? "rgba(255,148,88,0.36)" : "rgba(255,235,210,0.28)");
    rg.addColorStop(1, "rgba(255,220,180,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 155, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft drifting Kyoto mist clouds
  const cloudColor =
    phase === "c1"
      ? "rgba(44, 62, 108, 0.35)"
      : phase === "b2"
      ? "rgba(255, 148, 124, 0.42)"
      : phase === "b1"
      ? "rgba(255, 212, 165, 0.56)"
      : "rgba(255, 250, 248, 0.65)";
  ctx.fillStyle = cloudColor;
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 290 + t * 9 + 60) % (w + 260)) - 130;
    const cy = 110 + (i % 2) * 58;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 118, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 42, cy - 11, 72, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant layered Kyoto hills & pagoda silhouette
  const hillBack =
    phase === "c1" ? "#111a3d" : phase === "b2" ? "#4b2c59" : phase === "b1" ? "#8c5773" : "#7e9ec2";
  const hillFront =
    phase === "c1" ? "#0b132e" : phase === "b2" ? "#332042" : phase === "b1" ? "#68425e" : "#5e859c";

  ctx.fillStyle = hillBack;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, 355);
  ctx.quadraticCurveTo(220, 275, 440, 345);
  ctx.quadraticCurveTo(680, 260, 1024, 338);
  ctx.lineTo(1024, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = hillFront;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, 395);
  ctx.quadraticCurveTo(290, 340, 560, 385);
  ctx.quadraticCurveTo(810, 328, 1024, 378);
  ctx.lineTo(1024, h);
  ctx.closePath();
  ctx.fill();

  // Subtle distant 3-tier pagoda silhouette on the right hill
  const px = 805;
  const py = 342;
  ctx.fillStyle = hillFront;
  for (let tier = 0; tier < 3; tier++) {
    const tw = 42 - tier * 8;
    const ty = py - tier * 15;
    ctx.fillRect(px - tw * 0.35, ty, tw * 0.7, 13);
    ctx.beginPath();
    ctx.moveTo(px - tw * 0.75, ty + 2);
    ctx.lineTo(px, ty - 7);
    ctx.lineTo(px + tw * 0.75, ty + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(px - 2, py - 48, 4, 16);
}

function drawPondCanvas(ctx: CanvasRenderingContext2D, phase: ZenPhase, t: number) {
  const w = 512;
  const h = 256;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (phase === "c1") {
    g.addColorStop(0, "#0b1a36");
    g.addColorStop(1, "#162d54");
  } else if (phase === "b2") {
    g.addColorStop(0, "#2b2852");
    g.addColorStop(1, "#704261");
  } else if (phase === "b1") {
    g.addColorStop(0, "#24576e");
    g.addColorStop(1, "#826b73");
  } else {
    g.addColorStop(0, "#1c6678");
    g.addColorStop(1, "#3d95a3");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft concentric water ripples under bamboo fountain
  ctx.strokeStyle =
    phase === "c1" ? "rgba(180,210,255,0.22)" : "rgba(255,248,238,0.26)";
  ctx.lineWidth = 2.5;
  for (let r = 0; r < 3; r++) {
    const rad = ((t * 42 + r * 38) % 115) + 12;
    ctx.globalAlpha = Math.max(0, 1 - rad / 128) * 0.65;
    ctx.beginPath();
    ctx.ellipse(340, 130, rad * 1.4, rad * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Floating pink sakura petals on pond surface
  ctx.fillStyle = "#ffc7d9";
  for (let i = 0; i < 16; i++) {
    const px = ((i * 67 + t * 8) % (w - 20)) + 10;
    const py = ((i * 43 + Math.sin(t + i) * 6) % (h - 20)) + 10;
    ctx.beginPath();
    ctx.ellipse(px, py, 6, 3.5, i * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTransitSignCanvas(
  ctx: CanvasRenderingContext2D,
  mode: "a1" | "a2",
  t: number
) {
  const w = 512;
  const h = 320;
  ctx.clearRect(0, 0, w, h);

  // Bold comic ink panel frame
  ctx.fillStyle = "#121622";
  ctx.strokeStyle = "#0b0a0e";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(14, 14, w - 28, h - 28, 28);
  ctx.fill();
  ctx.stroke();

  const headerColor = mode === "a1" ? "#e63946" : "#f59e0b";
  ctx.fillStyle = headerColor;
  ctx.beginPath();
  ctx.roundRect(24, 24, w - 48, 72, [20, 20, 6, 6]);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.font = '900 36px "Arial Black", system-ui, sans-serif';
  ctx.fillStyle = "#ffffff";
  ctx.fillText(mode === "a1" ? "8:00 AM • PLATFORM 2" : "8:15 AM • NEXT TRAIN", w / 2, 72);

  if (mode === "a1") {
    const blink = Math.sin(t * 7) > -0.2 ? "#ff5252" : "#ff9b9b";
    ctx.font = '900 54px "Arial Black", system-ui, sans-serif';
    ctx.fillStyle = blink;
    ctx.fillText("DEPARTED!", w / 2, 174);

    ctx.font = '800 34px "Arial Black", system-ui, sans-serif';
    ctx.fillStyle = "#ffe24a";
    ctx.fillText("00:02 AGO  🚆💨", w / 2, 244);
  } else {
    const blink = Math.sin(t * 6) > -0.2 ? "#ffbf24" : "#ffe082";
    ctx.font = '900 54px "Arial Black", system-ui, sans-serif';
    ctx.fillStyle = blink;
    ctx.fillText("DELAYED", w / 2, 168);

    ctx.font = '900 48px "Arial Black", system-ui, sans-serif';
    ctx.fillStyle = "#ff5252";
    ctx.fillText("+20 MIN", w / 2, 232);

    // Animated crawling loading bar (stuck at 12%)
    ctx.fillStyle = "#242c42";
    ctx.fillRect(68, 256, w - 136, 22);
    ctx.fillStyle = "#f59e0b";
    const fillW = 48 + Math.sin(t * 3.5) * 14;
    ctx.fillRect(68, 256, fillW, 22);
  }
}

function drawZenPhoneScreen(
  ctx: CanvasRenderingContext2D,
  phase: ZenPhase,
  bossPingP: number,
  t: number
) {
  const w = 256;
  const h = 440;
  const isBossAlert = phase === "c1" && bossPingP > 0.08;

  if (isBossAlert) {
    const flash = 0.5 + 0.5 * Math.sin(t * 14);
    ctx.fillStyle = flash > 0.5 ? "#5c0914" : "#3a070f";
    ctx.fillRect(0, 0, w, h);

    // Urgent red header banner (deep crimson so white text stays crisp under bloom)
    ctx.fillStyle = "#b50d26";
    ctx.fillRect(14, 24, w - 28, 74);
    ctx.textAlign = "center";
    ctx.font = '900 30px "Arial Black", system-ui, sans-serif';
    ctx.fillStyle = "#ffffff";
    ctx.fillText("NEW EMAIL!", w / 2, 72);

    // Boss sender card
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(18, 120, w - 36, 200, 20);
    ctx.fill();

    ctx.fillStyle = "#d92638";
    ctx.font = '900 26px "Arial Black", system-ui, sans-serif';
    ctx.fillText("FROM: BOSS", w / 2, 164);

    ctx.fillStyle = "#111827";
    ctx.font = '900 32px "Arial Black", system-ui, sans-serif';
    ctx.fillText('"Great job,', w / 2, 222);
    ctx.fillText('Dave!" 🏆', w / 2, 266);

    ctx.fillStyle = "#ffe24a";
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText("9:15 AM • CC: ALL", w / 2, 372);
  } else {
    // Calm Zen garden lock screen wallpaper
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1c3d4a");
    g.addColorStop(1, "#0f242e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255, 245, 225, 0.92)";
    ctx.font = '900 54px system-ui, sans-serif';
    const clock =
      phase === "a1"
        ? "8:00"
        : phase === "a2"
        ? "8:15"
        : phase === "b1"
        ? "8:45"
        : phase === "b2"
        ? "9:00"
        : phase === "c1"
        ? "9:15"
        : "ZEN";
    ctx.fillText(clock, w / 2, 145);

    // Minimal lotus / sakura icon
    ctx.fillStyle = "#ffb8cf";
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(
        w / 2 + Math.cos(a) * 20,
        255 + Math.sin(a) * 20,
        14,
        9,
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.fillStyle = "#ffe28a";
    ctx.beginPath();
    ctx.arc(w / 2, 255, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText("DO NOT DISTURB", w / 2, 345);
  }
}

export const ZenGardenWorld: React.FC<ZenGardenWorldProps> = ({
  t,
  phase,
  a1SignP,
  a2SignP,
  b1CabP,
  b1SplashP,
  b2SteamP,
  bossPingP,
  lanternLit,
}) => {
  const mats = useMemo(() => {
    const makeW = (opts: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial(opts);
      applyKlausWorldShader(m);
      return m;
    };

    const gravelTex = makeRakedGravelTex();
    const cedarTex = makeCedarWoodTex();
    const tatamiTex = makeTatamiTex();
    const bambooTex = makeBambooTex();
    const steamTex = makeSteamPuffTex();

    // Dynamic sky canvas
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const skyCtx = skyCanvas.getContext("2d")!;
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false });

    // Dynamic koi pond canvas
    const pondCanvas = document.createElement("canvas");
    pondCanvas.width = 512;
    pondCanvas.height = 256;
    const pondCtx = pondCanvas.getContext("2d")!;
    const pondTex = new THREE.CanvasTexture(pondCanvas);
    pondTex.colorSpace = THREE.SRGBColorSpace;
    const pondMat = new THREE.MeshBasicMaterial({ map: pondTex });

    // Dynamic transit sign canvas (reused cleanly for A1 & A2)
    const signCanvas = document.createElement("canvas");
    signCanvas.width = 512;
    signCanvas.height = 320;
    const signCtx = signCanvas.getContext("2d")!;
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true });

    // Dynamic smartphone screen canvas
    const phoneCanvas = document.createElement("canvas");
    phoneCanvas.width = 256;
    phoneCanvas.height = 440;
    const phoneCtx = phoneCanvas.getContext("2d")!;
    const phoneTex = new THREE.CanvasTexture(phoneCanvas);
    phoneTex.colorSpace = THREE.SRGBColorSpace;
    const phoneScreenMat = new THREE.MeshStandardMaterial({
      map: phoneTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: phoneTex,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });

    return {
      gravelTex,
      cedarTex,
      tatamiTex,
      bambooTex,
      steamTex,
      skyCtx,
      skyTex,
      skyMat,
      pondCtx,
      pondTex,
      pondMat,
      signCtx,
      signTex,
      signMat,
      phoneCtx,
      phoneTex,
      phoneScreenMat,
      gravelMat: makeW({ map: gravelTex, roughness: 0.92 }),
      cedarMat: makeW({ map: cedarTex, roughness: 0.78 }),
      darkWoodMat: makeW({ color: "#3d271c", roughness: 0.80 }),
      plasterMat: makeW({ color: "#f3eadb", roughness: 0.92 }),
      roofTileMat: makeW({ color: "#2c3442", roughness: 0.74 }),
      toriiRedMat: makeW({ color: "#c9382b", roughness: 0.72 }),
      tatamiMat: makeW({ map: tatamiTex, roughness: 0.88 }),
      cushionMat: makeW({ color: "#b83b32", roughness: 0.86 }),
      bambooMat: makeW({ map: bambooTex, roughness: 0.68 }),
      stoneMat: makeW({ color: "#7c807c", roughness: 0.92 }),
      stoneDarkMat: makeW({ color: "#585c59", roughness: 0.94 }),
      mossMat: makeW({ color: "#4e7a41", roughness: 0.88 }),
      barkMat: makeW({ color: "#4a3228", roughness: 0.90 }),
      sakuraLightMat: makeW({ color: "#ffd4e3", roughness: 0.82 }),
      sakuraMidMat: makeW({ color: "#f7a3be", roughness: 0.82 }),
      sakuraDeepMat: makeW({ color: "#e87ca0", roughness: 0.84 }),
      petalMat: new THREE.MeshBasicMaterial({ color: "#ffc7da", side: THREE.DoubleSide }),
      teapotMat: makeW({ color: "#2d3038", roughness: 0.48, metalness: 0.25 }),
      teapotHotMat: makeW({
        color: "#8a2222",
        emissive: new THREE.Color("#ff3b1f"),
        emissiveIntensity: 0.45,
        roughness: 0.42,
      }),
      cupMat: makeW({ color: "#e8dfd1", roughness: 0.65 }),
      matchaMat: makeW({ color: "#5a9c49", roughness: 0.45 }),
      steamMat: new THREE.MeshBasicMaterial({
        map: steamTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }),
      lanternGlowMat: new THREE.MeshBasicMaterial({ color: "#ffcf6e" }),
      lanternOffMat: makeW({ color: "#e5dec9", roughness: 0.9 }),
      phoneBodyMat: makeW({ color: "#1a1f2e", roughness: 0.35, metalness: 0.4 }),
      taxiYellowMat: makeW({ color: "#ffca28", roughness: 0.36 }),
      taxiWindowMat: makeW({ color: "#2a4563", roughness: 0.25 }),
      tireMat: makeW({ color: "#1c1e24", roughness: 0.85 }),
      splashMat: new THREE.MeshBasicMaterial({
        color: "#9be8ff",
        transparent: true,
        opacity: 0.92,
      }),
      brassStandMat: makeW({ color: "#2a303d", roughness: 0.5, metalness: 0.4 }),
    };
  }, []);

  useEffect(() => {
    return () => {
      mats.gravelTex.dispose();
      mats.cedarTex.dispose();
      mats.tatamiTex.dispose();
      mats.bambooTex.dispose();
      mats.steamTex.dispose();
      mats.skyTex.dispose();
      mats.pondTex.dispose();
      mats.signTex.dispose();
      mats.phoneTex.dispose();
    };
  }, [mats]);

  // Synchronous per-frame canvas texture updates (Remotion-deterministic)
  drawZenSkyCanvas(mats.skyCtx, phase, t);
  mats.skyTex.needsUpdate = true;

  drawPondCanvas(mats.pondCtx, phase, t);
  mats.pondTex.needsUpdate = true;

  drawZenPhoneScreen(mats.phoneCtx, phase, bossPingP, t);
  mats.phoneTex.needsUpdate = true;
  mats.phoneScreenMat.emissiveIntensity =
    phase === "c1" && bossPingP > 0.08 ? 0.28 : 0.34;

  if (phase === "a1" && a1SignP > 0.01) {
    drawTransitSignCanvas(mats.signCtx, "a1", t);
    mats.signTex.needsUpdate = true;
  } else if (phase === "a2" && a2SignP > 0.01) {
    drawTransitSignCanvas(mats.signCtx, "a2", t);
    mats.signTex.needsUpdate = true;
  }

  // Gentle bamboo shishi-odoshi cycle (~5.2s dip & knock)
  const bambooCycle = (t % 5.2) / 5.2;
  const bambooTilt =
    bambooCycle < 0.72
      ? -0.22 + (bambooCycle / 0.72) * 0.26
      : bambooCycle < 0.84
      ? 0.04 + ((bambooCycle - 0.72) / 0.12) * 0.46
      : 0.50 - ((bambooCycle - 0.84) / 0.16) * 0.72;

  const branchSway = Math.sin(t * 1.15) * 0.032;

  // Deterministic drifting cherry blossom petals
  const petals = useMemo(() => {
    const arr: { x0: number; y0: number; z0: number; sp: number; ph: number; s: number }[] = [];
    for (let i = 0; i < 28; i++) {
      arr.push({
        x0: -2.4 + ((i * 79) % 48) * 0.1,
        y0: 0.7 + ((i * 37) % 28) * 0.1,
        z0: -2.2 + ((i * 31) % 30) * 0.1,
        sp: 0.16 + (i % 5) * 0.04,
        ph: i * 1.37,
        s: 0.022 + (i % 3) * 0.008,
      });
    }
    return arr;
  }, []);

  // B2 teapot boiling vibration + billowing steam puffs
  const isBoiling = phase === "b2" && b2SteamP > 0.05;
  const potShakeX = isBoiling ? Math.sin(t * 58) * 0.012 * b2SteamP : 0;
  const potShakeZ = isBoiling ? Math.cos(t * 52) * 0.010 * b2SteamP : 0;
  const lidBounce = isBoiling ? Math.abs(Math.sin(t * 36)) * 0.026 * b2SteamP : 0;

  // B1 yellow taxi slide-in on the front tea table
  const showTaxi = phase === "b1" && b1CabP > 0.01;
  const taxiLocalX = -0.34 + b1CabP * 0.30;

  // A1 / A2 sign pop scale
  const activeSignP = phase === "a1" ? a1SignP : phase === "a2" ? a2SignP : 0;
  const showTransitSign = (phase === "a1" || phase === "a2") && activeSignP > 0.01;

  return (
    <group>
      {/* Distant Painterly Kyoto Sky & Pagoda Hills */}
      <mesh position={[0, 4.4, -20]} material={mats.skyMat}>
        <planeGeometry args={[42, 20]} />
      </mesh>

      {/* Recessed Koi Pond Surface in Right-Back (cleanly below gravel at y = -0.05) */}
      <mesh
        position={[1.45, -0.05, -2.85]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.pondMat}
      >
        <planeGeometry args={[5.4, 2.6]} />
      </mesh>

      {/* Raked White Zen Gravel Courtyard (stops cleanly before pond border) */}
      <mesh
        position={[0, 0, 1.3]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.gravelMat}
      >
        <planeGeometry args={[20, 7.6]} />
      </mesh>
      {/* Left back gravel extension so pond only opens on right-back */}
      <mesh
        position={[-4.2, 0, -3.0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.gravelMat}
      >
        <planeGeometry args={[6.0, 3.2]} />
      </mesh>

      {/* Traditional Japanese Plaster & Cedar Garden Wall with Charcoal Roof Eaves */}
      <group position={[0, 0, -4.35]}>
        {/* White Shikkui Plaster Wall */}
        <mesh position={[0, 1.45, 0]} receiveShadow material={mats.plasterMat}>
          <boxGeometry args={[14.5, 2.9, 0.24]} />
        </mesh>
        {/* Lower Cedar Wainscot */}
        <mesh position={[0, 0.55, 0.06]} receiveShadow material={mats.cedarMat}>
          <boxGeometry args={[14.5, 1.1, 0.18]} />
        </mesh>
        {/* Vertical Dark Cedar Posts */}
        {[-4.2, -2.1, 0, 2.1, 4.2].map((px) => (
          <mesh key={px} position={[px, 1.45, 0.14]} castShadow material={mats.darkWoodMat}>
            <boxGeometry args={[0.14, 2.95, 0.14]} />
          </mesh>
        ))}
        {/* Sloped Kawara Charcoal Roof Cap */}
        <mesh position={[0, 3.04, 0.22]} rotation={[0.26, 0, 0]} castShadow material={mats.roofTileMat}>
          <boxGeometry args={[15.0, 0.16, 0.95]} />
        </mesh>
      </group>

      {/* Distant Vermilion Mini Torii Gate accent peeking above right-back garden wall */}
      <group position={[2.35, 0, -5.8]} rotation={[0, -0.25, 0]}>
        <mesh position={[-0.78, 2.2, 0]} material={mats.toriiRedMat}>
          <cylinderGeometry args={[0.09, 0.11, 4.4, 12]} />
        </mesh>
        <mesh position={[0.78, 2.2, 0]} material={mats.toriiRedMat}>
          <cylinderGeometry args={[0.09, 0.11, 4.4, 12]} />
        </mesh>
        <mesh position={[0, 4.28, 0]} material={mats.toriiRedMat}>
          <boxGeometry args={[2.35, 0.16, 0.22]} />
        </mesh>
        <mesh position={[0, 4.40, 0]} material={mats.roofTileMat}>
          <boxGeometry args={[2.52, 0.10, 0.28]} />
        </mesh>
        <mesh position={[0, 3.74, 0]} material={mats.toriiRedMat}>
          <boxGeometry args={[1.95, 0.13, 0.15]} />
        </mesh>
      </group>

      {/* Sculpted Mossy Zen Boulders along Pond & Garden Perimeter */}
      {[
        { p: [-1.45, 0.22, -2.15], s: [0.68, 0.42, 0.56] },
        { p: [-0.92, 0.14, -2.35], s: [0.44, 0.28, 0.38] },
        { p: [0.42, 0.16, -2.05], s: [0.54, 0.30, 0.42] },
        { p: [1.85, 0.26, -1.92], s: [0.72, 0.46, 0.54] },
        { p: [1.35, 0.12, -1.62], s: [0.42, 0.22, 0.36] },
      ].map((b, i) => (
        <group key={i} position={b.p as [number, number, number]}>
          <mesh scale={b.s as [number, number, number]} castShadow receiveShadow material={mats.stoneMat}>
            <dodecahedronGeometry args={[1, 1]} />
          </mesh>
          <mesh
            position={[0, b.s[1] * 0.46, 0]}
            scale={[b.s[0] * 0.78, b.s[1] * 0.26, b.s[2] * 0.78]}
            material={mats.mossMat}
          >
            <sphereGeometry args={[1, 14, 10]} />
          </mesh>
        </group>
      ))}

      {/* Classic Stone Garden Lantern (Tōrō) on Right-Back (warm firebox lights up in B2/C1/Outro!) */}
      <group position={[1.08, 0, -1.22]} rotation={[0, -0.35, 0]}>
        {/* Pedestal base */}
        <mesh position={[0, 0.12, 0]} castShadow receiveShadow material={mats.stoneDarkMat}>
          <cylinderGeometry args={[0.24, 0.30, 0.24, 6]} />
        </mesh>
        {/* Pillar */}
        <mesh position={[0, 0.58, 0]} castShadow receiveShadow material={mats.stoneMat}>
          <cylinderGeometry args={[0.11, 0.13, 0.72, 8]} />
        </mesh>
        {/* Middle platform */}
        <mesh position={[0, 0.98, 0]} castShadow receiveShadow material={mats.stoneDarkMat}>
          <cylinderGeometry args={[0.26, 0.18, 0.12, 6]} />
        </mesh>
        {/* Firebox */}
        <mesh
          position={[0, 1.18, 0]}
          material={lanternLit ? mats.lanternGlowMat : mats.lanternOffMat}
        >
          <cylinderGeometry args={[0.15, 0.15, 0.28, 6]} />
        </mesh>
        {/* Stone corner mullions */}
        {[0, 1, 2, 3, 4, 5].map((k) => {
          const a = (k / 6) * Math.PI * 2;
          return (
            <mesh
              key={k}
              position={[Math.cos(a) * 0.16, 1.18, Math.sin(a) * 0.16]}
              material={mats.stoneDarkMat}
            >
              <boxGeometry args={[0.035, 0.29, 0.035]} />
            </mesh>
          );
        })}
        {/* Pagoda Umbrella Cap + Jewel Finial */}
        <mesh position={[0, 1.44, 0]} castShadow material={mats.stoneMat}>
          <coneGeometry args={[0.38, 0.28, 6]} />
        </mesh>
        <mesh position={[0, 1.62, 0]} castShadow material={mats.stoneDarkMat}>
          <sphereGeometry args={[0.065, 10, 10]} />
        </mesh>
      </group>

      {/* Bamboo Shishi-odoshi Water Fountain (Right-Midground) */}
      <group position={[1.28, 0, -0.58]} rotation={[0, -0.52, 0]}>
        {/* Stone basin */}
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow material={mats.stoneDarkMat}>
          <cylinderGeometry args={[0.26, 0.22, 0.28, 12]} />
        </mesh>
        <mesh position={[0, 0.285, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.pondMat}>
          <circleGeometry args={[0.21, 14]} />
        </mesh>
        {/* Twin bamboo support posts */}
        <mesh position={[-0.14, 0.36, 0]} castShadow material={mats.bambooMat}>
          <cylinderGeometry args={[0.028, 0.032, 0.72, 10]} />
        </mesh>
        <mesh position={[0.14, 0.36, 0]} castShadow material={mats.bambooMat}>
          <cylinderGeometry args={[0.028, 0.032, 0.72, 10]} />
        </mesh>
        {/* Tilting bamboo rocker tube */}
        <group position={[0, 0.52, 0]} rotation={[bambooTilt, 0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.bambooMat}>
            <cylinderGeometry args={[0.036, 0.038, 0.56, 10]} />
          </mesh>
        </group>
      </group>

      {/* Overhanging Japanese Cherry Blossom (Sakura) Tree on Left-Back */}
      <group position={[-1.68, 0, -1.28]}>
        {/* Sculpted curved dark trunk */}
        <mesh position={[0, 1.1, 0]} rotation={[0.06, 0, -0.18]} castShadow material={mats.barkMat}>
          <cylinderGeometry args={[0.15, 0.24, 2.35, 10]} />
        </mesh>
        {/* Reaching canopy branch arcing gracefully over the upper-left */}
        <group position={[0.24, 2.15, 0.10]} rotation={[0, 0, branchSway]}>
          <mesh position={[0.52, 0.28, 0.14]} rotation={[0.12, 0, -0.95]} castShadow material={mats.barkMat}>
            <cylinderGeometry args={[0.065, 0.13, 1.45, 10]} />
          </mesh>
          <mesh position={[-0.35, 0.42, -0.12]} rotation={[-0.1, 0, 0.72]} castShadow material={mats.barkMat}>
            <cylinderGeometry args={[0.055, 0.10, 1.05, 8]} />
          </mesh>
          {/* Layered painterly pink & white sakura blossom clusters */}
          {[
            { p: [-0.45, 0.72, -0.10], r: 0.58, m: mats.sakuraMidMat },
            { p: [0.15, 0.88, 0.08], r: 0.64, m: mats.sakuraLightMat },
            { p: [0.78, 0.66, 0.22], r: 0.54, m: mats.sakuraLightMat },
            { p: [1.18, 0.44, 0.30], r: 0.44, m: mats.sakuraMidMat },
            { p: [0.42, 0.52, -0.22], r: 0.48, m: mats.sakuraDeepMat },
            { p: [-0.82, 0.48, 0.12], r: 0.46, m: mats.sakuraLightMat },
          ].map((c, idx) => (
            <mesh key={idx} position={c.p as [number, number, number]} castShadow material={c.m}>
              <icosahedronGeometry args={[c.r, 1]} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Secondary Right-Upper Sakura Branch Accent for Balanced Portrait Framing */}
      <group position={[2.25, 0, -1.85]} rotation={[0, 0, -branchSway * 0.8]}>
        <mesh position={[0, 1.35, 0]} rotation={[0, 0, 0.20]} castShadow material={mats.barkMat}>
          <cylinderGeometry args={[0.12, 0.20, 2.75, 10]} />
        </mesh>
        <mesh position={[-0.42, 2.55, 0.15]} castShadow material={mats.sakuraLightMat}>
          <icosahedronGeometry args={[0.56, 1]} />
        </mesh>
        <mesh position={[0.12, 2.72, -0.05]} castShadow material={mats.sakuraMidMat}>
          <icosahedronGeometry args={[0.52, 1]} />
        </mesh>
      </group>

      {/* Woven Tatami Mat & Crimson Meditation Cushion Cleanly Behind Alex (z = -0.92) */}
      <group position={[0.02, 0.015, -0.92]} rotation={[0, 0.08, 0]}>
        <mesh position={[0, 0.025, 0]} receiveShadow castShadow material={mats.tatamiMat}>
          <boxGeometry args={[1.42, 0.05, 0.96]} />
        </mesh>
        <mesh position={[0, 0.095, -0.05]} castShadow receiveShadow material={mats.cushionMat}>
          <cylinderGeometry args={[0.32, 0.34, 0.11, 20]} />
        </mesh>
      </group>

      {/* Low Cedar Chabudai Tea Table on Front-Left (x = -0.58, z = 0.18, top at y = 0.50) */}
      <group position={[-0.58, 0, 0.18]} rotation={[0, 0.24, 0]}>
        {/* Tabletop */}
        <mesh position={[0, 0.47, 0]} castShadow receiveShadow material={mats.cedarMat}>
          <boxGeometry args={[0.92, 0.06, 0.60]} />
        </mesh>
        {/* Four sturdy low Japanese legs */}
        {[
          [-0.36, 0.22, 0.21],
          [0.36, 0.22, 0.21],
          [-0.36, 0.22, -0.21],
          [0.36, 0.22, -0.21],
        ].map((lp, idx) => (
          <mesh key={idx} position={lp as [number, number, number]} castShadow receiveShadow material={mats.darkWoodMat}>
            <boxGeometry args={[0.07, 0.44, 0.07]} />
          </mesh>
        ))}

        {/* Stoneware Matcha Cup (tucks back cleanly during B1 so yellow taxi never touches it!) */}
        <group position={phase === "b1" ? [0.34, 0.50, -0.16] : [0.28, 0.50, 0.16]}>
          <mesh position={[0, 0.065, 0]} castShadow material={mats.cupMat}>
            <cylinderGeometry args={[0.062, 0.050, 0.13, 16]} />
          </mesh>
          <mesh position={[0, 0.122, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.matchaMat}>
            <circleGeometry args={[0.054, 14]} />
          </mesh>
        </group>

        {/* Cast-Iron Kyūsu Zen Teapot — boils & erupts with soft wispy steam clouds in B2 ("fuming")! */}
        <group position={[0.20 + potShakeX, 0.50, -0.08 + potShakeZ]}>
          {/* Body */}
          <mesh
            position={[0, 0.095, 0]}
            scale={[1, 0.78, 1]}
            castShadow
            material={isBoiling ? mats.teapotHotMat : mats.teapotMat}
          >
            <sphereGeometry args={[0.125, 18, 14]} />
          </mesh>
          {/* Rattling Lid + Knob */}
          <mesh position={[0, 0.18 + lidBounce, 0]} castShadow material={mats.teapotMat}>
            <cylinderGeometry args={[0.065, 0.075, 0.026, 16]} />
          </mesh>
          <mesh position={[0, 0.205 + lidBounce, 0]} material={mats.teapotMat}>
            <sphereGeometry args={[0.024, 10, 10]} />
          </mesh>
          {/* Spout */}
          <mesh position={[0.12, 0.12, 0]} rotation={[0, 0, -0.82]} castShadow material={mats.teapotMat}>
            <cylinderGeometry args={[0.018, 0.028, 0.11, 10]} />
          </mesh>
          {/* Side Wooden Handle */}
          <mesh position={[-0.14, 0.11, 0]} rotation={[0, 0, 1.35]} castShadow material={mats.darkWoodMat}>
            <cylinderGeometry args={[0.016, 0.020, 0.14, 10]} />
          </mesh>

          {/* B2 ONLY: Soft Wispy Painterly Steam Plume Rising Cleanly in Open Space Between Post & Alex! */}
          {isBoiling &&
            [0, 1, 2, 3, 4, 5, 6].map((idx) => {
              const cycle = ((t * 1.25 + idx * 0.143) % 1 + 1) % 1;
              const sx = 0.15 - cycle * 0.04 + Math.sin(t * 4.2 + idx * 1.9) * 0.022;
              const sy = 0.22 + cycle * 0.84;
              const sz = 0.04 + Math.cos(t * 3.5 + idx) * 0.03;
              const szScale = (0.11 + cycle * 0.22) * b2SteamP * (1 - cycle * 0.18);
              return (
                <mesh
                  key={idx}
                  position={[sx, sy, sz]}
                  rotation={[0, -0.18, idx * 0.9 + t * 0.45]}
                  material={mats.steamMat}
                  layers={NOINK}
                >
                  <planeGeometry args={[Math.max(0.02, szScale), Math.max(0.02, szScale)]} />
                </mesh>
              );
            })}
        </group>

        {/* B1 ONLY: Stylized Miniature Yellow Taxi Cab + Water Splash Arc right on the Tea Table! */}
        {showTaxi && (
          <group position={[taxiLocalX - 0.02, 0.50, 0.14]} rotation={[0, -0.10, 0]}>
            {/* Chassis */}
            <mesh position={[0, 0.10, 0]} castShadow material={mats.taxiYellowMat}>
              <boxGeometry args={[0.36, 0.11, 0.18]} />
            </mesh>
            {/* Cabin */}
            <mesh position={[-0.01, 0.19, 0]} castShadow material={mats.taxiYellowMat}>
              <boxGeometry args={[0.20, 0.09, 0.15]} />
            </mesh>
            {/* Side Windows */}
            <mesh position={[-0.01, 0.19, 0.078]} material={mats.taxiWindowMat}>
              <planeGeometry args={[0.16, 0.06]} />
            </mesh>
            {/* Roof TAXI Sign */}
            <mesh position={[-0.01, 0.25, 0]} material={mats.lanternGlowMat}>
              <boxGeometry args={[0.075, 0.032, 0.05]} />
            </mesh>
            {/* Wheels */}
            {[
              [-0.11, 0.048, 0.088],
              [0.11, 0.048, 0.088],
              [-0.11, 0.048, -0.088],
              [0.11, 0.048, -0.088],
            ].map((wp, idx) => (
              <mesh key={idx} position={wp as [number, number, number]} rotation={[Math.PI / 2, 0, 0]} material={mats.tireMat}>
                <cylinderGeometry args={[0.048, 0.048, 0.032, 14]} />
              </mesh>
            ))}

            {/* Animated Comic Water Splash Arc Bursting Upward on "splashes"! */}
            {b1SplashP > 0.02 &&
              [0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => {
                const ang = (idx / 8) * Math.PI * 0.85 + 0.12;
                const dist = b1SplashP * (0.34 + (idx % 3) * 0.11);
                const px = 0.06 + Math.cos(ang) * dist;
                const py = 0.08 + Math.sin(ang) * dist * 1.25 - b1SplashP * b1SplashP * 0.14;
                const pz = 0.10 + (idx % 2 === 0 ? 0.04 : -0.02);
                const r = (0.034 + (idx % 3) * 0.012) * Math.sin(Math.min(1, b1SplashP) * Math.PI);
                return (
                  <mesh key={idx} position={[px, Math.max(0.04, py), pz]} material={mats.splashMat} layers={NOINK}>
                    <sphereGeometry args={[Math.max(0.006, r), 10, 8]} />
                  </mesh>
                );
              })}
          </group>
        )}
      </group>

      {/* A1 & A2 ONLY: Grounded Commuter Transit Signpost rising cleanly behind the tea table & above bottom captions! */}
      {showTransitSign && (
        <group
          position={[-0.48, 0, -0.22]}
          rotation={[0, 0.20, 0]}
          scale={[activeSignP, activeSignP, activeSignP]}
        >
          {/* Weighted stone/iron base resting on the Zen gravel */}
          <mesh position={[0, 0.03, -0.022]} castShadow receiveShadow material={mats.brassStandMat}>
            <cylinderGeometry args={[0.09, 0.11, 0.06, 14]} />
          </mesh>
          {/* Tall slim station pole tucked cleanly behind board bottom edge */}
          <mesh position={[0, 0.68, -0.022]} castShadow material={mats.brassStandMat}>
            <cylinderGeometry args={[0.015, 0.020, 1.32, 10]} />
          </mesh>
          {/* Display board positioned cleanly above captions & inside left margin (world y = 1.46) */}
          <mesh position={[0, 1.46, 0]} material={mats.signMat} layers={NOINK}>
            <planeGeometry args={[0.48, 0.30]} />
          </mesh>
        </group>
      )}

      {/* Right-Foreground Low Cedar Stand + Upright Smartphone (calm Zen screen -> RED Boss Email in C1!) */}
      <group position={[0.56, 0, 0.16]} rotation={[0, -0.36, 0]}>
        <mesh position={[0, 0.24, 0]} castShadow receiveShadow material={mats.cedarMat}>
          <boxGeometry args={[0.42, 0.48, 0.36]} />
        </mesh>
        <mesh position={[0, 0.49, 0]} castShadow receiveShadow material={mats.darkWoodMat}>
          <boxGeometry args={[0.46, 0.04, 0.40]} />
        </mesh>
        {/* Upright Angled Smartphone on Wooden Dock */}
        <group position={[0, 0.72, 0]} rotation={[-0.14, 0, 0]}>
          <mesh castShadow material={mats.phoneBodyMat}>
            <boxGeometry args={[0.24, 0.42, 0.03]} />
          </mesh>
          <mesh position={[0, 0, 0.017]} material={mats.phoneScreenMat} layers={NOINK}>
            <planeGeometry args={[0.21, 0.37]} />
          </mesh>
        </group>
      </group>

      {/* Drifting Pastel Pink Sakura Petals Across the Courtyard */}
      {petals.map((pt, idx) => {
        const fall = ((t * pt.sp + pt.ph) % 2.9) / 2.9;
        const px = pt.x0 + Math.sin(t * 1.6 + pt.ph) * 0.28 + fall * 0.55;
        const py = 2.95 - fall * 2.85;
        const pz = pt.z0 + Math.cos(t * 1.3 + pt.ph) * 0.16;
        return (
          <mesh
            key={idx}
            position={[px, py, pz]}
            rotation={[t * 2.1 + pt.ph, t * 1.7, idx * 0.8]}
            material={mats.petalMat}
            layers={NOINK}
          >
            <planeGeometry args={[pt.s * 1.5, pt.s]} />
          </mesh>
        );
      })}
    </group>
  );
};
