import * as THREE from "three";
import { applyKlausCharShader } from "./klausShade";
import {
  drawModernChar,
  type DrawCharOpts,
  type ModernCharConfig,
  type ModernExpr,
} from "./modernChar";

export type LiveCharCard = {
  cfg: ModernCharConfig;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  mat: THREE.MeshStandardMaterial;
  depthMat: THREE.MeshDepthMaterial;
  distanceMat: THREE.MeshDistanceMaterial;
  update: (opts: DrawCharOpts) => void;
  dispose: () => void;
};

/**
 * Generates a smooth tangent-space 3D normal map matching the 600×1000 character silhouette
 * (spherical dome for the head + rounded capsule for the torso).
 * Allows real Three.js directional lights, ceiling lamps, and monitor glows to sculpt clean,
 * natural 3D light-and-shadow gradients across the character's face & clothing without baked dirt blotches!
 */
export function createCharNormalMap(compactHead = false): THREE.CanvasTexture {
  const w = 300;
  const h = 500;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const d = img.data;

  // Big-Medium-Small human rig: compact head at y~246 (123), big trapezoidal torso at y~562 (281)
  // Legacy / zombie rig: larger head at y~345 (172.5), torso at y~626 (313)
  const hCx = 150;
  const hCy = compactHead ? 123 : 172.5;
  const hRx = compactHead ? 58 : 74;
  const hRy = compactHead ? 60 : 66;

  const tCx = 150;
  const tCy = compactHead ? 282 : 313;
  const tRx = compactHead ? 74 : 56;
  const tRy = compactHead ? 106 : 78;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let nx = 0;
      let ny = 0;

      // Head spherical normal with soft feather past outline (stays aligned during slight head bob/tilt)
      const hdx = (x - hCx) / hRx;
      const hdy = (y - hCy) / hRy;
      const hr2 = hdx * hdx + hdy * hdy;
      if (hr2 < 1.32) {
        const hr = Math.sqrt(hr2);
        const wHead = hr < 0.88 ? 1.0 : Math.max(0, 1 - (hr - 0.88) / 0.27);
        const clampedR = Math.min(1, hr);
        const scale = hr > 1e-4 ? (clampedR / hr) * 0.82 * wHead : 0;
        nx += hdx * scale;
        ny += -hdy * scale; // tangent +Y points UP (canvas -Y)
      }

      // Torso rounded ellipsoid normal
      const tdx = (x - tCx) / tRx;
      const tdy = (y - tCy) / tRy;
      const tr2 = tdx * tdx + tdy * tdy;
      if (tr2 < 1.25 && hr2 >= 0.95) {
        const tr = Math.sqrt(tr2);
        const wTorso = tr < 0.85 ? 1.0 : Math.max(0, 1 - (tr - 0.85) / 0.27);
        const blend = hr2 < 1.32 ? (hr2 - 0.95) / 0.37 : 1.0;
        nx += tdx * 0.72 * wTorso * blend;
        ny += -tdy * 0.36 * wTorso * blend;
      }

      const len2 = nx * nx + ny * ny;
      if (len2 > 0.85) {
        const k = Math.sqrt(0.85 / len2);
        nx *= k;
        ny *= k;
      }
      const nz = Math.sqrt(Math.max(0.15, 1 - nx * nx - ny * ny));

      const idx = (y * w + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const normalTex = new THREE.CanvasTexture(c);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.needsUpdate = true;
  return normalTex;
}

/**
 * Persistent in-place animated 2D character card for PBR 3D worlds.
 * Features real 3D normal-mapped lighting + alpha-tested silhouette shadow casting (directional & point lights)!
 */
export function createLiveCharCard(
  cfg: ModernCharConfig,
  emissiveIntensity = 0.10,
  flat2D = false,
  supersample = 3
): LiveCharCard {
  // Supersampled offscreen vector canvas (default 3× -> 1800×3000 for hero close-ups;
  // pass 2 for secondary Tier-1 NPCs to cut Canvas2D redraw & upload cost by ~55%).
  const SUPERSAMPLE = Math.max(1, Math.min(4, Math.round(supersample)));
  const canvas = document.createElement("canvas");
  canvas.width = 600 * SUPERSAMPLE;
  canvas.height = 1000 * SUPERSAMPLE;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  const normalTex = createCharNormalMap(true);

  const mat = flat2D
    ? new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: Math.max(emissiveIntensity, 0.42),
        transparent: true,
        alphaTest: 0.005,
        side: THREE.DoubleSide,
        roughness: 1.0,
        metalness: 0.0,
      })
    : applyKlausCharShader(
        new THREE.MeshStandardMaterial({
          map: tex,
          normalMap: normalTex,
          normalScale: new THREE.Vector2(0.55, 0.55),
          emissiveMap: tex,
          emissive: new THREE.Color("#ffffff"),
          emissiveIntensity,
          transparent: true,
          alphaTest: 0.06,
          side: THREE.DoubleSide,
          roughness: 0.90,
          metalness: 0.0,
        })
      );

  // Alpha-cutout shadow materials so Three.js directional & point lights cast REAL animated character silhouettes!
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
  });
  const distanceMat = new THREE.MeshDistanceMaterial({
    map: tex,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
  });

  const update = (opts: DrawCharOpts) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(SUPERSAMPLE, 0, 0, SUPERSAMPLE, 0, 0);
    drawModernChar(ctx, cfg, opts);
    tex.needsUpdate = true;
  };

  const dispose = () => {
    tex.dispose();
    normalTex.dispose();
    mat.dispose();
    depthMat.dispose();
    distanceMat.dispose();
  };

  return { cfg, canvas, ctx, tex, normalTex, mat, depthMat, distanceMat, update, dispose };
}

/**
 * Automatically computes the optimal 2D character view, facing direction, vertical cameraPitch (-1..+1),
 * and subtle 3D card X-tilt (`cardPitchX`) from the live 3D camera & character positions!
 * Eliminates the "flat tilted cardboard" look on 40°–60° top-down and -25° low-angle shots.
 */
export function autoViewFromCamera(
  charPos: [number, number, number],
  charFacingYaw: number,
  camPos: [number, number, number],
  charHeight = 1.8
): {
  view: DrawCharOpts["view"];
  facing: 1 | -1;
  cameraYaw: number;
  signedYaw: number;
  cameraPitch: number;
  cardYawY: number;
  cardPitchX: number;
} {
  const dx = camPos[0] - charPos[0];
  const dy = camPos[1] - (charPos[1] + charHeight * 0.56);
  const dz = camPos[2] - charPos[2];
  const horiz = Math.max(0.001, Math.hypot(dx, dz));

  // World yaw from character toward camera
  const cardYawY = Math.atan2(dx, dz);

  // Relative yaw (-PI..PI): 0 = camera in front of character, PI = camera behind character.
  // When camera is on character's +X side (rel > 0), character's +Z nose points LEFT (-X) on screen -> signedYaw < 0.
  // When camera is on character's -X side (rel < 0), character's +Z nose points RIGHT (+X) on screen -> signedYaw > 0.
  let rel = cardYawY - charFacingYaw;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const absRel = Math.abs(rel);
  const signedYaw = -rel;
  // Continuous facing sign across rel = 0 (zero ±20° jump because continuous head renderer is symmetric at 0°!)
  const facing: 1 | -1 = rel > 0 ? -1 : 1;

  let view: DrawCharOpts["view"] = "front";
  if (absRel < 0.35) view = "front";
  else if (absRel < 1.15) view = "three_quarter";
  else if (absRel < 1.95) view = "profile";
  else if (absRel < 2.65) view = "back_three_quarter";
  else view = "back";

  // Elevation angle in radians (+ = camera above looking down, - = camera below looking up)
  const elev = Math.atan2(dy, horiz);
  const elevDeg = (elev * 180) / Math.PI;
  const cameraPitch =
    elevDeg >= 0
      ? Math.min(1, elevDeg / 58)
      : Math.max(-1, elevDeg / 32);

  // Gentle card tilt toward camera on steep elevations so the redrawn perspective stays crisp & full
  const cardPitchX = -elev * 0.42;

  return { view, facing, cameraYaw: absRel, signedYaw, cameraPitch, cardYawY, cardPitchX };
}

export type CrowdSceneMood = "calm" | "alert" | "suspicious" | "panic" | "horror";

/**
 * Computes rich, asynchronous micro-life animation for each individual crowd member:
 *  - Independent natural blink timing (never robotic unison!)
 *  - Mixed, realistic facial expressions across the crowd (never a clone army!)
 *  - Subtle eye glances (at neighbors, at camera, or up toward giant bunker screen)
 *  - Whispering / talking mouth motion, breathing, head tilts, and gentle arm shifts
 */
export function crowdLifeOpts(
  seed: number,
  t: number,
  frame: number,
  mood: CrowdSceneMood
): DrawCharOpts {
  // 1. Asynchronous blink (every 2.1..4.9s, lasts 4 frames)
  const blinkPeriod = 64 + ((seed * 29) % 85);
  const blinkPhase = (frame + seed * 41) % blinkPeriod;
  const blink = blinkPhase >= blinkPeriod - 4;

  // 2. Smooth breathing & subtle head sway
  const breath = Math.sin(t * (1.8 + (seed % 5) * 0.18) + seed * 1.7) * 0.45;
  const headTilt = Math.sin(t * (1.1 + (seed % 4) * 0.22) + seed * 2.3) * 0.045;

  // 3. Natural eye glances: occasionally look left/right at neighbors or up at monitor
  const glanceCycle = Math.sin(t * (0.65 + (seed % 3) * 0.2) + seed * 3.1);
  const lookX = Math.abs(glanceCycle) > 0.62 ? Math.sign(glanceCycle) * 0.75 : 0;
  const lookY = Math.sin(t * 0.45 + seed * 1.9) > 0.45 ? -0.65 : 0;

  // 4. Staggered whisper/talk windows
  const talkActive = Math.sin(t * (0.9 + (seed % 4) * 0.15) + seed * 2.7) > 0.35;
  const mouthOpen = 0.25 + 0.65 * Math.abs(Math.sin(t * (10 + (seed % 5)) + seed));

  // 5. Mixed realistic expressions per crowd mood
  let expr: ModernExpr = "neutral";
  let sweat = false;
  let armPose: DrawCharOpts["armPose"] = seed % 4 === 0 ? "hips" : "idle";
  let armSwing = Math.sin(t * 2.4 + seed) * 10;

  if (mood === "calm") {
    const bucket = seed % 5;
    if (bucket === 0) expr = "happy_relief";
    else if (bucket === 1) expr = talkActive ? "talking" : "neutral";
    else if (bucket === 2) expr = "neutral";
    else if (bucket === 3) expr = "nervous";
    else expr = talkActive ? "talking" : "happy_relief";
  } else if (mood === "alert") {
    const bucket = seed % 4;
    if (bucket === 0) expr = "shock";
    else if (bucket === 1) { expr = "nervous"; sweat = true; }
    else if (bucket === 2) expr = talkActive ? "talking" : "shock";
    else expr = "suspicious";
  } else if (mood === "suspicious") {
    const bucket = seed % 4;
    if (bucket === 0) expr = "suspicious";
    else if (bucket === 1) expr = talkActive ? "talking" : "suspicious";
    else if (bucket === 2) expr = "nervous";
    else expr = "neutral";
  } else if (mood === "panic") {
    const bucket = seed % 4;
    armPose = seed % 2 === 0 ? "plead" : "hips";
    armSwing = Math.sin(t * 11 + seed) * 24;
    if (bucket === 0) { expr = "angry_panic"; sweat = true; }
    else if (bucket === 1) expr = "talking"; // shouting!
    else if (bucket === 2) { expr = "shock"; sweat = true; }
    else expr = "angry_panic";
  } else {
    // horror (49/50 twist)
    const bucket = seed % 3;
    if (bucket === 0) { expr = "shock"; sweat = true; }
    else if (bucket === 1) { expr = "nervous"; sweat = true; }
    else expr = "shock";
  }

  return {
    view: "front",
    expr,
    armPose,
    blink: expr === "shock" || expr === "happy_relief" ? false : blink,
    sweat,
    mouthOpen,
    headTilt,
    lookX,
    lookY,
    breath,
    armOffsetL: [armSwing * 0.5, armSwing],
    armOffsetR: [-armSwing * 0.5, -armSwing],
  };
}
