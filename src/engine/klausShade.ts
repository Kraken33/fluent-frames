import * as THREE from "three";

/**
 * Shared Klaus / HD-2D Painterly Lighting Uniforms.
 * Updated synchronously per frame via `setKlausMood()` before rendering so
 * 2D PlaneGeometry characters and 3D world geometry share one cohesive painterly atmosphere.
 */
export const KLAUS_UNIFORMS = {
  // 2D Character Card uniforms
  uCharBounceCol: { value: new THREE.Color("#ff9e5e") },
  uCharBounceAmt: { value: 0.34 },
  uCharRimCol: { value: new THREE.Color("#ffe5b8") },
  uCharRimAmt: { value: 0.52 },
  uCharShadowTint: { value: new THREE.Color("#2b1e4d") },
  uCharShadowAmt: { value: 0.65 },

  // 3D World Painterly Toon / Hue-Shift / Terminator uniforms
  uWorldShadowTint: { value: new THREE.Color("#291f4d") },
  uWorldShadowAmt: { value: 0.42 },
  uWorldTermCol: { value: new THREE.Color("#ff8a4c") },
  uWorldTermSat: { value: 0.25 },
  uWorldTermWarm: { value: 0.16 },
  uWorldLowCol: { value: new THREE.Color("#3b2824") },
  uWorldHighCol: { value: new THREE.Color("#1f2b45") },
  uWorldGradAmt: { value: 0.18 },
};

export type KlausMood =
  | "warm_bunker"
  | "cold_shock"
  | "pipe_dark"
  | "day_yard"
  | "night_yard"
  | "cctv_yard"
  | "living_room"
  | "snow_dusk"
  | "snow_box_dark"
  | "neon_city"
  | "projector_room"
  | "golden_street"
  | "cozy_cafe"
  | "rain_storm"
  | "golden_miracle";

const MOODS: Record<
  KlausMood,
  {
    charBounceCol: string;
    charBounceAmt: number;
    charRimCol: string;
    charRimAmt: number;
    charShadowTint: string;
    charShadowAmt: number;
    worldShadowTint: string;
    worldShadowAmt: number;
    worldTermCol: string;
    worldTermWarm: number;
    worldLowCol: string;
    worldHighCol: string;
    worldGradAmt: number;
  }
> = {
  warm_bunker: {
    charBounceCol: "#ff9b54",
    charBounceAmt: 0.32,
    charRimCol: "#ffdfa8",
    charRimAmt: 0.36,
    charShadowTint: "#2d1f52",
    charShadowAmt: 0.52,
    worldShadowTint: "#2b1e4f",
    worldShadowAmt: 0.34,
    worldTermCol: "#ff8844",
    worldTermWarm: 0.16,
    worldLowCol: "#5a3826",
    worldHighCol: "#25294a",
    worldGradAmt: 0.14,
  },
  cold_shock: {
    charBounceCol: "#4ab8ff",
    charBounceAmt: 0.36,
    charRimCol: "#8fe0ff",
    charRimAmt: 0.44,
    charShadowTint: "#1c1845",
    charShadowAmt: 0.54,
    worldShadowTint: "#1a1742",
    worldShadowAmt: 0.34,
    worldTermCol: "#4ea8ff",
    worldTermWarm: 0.13,
    worldLowCol: "#1a355c",
    worldHighCol: "#182046",
    worldGradAmt: 0.15,
  },
  pipe_dark: {
    charBounceCol: "#4b82b5",
    charBounceAmt: 0.24,
    charRimCol: "#8ec6f5",
    charRimAmt: 0.34,
    charShadowTint: "#1e1a42",
    charShadowAmt: 0.48,
    worldShadowTint: "#1c1a40",
    worldShadowAmt: 0.32,
    worldTermCol: "#5a9bd8",
    worldTermWarm: 0.10,
    worldLowCol: "#1f2c42",
    worldHighCol: "#18223d",
    worldGradAmt: 0.14,
  },
  day_yard: {
    charBounceCol: "#a8c973",
    charBounceAmt: 0.28,
    charRimCol: "#fff4d1",
    charRimAmt: 0.34,
    charShadowTint: "#3a3269",
    charShadowAmt: 0.36,
    worldShadowTint: "#342c66",
    worldShadowAmt: 0.26,
    worldTermCol: "#ff9b52",
    worldTermWarm: 0.16,
    worldLowCol: "#637a42",
    worldHighCol: "#9bc6f2",
    worldGradAmt: 0.11,
  },
  night_yard: {
    charBounceCol: "#366ec2",
    charBounceAmt: 0.28,
    charRimCol: "#8cc4ff",
    charRimAmt: 0.42,
    charShadowTint: "#1b1440",
    charShadowAmt: 0.50,
    worldShadowTint: "#19133d",
    worldShadowAmt: 0.34,
    worldTermCol: "#4d86e8",
    worldTermWarm: 0.12,
    worldLowCol: "#162952",
    worldHighCol: "#1c3670",
    worldGradAmt: 0.15,
  },
  cctv_yard: {
    charBounceCol: "#6d7d62",
    charBounceAmt: 0.20,
    charRimCol: "#c8d9bd",
    charRimAmt: 0.34,
    charShadowTint: "#202438",
    charShadowAmt: 0.45,
    worldShadowTint: "#222638",
    worldShadowAmt: 0.30,
    worldTermCol: "#90a680",
    worldTermWarm: 0.08,
    worldLowCol: "#3a4234",
    worldHighCol: "#6f7d69",
    worldGradAmt: 0.14,
  },
  living_room: {
    charBounceCol: "#4f9dff",
    charBounceAmt: 0.38,
    charRimCol: "#82c8ff",
    charRimAmt: 0.68,
    charShadowTint: "#1b1540",
    charShadowAmt: 0.68,
    worldShadowTint: "#18143b",
    worldShadowAmt: 0.46,
    worldTermCol: "#56a0ff",
    worldTermWarm: 0.14,
    worldLowCol: "#121c36",
    worldHighCol: "#192b52",
    worldGradAmt: 0.20,
  },
  snow_dusk: {
    charBounceCol: "#c5d2eb",
    charBounceAmt: 0.30,
    charRimCol: "#ffe2b0",
    charRimAmt: 0.38,
    charShadowTint: "#2c2b59",
    charShadowAmt: 0.42,
    worldShadowTint: "#282854",
    worldShadowAmt: 0.28,
    worldTermCol: "#ffae66",
    worldTermWarm: 0.14,
    worldLowCol: "#556082",
    worldHighCol: "#2b355c",
    worldGradAmt: 0.12,
  },
  snow_box_dark: {
    charBounceCol: "#56709e",
    charBounceAmt: 0.26,
    charRimCol: "#a3d5ff",
    charRimAmt: 0.44,
    charShadowTint: "#1c1a3d",
    charShadowAmt: 0.52,
    worldShadowTint: "#1a1738",
    worldShadowAmt: 0.36,
    worldTermCol: "#6396d4",
    worldTermWarm: 0.10,
    worldLowCol: "#2b2421",
    worldHighCol: "#1a2038",
    worldGradAmt: 0.14,
  },
  neon_city: {
    charBounceCol: "#d946ef",
    charBounceAmt: 0.36,
    charRimCol: "#38e8ff",
    charRimAmt: 0.48,
    charShadowTint: "#1b1138",
    charShadowAmt: 0.56,
    worldShadowTint: "#181036",
    worldShadowAmt: 0.38,
    worldTermCol: "#ff5cb8",
    worldTermWarm: 0.18,
    worldLowCol: "#2a1647",
    worldHighCol: "#14224a",
    worldGradAmt: 0.18,
  },
  projector_room: {
    charBounceCol: "#ff8c52",
    charBounceAmt: 0.38,
    charRimCol: "#ff7ae8",
    charRimAmt: 0.46,
    charShadowTint: "#281948",
    charShadowAmt: 0.48,
    worldShadowTint: "#231742",
    worldShadowAmt: 0.30,
    worldTermCol: "#ff9b54",
    worldTermWarm: 0.18,
    worldLowCol: "#4a2838",
    worldHighCol: "#24305c",
    worldGradAmt: 0.14,
  },
  golden_street: {
    charBounceCol: "#e8b878",
    charBounceAmt: 0.30,
    charRimCol: "#fff1c2",
    charRimAmt: 0.38,
    charShadowTint: "#352b63",
    charShadowAmt: 0.38,
    worldShadowTint: "#31285c",
    worldShadowAmt: 0.28,
    worldTermCol: "#ff9c54",
    worldTermWarm: 0.16,
    worldLowCol: "#705642",
    worldHighCol: "#99bde8",
    worldGradAmt: 0.12,
  },
  cozy_cafe: {
    charBounceCol: "#ff9d4a",
    charBounceAmt: 0.36,
    charRimCol: "#ffe4a8",
    charRimAmt: 0.44,
    charShadowTint: "#362140",
    charShadowAmt: 0.46,
    worldShadowTint: "#301d3b",
    worldShadowAmt: 0.32,
    worldTermCol: "#ff8838",
    worldTermWarm: 0.18,
    worldLowCol: "#5c341d",
    worldHighCol: "#2e1f30",
    worldGradAmt: 0.14,
  },
  rain_storm: {
    charBounceCol: "#466ea6",
    charBounceAmt: 0.28,
    charRimCol: "#8fd0ff",
    charRimAmt: 0.46,
    charShadowTint: "#171b3d",
    charShadowAmt: 0.56,
    worldShadowTint: "#151938",
    worldShadowAmt: 0.38,
    worldTermCol: "#5a92d6",
    worldTermWarm: 0.10,
    worldLowCol: "#1a2842",
    worldHighCol: "#18243d",
    worldGradAmt: 0.16,
  },
  golden_miracle: {
    charBounceCol: "#ffc966",
    charBounceAmt: 0.42,
    charRimCol: "#fff7d6",
    charRimAmt: 0.54,
    charShadowTint: "#3d3068",
    charShadowAmt: 0.32,
    worldShadowTint: "#362a60",
    worldShadowAmt: 0.22,
    worldTermCol: "#ffae42",
    worldTermWarm: 0.20,
    worldLowCol: "#8c6838",
    worldHighCol: "#ffe8a6",
    worldGradAmt: 0.14,
  },
};

export function setKlausMood(mood: KlausMood): void {
  const m = MOODS[mood];
  KLAUS_UNIFORMS.uCharBounceCol.value.set(m.charBounceCol);
  KLAUS_UNIFORMS.uCharBounceAmt.value = m.charBounceAmt;
  KLAUS_UNIFORMS.uCharRimCol.value.set(m.charRimCol);
  KLAUS_UNIFORMS.uCharRimAmt.value = m.charRimAmt;
  KLAUS_UNIFORMS.uCharShadowTint.value.set(m.charShadowTint);
  KLAUS_UNIFORMS.uCharShadowAmt.value = m.charShadowAmt;
  KLAUS_UNIFORMS.uWorldShadowTint.value.set(m.worldShadowTint);
  KLAUS_UNIFORMS.uWorldShadowAmt.value = m.worldShadowAmt;
  KLAUS_UNIFORMS.uWorldTermCol.value.set(m.worldTermCol);
  KLAUS_UNIFORMS.uWorldTermWarm.value = m.worldTermWarm;
  KLAUS_UNIFORMS.uWorldLowCol.value.set(m.worldLowCol);
  KLAUS_UNIFORMS.uWorldHighCol.value.set(m.worldHighCol);
  KLAUS_UNIFORMS.uWorldGradAmt.value = m.worldGradAmt;
}

const _tmpColA = new THREE.Color();
const _tmpColB = new THREE.Color();

/**
 * Smoothly interpolates all Klaus painterly shader uniforms between two moods (`alpha` in `[0, 1]`).
 */
export function blendKlausMood(fromMood: KlausMood, toMood: KlausMood, alpha: number): void {
  const t = Math.max(0, Math.min(1, alpha));
  if (t <= 0.0001) {
    setKlausMood(fromMood);
    return;
  }
  if (t >= 0.9999) {
    setKlausMood(toMood);
    return;
  }
  const a = MOODS[fromMood];
  const b = MOODS[toMood];
  const lerpN = (x: number, y: number) => x + (y - x) * t;
  const lerpC = (dst: THREE.Color, hexA: string, hexB: string) => {
    _tmpColA.set(hexA);
    _tmpColB.set(hexB);
    dst.copy(_tmpColA).lerp(_tmpColB, t);
  };
  lerpC(KLAUS_UNIFORMS.uCharBounceCol.value, a.charBounceCol, b.charBounceCol);
  KLAUS_UNIFORMS.uCharBounceAmt.value = lerpN(a.charBounceAmt, b.charBounceAmt);
  lerpC(KLAUS_UNIFORMS.uCharRimCol.value, a.charRimCol, b.charRimCol);
  KLAUS_UNIFORMS.uCharRimAmt.value = lerpN(a.charRimAmt, b.charRimAmt);
  lerpC(KLAUS_UNIFORMS.uCharShadowTint.value, a.charShadowTint, b.charShadowTint);
  KLAUS_UNIFORMS.uCharShadowAmt.value = lerpN(a.charShadowAmt, b.charShadowAmt);
  lerpC(KLAUS_UNIFORMS.uWorldShadowTint.value, a.worldShadowTint, b.worldShadowTint);
  KLAUS_UNIFORMS.uWorldShadowAmt.value = lerpN(a.worldShadowAmt, b.worldShadowAmt);
  lerpC(KLAUS_UNIFORMS.uWorldTermCol.value, a.worldTermCol, b.worldTermCol);
  KLAUS_UNIFORMS.uWorldTermWarm.value = lerpN(a.worldTermWarm, b.worldTermWarm);
  lerpC(KLAUS_UNIFORMS.uWorldLowCol.value, a.worldLowCol, b.worldLowCol);
  lerpC(KLAUS_UNIFORMS.uWorldHighCol.value, a.worldHighCol, b.worldHighCol);
  KLAUS_UNIFORMS.uWorldGradAmt.value = lerpN(a.worldGradAmt, b.worldGradAmt);
}

const CHAR_DECL = /* glsl */ `
#include <common>
uniform vec3 uCharBounceCol;
uniform float uCharBounceAmt;
uniform vec3 uCharRimCol;
uniform float uCharRimAmt;
uniform vec3 uCharShadowTint;
uniform float uCharShadowAmt;
`;

const CHAR_INJECT = /* glsl */ `
#ifdef USE_MAP
{
  // 1. Protect dark ink outlines from washing out while tinting painted skin & clothes
  float inkMask = smoothstep( 0.03, 0.14, dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) );

  // 2. Gradient Bounce Light bottom-to-top along vMapUv.y (feet/hem catch floor color!)
  float bounceMask = pow( clamp( 1.0 - vMapUv.y, 0.0, 1.0 ), 1.65 );
  outgoingLight += diffuseColor.rgb * uCharBounceCol * bounceMask * uCharBounceAmt * inkMask;

  // 3. Soft Alpha-Edge Rim Light / Light Wrap (8-tap alpha neighborhood gradient)
  vec2 stepUv = vec2( 0.013, 0.0078 );
  float aN = texture2D( map, vMapUv + vec2( 0.0, stepUv.y ) ).a;
  float aS = texture2D( map, vMapUv - vec2( 0.0, stepUv.y ) ).a;
  float aE = texture2D( map, vMapUv + vec2( stepUv.x, 0.0 ) ).a;
  float aW = texture2D( map, vMapUv - vec2( stepUv.x, 0.0 ) ).a;
  float aNE = texture2D( map, vMapUv + vec2( stepUv.x, stepUv.y ) * 0.75 ).a;
  float aNW = texture2D( map, vMapUv + vec2( -stepUv.x, stepUv.y ) * 0.75 ).a;
  float aSE = texture2D( map, vMapUv + vec2( stepUv.x, -stepUv.y ) * 0.75 ).a;
  float aSW = texture2D( map, vMapUv + vec2( -stepUv.x, -stepUv.y ) * 0.75 ).a;
  float avgA = ( aN + aS + aE + aW + aNE + aNW + aSE + aSW ) * 0.125;
  float edgeWrap = smoothstep( 0.05, 0.55, 1.0 - avgA );

  // Directional bias so Light Wrap peaks on top & key-light facing side of character contour
  float dirWeight = 0.55 + 0.45 * smoothstep( 0.18, 0.88, vMapUv.y );
  #if NUM_DIR_LIGHTS > 0
  {
    vec2 lDir = normalize( directionalLights[ 0 ].direction.xy + vec2( 1e-4 ) );
    vec2 aGrad = vec2( aW - aE, aS - aN );
    float rimAlign = clamp( dot( normalize( aGrad + vec2( 1e-4 ) ), lDir ) * 0.5 + 0.55, 0.25, 1.0 );
    dirWeight *= rimAlign;
  }
  #endif
  // Subtle optical Light Wrap hugging the colored interior contour (keeps dark ink strokes razor-crisp!)
  outgoingLight += uCharRimCol * edgeWrap * dirWeight * uCharRimAmt * ( 0.14 + 0.86 * inkMask );

  // 4. Deep Indigo-Violet Colored Shadows (never muddy pure black in shaded zones!)
  float directLuma = dot( reflectedLight.directDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) );
  float shadowZone = 1.0 - smoothstep( 0.04, 0.44, directLuma );
  vec3 screenedShadow = 1.0 - ( 1.0 - outgoingLight ) * ( 1.0 - uCharShadowTint * 0.24 );
  outgoingLight = mix( outgoingLight, screenedShadow, shadowZone * uCharShadowAmt * inkMask );
}
#endif
#include <opaque_fragment>
`;

/**
 * Enhances a 2D PlaneGeometry character MeshStandardMaterial with Klaus / HD-2D shading:
 *   - alphaTest: 0.5 crisp silhouette
 *   - Bottom-to-top floor Bounce Light (UV.y)
 *   - Alpha-gradient Fresnel Rim / Optical Light Wrap
 *   - Deep indigo-violet colored shadows (zero dead black)
 */
export function applyKlausCharShader(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  mat.alphaTest = 0.5;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uCharBounceCol: KLAUS_UNIFORMS.uCharBounceCol,
      uCharBounceAmt: KLAUS_UNIFORMS.uCharBounceAmt,
      uCharRimCol: KLAUS_UNIFORMS.uCharRimCol,
      uCharRimAmt: KLAUS_UNIFORMS.uCharRimAmt,
      uCharShadowTint: KLAUS_UNIFORMS.uCharShadowTint,
      uCharShadowAmt: KLAUS_UNIFORMS.uCharShadowAmt,
    });
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", CHAR_DECL)
      .replace("#include <opaque_fragment>", CHAR_INJECT);
  };
  mat.customProgramCacheKey = () => "klaus_char_v1";
  mat.needsUpdate = true;
  return mat;
}

const WORLD_VERT_DECL = /* glsl */ `
#include <common>
varying vec3 vKlausWorldPos;
`;

const WORLD_VERT_INJECT = /* glsl */ `
#include <worldpos_vertex>
vKlausWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
`;

const WORLD_FRAG_DECL = /* glsl */ `
#include <common>
varying vec3 vKlausWorldPos;
uniform vec3 uWorldShadowTint;
uniform float uWorldShadowAmt;
uniform vec3 uWorldTermCol;
uniform float uWorldTermSat;
uniform float uWorldTermWarm;
uniform vec3 uWorldLowCol;
uniform vec3 uWorldHighCol;
uniform float uWorldGradAmt;
`;

const WORLD_FRAG_INJECT = /* glsl */ `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 kSun = normalize( directionalLights[ 0 ].direction );
  float rawNdl = clamp( dot( geometryNormal, kSun ) * 0.5 + 0.5, 0.0, 1.0 );

  // 1. Soft 4-step painterly Klaus light banding blended smoothly with physical shading
  float band1 = smoothstep( 0.20, 0.28, rawNdl );
  float band2 = smoothstep( 0.44, 0.54, rawNdl );
  float band3 = smoothstep( 0.72, 0.82, rawNdl );
  float toonStep = 0.28 + 0.24 * band1 + 0.26 * band2 + 0.22 * band3;
  float toonRatio = mix( 1.0, toonStep / max( rawNdl * 0.75 + 0.25, 0.18 ), 0.42 );
  reflectedLight.directDiffuse *= clamp( toonRatio, 0.76, 1.24 );

  // 2. Hue Shifting in shadows (NdotL < 0.5 shifts smoothly toward cool indigo/violet!)
  float shadeW = 1.0 - smoothstep( 0.18, 0.52, rawNdl );
  vec3 shifted = mix( reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * 0.72 + diffuseColor.rgb * uWorldShadowTint * 0.52, shadeW * uWorldShadowAmt );
  reflectedLight.indirectDiffuse = shifted;

  // 3. Terminator Zone (NdotL 0.42..0.55): +25% saturation boost + subtle warm subsurface glow!
  float termBand = smoothstep( 0.36, 0.48, rawNdl ) * ( 1.0 - smoothstep( 0.48, 0.60, rawNdl ) );
  vec3 totalDiff = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float luma = dot( totalDiff, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 satBoosted = mix( vec3( luma ), totalDiff, 1.0 + uWorldTermSat * termBand );
  vec3 warmTerm = satBoosted + diffuseColor.rgb * uWorldTermCol * termBand * uWorldTermWarm;
  reflectedLight.directDiffuse += ( warmTerm - totalDiff );

  // 4. Smooth Painterly Vertical Height Gradient by worldPosition.y (multiplied by albedo so dark windows stay velvety deep!)
  float hT = clamp( vKlausWorldPos.y / 3.4, 0.0, 1.0 );
  vec3 gradCol = mix( uWorldLowCol, uWorldHighCol, hT );
  float albMask = smoothstep( 0.015, 0.12, dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) );
  reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * 0.82 + diffuseColor.rgb * gradCol * 0.65, uWorldGradAmt * albMask );
}
#endif
`;

/**
 * Applies stylized Klaus / HD-2D painterly shading to any 3D world MeshStandardMaterial:
 *   - 4-step soft painterly tonal planes
 *   - Indigo-violet Hue Shifting in shadows (NdotL < 0.5)
 *   - Terminator saturation (+25%) + warm subsurface lift (NdotL 0.42..0.55)
 *   - Smooth vertical color gradient by worldPosition.y
 */
export function applyKlausWorldShader(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uWorldShadowTint: KLAUS_UNIFORMS.uWorldShadowTint,
      uWorldShadowAmt: KLAUS_UNIFORMS.uWorldShadowAmt,
      uWorldTermCol: KLAUS_UNIFORMS.uWorldTermCol,
      uWorldTermSat: KLAUS_UNIFORMS.uWorldTermSat,
      uWorldTermWarm: KLAUS_UNIFORMS.uWorldTermWarm,
      uWorldLowCol: KLAUS_UNIFORMS.uWorldLowCol,
      uWorldHighCol: KLAUS_UNIFORMS.uWorldHighCol,
      uWorldGradAmt: KLAUS_UNIFORMS.uWorldGradAmt,
    });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", WORLD_VERT_DECL)
      .replace("#include <worldpos_vertex>", WORLD_VERT_INJECT);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", WORLD_FRAG_DECL)
      .replace("#include <lights_fragment_end>", WORLD_FRAG_INJECT);
  };
  mat.customProgramCacheKey = () => "klaus_world_v1";
  mat.needsUpdate = true;
  return mat;
}
