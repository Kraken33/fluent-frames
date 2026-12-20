import React from "react";
import { Composition } from "remotion";
import { VIDEO_SPEC } from "../config/channel";
import type { EpisodeRenderProps } from "./engine/types";
import { EP01_TIRED_FRAMES, Ep01Tired } from "./episodes/ep01-tired/Ep01Tired";
import {
  EP01_TIRED_BEACH_FRAMES,
  Ep01TiredBeach,
} from "./episodes/ep01-tired-beach/Ep01TiredBeach";
import {
  EP02_ANGRY_ZEN_FRAMES,
  Ep02AngryZen,
} from "./episodes/ep02-angry-zen/Ep02AngryZen";
import {
  EP03_HAPPY_RAIN_FRAMES,
  Ep03HappyRain,
} from "./episodes/ep03-happy-rain/Ep03HappyRain";
import {
  EP02_ANGRY_ZEN_V2_FRAMES,
  Ep02AngryZenV2,
} from "./episodes/Ep02AngryZenV2";
import {
  RETENTION_V2_PREVIEW_FRAMES,
  RetentionV2Preview,
} from "./episodes/RetentionV2Preview";
import {
  EP04_SCARED_BAKERY_FRAMES,
  Ep04ScaredBakery,
} from "./episodes/ep04-scared-bakery/Ep04ScaredBakery";
import {
  EP04_SCARED_BAKERY_PARALLAX_FRAMES,
  Ep04ScaredBakeryParallax,
} from "./episodes/ep04-scared-bakery/Ep04ScaredBakeryParallax";
import {
  STYLE_2D_COMPARISON_FRAMES,
  Style2DComparison,
} from "./episodes/ep04-scared-bakery/Style2DComparison";
import {
  EP05_HUNGRY_WALK_FRAMES,
  Ep05HungryWalk,
} from "./episodes/ep05-hungry-walk/Ep05HungryWalk";

const DEFAULT_PROPS: EpisodeRenderProps = {
  safeZone: "off",
  subtitles: true,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Ep01Tired"
        component={Ep01Tired}
        durationInFrames={EP01_TIRED_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Ep01TiredBeach"
        component={Ep01TiredBeach}
        durationInFrames={EP01_TIRED_BEACH_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Ep02AngryZen"
        component={Ep02AngryZen}
        durationInFrames={EP02_ANGRY_ZEN_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Ep03HappyRain"
        component={Ep03HappyRain}
        durationInFrames={EP03_HAPPY_RAIN_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Ep02AngryZenV2"
        component={Ep02AngryZenV2}
        durationInFrames={EP02_ANGRY_ZEN_V2_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="RetentionV2Preview"
        component={RetentionV2Preview}
        durationInFrames={RETENTION_V2_PREVIEW_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Ep04ScaredBakery"
        component={Ep04ScaredBakery}
        durationInFrames={EP04_SCARED_BAKERY_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Ep04ScaredBakeryParallax"
        component={Ep04ScaredBakeryParallax}
        durationInFrames={EP04_SCARED_BAKERY_PARALLAX_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Style2DComparison"
        component={Style2DComparison}
        durationInFrames={STYLE_2D_COMPARISON_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
      <Composition
        id="Ep05HungryWalk"
        component={Ep05HungryWalk}
        durationInFrames={EP05_HUNGRY_WALK_FRAMES}
        fps={VIDEO_SPEC.fps}
        width={VIDEO_SPEC.width}
        height={VIDEO_SPEC.height}
        defaultProps={DEFAULT_PROPS}
      />
    </>
  );
};
