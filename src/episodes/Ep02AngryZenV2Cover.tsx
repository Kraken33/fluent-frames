import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { useVideoConfig } from "remotion";
import { useThree } from "@react-three/fiber";
import { EpisodeCover } from "../engine/EpisodeCover";
import { PostStack } from "../engine/PostStack";
import { NOINK } from "../engine/ink";
import { autoViewFromCamera, createLiveCharCard } from "../engine/liveChar";
import type { DrawCharOpts } from "../engine/modernChar";
import { applyKlausWorldShader, setKlausMood } from "../engine/klausShade";
import { applyCamPose } from "../engine/camCraft";
import { ALEX_RAGE_AURA_CFG, ALEX_ZEN_CFG } from "./ep02-angry-zen/cast";
import { ZenGardenWorld } from "./ep02-angry-zen/ZenGardenWorld";

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
  g.addColorStop(0, "rgba(32, 26, 22, 0.70)");
  g.addColorStop(0.55, "rgba(32, 26, 22, 0.30)");
  g.addColorStop(1, "rgba(32, 26, 22, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CoverZenScene: React.FC = () => {
  const { camera, scene } = useThree();

  const zenCard = useMemo(() => createLiveCharCard(ALEX_ZEN_CFG, 0.10, false), []);
  const rageAuraCard = useMemo(() => {
    const card = createLiveCharCard(ALEX_RAGE_AURA_CFG, 0.10, false);
    card.mat.transparent = true;
    card.mat.opacity = 0.62;
    return card;
  }, []);
  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      }),
    []
  );
  const stoneMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#767b78", roughness: 0.90 });
    applyKlausWorldShader(m);
    return m;
  }, []);

  useEffect(() => {
    return () => {
      zenCard.dispose();
      rageAuraCard.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
      stoneMat.dispose();
    };
  }, [zenCard, rageAuraCard, shadowMat, stoneMat]);

  setKlausMood("snow_dusk");
  const fogHex = "#3b244c";
  scene.background = new THREE.Color(fogHex);
  scene.fog = new THREE.FogExp2(fogHex, 0.015);

  // Close-up Studio Poster framing: huge expressive Alex + peeking crimson astral clone inside universal safe core
  const camPos: [number, number, number] = [-0.12, 1.58, 1.32];
  const camLook: [number, number, number] = [-0.04, 1.52, -0.38];
  applyCamPose(camera as THREE.PerspectiveCamera, { pos: camPos, look: camLook, fov: 50 });

  const heroPos: [number, number, number] = [0.0, 0.0, -0.38];
  const heroView = autoViewFromCamera(heroPos, 0, camPos);
  const cardYawY = Math.atan2(camPos[0] - heroPos[0], camPos[2] - heroPos[2]);

  const ldx = camLook[0] - camPos[0];
  const ldy = camLook[1] - camPos[1];
  const ldz = camLook[2] - camPos[2];
  const lLen = Math.max(1e-4, Math.hypot(ldx, ldy, ldz));
  const heroFocusDist = Math.max(
    0.4,
    ((heroPos[0] - camPos[0]) * ldx + (1.56 - camPos[1]) * ldy + (heroPos[2] - camPos[2]) * ldz) / lLen
  );

  zenCard.update({
    expr: "angry_scowl",
    armPose: "hips",
    actionPhase: 0.5,
    posture: "standing",
    view: heroView.view,
    facing: heroView.facing,
    walkPhase: 0,
    sweat: true,
    mouthOpen: 0,
    headTilt: -0.04,
    cameraYaw: heroView.cameraYaw,
    cameraPitch: heroView.cameraPitch,
  } satisfies DrawCharOpts);

  rageAuraCard.update({
    expr: "furious_shout",
    armPose: "shove_both",
    actionPhase: 0.6,
    posture: "standing",
    view: heroView.view,
    facing: heroView.facing,
    walkPhase: 0,
    sweat: true,
    tremble: 0.4,
    mouthOpen: 0.85,
    bodyLean: -0.10,
    headTilt: 0.08,
    cameraYaw: heroView.cameraYaw,
    cameraPitch: heroView.cameraPitch,
  } satisfies DrawCharOpts);

  return (
    <>
      <directionalLight
        position={[-4.2, 6.8, 4.5]}
        intensity={1.35}
        color="#ff9270"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-5.5}
        shadow-camera-right={5.5}
        shadow-camera-top={5.5}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={20}
      />
      <hemisphereLight args={["#8c4a7a", "#22182c", 0.68]} />
      <pointLight position={[1.08, 1.24, -1.05]} color="#ffaa4c" intensity={3.8} distance={5.6} decay={2} />
      <pointLight position={[0.58, 1.15, 0.36]} color="#ff3044" intensity={3.4} distance={4.8} decay={2} />

      <ZenGardenWorld
        t={55.8}
        phase="b2"
        a1SignP={0}
        a2SignP={0}
        b1CabP={0}
        b1SplashP={0}
        b2SteamP={0}
        bossPingP={0}
        lanternLit
      />

      <group>
        <mesh position={[-0.78, 1.18, -0.58]} scale={[0.17, 0.11, 0.15]} castShadow material={stoneMat}>
          <dodecahedronGeometry args={[1, 1]} />
        </mesh>
        <mesh position={[0.76, 1.24, -0.46]} scale={[0.16, 0.10, 0.14]} castShadow material={stoneMat}>
          <dodecahedronGeometry args={[1, 1]} />
        </mesh>
      </group>

      <group position={heroPos}>
        <mesh position={[0, 1.06, 0]} rotation={[0, cardYawY, 0]} material={zenCard.mat} layers={NOINK}>
          <planeGeometry args={[1.30, 2.16]} />
        </mesh>
        <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} material={shadowMat}>
          <planeGeometry args={[1.05, 0.65]} />
        </mesh>
        <mesh position={[-0.34, 1.12, -0.16]} rotation={[0, cardYawY, 0]} material={rageAuraCard.mat} layers={NOINK}>
          <planeGeometry args={[1.18, 1.94]} />
        </mesh>
      </group>

      <PostStack focus={heroFocusDist} cInf={2.0} bloomIntensity={0.16} grainSeed={12} />
    </>
  );
};

/**
 * 1-Frame C2 Studio Poster Cover Composition for Episode 02 (`Ep02AngryZenV2`).
 * Export via: `npm run cover -- Ep02AngryZenV2` -> `out/Ep02AngryZenV2/{cover.png,cover_3x4.png}`
 */
export const Ep02AngryZenV2Cover: React.FC = () => {
  const { width, height } = useVideoConfig();

  return (
    <EpisodeCover word="ANGRY" badgeText="A1 → C1 + IRL 🔒" kicker="STOP SAYING">
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        camera={{ fov: 50, near: 0.1, far: 60, position: [-0.12, 1.58, 1.32] }}
      >
        <CoverZenScene />
      </ThreeCanvas>
    </EpisodeCover>
  );
};
