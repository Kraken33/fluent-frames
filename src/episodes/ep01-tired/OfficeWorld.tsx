import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { applyKlausWorldShader } from "../../engine/klausShade";

export type WorkdayPhase = "hook" | "a1" | "a2" | "b1" | "b2" | "c1" | "outro";

type OfficeWorldProps = {
  t: number;
  phase: WorkdayPhase;
  /** 0..1 progress of heavy folder stack slamming onto desk during B1 */
  folderDropP: number;
  /** 0..1 pulse for the 3 AM "Boss: Quick call?" popup on the laptop */
  bossPingP: number;
  /** How many coffee mugs are currently piled on the desk (1..9) */
  mugCount: number;
  /** Whether the warm desk lamp is turned on (dusk/night) */
  lampOn: boolean;
  /** Subtle tremble intensity for B2/C1 caffeine jitters */
  jitter: number;
};

function makeWoodTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#8a5a38";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 64; i++) {
    const y = i * 8;
    ctx.fillStyle = i % 2 === 0 ? "rgba(58,34,18,0.16)" : "rgba(210,152,98,0.10)";
    ctx.fillRect(0, y, 512, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeFloorTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#5c4230";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(38,24,16,0.18)" : "rgba(148,106,72,0.10)";
    ctx.fillRect(0, i * 32, 512, 30);
    ctx.fillStyle = "rgba(26,16,10,0.35)";
    ctx.fillRect(0, i * 32 + 30, 512, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function makePosterTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 360;
  c.height = 480;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f5ead6";
  ctx.fillRect(0, 0, 360, 480);
  ctx.strokeStyle = "#1d1126";
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 332, 452);

  // Stylized warm sunburst graphic
  ctx.fillStyle = "#e87e3c";
  ctx.beginPath();
  ctx.arc(180, 195, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1d1126";
  ctx.lineWidth = 7;
  ctx.stroke();

  // Mountain triangle
  ctx.fillStyle = "#2d4c6e";
  ctx.beginPath();
  ctx.moveTo(64, 295);
  ctx.lineTo(180, 140);
  ctx.lineTo(296, 295);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#1d1126";
  ctx.font = "900 34px Arial Black, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("STAY", 180, 362);
  ctx.fillText("FOCUSED!", 180, 408);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawSkylineCanvas(ctx: CanvasRenderingContext2D, phase: WorkdayPhase, t: number) {
  const w = 512;
  const h = 512;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (phase === "hook" || phase === "a1") {
    g.addColorStop(0, "#4ea6f0");
    g.addColorStop(0.65, "#9fd8ff");
    g.addColorStop(1, "#ffe5ba");
  } else if (phase === "a2") {
    g.addColorStop(0, "#5e9ad1");
    g.addColorStop(0.65, "#b7d3e8");
    g.addColorStop(1, "#f2d2a7");
  } else if (phase === "b1") {
    g.addColorStop(0, "#2f3366");
    g.addColorStop(0.55, "#9c4d6e");
    g.addColorStop(1, "#ff914d");
  } else if (phase === "b2") {
    g.addColorStop(0, "#0b122b");
    g.addColorStop(0.65, "#192852");
    g.addColorStop(1, "#2a3c6b");
  } else {
    // c1 / outro: deep 3 AM cobalt-violet night
    g.addColorStop(0, "#060917");
    g.addColorStop(0.6, "#111a3b");
    g.addColorStop(1, "#1c284f");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Sun or crescent moon + stars
  if (phase === "hook" || phase === "a1" || phase === "a2") {
    ctx.fillStyle = "#fff5cc";
    ctx.beginPath();
    ctx.arc(phase === "a2" ? 340 : 165, phase === "a2" ? 115 : 135, 38, 0, Math.PI * 2);
    ctx.fill();
  } else if (phase === "b2" || phase === "c1" || phase === "outro") {
    // Deterministic stars
    ctx.fillStyle = "rgba(255,250,220,0.75)";
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 97 + 31) % 480) + 16;
      const sy = ((i * 53 + 19) % 240) + 18;
      const r = i % 3 === 0 ? 2.6 : 1.5;
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.fillStyle = "#f2e7bd";
    ctx.beginPath();
    ctx.arc(370, 105, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = phase === "b2" ? "#0f1938" : "#0a1026";
    ctx.beginPath();
    ctx.arc(384, 96, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // City silhouette buildings
  const bldgs = [
    [10, 290, 82, 222],
    [88, 240, 74, 272],
    [156, 310, 92, 202],
    [242, 215, 86, 297],
    [322, 275, 76, 237],
    [392, 235, 110, 277],
  ];
  const isNight = phase === "b1" || phase === "b2" || phase === "c1" || phase === "outro";
  ctx.fillStyle = isNight ? "#0d1326" : "#496585";
  for (const [bx, by, bw, bh] of bldgs) {
    ctx.fillRect(bx, by, bw, bh);
    if (isNight) {
      for (let wy = by + 16; wy < h - 18; wy += 24) {
        for (let wx = bx + 12; wx < bx + bw - 14; wx += 20) {
          const lit = ((wx * 7 + wy * 13) % 11) > (phase === "c1" ? 7 : 4);
          if (lit) {
            const flicker = 0.85 + 0.15 * Math.sin(t * 2 + wx);
            ctx.fillStyle = `rgba(255, 214, 122, ${flicker.toFixed(2)})`;
            ctx.fillRect(wx, wy, 9, 13);
          }
        }
      }
      ctx.fillStyle = "#0d1326";
    }
  }
}

function drawClockCanvas(ctx: CanvasRenderingContext2D, phase: WorkdayPhase) {
  const w = 256;
  const h = 256;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#f7f2e8";
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1d1126";
  ctx.lineWidth = 14;
  ctx.stroke();

  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const r0 = i % 3 === 0 ? 84 : 94;
    ctx.strokeStyle = "#1d1126";
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104);
    ctx.stroke();
  }

  const hourMap: Record<WorkdayPhase, number> = {
    hook: 9,
    a1: 9,
    a2: 14,
    b1: 18,
    b2: 23,
    c1: 3,
    outro: 3,
  };
  const hr = hourMap[phase];
  const hrAngle = ((hr % 12) / 12) * Math.PI * 2 - Math.PI / 2;
  const minAngle = -Math.PI / 2; // on the hour

  // Minute hand
  ctx.strokeStyle = "#2d3b54";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(minAngle) * 76, 128 + Math.sin(minAngle) * 76);
  ctx.stroke();

  // Hour hand
  ctx.strokeStyle = phase === "c1" ? "#e02828" : "#1d1126";
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(hrAngle) * 52, 128 + Math.sin(hrAngle) * 52);
  ctx.stroke();

  ctx.fillStyle = "#1d1126";
  ctx.beginPath();
  ctx.arc(128, 128, 9, 0, Math.PI * 2);
  ctx.fill();
}

function drawLaptopScreen(
  ctx: CanvasRenderingContext2D,
  phase: WorkdayPhase,
  bossPingP: number,
  t: number
) {
  const w = 512;
  const h = 320;
  ctx.fillStyle = phase === "b2" || phase === "c1" ? "#0d1629" : "#18243a";
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.fillStyle = "#243554";
  ctx.fillRect(0, 0, w, 42);
  ctx.fillStyle = "#ff5f56";
  ctx.beginPath();
  ctx.arc(24, 21, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffbd2e";
  ctx.beginPath();
  ctx.arc(46, 21, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#27c93f";
  ctx.beginPath();
  ctx.arc(68, 21, 7, 0, Math.PI * 2);
  ctx.fill();

  // Inbox count badge escalating by phase
  const unread =
    phase === "hook" || phase === "a1"
      ? "4 NEW"
      : phase === "a2"
      ? "28 UNREAD"
      : phase === "b1"
      ? "64 UNREAD"
      : phase === "b2"
      ? "119 UNREAD"
      : "204 UNREAD!";
  ctx.fillStyle = phase === "b2" || phase === "c1" ? "#ff3b3b" : "#3a86ff";
  ctx.fillRect(320, 8, 174, 26);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 17px Arial Black, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(unread, 407, 27);

  // Faux spreadsheet / task lines
  for (let i = 0; i < 6; i++) {
    const y = 62 + i * 38;
    ctx.fillStyle = i % 2 === 0 ? "rgba(120,175,255,0.16)" : "rgba(120,175,255,0.08)";
    ctx.fillRect(22, y, 468, 26);
    ctx.fillStyle = i === 0 && (phase === "b2" || phase === "c1") ? "#ff6b6b" : "#8ec5ff";
    ctx.fillRect(32, y + 8, 120 + ((i * 57) % 190), 10);
  }

  // 3 AM Boss "Quick call?" popup overlay (strictly during C1!)
  if (phase === "c1" && bossPingP > 0.02) {
    const pulse = 1 + 0.025 * Math.sin(t * 14);
    ctx.save();
    ctx.translate(w / 2, h / 2 + 10);
    ctx.scale(bossPingP * pulse, bossPingP * pulse);
    ctx.fillStyle = "#b81d1d";
    ctx.strokeStyle = "#ffe047";
    ctx.lineWidth = 7;
    ctx.fillRect(-208, -82, 416, 164);
    ctx.strokeRect(-208, -82, 416, 164);

    ctx.fillStyle = "#ffe047";
    ctx.font = "900 22px Arial Black, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("INCOMING • 3:00 AM", 0, -38);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 38px Arial Black, sans-serif";
    ctx.fillText('BOSS: "Quick call?"', 0, 18);

    ctx.fillStyle = "#ffcfcf";
    ctx.font = "700 20px Inter, sans-serif";
    ctx.fillText("typing...", 0, 56);
    ctx.restore();
  }
}

const MUG_SLOTS: Array<{ pos: [number, number, number]; color: string; rotY: number; tipped?: boolean }> = [
  { pos: [0.58, 0.81, 0.16], color: "#f2efe9", rotY: 0.4 },
  { pos: [0.76, 0.81, 0.02], color: "#e36b3b", rotY: -0.6 },
  { pos: [0.46, 0.81, -0.08], color: "#4da3d9", rotY: 1.2 },
  { pos: [-0.62, 0.81, 0.14], color: "#f0c243", rotY: 0.9 },
  { pos: [0.68, 0.81, 0.28], color: "#68a862", rotY: -1.1 },
  { pos: [-0.76, 0.81, -0.02], color: "#d64e68", rotY: 0.3 },
  { pos: [0.84, 0.81, 0.18], color: "#ebe6dc", rotY: 2.1 },
  { pos: [-0.52, 0.81, 0.28], color: "#8c62b8", rotY: -0.4 },
  { pos: [0.36, 0.81, 0.25], color: "#f2efe9", rotY: 0.7, tipped: true },
];

export const OfficeWorld: React.FC<OfficeWorldProps> = ({
  t,
  phase,
  folderDropP,
  bossPingP,
  mugCount,
  lampOn,
  jitter,
}) => {
  const mats = useMemo(() => {
    const woodTex = makeWoodTex();
    const floorTex = makeFloorTex();
    const posterTex = makePosterTex();

    const makeW = (opts: THREE.MeshStandardMaterialParameters) =>
      applyKlausWorldShader(new THREE.MeshStandardMaterial(opts));

    return {
      woodTex,
      floorTex,
      posterTex,
      floor: makeW({ map: floorTex, roughness: 0.88 }),
      wallBack: makeW({ color: "#cfc6b8", roughness: 0.92 }),
      wallSide: makeW({ color: "#bfb5a6", roughness: 0.92 }),
      baseboard: makeW({ color: "#4a382c", roughness: 0.8 }),
      deskTop: makeW({ map: woodTex, roughness: 0.72 }),
      deskLeg: makeW({ color: "#272d38", roughness: 0.65, metalness: 0.25 }),
      chairFabric: makeW({ color: "#2a3548", roughness: 0.9 }),
      windowFrame: makeW({ color: "#2c3340", roughness: 0.72 }),
      shelfWood: makeW({ color: "#6e472d", roughness: 0.82 }),
      bookRed: makeW({ color: "#b53c3c", roughness: 0.85 }),
      bookBlue: makeW({ color: "#2d5d8f", roughness: 0.85 }),
      bookGold: makeW({ color: "#d49b38", roughness: 0.85 }),
      bookTeal: makeW({ color: "#2d7a72", roughness: 0.85 }),
      plantPot: makeW({ color: "#c4683b", roughness: 0.82 }),
      plantLeaf: makeW({ color: "#3d7a4a", roughness: 0.78 }),
      laptopBody: makeW({ color: "#3b4454", roughness: 0.55, metalness: 0.35 }),
      paperWhite: makeW({ color: "#f2ede4", roughness: 0.92 }),
      folderManila: makeW({ color: "#deb568", roughness: 0.88 }),
      folderRed: makeW({ color: "#cc4438", roughness: 0.85 }),
      lampMetal: makeW({ color: "#2a3140", roughness: 0.5, metalness: 0.4 }),
      lampBulbOn: new THREE.MeshStandardMaterial({
        color: "#fff2cc",
        emissive: new THREE.Color("#ffb84d"),
        emissiveIntensity: 1.55,
        roughness: 0.2,
      }),
      lampBulbOff: makeW({ color: "#cfc9be", roughness: 0.4 }),
      coffeeLiquid: new THREE.MeshStandardMaterial({ color: "#2e1a10", roughness: 0.35 }),
      posterMat: new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.88 }),
    };
  }, []);

  // Live Canvas2D textures (skyline, clock, laptop) created synchronously in useMemo!
  const dyn = useMemo(() => {
    const skyC = document.createElement("canvas");
    skyC.width = 512;
    skyC.height = 512;
    const skyCtx = skyC.getContext("2d")!;
    const skyTex = new THREE.CanvasTexture(skyC);
    skyTex.colorSpace = THREE.SRGBColorSpace;

    const clkC = document.createElement("canvas");
    clkC.width = 256;
    clkC.height = 256;
    const clkCtx = clkC.getContext("2d")!;
    const clkTex = new THREE.CanvasTexture(clkC);
    clkTex.colorSpace = THREE.SRGBColorSpace;

    const lapC = document.createElement("canvas");
    lapC.width = 512;
    lapC.height = 320;
    const lapCtx = lapC.getContext("2d")!;
    const lapTex = new THREE.CanvasTexture(lapC);
    lapTex.colorSpace = THREE.SRGBColorSpace;

    return {
      skyCtx,
      skyTex,
      clkCtx,
      clkTex,
      lapCtx,
      lapTex,
      skyMat: new THREE.MeshBasicMaterial({ map: skyTex }),
      clkMat: new THREE.MeshStandardMaterial({ map: clkTex, transparent: true, roughness: 0.75 }),
      lapMat: new THREE.MeshStandardMaterial({
        map: lapTex,
        emissiveMap: lapTex,
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: 0.52,
        roughness: 0.42,
      }),
    };
  }, []);

  // Deterministic dust motes (never Math.random inside render!)
  const dustGeo = useMemo(() => {
    const count = 75;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 43758.5453;
      const s3 = Math.sin(i * 39.425) * 43758.5453;
      arr[i * 3] = ((s1 - Math.floor(s1)) - 0.5) * 5.2;
      arr[i * 3 + 1] = 0.4 + (s2 - Math.floor(s2)) * 2.8;
      arr[i * 3 + 2] = ((s3 - Math.floor(s3)) - 0.5) * 4.4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  const dustMat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255,244,210,0.85)");
    g.addColorStop(1, "rgba(255,244,210,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    return new THREE.PointsMaterial({
      map: tex,
      size: 0.055,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }, []);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((v) => v.dispose());
      dyn.skyTex.dispose();
      dyn.clkTex.dispose();
      dyn.lapTex.dispose();
      dyn.skyMat.dispose();
      dyn.clkMat.dispose();
      dyn.lapMat.dispose();
      dustGeo.dispose();
      dustMat.map?.dispose();
      dustMat.dispose();
    };
  }, [mats, dyn, dustGeo, dustMat]);

  // Synchronously redraw dynamic textures every frame
  drawSkylineCanvas(dyn.skyCtx, phase, t);
  dyn.skyTex.needsUpdate = true;
  drawClockCanvas(dyn.clkCtx, phase);
  dyn.clkTex.needsUpdate = true;
  drawLaptopScreen(dyn.lapCtx, phase, bossPingP, t);
  dyn.lapTex.needsUpdate = true;

  // Heavy folder drop animation for B1 (6:00 PM)
  const clampedDrop = Math.max(0, Math.min(1, folderDropP));
  const dropY = 0.81 + (1 - Math.pow(clampedDrop, 2)) * 1.45;
  const folderSquash =
    clampedDrop > 0.85 && clampedDrop < 1
      ? 1 - Math.sin(((clampedDrop - 0.85) / 0.15) * Math.PI) * 0.14
      : 1;

  const mugMats = useMemo(
    () =>
      MUG_SLOTS.map((m) =>
        applyKlausWorldShader(new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.45 }))
      ),
    []
  );
  useEffect(() => () => mugMats.forEach((m) => m.dispose()), [mugMats]);

  const jitterX = jitter > 0 ? Math.sin(t * 42) * 0.008 * jitter : 0;

  return (
    <group>
      {/* FLOOR (single continuous plane, zero overlap) */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mats.floor}>
        <planeGeometry args={[10, 10]} />
      </mesh>

      {/* BACK WALL & LEFT WINDOW WALL (angled 3/4 room depth) */}
      <mesh position={[0, 2.2, -2.1]} receiveShadow material={mats.wallBack}>
        <boxGeometry args={[9.2, 4.4, 0.18]} />
      </mesh>
      <mesh position={[0, 0.09, -1.99]} receiveShadow material={mats.baseboard}>
        <boxGeometry args={[9.2, 0.18, 0.05]} />
      </mesh>

      {/* LEFT WALL WITH LARGE PANORAMIC CITY WINDOW */}
      <mesh position={[-2.65, 2.2, 0.2]} receiveShadow material={mats.wallSide}>
        <boxGeometry args={[0.18, 4.4, 7.0]} />
      </mesh>
      {/* Window pane proud of left wall (>= 0.04m offset, zero z-fighting) */}
      <group position={[-2.52, 1.95, -0.55]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={dyn.skyMat}>
          <planeGeometry args={[2.3, 1.95]} />
        </mesh>
        {/* Window mullions */}
        <mesh position={[0, 0.99, 0.03]} material={mats.windowFrame}>
          <boxGeometry args={[2.42, 0.08, 0.08]} />
        </mesh>
        <mesh position={[0, -0.99, 0.03]} material={mats.windowFrame}>
          <boxGeometry args={[2.42, 0.10, 0.14]} />
        </mesh>
        <mesh position={[-1.18, 0, 0.03]} material={mats.windowFrame}>
          <boxGeometry args={[0.08, 2.04, 0.08]} />
        </mesh>
        <mesh position={[1.18, 0, 0.03]} material={mats.windowFrame}>
          <boxGeometry args={[0.08, 2.04, 0.08]} />
        </mesh>
        <mesh position={[0, 0, 0.03]} material={mats.windowFrame}>
          <boxGeometry args={[0.06, 1.96, 0.06]} />
        </mesh>
      </group>

      {/* RIGHT WALL (keeps oblique camera framed cleanly with warm room feel) */}
      <mesh position={[2.85, 2.2, 0.2]} receiveShadow material={mats.wallSide}>
        <boxGeometry args={[0.18, 4.4, 7.0]} />
      </mesh>

      {/* BACK WALL CLOCK (clearly readable time progression 9 AM -> 3 AM!) */}
      <mesh position={[-0.95, 2.22, -1.96]} material={dyn.clkMat}>
        <planeGeometry args={[0.62, 0.62]} />
      </mesh>

      {/* MOTIVATIONAL OFFICE POSTER ("STAY FOCUSED!") */}
      <mesh position={[0.15, 2.15, -1.96]} material={mats.posterMat}>
        <planeGeometry args={[0.68, 0.90]} />
      </mesh>

      {/* BACK-RIGHT BOOKSHELF & POTTED PLANT */}
      <group position={[1.55, 0, -1.62]}>
        <mesh position={[0, 1.15, 0]} castShadow receiveShadow material={mats.shelfWood}>
          <boxGeometry args={[1.15, 2.3, 0.42]} />
        </mesh>
        {/* Colorful books on shelves */}
        {[0.58, 1.15, 1.72].map((sy, idx) => (
          <group key={idx} position={[0, sy, 0.06]}>
            <mesh position={[-0.36, 0.14, 0]} castShadow material={mats.bookBlue}>
              <boxGeometry args={[0.12, 0.28, 0.26]} />
            </mesh>
            <mesh position={[-0.22, 0.16, 0]} castShadow material={mats.bookRed}>
              <boxGeometry args={[0.10, 0.32, 0.25]} />
            </mesh>
            <mesh position={[-0.08, 0.13, 0]} castShadow material={mats.bookGold}>
              <boxGeometry args={[0.12, 0.26, 0.25]} />
            </mesh>
            <mesh position={[0.18, 0.15, 0]} rotation={[0, 0, -0.18]} castShadow material={mats.bookTeal}>
              <boxGeometry args={[0.11, 0.30, 0.25]} />
            </mesh>
          </group>
        ))}
        {/* Potted plant on top of shelf */}
        <mesh position={[0.22, 2.42, 0]} castShadow material={mats.plantPot}>
          <cylinderGeometry args={[0.14, 0.10, 0.24, 12]} />
        </mesh>
        <mesh position={[0.22, 2.64, 0]} castShadow material={mats.plantLeaf}>
          <dodecahedronGeometry args={[0.22, 0]} />
        </mesh>
      </group>

      {/* OFFICE DESK (centered at z = 0.28 so hero stands/sits cleanly behind at z = -0.34, >= 0.25m clearance!) */}
      <group position={[0, 0, 0.28]}>
        {/* Desk top */}
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow material={mats.deskTop}>
          <boxGeometry args={[2.15, 0.07, 0.92]} />
        </mesh>
        {/* Steel legs */}
        {[-0.96, 0.96].map((lx) =>
          [-0.36, 0.36].map((lz) => (
            <mesh key={`${lx}_${lz}`} position={[lx, 0.38, lz]} castShadow material={mats.deskLeg}>
              <boxGeometry args={[0.06, 0.76, 0.06]} />
            </mesh>
          ))
        )}

        {/* OFFICE CHAIR BEHIND HERO (z = -0.92 in desk local => world z = -0.64) */}
        <group position={[0, 0, -0.82]}>
          <mesh position={[0, 0.50, 0]} castShadow material={mats.chairFabric}>
            <boxGeometry args={[0.64, 0.10, 0.56]} />
          </mesh>
          <mesh position={[0, 0.98, -0.24]} castShadow material={mats.chairFabric}>
            <boxGeometry args={[0.60, 0.88, 0.10]} />
          </mesh>
          <mesh position={[0, 0.25, 0]} material={mats.deskLeg}>
            <cylinderGeometry args={[0.04, 0.04, 0.50, 10]} />
          </mesh>
        </group>

        {/* LAPTOP (angled slightly left of center so hero's chest & face stay 100% unobstructed!) */}
        <group position={[-0.21, 0.82, 0.04]} rotation={[0, 0.34, 0]}>
          {/* Base */}
          <mesh castShadow receiveShadow material={mats.laptopBody}>
            <boxGeometry args={[0.52, 0.024, 0.35]} />
          </mesh>
          {/* Open lid facing hero + oblique camera */}
          <group position={[0, 0.012, -0.17]} rotation={[-0.22, 0, 0]}>
            <mesh position={[0, 0.175, 0]} castShadow material={mats.laptopBody}>
              <boxGeometry args={[0.52, 0.35, 0.02]} />
            </mesh>
            {/* Glowing screen face (+0.015 proud of lid!) */}
            <mesh position={[0, 0.175, 0.016]} material={dyn.lapMat}>
              <planeGeometry args={[0.47, 0.30]} />
            </mesh>
          </group>
        </group>

        {/* ARCHITECTURAL DESK LAMP (left edge) */}
        <group position={[-0.86, 0.82, -0.20]} rotation={[0, 0.55, 0]}>
          <mesh position={[0, 0.02, 0]} castShadow material={mats.lampMetal}>
            <cylinderGeometry args={[0.11, 0.13, 0.04, 14]} />
          </mesh>
          <mesh position={[0, 0.28, -0.05]} rotation={[0.25, 0, 0]} castShadow material={mats.lampMetal}>
            <cylinderGeometry args={[0.016, 0.016, 0.52, 8]} />
          </mesh>
          <mesh position={[0.08, 0.50, 0.06]} rotation={[-0.45, 0, -0.25]} castShadow material={mats.lampMetal}>
            <coneGeometry args={[0.14, 0.18, 14, 1, true]} />
          </mesh>
          <mesh position={[0.09, 0.45, 0.08]} material={lampOn ? mats.lampBulbOn : mats.lampBulbOff}>
            <sphereGeometry args={[0.055, 10, 10]} />
          </mesh>
        </group>

        {/* ESCALATING COFFEE MUGS (1 -> 3 -> 5 -> 7 -> 9!) */}
        {MUG_SLOTS.slice(0, mugCount).map((m, i) => (
          <group
            key={i}
            position={[
              m.pos[0] + (i === mugCount - 1 ? jitterX : 0),
              m.tipped ? m.pos[1] + 0.05 : m.pos[1] + 0.065,
              m.pos[2],
            ]}
            rotation={[m.tipped ? Math.PI / 2 : 0, m.rotY, m.tipped ? 0.3 : 0]}
          >
            <mesh castShadow material={mugMats[i]}>
              <cylinderGeometry args={[0.052, 0.046, 0.125, 14]} />
            </mesh>
            {!m.tipped && (
              <mesh position={[0, 0.056, 0]} material={mats.coffeeLiquid}>
                <cylinderGeometry args={[0.045, 0.045, 0.015, 12]} />
              </mesh>
            )}
          </group>
        ))}

        {/* HEAVY PAPER & FOLDER STACK (slams onto right side of desk in B1!) */}
        {folderDropP > 0.01 && (
          <group position={[0.62, dropY, -0.18]} scale={[1 / Math.sqrt(folderSquash), folderSquash, 1 / Math.sqrt(folderSquash)]}>
            {[0, 1, 2, 3, 4, 5].map((fi) => (
              <mesh
                key={fi}
                position={[((fi % 2) - 0.5) * 0.03, fi * 0.055 + 0.025, ((fi % 3) - 1) * 0.02]}
                rotation={[0, (fi - 2.5) * 0.09, 0]}
                castShadow
                receiveShadow
                material={fi === 5 ? mats.folderRed : fi % 2 === 0 ? mats.folderManila : mats.paperWhite}
              >
                <boxGeometry args={[0.34, 0.048, 0.26]} />
              </mesh>
            ))}
          </group>
        )}
      </group>

      {/* DETERMINISTIC FLOATING DUST MOTES */}
      <points
        geometry={dustGeo}
        material={dustMat}
        position={[Math.sin(t * 0.18) * 0.12, Math.cos(t * 0.14) * 0.08, 0]}
      />
    </group>
  );
};
