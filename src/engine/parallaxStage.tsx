import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { cancelRender, continueRender, delayRender } from "remotion";
import { KLAUS_UNIFORMS } from "./klausShade";
import { NOINK } from "./ink";
import type { SkitShot } from "./camCraft";

/**
 * Safe camera envelope for Hybrid AI Parallax Stages (`ParallaxStage`).
 * Keeps sightlines near-perpendicular to an 85°–100° curved cyclorama and locks
 * vertical eye height within ±0.22 m of the plate's baked horizon (`y ≈ 1.45 m`).
 */
export const PARALLAX_STAGE_BOUNDS = {
  maxYawDeg: 30,
  xRange: [-1.1, 1.1] as const,
  yRange: [1.2, 1.66] as const,
  zRange: [1.55, 3.35] as const,
  maxPitchDeg: 8,
} as const;

export type ParallaxStageViolation = {
  shotId: string;
  endpoint: "from" | "to";
  reason: string;
};

/**
 * Dev-mode shot-list validator: checks every `SkitShot` against `PARALLAX_STAGE_BOUNDS`
 * so camera moves never expose backdrop seams, black edges, or horizon float.
 */
export function validateParallaxShots(
  shots: SkitShot[],
  bounds = PARALLAX_STAGE_BOUNDS
): ParallaxStageViolation[] {
  const violations: ParallaxStageViolation[] = [];
  const check = (
    shotId: string,
    endpoint: "from" | "to",
    pos: [number, number, number],
    look: [number, number, number]
  ) => {
    const dx = look[0] - pos[0];
    const dy = look[1] - pos[1];
    const dz = look[2] - pos[2];
    const horiz = Math.max(1e-4, Math.hypot(dx, dz));
    const yawDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const pitchDeg = (Math.atan2(dy, horiz) * 180) / Math.PI;

    if (Math.abs(yawDeg) > bounds.maxYawDeg) {
      violations.push({
        shotId,
        endpoint,
        reason: `yaw ${yawDeg.toFixed(1)}° exceeds ±${bounds.maxYawDeg}°`,
      });
    }
    if (pos[0] < bounds.xRange[0] || pos[0] > bounds.xRange[1]) {
      violations.push({
        shotId,
        endpoint,
        reason: `pos.x ${pos[0].toFixed(2)} outside [${bounds.xRange[0]}, ${bounds.xRange[1]}]`,
      });
    }
    if (pos[1] < bounds.yRange[0] || pos[1] > bounds.yRange[1]) {
      violations.push({
        shotId,
        endpoint,
        reason: `pos.y ${pos[1].toFixed(2)} outside [${bounds.yRange[0]}, ${bounds.yRange[1]}]`,
      });
    }
    if (pos[2] < bounds.zRange[0] || pos[2] > bounds.zRange[1]) {
      violations.push({
        shotId,
        endpoint,
        reason: `pos.z ${pos[2].toFixed(2)} outside [${bounds.zRange[0]}, ${bounds.zRange[1]}]`,
      });
    }
    if (Math.abs(pitchDeg) > bounds.maxPitchDeg) {
      violations.push({
        shotId,
        endpoint,
        reason: `pitch ${pitchDeg.toFixed(1)}° exceeds ±${bounds.maxPitchDeg}°`,
      });
    }
  };

  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const id = s.id ?? `shot-${i}`;
    check(id, "from", s.from.pos, s.from.look);
    if (s.to) {
      check(id, "to", s.to.pos, s.to.look);
    }
  }
  return violations;
}

/**
 * Deterministic Remotion-safe texture loader for static assets under `public/`.
 * Synchronously registers a `delayRender()` handle on mount and only calls
 * `continueRender()` AFTER every texture finishes loading and commits to React state,
 * eliminating black Frame 0 renders across Remotion workers.
 */
export function useStaticTextures<T extends Record<string, string>>(
  urls: T
): Record<keyof T, THREE.Texture> | null {
  const advance = useThree((s) => s.advance);
  const urlEntries = useMemo(
    () => Object.entries(urls) as Array<[keyof T, string]>,
    [JSON.stringify(urls)]
  );
  const [loaded, setLoaded] = useState<Record<keyof T, THREE.Texture> | null>(null);
  const handleRef = useRef<number | null>(null);
  if (handleRef.current === null && loaded === null) {
    handleRef.current = delayRender("ParallaxStage: loading static textures");
  }

  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    const created: THREE.Texture[] = [];

    Promise.all(
      urlEntries.map(
        ([key, url]) =>
          new Promise<[keyof T, THREE.Texture]>((resolve, reject) => {
            loader.load(
              url,
              (tex) => {
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.generateMipmaps = true;
                tex.minFilter = THREE.LinearMipmapLinearFilter;
                tex.magFilter = THREE.LinearFilter;
                tex.anisotropy = 8;
                tex.wrapS = THREE.ClampToEdgeWrapping;
                tex.wrapT = THREE.ClampToEdgeWrapping;
                tex.needsUpdate = true;
                created.push(tex);
                resolve([key, tex]);
              },
              undefined,
              (err) => {
                reject(
                  err instanceof Error
                    ? err
                    : new Error(`Failed to load texture "${String(key)}" from ${url}`)
                );
              }
            );
          })
      )
    )
      .then((pairs) => {
        if (cancelled) {
          created.forEach((t) => t.dispose());
          return;
        }
        const map = {} as Record<keyof T, THREE.Texture>;
        for (const [k, tex] of pairs) {
          map[k] = tex;
        }
        setLoaded(map);
      })
      .catch((err) => {
        if (!cancelled) {
          cancelRender(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
      created.forEach((t) => t.dispose());
    };
  }, [urlEntries]);

  // Trigger a synchronous R3F WebGL render AFTER textures mount into the scene graph
  // (critical because @remotion/three sets frameloop="never" during headless render!),
  // then release Remotion's delayRender handle.
  useEffect(() => {
    if (loaded !== null && handleRef.current !== null) {
      advance(performance.now());
      const h = handleRef.current;
      handleRef.current = null;
      continueRender(h);
    }
  }, [loaded, advance]);

  useEffect(() => {
    return () => {
      if (handleRef.current !== null) {
        continueRender(handleRef.current);
        handleRef.current = null;
      }
    };
  }, []);

  return loaded;
}

// ============================================================================
// KLAUS BACKDROP SHADER (Mood Harmonization + Bloom Safety + FogExp2 + Depth)
// ============================================================================

const BACKDROP_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
  vWorldPos = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const BACKDROP_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>

uniform sampler2D uMapA;
uniform sampler2D uMapB;
uniform float uMix;
uniform float uExposure;
uniform float uBloomCap;
uniform float uKlausWeight;
uniform float uFogWeight;
uniform float uAlphaTest;
uniform vec3 uTint;

uniform vec3 uWorldShadowTint;
uniform float uWorldShadowAmt;
uniform vec3 uWorldLowCol;
uniform vec3 uWorldHighCol;
uniform float uWorldGradAmt;

varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vec4 texA = texture2D( uMapA, vUv );
  vec4 tex = texA;
  if ( uMix > 0.001 ) {
    vec4 texB = texture2D( uMapB, vUv );
    tex = mix( texA, texB, clamp( uMix, 0.0, 1.0 ) );
  }
  if ( uAlphaTest > 0.0 && tex.a < uAlphaTest ) discard;

  vec3 col = tex.rgb * uExposure * uTint;

  // 1. Soft-knee highlight compression keeping painted sky/windows below PostStack Bloom threshold (0.85)
  float maxC = max( col.r, max( col.g, col.b ) );
  float knee = uBloomCap * 0.80;
  if ( maxC > knee && uBloomCap > 0.01 ) {
    float excess = maxC - knee;
    float head = max( uBloomCap - knee, 0.01 );
    float compressed = knee + head * ( excess / ( excess + head ) );
    col *= compressed / max( maxC, 1e-5 );
  }

  // 2. Klaus painterly atmosphere coupling (shadow indigo tint + vertical height gradient)
  if ( uKlausWeight > 0.001 ) {
    float luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
    float shadowMask = 1.0 - smoothstep( 0.08, 0.55, luma );
    vec3 shaded = mix( col, col * 0.78 + col * uWorldShadowTint * 0.75 + uWorldShadowTint * 0.035, shadowMask * uWorldShadowAmt * uKlausWeight );

    float hT = clamp( vWorldPos.y / 3.8, 0.0, 1.0 );
    vec3 gradCol = mix( uWorldLowCol, uWorldHighCol, hT );
    float albMask = smoothstep( 0.015, 0.12, luma );
    col = mix( shaded, shaded * 0.86 + shaded * gradCol * 0.65, uWorldGradAmt * uKlausWeight * 0.65 * albMask );
  }

  vec3 preFog = col;
  gl_FragColor = vec4( col, tex.a );
  #include <fog_fragment>
  gl_FragColor.rgb = mix( preFog, gl_FragColor.rgb, clamp( uFogWeight, 0.0, 1.0 ) );
}
`;

export type KlausBackdropMaterialOpts = {
  mapA: THREE.Texture;
  mapB?: THREE.Texture;
  /** 0 = mapA, 1 = mapB (prefer instant 0/1 swap on hard camera cuts to avoid AI edit drift) */
  mix?: number;
  /** Linear exposure multiplier (default 1.0) */
  exposure?: number;
  /** Soft-knee linear ceiling preventing sky/window bleed into PostStack Bloom (default 0.78) */
  bloomCap?: number;
  /** Coupling strength to KLAUS_UNIFORMS shadow/gradient atmosphere (default 0.42) */
  klausWeight?: number;
  /** Coupling strength to Three.js scene.fog (default 0.45) */
  fogWeight?: number;
  /** Alpha cutout threshold for midground RGBA flats (0 = opaque cyclorama) */
  alphaTest?: number;
  /** Optional multiplicative mood tint color */
  tint?: THREE.ColorRepresentation;
  side?: THREE.Side;
};

/**
 * Creates a Klaus-harmonized linear backdrop material compatible with `PostStack`
 * (`LensBlur` depthWrite, `ACES_FILMIC`, `BloomEffect`, `FogExp2`, and `KLAUS_UNIFORMS`).
 */
export function createKlausBackdropMaterial(
  opts: KlausBackdropMaterialOpts
): THREE.ShaderMaterial {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uMapA: { value: opts.mapA },
      uMapB: { value: opts.mapB ?? opts.mapA },
      uMix: { value: opts.mix ?? 0 },
      uExposure: { value: opts.exposure ?? 1.0 },
      uBloomCap: { value: opts.bloomCap ?? 0.78 },
      uKlausWeight: { value: opts.klausWeight ?? 0.42 },
      uFogWeight: { value: opts.fogWeight ?? 0.45 },
      uAlphaTest: { value: opts.alphaTest ?? 0.0 },
      uTint: { value: new THREE.Color(opts.tint ?? "#ffffff") },
    },
  ]);

  // Share live KLAUS_UNIFORMS references directly so setKlausMood/blendKlausMood update per frame!
  uniforms.uWorldShadowTint = KLAUS_UNIFORMS.uWorldShadowTint;
  uniforms.uWorldShadowAmt = KLAUS_UNIFORMS.uWorldShadowAmt;
  uniforms.uWorldLowCol = KLAUS_UNIFORMS.uWorldLowCol;
  uniforms.uWorldHighCol = KLAUS_UNIFORMS.uWorldHighCol;
  uniforms.uWorldGradAmt = KLAUS_UNIFORMS.uWorldGradAmt;

  return new THREE.ShaderMaterial({
    vertexShader: BACKDROP_VERT,
    fragmentShader: BACKDROP_FRAG,
    uniforms,
    fog: true,
    transparent: false,
    depthWrite: true,
    side: opts.side ?? THREE.BackSide,
  });
}

/**
 * Updates dynamic per-frame uniforms on a `createKlausBackdropMaterial` instance synchronously.
 */
export function updateKlausBackdropMaterial(
  mat: THREE.ShaderMaterial,
  params: {
    mapA?: THREE.Texture;
    mapB?: THREE.Texture;
    mix?: number;
    exposure?: number;
    bloomCap?: number;
    klausWeight?: number;
    fogWeight?: number;
    tint?: THREE.ColorRepresentation;
  }
): void {
  if (params.mapA) mat.uniforms.uMapA.value = params.mapA;
  if (params.mapB) mat.uniforms.uMapB.value = params.mapB;
  if (params.mix !== undefined) mat.uniforms.uMix.value = params.mix;
  if (params.exposure !== undefined) mat.uniforms.uExposure.value = params.exposure;
  if (params.bloomCap !== undefined) mat.uniforms.uBloomCap.value = params.bloomCap;
  if (params.klausWeight !== undefined) mat.uniforms.uKlausWeight.value = params.klausWeight;
  if (params.fogWeight !== undefined) mat.uniforms.uFogWeight.value = params.fogWeight;
  if (params.tint !== undefined) {
    (mat.uniforms.uTint.value as THREE.Color).set(params.tint);
  }
}

/**
 * Builds an open inward-facing cylindrical cyclorama centered behind `-Z` with un-mirrored UVs
 * (`u = 0` at screen-left `-X`, `u = 1` at screen-right `+X`).
 */
export function createCycloramaGeometry(
  radius: number,
  height: number,
  arcDeg: number,
  radialSegments = 64
): THREE.CylinderGeometry {
  const thetaLength = (arcDeg * Math.PI) / 180;
  const thetaStart = Math.PI - thetaLength * 0.5;
  const geo = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    radialSegments,
    1,
    true,
    thetaStart,
    thetaLength
  );

  // Flip horizontal UV so screen-left (-X, theta = PI + arc/2) maps to u = 0 (image left)
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, 1.0 - uv.getX(i));
  }
  uv.needsUpdate = true;
  return geo;
}

export type ParallaxFlatLayer = {
  id: string;
  texture: THREE.Texture;
  position: [number, number, number];
  size: [number, number];
  rotationY?: number;
  alphaTest?: number;
  exposure?: number;
  klausWeight?: number;
};

export type ParallaxStageProps = {
  /** Primary active backdrop texture (rendered on inward-facing curved cyclorama, layer NOINK) */
  mapA: THREE.Texture;
  /** Optional secondary texture for blending (default: mapA) */
  mapB?: THREE.Texture;
  /** 0..1 blend between mapA and mapB (default 0; prefer hard-cut swaps when AI edits drift) */
  mix?: number;
  /** Cyclorama radius in meters (default 6.8) */
  radius?: number;
  /** World Z coordinate of the cylinder center (default 1.2 -> back wall sits at z = centerZ - radius) */
  centerZ?: number;
  /** Horizontal arc span in degrees centered behind -Z (default 92) */
  arcDeg?: number;
  /** Explicit cylinder height in meters (if omitted, computed from arc length / imageAspect) */
  height?: number;
  /** Source image aspect ratio W/H used to auto-compute unstretched height (default 16/9) */
  imageAspect?: number;
  /** Vertical horizon position in the source image measured from TOP (0..1, default 0.50) */
  horizonY?: number;
  /** Camera eye height in world meters where the image horizon aligns (default 1.45) */
  eyeY?: number;
  /** Fine vertical adjustment in meters added after horizon calculation (default 0) */
  yOffset?: number;
  /** Linear exposure multiplier (default 1.0) */
  exposure?: number;
  /** Linear highlight cap below Bloom threshold 0.85 (default 0.78) */
  bloomCap?: number;
  /** Coupling strength to KLAUS_UNIFORMS (default 0.40) */
  klausWeight?: number;
  /** Coupling strength to scene.fog (default 0.45) */
  fogWeight?: number;
  /** Optional multiplicative tint color */
  tint?: THREE.ColorRepresentation;
  /** Optional curved low 3D baseboard seam-hider at y=0 along the cyclorama bottom */
  baseboard?: {
    height?: number;
    color?: string;
    material?: THREE.Material;
    inset?: number;
  };
  /** Optional matching ceiling cap closing the upper frame on wide pullback shots */
  ceiling?: {
    y: number;
    color?: string;
    material?: THREE.Material;
  };
  /** Optional midground/foreground RGBA cutout flats (placed on NOINK, depthWrite true) */
  layers?: ParallaxFlatLayer[];
};

/**
 * Reusable Hybrid 2.5D Parallax Stage (`ParallaxStage`):
 * Renders an inward-facing curved AI cyclorama (layer `NOINK`, `depthWrite: true` so
 * `LensBlur` DOF blurs it organically while `InkPass` skips it), synchronized with
 * `KLAUS_UNIFORMS`, `FogExp2`, and bloom-safe exposure capping. Pair with a real 3D
 * `receiveShadow` floor plane, GPU-safe lighting rig, and layer-0 3D hero props.
 */
export const ParallaxStage: React.FC<ParallaxStageProps> = ({
  mapA,
  mapB,
  mix = 0,
  radius = 6.8,
  centerZ = 1.2,
  arcDeg = 92,
  height,
  imageAspect = 16 / 9,
  horizonY = 0.5,
  eyeY = 1.45,
  yOffset = 0,
  exposure = 1.0,
  bloomCap = 0.78,
  klausWeight = 0.4,
  fogWeight = 0.45,
  tint = "#ffffff",
  baseboard,
  ceiling,
  layers,
}) => {
  const arcLen = radius * ((arcDeg * Math.PI) / 180);
  const effHeight = height ?? arcLen / Math.max(0.5, imageAspect);

  // Align image horizonY (from top) with world eyeY:
  // v_horizon = 1 - horizonY -> localY = (0.5 - horizonY) * effHeight
  const cylY = eyeY + (horizonY - 0.5) * effHeight + yOffset;

  const cylGeo = useMemo(
    () => createCycloramaGeometry(radius, effHeight, arcDeg, 72),
    [radius, effHeight, arcDeg]
  );

  const backdropMat = useMemo(
    () =>
      createKlausBackdropMaterial({
        mapA,
        mapB: mapB ?? mapA,
        mix,
        exposure,
        bloomCap,
        klausWeight,
        fogWeight,
        tint,
        side: THREE.BackSide,
      }),
    []
  );

  const baseboardGeo = useMemo(() => {
    if (!baseboard) return null;
    const h = baseboard.height ?? 0.14;
    const r = radius - (baseboard.inset ?? 0.08);
    return createCycloramaGeometry(r, h, arcDeg + 8, 64);
  }, [baseboard?.height, baseboard?.inset, radius, arcDeg, Boolean(baseboard)]);

  const defaultBaseboardMat = useMemo(() => {
    if (!baseboard || baseboard.material) return null;
    return new THREE.MeshStandardMaterial({
      color: baseboard.color ?? "#f3dfd6",
      roughness: 0.85,
      side: THREE.BackSide,
    });
  }, [baseboard?.color, Boolean(baseboard), Boolean(baseboard?.material)]);

  const defaultCeilingMat = useMemo(() => {
    if (!ceiling || ceiling.material) return null;
    return new THREE.MeshBasicMaterial({
      color: ceiling.color ?? "#fff4e8",
      fog: true,
    });
  }, [ceiling?.color, Boolean(ceiling), Boolean(ceiling?.material)]);

  const layerMats = useMemo(() => {
    if (!layers || layers.length === 0) return [];
    return layers.map((l) =>
      createKlausBackdropMaterial({
        mapA: l.texture,
        alphaTest: l.alphaTest ?? 0.5,
        exposure: l.exposure ?? 1.0,
        bloomCap,
        klausWeight: l.klausWeight ?? klausWeight,
        fogWeight,
        tint,
        side: THREE.DoubleSide,
      })
    );
  }, [layers?.length]);

  useEffect(() => {
    return () => {
      cylGeo.dispose();
      backdropMat.dispose();
      baseboardGeo?.dispose();
      defaultBaseboardMat?.dispose();
      defaultCeilingMat?.dispose();
      layerMats.forEach((m) => m.dispose());
    };
  }, [cylGeo, backdropMat, baseboardGeo, defaultBaseboardMat, defaultCeilingMat, layerMats]);

  // Synchronous per-frame uniform updates (Remotion deterministic)
  updateKlausBackdropMaterial(backdropMat, {
    mapA,
    mapB: mapB ?? mapA,
    mix,
    exposure,
    bloomCap,
    klausWeight,
    fogWeight,
    tint,
  });

  if (layers && layerMats.length === layers.length) {
    for (let i = 0; i < layers.length; i++) {
      updateKlausBackdropMaterial(layerMats[i], {
        mapA: layers[i].texture,
        exposure: layers[i].exposure ?? exposure,
        bloomCap,
        klausWeight: layers[i].klausWeight ?? klausWeight,
        fogWeight,
        tint,
      });
    }
  }

  const activeBaseboardMat = baseboard?.material ?? defaultBaseboardMat;
  const activeCeilingMat = ceiling?.material ?? defaultCeilingMat;

  return (
    <group>
      {/* Curved AI Cyclorama Backdrop (NOINK so InkPass skips it; depthWrite=true for LensBlur DOF) */}
      <mesh
        position={[0, cylY, centerZ]}
        geometry={cylGeo}
        material={backdropMat}
        layers={NOINK}
      />

      {/* Optional curved floor-to-backdrop baseboard seam-hider */}
      {baseboard && baseboardGeo && activeBaseboardMat && (
        <mesh
          position={[0, (baseboard.height ?? 0.14) * 0.5, centerZ]}
          geometry={baseboardGeo}
          material={activeBaseboardMat}
          receiveShadow
          layers={NOINK}
        />
      )}

      {/* Optional ceiling cap preventing any top void on wide pullback shots */}
      {ceiling && activeCeilingMat && (
        <mesh
          position={[0, ceiling.y, centerZ - radius * 0.35]}
          rotation={[Math.PI / 2, 0, 0]}
          material={activeCeilingMat}
          layers={NOINK}
        >
          <planeGeometry args={[radius * 2.8, radius * 2.2]} />
        </mesh>
      )}

      {/* Optional depth-staged RGBA midground/foreground parallax flats */}
      {layers &&
        layerMats.length === layers.length &&
        layers.map((layer, idx) => (
          <mesh
            key={layer.id}
            position={layer.position}
            rotation={[0, layer.rotationY ?? 0, 0]}
            material={layerMats[idx]}
            layers={NOINK}
          >
            <planeGeometry args={layer.size} />
          </mesh>
        ))}
    </group>
  );
};
