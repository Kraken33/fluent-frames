import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import { InkPass, type InkOptions } from "./ink";
import { LensBlur } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor, type GradePresetName } from "./grade";

export type PostStackProps = {
  /** Thin-lens focus distance along camera forward axis (meters) */
  focus?: number;
  /** Blur disc radius at infinity in px at 1080x1920 (0 disables DOF blur) */
  cInf?: number;
  /** Optional world ink options */
  ink?: InkOptions | false;
  /** Bloom intensity on bright rims & HDR emissives (threshold 0.85 for optical Light Wrap) */
  bloomIntensity?: number;
  /** Optional display-referred colour grade preset */
  grade?: GradePresetName | "off";
  /** Subtle edge chromatic aberration strength (default 0.0014) */
  chromaticAberration?: number;
  /** Microscopic deterministic film grain amplitude (default 0.018) */
  filmGrain?: number;
  /** Deterministic per-frame seed (pass Remotion `frame`) */
  grainSeed?: number;
  /** MSAA sample count (4 recommended for crisp 3D silhouettes) */
  multisampling?: number;
  /** Enable post-process SMAA anti-aliasing (smooths ink & diagonal 3D edges) */
  smaa?: boolean;
};

/**
 * Deterministic Remotion-safe post-processing pipeline:
 *   RenderPass -> InkPass (world outlines only) -> LensBlur (pre + main) ->
 *   Bloom (emissives) + Neutral ToneMapping + optional Grade.
 *
 * Builds all passes synchronously so Remotion's single-frame `advance()` captures
 * the complete composite on the very first render with zero extra React ticks.
 */
export const PostStack: React.FC<PostStackProps> = ({
  focus = 4,
  cInf = 6,
  ink = { widthNear: 4.5, widthFar: 2.8 },
  bloomIntensity = 0.35,
  grade = "off",
  chromaticAberration = 0.0014,
  filmGrain = 0.018,
  grainSeed = 0,
  multisampling = 4,
  smaa = true,
}) => {
  const { gl, scene, camera, size } = useThree();

  const stack = useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;

    const composer = new EffectComposer(gl, {
      frameBufferType: THREE.HalfFloatType,
      multisampling,
      depthBuffer: true,
    });

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    let inkPass: InkPass | null = null;
    if (ink !== false) {
      inkPass = new InkPass(scene, camera as THREE.PerspectiveCamera, ink);
      composer.addPass(inkPass);
    }

    const lens = new LensBlur({ maxCoC: 24, nearScale: 1.2 });
    const lensPrePass = new EffectPass(camera, lens.pre);
    const lensMainPass = new EffectPass(camera, lens.main);
    composer.addPass(lensPrePass);
    composer.addPass(lensMainPass);

    const bloom = new BloomEffect({
      blendFunction: BlendFunction.ADD,
      intensity: bloomIntensity,
      luminanceThreshold: 0.85,
      luminanceSmoothing: 0.22,
      mipmapBlur: true,
      levels: 6,
      radius: 0.70,
    });
    const mip = bloom.mipmapBlurPass;
    const origSetSize = mip.setSize.bind(mip);
    mip.setSize = (w: number, h: number) =>
      origSetSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);

    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const gradeEffect = new GradeEffect(GRADES.day, 0);

    // CRITICAL: Keep GradeEffect in its OWN EffectPass AFTER bloom+tone!
    // GradeEffect samples `inputBuffer` for radial chromatic aberration (R/B channels).
    // Merging it into the same EffectPass as Bloom+Tone caused R/B to read pre-bloom/pre-tonemap
    // pixels while G kept post-bloom/post-tonemap values — turning every warm bulb halo neon green!
    const bloomTonePass = new EffectPass(camera, bloom, tone);
    composer.addPass(bloomTonePass);

    const gradePass = new EffectPass(camera, gradeEffect);
    composer.addPass(gradePass);

    if (smaa) {
      const smaaEffect = new SMAAEffect({ preset: SMAAPreset.HIGH });
      const smaaPass = new EffectPass(camera, smaaEffect);
      composer.addPass(smaaPass);
    }

    return { composer, inkPass, lens, bloom, gradeEffect };
  }, [gl, scene, camera, multisampling, smaa]);

  useEffect(() => {
    return () => {
      stack.inkPass?.dispose();
      stack.composer.dispose();
    };
  }, [stack]);

  // Synchronously update per-frame parameters and render size
  stack.composer.setSize(size.width, size.height, false);
  stack.lens.focus = Math.max(0.3, focus);
  stack.lens.cInf = cInf;
  stack.bloom.intensity = bloomIntensity;
  stack.gradeEffect.ca = chromaticAberration;
  stack.gradeEffect.grain = filmGrain;
  stack.gradeEffect.seed = grainSeed;
  if (grade === "off") {
    stack.gradeEffect.amount = 0;
  } else {
    gradeFor(stack.gradeEffect, grade);
    stack.gradeEffect.amount = GRADE_STRENGTH[grade];
  }

  // Priority 1 takes over rendering from R3F's default gl.render(scene, camera)
  useFrame((_state, delta) => {
    stack.composer.render(delta);
  }, 1);

  return null;
};
