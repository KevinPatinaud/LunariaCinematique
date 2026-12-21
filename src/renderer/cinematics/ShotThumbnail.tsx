import React from "react";
import { STAGE, type Asset, type AssetRef, type Shot } from "../../shared/model.js";
import type { GameProject } from "../../shared/game/types.js";
import { actorTransform, restPose } from "../../shared/motion.js";
import { isElementClip } from "../../shared/presentation/animatedElements.js";
import { isPanoramicBackground } from "../../shared/backgroundCorrection.js";
import { CinematicSprite } from "../presentation/CinematicSprite.js";
import { AnimatedElementSprite } from "../presentation/AnimatedElementSprite.js";
import { useImageSize } from "../presentation/AnimationPreview.js";
import { Icon } from "../components/Icon.js";

interface Props {
  shot: Shot;
  assets: Asset[];
  byRef: Map<AssetRef, Asset>;
  project: GameProject;
  catalogMatches: boolean;
}

// Static editing pose in the authored 16:9 frame. Only atlas sprites need full-size sources.
export function ShotThumbnail({ shot, assets, byRef, project, catalogMatches }: Props) {
  const bg = shot.background.asset && byRef.get(shot.background.asset);
  const url = bg ? bg.thumbnail || bg.url : "";
  const size = useImageSize(shot.background.fit === "cover" ? "" : url);
  const crop = shot.background.fit === "cover" || (bg && size && isPanoramicBackground(bg.ref, size));
  if (!bg && !shot.actors.length) return <Icon name="image" size={23} />;
  return (
    <svg viewBox="0 0 1600 900" className="shot-composition" aria-hidden="true">
      {bg && <image href={url} width={STAGE.width} height={STAGE.height}
        preserveAspectRatio={crop ? "xMidYMid slice" : "xMidYMid meet"} />}
      {shot.actors.map(actor => {
        const pose = restPose(actor);
        const width = actor.width * STAGE.width;
        const height = actor.height * STAGE.height;
        const asset = byRef.get(actor.asset);
        const binding = catalogMatches ? actor.animation : undefined;
        const clip = binding?.elementPlayback
          ? project.presentation?.animations.find(c => c.id === binding.animationId)
          : undefined;
        return (
          <g key={actor.id} transform={actorTransform(pose)} opacity={pose.opacity}>
            <g transform={actor.flipX ? `translate(${width},0) scale(-1,1)` : undefined}>
              {isElementClip(clip) ? (
                <AnimatedElementSprite clip={clip} assets={assets} width={width} height={height}
                  time={0} binding={binding} editing />
              ) : binding && !binding.elementPlayback ? (
                <CinematicSprite actor={actor} project={project} assets={assets} elapsed={0} exporting />
              ) : asset ? (
                <image href={asset.thumbnail || asset.url} width={width} height={height} preserveAspectRatio="none" />
              ) : (
                <rect width={width} height={height} fill="#524332" stroke="#dfae71" strokeWidth="12" />
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
