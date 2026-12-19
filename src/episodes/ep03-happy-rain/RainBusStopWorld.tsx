import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { applyKlausWorldShader } from "../../engine/klausShade";
import { NOINK } from "../../engine/ink";

export type RainPhase = "hook" | "a1" | "a2" | "b1" | "b2" | "c1" | "outro";

type RainBusStopWorldProps = {
  t: number;
  phase: RainPhase;
  /** 0..1 pop-in for A1 "$20 BILL" banknote prop */
  a1BillP: number;
  /** 0..1 pop-in for A2 "FREE COFFEE" cup & tag */
  a2CoffeeP: number;
  /** 0..1 pop-in for B1 "VACATION APPROVED" stamped calendar board */
  b1ApproveP: number;
  /** 0..1 pop-in for B2 "DREAM JOB OFFER" glowing golden letter + confetti */
  b2OfferP: number;
  /** 0..1 rise-in for C1 glowing golden crescent moon ("over the moon") */
  c1MoonP: number;
  /** 0..1 pop-in for C1 "SEAT 1A • FREE UPGRADE" first-class boarding pass */
  c1TicketP: number;
  /** Streetlamp warm amber glow strength (0.35..1.0) */
  lampGlow: number;
};

function makeCobblestoneTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#1c2433";
  ctx.fillRect(0, 0, 512, 512);

  // Staggered painterly wet European cobblestones
  const rows = 12;
  const cols = 8;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = r * rh;
      const seed = (r * 31 + col * 17 + 100) % 23;
      const shade = 44 + (seed % 5) * 7;
      ctx.fillStyle = `rgb(${shade}, ${shade + 10}, ${shade + 24})`;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, cw - 6, rh - 6, 7);
      ctx.fill();

      // Subtle wet-sheen top bevel highlight
      ctx.fillStyle =
        seed % 4 === 0 ? "rgba(255, 205, 130, 0.14)" : "rgba(170, 205, 245, 0.16)";
      ctx.fillRect(x + 7, y + 5, cw - 14, 5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function makeRainGlassTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "rgba(120, 165, 215, 0.24)");
  g.addColorStop(0.5, "rgba(92, 132, 182, 0.16)");
  g.addColorStop(1, "rgba(62, 92, 138, 0.28)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);

  // Diagonal wet glare streak
  ctx.strokeStyle = "rgba(215, 236, 255, 0.16)";
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(-20, 120);
  ctx.lineTo(280, 320);
  ctx.stroke();

  // Raindrop rivulets running down the shelter glass
  for (let i = 0; i < 42; i++) {
    const x = (i * 47 + 13) % 246 + 5;
    const y0 = (i * 89 + 19) % 440;
    const len = 26 + (i % 5) * 14;
    ctx.strokeStyle = "rgba(210, 235, 255, 0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + (i % 3 - 1) * 3, y0 + len);
    ctx.stroke();
    ctx.fillStyle = "rgba(235, 246, 255, 0.55)";
    ctx.beginPath();
    ctx.arc(x + (i % 3 - 1) * 3, y0 + len, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBusStopSignTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);

  // Classic enamel red/navy roundel sign
  ctx.fillStyle = "#162642";
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#f2f5fa";
  ctx.stroke();

  ctx.fillStyle = "#d93b42";
  ctx.fillRect(14, 92, 228, 72);
  ctx.strokeStyle = "#f2f5fa";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 92, 228, 72);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 38px 'Arial Black', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("BUS STOP", 128, 130);

  ctx.fillStyle = "#ffd866";
  ctx.font = "800 22px system-ui, sans-serif";
  ctx.fillText("ROUTE 03", 128, 62);
  ctx.fillStyle = "#bcd2f5";
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.fillText("RAIN LINE", 128, 198);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTwentyBillTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 280;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#1f5a38";
  ctx.beginPath();
  ctx.roundRect(4, 4, 504, 272, 22);
  ctx.fill();

  ctx.fillStyle = "#d5ecd4";
  ctx.beginPath();
  ctx.roundRect(18, 18, 476, 244, 14);
  ctx.fill();

  ctx.strokeStyle = "#1f6b3f";
  ctx.lineWidth = 8;
  ctx.strokeRect(30, 30, 452, 220);

  // Center medallion
  ctx.fillStyle = "#2b8a52";
  ctx.beginPath();
  ctx.ellipse(256, 140, 88, 74, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f6d860";
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 88px 'Arial Black', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("$20", 256, 144);

  // Corner numerals
  ctx.fillStyle = "#185934";
  ctx.font = "900 36px 'Arial Black', sans-serif";
  ctx.fillText("20", 66, 66);
  ctx.fillText("20", 446, 66);
  ctx.fillText("20", 66, 218);
  ctx.fillText("20", 446, 218);

  ctx.fillStyle = "#1c6b3d";
  ctx.font = "800 20px system-ui, sans-serif";
  ctx.fillText("FOUND IN COAT POCKET!", 256, 232);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFreeCoffeeTagTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 300;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#2b1d18";
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 288, 28);
  ctx.fill();
  ctx.strokeStyle = "#f7c85c";
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = "#f7c85c";
  ctx.fillRect(30, 28, 452, 54);
  ctx.fillStyle = "#241611";
  ctx.font = "900 32px 'Arial Black', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("BARISTA SPECIAL ★", 256, 56);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 72px 'Arial Black', sans-serif";
  ctx.fillText("FREE!", 256, 152);

  ctx.fillStyle = "#ffdf9e";
  ctx.font = "800 30px system-ui, sans-serif";
  ctx.fillText("ON THE HOUSE • $0.00", 256, 232);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeVacationCardTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 340;
  const ctx = c.getContext("2d")!;

  // Crisp calendar paper card
  ctx.fillStyle = "#fffaf0";
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 324, 24);
  ctx.fill();
  ctx.strokeStyle = "#16304c";
  ctx.lineWidth = 10;
  ctx.stroke();

  // Top calendar header bar
  ctx.fillStyle = "#1c6dd0";
  ctx.beginPath();
  ctx.roundRect(13, 13, 486, 76, [18, 18, 0, 0]);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 34px 'Arial Black', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("2 WEEKS PAID VACATION", 256, 52);

  // Subtle calendar grid behind stamp
  ctx.strokeStyle = "rgba(30, 58, 95, 0.16)";
  ctx.lineWidth = 3;
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 5; col++) {
      ctx.strokeRect(36 + col * 88, 108 + r * 66, 76, 54);
    }
  }

  // Bold rotated green APPROVED stamp!
  ctx.save();
  ctx.translate(256, 206);
  ctx.rotate(-0.11);
  ctx.fillStyle = "rgba(22, 163, 74, 0.14)";
  ctx.beginPath();
  ctx.roundRect(-204, -56, 408, 112, 16);
  ctx.fill();
  ctx.strokeStyle = "#15803d";
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = "#15803d";
  ctx.font = "900 58px 'Arial Black', sans-serif";
  ctx.fillText("APPROVED ✓", 0, 4);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeOfferCardTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 340;
  const ctx = c.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 0, 512, 340);
  g.addColorStop(0, "#1d1438");
  g.addColorStop(1, "#331a54");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 324, 26);
  ctx.fill();
  ctx.strokeStyle = "#ffd84d";
  ctx.lineWidth = 12;
  ctx.stroke();

  // Golden inbox badge
  ctx.fillStyle = "#ffd84d";
  ctx.beginPath();
  ctx.roundRect(66, 34, 380, 54, 999);
  ctx.fill();
  ctx.fillStyle = "#1d1438";
  ctx.font = "900 28px 'Arial Black', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★ DREAM JOB OFFER ★", 256, 62);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 56px 'Arial Black', sans-serif";
  ctx.fillText("YOU'RE HIRED!", 256, 164);

  ctx.fillStyle = "#6ee7b7";
  ctx.font = "800 30px system-ui, sans-serif";
  ctx.fillText("WELCOME TO THE TEAM!", 256, 242);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoardingPassTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 360;
  c.height = 560;
  const ctx = c.getContext("2d")!;

  // Luxury midnight-navy & gold First-Class Boarding Pass
  const g = ctx.createLinearGradient(0, 0, 0, 560);
  g.addColorStop(0, "#101b38");
  g.addColorStop(1, "#1e2e5c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(8, 8, 344, 544, 26);
  ctx.fill();
  ctx.strokeStyle = "#ffd84d";
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = "#ffd84d";
  ctx.fillRect(14, 14, 332, 86);
  ctx.fillStyle = "#0e1730";
  ctx.font = "900 32px 'Arial Black', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FIRST CLASS ✈", 180, 58);

  ctx.fillStyle = "#a5f3fc";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText("GATE UPGRADE", 180, 146);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 84px 'Arial Black', sans-serif";
  ctx.fillText("1A", 180, 236);

  ctx.fillStyle = "#ffd84d";
  ctx.font = "900 30px 'Arial Black', sans-serif";
  ctx.fillText("FREE UPGRADE!", 180, 326);

  // Perforated dashed tear line
  ctx.strokeStyle = "rgba(255, 216, 77, 0.55)";
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(28, 392);
  ctx.lineTo(332, 392);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp barcode graphic
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 24; i++) {
    const bw = i % 3 === 0 ? 7 : 4;
    ctx.fillRect(46 + i * 11, 424, bw, 88);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrescentMoonTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 512, 512);

  // Soft outer golden moonlight halo
  const halo = ctx.createRadialGradient(256, 256, 70, 256, 256, 245);
  halo.addColorStop(0, "rgba(255, 236, 150, 0.52)");
  halo.addColorStop(0.5, "rgba(255, 206, 86, 0.18)");
  halo.addColorStop(1, "rgba(255, 206, 86, 0.0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 512, 512);

  // Draw crisp glowing crescent moon using offscreen mask
  const m = document.createElement("canvas");
  m.width = 512;
  m.height = 512;
  const mctx = m.getContext("2d")!;
  const mg = mctx.createLinearGradient(140, 120, 340, 390);
  mg.addColorStop(0, "#fff8cf");
  mg.addColorStop(0.55, "#ffe066");
  mg.addColorStop(1, "#f5a623");
  mctx.fillStyle = mg;
  mctx.beginPath();
  mctx.arc(246, 256, 134, 0, Math.PI * 2);
  mctx.fill();

  mctx.globalCompositeOperation = "destination-out";
  mctx.beginPath();
  mctx.arc(308, 224, 114, 0, Math.PI * 2);
  mctx.fill();

  ctx.drawImage(m, 0, 0);

  // Cute twinkling 4-point stars nestled in the crescent curve
  const drawStar = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = "#fff9db";
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx, cy, cx + r, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy + r);
    ctx.quadraticCurveTo(cx, cy, cx - r, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy - r);
    ctx.fill();
  };
  drawStar(308, 214, 24);
  drawStar(348, 268, 14);
  drawStar(276, 166, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSteamWispTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, "rgba(255, 250, 240, 0.80)");
  g.addColorStop(0.55, "rgba(235, 242, 255, 0.35)");
  g.addColorStop(1, "rgba(235, 242, 255, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLampHaloTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  g.addColorStop(0, "rgba(255, 224, 130, 0.72)");
  g.addColorStop(0.35, "rgba(255, 190, 85, 0.32)");
  g.addColorStop(0.72, "rgba(255, 165, 65, 0.08)");
  g.addColorStop(1, "rgba(255, 165, 65, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyBackdropTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#142038");
  g.addColorStop(0.45, "#233554");
  g.addColorStop(0.78, "#334d6e");
  g.addColorStop(1, "#1c2b42");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);

  // Soft painterly rain clouds
  for (let i = 0; i < 8; i++) {
    const cx = (i * 73 + 20) % 256;
    const cy = 65 + (i % 4) * 58;
    const cg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 86);
    cg.addColorStop(0, "rgba(110, 145, 190, 0.16)");
    cg.addColorStop(1, "rgba(110, 145, 190, 0)");
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 90, cy - 90, 180, 180);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const RainBusStopWorld: React.FC<RainBusStopWorldProps> = ({
  t,
  phase,
  a1BillP,
  a2CoffeeP,
  b1ApproveP,
  b2OfferP,
  c1MoonP,
  c1TicketP,
  lampGlow,
}) => {
  const textures = useMemo(
    () => ({
      cobble: makeCobblestoneTex(),
      glass: makeRainGlassTex(),
      busSign: makeBusStopSignTex(),
      bill20: makeTwentyBillTex(),
      freeTag: makeFreeCoffeeTagTex(),
      vacation: makeVacationCardTex(),
      offer: makeOfferCardTex(),
      boarding: makeBoardingPassTex(),
      moon: makeCrescentMoonTex(),
      steam: makeSteamWispTex(),
      lampHalo: makeLampHaloTex(),
      sky: makeSkyBackdropTex(),
    }),
    []
  );

  const mats = useMemo(() => {
    const klaus = (opts: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial(opts);
      applyKlausWorldShader(m);
      return m;
    };

    return {
      skyMat: new THREE.MeshBasicMaterial({ map: textures.sky, fog: false }),
      cobbleMat: klaus({ map: textures.cobble, roughness: 0.42, metalness: 0.12 }),
      asphaltMat: klaus({ color: "#192130", roughness: 0.48, metalness: 0.14 }),
      curbMat: klaus({ color: "#58687e", roughness: 0.65 }),
      puddleMat: new THREE.MeshStandardMaterial({
        color: "#223b5c",
        roughness: 0.08,
        metalness: 0.65,
        transparent: true,
        opacity: 0.84,
      }),
      rippleMat: new THREE.MeshBasicMaterial({
        color: "#b8dcff",
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
      }),
      ironMat: klaus({ color: "#222c3c", roughness: 0.45, metalness: 0.55 }),
      ironTrimMat: klaus({ color: "#34445c", roughness: 0.42, metalness: 0.48 }),
      benchWoodMat: klaus({ color: "#7a4c2e", roughness: 0.72 }),
      darkWoodMat: klaus({ color: "#4d301f", roughness: 0.78 }),
      glassMat: new THREE.MeshStandardMaterial({
        map: textures.glass,
        transparent: true,
        opacity: 0.58,
        roughness: 0.15,
        metalness: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      busSignMat: new THREE.MeshBasicMaterial({
        map: textures.busSign,
        transparent: true,
        side: THREE.DoubleSide,
      }),
      lampBulbMat: new THREE.MeshBasicMaterial({ color: "#ffe39e" }),
      lampHaloMat: new THREE.MeshBasicMaterial({
        map: textures.lampHalo,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
      buildingDarkMat: klaus({ color: "#1c273d", roughness: 0.85 }),
      buildingMidMat: klaus({ color: "#24334d", roughness: 0.82 }),
      winWarmMat: new THREE.MeshBasicMaterial({ color: "#ffca6e" }),
      winSoftMat: new THREE.MeshBasicMaterial({ color: "#8cb8e8" }),
      cafeAwningMat: klaus({ color: "#a8333a", roughness: 0.75 }),
      umbrellaYellowMat: klaus({ color: "#facc15", roughness: 0.48 }),
      rainStreakMat: new THREE.MeshBasicMaterial({
        color: "#b8d9ff",
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      rainGoldMat: new THREE.MeshBasicMaterial({
        color: "#ffe99e",
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      // Beat-exclusive prop materials
      billMat: new THREE.MeshBasicMaterial({
        map: textures.bill20,
        side: THREE.DoubleSide,
      }),
      cupBodyMat: klaus({ color: "#f6efe4", roughness: 0.55 }),
      cupSleeveMat: klaus({ color: "#c27d42", roughness: 0.72 }),
      cupLidMat: klaus({ color: "#1e2633", roughness: 0.42 }),
      freeTagMat: new THREE.MeshBasicMaterial({
        map: textures.freeTag,
        side: THREE.DoubleSide,
      }),
      steamMat: new THREE.MeshBasicMaterial({
        map: textures.steam,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      vacationMat: new THREE.MeshBasicMaterial({
        map: textures.vacation,
        side: THREE.DoubleSide,
      }),
      offerMat: new THREE.MeshBasicMaterial({
        map: textures.offer,
        side: THREE.DoubleSide,
      }),
      boardingMat: new THREE.MeshBasicMaterial({
        map: textures.boarding,
        side: THREE.DoubleSide,
      }),
      moonMat: new THREE.MeshBasicMaterial({
        map: textures.moon,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      sparkleGoldMat: new THREE.MeshBasicMaterial({ color: "#ffe259" }),
      sparkleMintMat: new THREE.MeshBasicMaterial({ color: "#5ef2c8" }),
      sparklePinkMat: new THREE.MeshBasicMaterial({ color: "#ff7597" }),
      brassPostMat: klaus({ color: "#3b475c", roughness: 0.45, metalness: 0.5 }),
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((tx) => tx.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [textures, mats]);

  // Deterministic falling rain streaks spanning background + sides (keeping dry shelter pocket around Alex's face!)
  const rainDrops = useMemo(() => {
    return Array.from({ length: 58 }, (_, i) => {
      let x = ((i * 0.73) % 5.6) - 2.8;
      const z = -3.8 + ((i * 1.13) % 5.4);
      // Alex stands under the bus shelter at x=0, z=-0.38 -> keep foreground rain outside his face corridor!
      if (z > -0.55 && Math.abs(x) < 0.62) {
        x = x < 0 ? x - 0.68 : x + 0.68;
      }
      return {
        x,
        z,
        speed: 3.8 + (i % 5) * 0.55,
        phase: (i * 0.37) % 1,
        len: 0.22 + (i % 4) * 0.06,
      };
    });
  }, []);

  const isMoonPhase = phase === "c1" || phase === "outro";
  const rainMat = isMoonPhase && c1MoonP > 0.35 ? mats.rainGoldMat : mats.rainStreakMat;

  // Dynamic lamp warmth
  mats.lampHaloMat.opacity = 0.52 + lampGlow * 0.44 + Math.sin(t * 7.0) * 0.04;

  return (
    <group>
      {/* Distant Painterly Rainy Sky Backdrop */}
      <mesh position={[0, 3.8, -11.5]} material={mats.skyMat} layers={NOINK}>
        <planeGeometry args={[22, 14]} />
      </mesh>

      {/* Wet Cobblestone Sidewalk Deck */}
      <mesh
        position={[0, 0, -0.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.cobbleMat}
      >
        <planeGeometry args={[14, 9]} />
      </mesh>

      {/* Granite Curb & Rain-Slicked Street Beyond */}
      <mesh position={[0, -0.04, -4.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mats.asphaltMat}>
        <planeGeometry args={[18, 6]} />
      </mesh>
      <mesh position={[0, 0.04, -1.75]} receiveShadow castShadow material={mats.curbMat}>
        <boxGeometry args={[14, 0.10, 0.18]} />
      </mesh>

      {/* Rain Puddle in Front-Left Foreground with Concentric Expanding Raindrop Ripples */}
      <group position={[-0.35, 0.008, 0.52]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1.45, 0.92, 1]} material={mats.puddleMat}>
          <circleGeometry args={[0.58, 28]} />
        </mesh>
        {[0, 1, 2].map((ri) => {
          const cyc = ((t * 0.95 + ri * 0.333) % 1 + 1) % 1;
          const rad = 0.04 + cyc * 0.24;
          const rx = (ri - 1) * 0.24;
          const rz = (ri % 2 === 0 ? -0.10 : 0.12);
          return (
            <mesh
              key={ri}
              position={[rx, 0.006, rz]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[1, 1, 1]}
              material={mats.rippleMat}
              layers={NOINK}
            >
              <ringGeometry args={[rad, rad + 0.015 * (1 - cyc * 0.6), 24]} />
            </mesh>
          );
        })}
      </group>

      {/* Misty Noir City Streetscape Silhouettes Across the Wet Street (z = -5.4..-7.2) */}
      <group position={[0, 0, -5.8]}>
        {/* Left Brownstone Townhouse */}
        <group position={[-2.5, 0, -0.4]}>
          <mesh position={[0, 2.6, 0]} material={mats.buildingDarkMat}>
            <boxGeometry args={[2.5, 5.2, 1.4]} />
          </mesh>
          {[1.3, 2.4, 3.5].map((wy, wi) =>
            [-0.65, 0.15, 0.85].map((wx, xi) => (
              <mesh
                key={`${wi}-${xi}`}
                position={[wx, wy, 0.72]}
                material={(wi + xi) % 2 === 0 ? mats.winWarmMat : mats.winSoftMat}
                layers={NOINK}
              >
                <planeGeometry args={[0.36, 0.52]} />
              </mesh>
            ))
          )}
        </group>

        {/* Center Cozy Corner Building with Warm Red Café Awning */}
        <group position={[0.1, 0, -1.1]}>
          <mesh position={[0, 2.9, 0]} material={mats.buildingMidMat}>
            <boxGeometry args={[2.9, 5.8, 1.5]} />
          </mesh>
          {/* Warm glowing street-level café window */}
          <mesh position={[0, 0.85, 0.78]} material={mats.winWarmMat} layers={NOINK}>
            <planeGeometry args={[1.65, 0.88]} />
          </mesh>
          {/* Striped awning */}
          <mesh position={[0, 1.42, 0.94]} rotation={[0.42, 0, 0]} material={mats.cafeAwningMat}>
            <boxGeometry args={[1.95, 0.10, 0.52]} />
          </mesh>
          {[2.3, 3.4, 4.5].map((wy, wi) =>
            [-0.8, 0.0, 0.8].map((wx, xi) => (
              <mesh
                key={`${wi}-${xi}`}
                position={[wx, wy, 0.77]}
                material={(wi + xi) % 3 === 0 ? mats.winWarmMat : mats.winSoftMat}
                layers={NOINK}
              >
                <planeGeometry args={[0.40, 0.56]} />
              </mesh>
            ))
          )}
        </group>

        {/* Right Noir Building Silhouette */}
        <group position={[2.7, 0, -0.3]}>
          <mesh position={[0, 2.4, 0]} material={mats.buildingDarkMat}>
            <boxGeometry args={[2.4, 4.8, 1.4]} />
          </mesh>
          {[1.4, 2.5, 3.6].map((wy, wi) =>
            [-0.55, 0.45].map((wx, xi) => (
              <mesh
                key={`${wi}-${xi}`}
                position={[wx, wy, 0.72]}
                material={(wi + xi) % 2 === 1 ? mats.winWarmMat : mats.winSoftMat}
                layers={NOINK}
              >
                <planeGeometry args={[0.38, 0.52]} />
              </mesh>
            ))
          )}
        </group>
      </group>

      {/* Classic Wrought-Iron & Rain-Streaked Glass Bus Shelter Behind Alex (z = -1.16) */}
      <group position={[0.0, 0, -1.16]}>
        {/* Four sturdy iron shelter pillars */}
        {[
          [-1.28, 1.24, -0.26],
          [0.0, 1.24, -0.26],
          [1.28, 1.24, -0.26],
          [-1.28, 1.24, 0.44],
          [1.28, 1.24, 0.44],
        ].map((p, idx) => (
          <mesh key={idx} position={p as [number, number, number]} castShadow material={mats.ironMat}>
            <boxGeometry args={[0.075, 2.48, 0.075]} />
          </mesh>
        ))}

        {/* Horizontal iron crossbars */}
        <mesh position={[0, 2.44, -0.26]} castShadow material={mats.ironMat}>
          <boxGeometry args={[2.70, 0.09, 0.09]} />
        </mesh>
        <mesh position={[0, 2.44, 0.44]} castShadow material={mats.ironMat}>
          <boxGeometry args={[2.70, 0.09, 0.09]} />
        </mesh>
        <mesh position={[0, 0.22, -0.26]} material={mats.ironTrimMat}>
          <boxGeometry args={[2.60, 0.06, 0.06]} />
        </mesh>

        {/* Slightly sloped glass & iron shelter roof canopy */}
        <group position={[0, 2.52, 0.12]} rotation={[0.09, 0, 0]}>
          <mesh castShadow material={mats.ironTrimMat}>
            <boxGeometry args={[2.92, 0.07, 1.12]} />
          </mesh>
          <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.glassMat} layers={NOINK}>
            <planeGeometry args={[2.72, 0.96]} />
          </mesh>
        </group>

        {/* Back rain-streaked glass panes */}
        <mesh position={[-0.64, 1.32, -0.26]} material={mats.glassMat} layers={NOINK}>
          <planeGeometry args={[1.18, 2.08]} />
        </mesh>
        <mesh position={[0.64, 1.32, -0.26]} material={mats.glassMat} layers={NOINK}>
          <planeGeometry args={[1.18, 2.08]} />
        </mesh>

        {/* Left side glass wind-screen */}
        <mesh position={[-1.28, 1.32, 0.09]} rotation={[0, Math.PI / 2, 0]} material={mats.glassMat} layers={NOINK}>
          <planeGeometry args={[0.62, 2.08]} />
        </mesh>

        {/* Warm Teak-Wood Bus-Stop Bench */}
        <group position={[0, 0, 0.04]}>
          <mesh position={[0, 0.48, 0]} castShadow receiveShadow material={mats.benchWoodMat}>
            <boxGeometry args={[1.92, 0.065, 0.42]} />
          </mesh>
          <mesh position={[0, 0.72, -0.17]} rotation={[-0.12, 0, 0]} castShadow material={mats.benchWoodMat}>
            <boxGeometry args={[1.92, 0.20, 0.045]} />
          </mesh>
          {[-0.76, 0.76].map((bx) => (
            <mesh key={bx} position={[bx, 0.24, 0]} castShadow material={mats.ironMat}>
              <boxGeometry args={[0.07, 0.48, 0.36]} />
            </mesh>
          ))}
        </group>

        {/* Iconic Enamel Roundel BUS STOP Signpost on Left Side */}
        <group position={[-1.56, 0, 0.34]} rotation={[0, 0.22, 0]}>
          <mesh position={[0, 1.32, 0]} castShadow material={mats.ironMat}>
            <cylinderGeometry args={[0.032, 0.038, 2.64, 12]} />
          </mesh>
          <mesh position={[0, 2.38, 0.04]} material={mats.busSignMat} layers={NOINK}>
            <planeGeometry args={[0.42, 0.42]} />
          </mesh>
        </group>
      </group>

      {/* Glowing Warm Amber Victorian Streetlamp (Right-Back at x = 1.24, z = -1.04) */}
      <group position={[1.24, 0, -1.04]} rotation={[0, -0.35, 0]}>
        {/* Fluted iron base */}
        <mesh position={[0, 0.28, 0]} castShadow material={mats.ironMat}>
          <cylinderGeometry args={[0.08, 0.13, 0.56, 10]} />
        </mesh>
        {/* Tall slim iron lamppost */}
        <mesh position={[0, 1.56, 0]} castShadow material={mats.ironMat}>
          <cylinderGeometry args={[0.042, 0.056, 2.25, 10]} />
        </mesh>
        {/* Ornate collar */}
        <mesh position={[0, 2.55, 0]} material={mats.ironTrimMat}>
          <cylinderGeometry args={[0.14, 0.06, 0.12, 8]} />
        </mesh>
        {/* Warm glowing amber lantern housing */}
        <mesh position={[0, 2.78, 0]} material={mats.lampBulbMat} layers={NOINK}>
          <cylinderGeometry args={[0.16, 0.11, 0.34, 6]} />
        </mesh>
        {/* Soft glowing radial bloom halo */}
        <mesh position={[0, 2.78, 0.06]} material={mats.lampHaloMat} layers={NOINK}>
          <planeGeometry args={[1.45, 1.45]} />
        </mesh>
        {/* Victorian pointed cap + finial */}
        <mesh position={[0, 3.04, 0]} castShadow material={mats.ironMat}>
          <coneGeometry args={[0.24, 0.22, 6]} />
        </mesh>
        <mesh position={[0, 3.18, 0]} material={mats.ironTrimMat}>
          <sphereGeometry args={[0.04, 10, 10]} />
        </mesh>
      </group>

      {/* Low Rain-Slicked Wooden Curbside Stool / Prop Stand on Front-Left (x = -0.58, z = 0.16) */}
      <group position={[-0.58, 0, 0.16]} rotation={[0, 0.24, 0]}>
        <mesh position={[0, 0.47, 0]} castShadow receiveShadow material={mats.benchWoodMat}>
          <boxGeometry args={[0.68, 0.055, 0.44]} />
        </mesh>
        {[
          [-0.26, 0.23, 0.15],
          [0.26, 0.23, 0.15],
          [-0.26, 0.23, -0.15],
          [0.26, 0.23, -0.15],
        ].map((lp, idx) => (
          <mesh key={idx} position={lp as [number, number, number]} castShadow material={mats.ironMat}>
            <boxGeometry args={[0.055, 0.46, 0.055]} />
          </mesh>
        ))}

        {/* Rolled Bright Yellow Umbrella resting cheerfully across the stool corner */}
        <group position={[-0.18, 0.54, 0.12]} rotation={[0.08, 0.35, 1.48]}>
          <mesh castShadow material={mats.umbrellaYellowMat}>
            <cylinderGeometry args={[0.022, 0.042, 0.46, 12]} />
          </mesh>
          <mesh position={[0, -0.26, 0]} material={mats.darkWoodMat}>
            <cylinderGeometry args={[0.012, 0.012, 0.10, 8]} />
          </mesh>
        </group>

        {/* A2 ONLY: Steaming Artisanal Coffee Cup right on the front-left wooden stand! */}
        {a2CoffeeP > 0.01 && (
          <group
            position={[0.10, 0.50, -0.02]}
            scale={[a2CoffeeP, a2CoffeeP, a2CoffeeP]}
          >
            {/* Paper cup body */}
            <mesh position={[0, 0.11, 0]} castShadow material={mats.cupBodyMat}>
              <cylinderGeometry args={[0.078, 0.056, 0.22, 18]} />
            </mesh>
            {/* Kraft heat sleeve */}
            <mesh position={[0, 0.105, 0]} material={mats.cupSleeveMat}>
              <cylinderGeometry args={[0.072, 0.062, 0.095, 18]} />
            </mesh>
            {/* Snapped lid */}
            <mesh position={[0, 0.232, 0]} castShadow material={mats.cupLidMat}>
              <cylinderGeometry args={[0.084, 0.080, 0.032, 18]} />
            </mesh>
            {/* Cozy drifting warm coffee steam wisps */}
            {[0, 1, 2, 3].map((si) => {
              const cyc = ((t * 0.9 + si * 0.25) % 1 + 1) % 1;
              return (
                <mesh
                  key={si}
                  position={[
                    Math.sin(t * 3.0 + si * 1.8) * 0.035,
                    0.29 + cyc * 0.42,
                    0.02,
                  ]}
                  material={mats.steamMat}
                  layers={NOINK}
                >
                  <planeGeometry args={[0.12 + cyc * 0.10, 0.12 + cyc * 0.10]} />
                </mesh>
              );
            })}
          </group>
        )}
      </group>

      {/* ===================================================================== */}
      {/* BEAT-EXCLUSIVE MNEMONIC DISPLAY PROPS (cleanly cleared between tiers) */}
      {/* ===================================================================== */}

      {/* A1 ONLY ("happy"): Crisp floating $20 Green Banknote + golden sparkles */}
      {a1BillP > 0.01 && (
        <group
          position={[-0.48, 1.44 + Math.sin(t * 2.8) * 0.035, -0.18]}
          rotation={[0, 0.22 + Math.sin(t * 1.9) * 0.08, Math.sin(t * 2.2) * 0.05]}
          scale={[a1BillP, a1BillP, a1BillP]}
        >
          <mesh material={mats.billMat} layers={NOINK}>
            <planeGeometry args={[0.50, 0.27]} />
          </mesh>
          {[0, 1, 2, 3].map((si) => {
            const ang = t * 2.1 + (si * Math.PI) / 2;
            return (
              <mesh
                key={si}
                position={[Math.cos(ang) * 0.30, Math.sin(ang) * 0.18, 0.03]}
                rotation={[0, 0, t * 3.2 + si]}
                material={mats.sparkleGoldMat}
                layers={NOINK}
              >
                <octahedronGeometry args={[0.024, 0]} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* A2 ONLY ("delighted"): Crisp "FREE!" Café Tag floating cleanly above the steaming cup */}
      {a2CoffeeP > 0.01 && (
        <group
          position={[-0.48, 1.44 + Math.sin(t * 2.5) * 0.025, -0.18]}
          rotation={[0, 0.20, Math.sin(t * 2.0) * 0.03]}
          scale={[a2CoffeeP, a2CoffeeP, a2CoffeeP]}
        >
          <mesh material={mats.freeTagMat} layers={NOINK}>
            <planeGeometry args={[0.48, 0.28]} />
          </mesh>
        </group>
      )}

      {/* B1 ONLY ("thrilled"): Grounded Stand + Stamped "VACATION APPROVED ✓" Calendar Card */}
      {b1ApproveP > 0.01 && (
        <group
          position={[-0.48, 0, -0.20]}
          rotation={[0, 0.20, 0]}
          scale={[b1ApproveP, b1ApproveP, b1ApproveP]}
        >
          <mesh position={[0, 0.03, -0.022]} castShadow material={mats.brassPostMat}>
            <cylinderGeometry args={[0.08, 0.10, 0.06, 12]} />
          </mesh>
          <mesh position={[0, 0.68, -0.022]} castShadow material={mats.brassPostMat}>
            <cylinderGeometry args={[0.014, 0.018, 1.32, 10]} />
          </mesh>
          <mesh position={[0, 1.44, 0]} material={mats.vacationMat} layers={NOINK}>
            <planeGeometry args={[0.50, 0.33]} />
          </mesh>
        </group>
      )}

      {/* B2 ONLY ("ecstatic"): Floating Glowing Golden "DREAM JOB OFFER" Card + Electric Sparkle Burst! */}
      {b2OfferP > 0.01 && (
        <group
          position={[-0.48, 1.44 + Math.sin(t * 3.4) * 0.035, -0.16]}
          rotation={[0, 0.22, Math.sin(t * 2.8) * 0.04]}
          scale={[b2OfferP, b2OfferP, b2OfferP]}
        >
          <mesh material={mats.offerMat} layers={NOINK}>
            <planeGeometry args={[0.52, 0.34]} />
          </mesh>
          {/* Joyful electric starburst confetti orbiting the offer card */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((ci) => {
            const ang = (ci / 8) * Math.PI * 2 + t * 1.8;
            const rad = 0.32 + Math.sin(t * 4.5 + ci) * 0.05;
            const m =
              ci % 3 === 0
                ? mats.sparkleGoldMat
                : ci % 3 === 1
                ? mats.sparkleMintMat
                : mats.sparklePinkMat;
            return (
              <mesh
                key={ci}
                position={[Math.cos(ang) * rad, Math.sin(ang) * rad * 0.72, 0.04]}
                rotation={[t * 3.5 + ci, t * 2.7, ci]}
                material={m}
                layers={NOINK}
              >
                <octahedronGeometry args={[0.026, 0]} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* C1 & OUTRO ("over the moon"): Luminous Glowing Golden Crescent Moon Rising Above the Rainy Shelter! */}
      {c1MoonP > 0.01 && (
        <group
          position={[-0.48, 1.46 + c1MoonP * 0.32 + Math.sin(t * 1.8) * 0.025, -0.78]}
          scale={[c1MoonP * 0.88, c1MoonP * 0.88, c1MoonP * 0.88]}
        >
          <mesh material={mats.moonMat} layers={NOINK}>
            <planeGeometry args={[1.05, 1.05]} />
          </mesh>
          {/* Drifting golden stardust around the crescent moon */}
          {[0, 1, 2, 3, 4, 5].map((si) => {
            const ang = t * 1.2 + (si * Math.PI) / 3;
            const r = 0.42 + (si % 2) * 0.14;
            return (
              <mesh
                key={si}
                position={[Math.cos(ang) * r, Math.sin(ang) * r * 0.78, 0.05]}
                rotation={[0, 0, t * 2.5 + si]}
                material={mats.sparkleGoldMat}
                layers={NOINK}
              >
                <octahedronGeometry args={[0.022 + (si % 2) * 0.01, 0]} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* C1 ONLY: Right-Midground Glowing First-Class Boarding Pass ("SEAT 1A • FREE UPGRADE"), cleanly above captions & inside right margin! */}
      {c1TicketP > 0.01 && (
        <group
          position={[0.48, 1.38 + Math.sin(t * 3.2) * 0.025, -0.06]}
          rotation={[0, -0.26, Math.sin(t * 2.2) * 0.03]}
          scale={[c1TicketP, c1TicketP, c1TicketP]}
        >
          <mesh material={mats.boardingMat} layers={NOINK}>
            <planeGeometry args={[0.34, 0.50]} />
          </mesh>
        </group>
      )}

      {/* Animated Slanted Pouring Rain Streaks Across the Entire Scene */}
      {rainDrops.map((rd, idx) => {
        const cyc = ((t * rd.speed * 0.36 + rd.phase) % 1 + 1) % 1;
        const rx = rd.x - cyc * 0.36;
        const ry = 3.6 - cyc * 3.85;
        return (
          <mesh
            key={idx}
            position={[rx, ry, rd.z]}
            rotation={[0, 0, -0.10]}
            material={rainMat}
            layers={NOINK}
          >
            <planeGeometry args={[0.010, rd.len]} />
          </mesh>
        );
      })}
    </group>
  );
};
