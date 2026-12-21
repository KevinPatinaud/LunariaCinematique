import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GameProject } from "../../shared/game/types.js";
import { shotCaption } from "../../shared/storyboard.js";
import { ShotThumbnail } from "./ShotThumbnail.js";
import { musicRange } from "../../shared/cinematicAudio.js";
import type { Asset, Cinematic, Shot } from "../../shared/model.js";
import type { ShotTemplate } from "../../shared/studio.js";
import type { measureCinematic } from "../../shared/playback.js";
import { durationLabel, timingHint, PlaybackTiming } from "../components/PlaybackTiming.js";
import { Icon } from "../components/Icon.js";

interface StoryboardStripProps {
  doc: Cinematic;
  shot: Shot;
  selectedShot: Shot;
  selectedShotIndex: number;
  timing: ReturnType<typeof measureCinematic>;
  assets: Asset[];
  playing: boolean;
  locked: boolean;
  onSelectShot: (id: string) => void;
  onMoveShotToIndex: (sourceId: string, index: number) => void;
  onReorderShot: (sourceId: string, targetId: string) => void;
  onContinueShot: (template: ShotTemplate) => void;
  project: GameProject;
  onAddShot: () => void;
}

export function StoryboardStrip({
  doc,
  shot,
  selectedShot,
  selectedShotIndex,
  timing,
  assets,
  playing,
  locked,
  onSelectShot,
  onMoveShotToIndex,
  onReorderShot,
  onContinueShot,
  project,
  onAddShot,
}: StoryboardStripProps) {
  const assetByRef = useMemo(
    () => new Map(assets.map((item) => [item.ref, item])),
    [assets],
  );
  const disabled = playing || locked;
  const strip = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState<Set<string>>(new Set());
  const order = JSON.stringify(doc.shots.map(s => s.id));

  useLayoutEffect(() => {
    const root = strip.current!;
    const card = active.current!;
    const reveal = () => {
      if (!root.clientWidth) return;
      const bounds = root.getBoundingClientRect();
      const item = card.getBoundingClientRect();
      if (item.left < bounds.left || item.right > bounds.right)
        root.scrollLeft += item.left - bounds.left + (item.width - bounds.width) / 2;
    };
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(root);
    return () => resize.disconnect();
  }, [shot.id, order]);

  useLayoutEffect(() => {
    const root = strip.current!;
    const nearby = new Set<string>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.shotId!;
        if (entry.isIntersecting) nearby.add(id);
        else nearby.delete(id);
      }
      setVisible(new Set(nearby));
    }, { root, rootMargin: "0px 160px" });
    for (const card of root.children) observer.observe(card);
    return () => observer.disconnect();
  }, [order]);

  return (
    <section className="storyboard">
      <div className="storyboard-heading">
        <div className="storyboard-timing">
          <Icon name="layers" size={15} />
          <strong>{doc.shots.length} PLAN{doc.shots.length > 1 ? "S" : ""}</strong>
          <PlaybackTiming value={timing.total} compact />
        </div>
        <div
          className="shot-order-controls"
          role="group"
          aria-label="Ordre des plans"
        >
          <span>Déplacer</span>
          <button
            type="button"
            aria-label="Déplacer le plan vers la gauche"
            title="Reculer d’une position"
            disabled={disabled || selectedShotIndex === 0}
            onClick={() =>
              onMoveShotToIndex(selectedShot.id, selectedShotIndex - 1)
            }
          >
            ←
          </button>
          <button
            type="button"
            aria-label="Déplacer le plan vers la droite"
            title="Avancer d’une position"
            disabled={disabled || selectedShotIndex === doc.shots.length - 1}
            onClick={() =>
              onMoveShotToIndex(selectedShot.id, selectedShotIndex + 1)
            }
          >
            →
          </button>
          <label>
            <select
              aria-label="Position du plan sélectionné"
              value={selectedShotIndex + 1}
              disabled={disabled || doc.shots.length < 2}
              onChange={(e) =>
                onMoveShotToIndex(selectedShot.id, Number(e.target.value) - 1)
              }
            >
              {doc.shots.map((_, index) => (
                <option key={index} value={index + 1}>
                  {index + 1} / {doc.shots.length}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          className="link-button continue-shot"
          disabled={disabled}
          onClick={() => onContinueShot("continue")}
        >
          Continuer ce plan <Icon name="chevron" size={13} />
        </button>
      </div>
      <div className="storyboard-content">
        <div
          className="shot-strip"
          ref={strip}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("application/x-lunaria-shot"))
              e.preventDefault();
          }}
          onDrop={(e) => {
            if (e.target !== e.currentTarget) return;
            const id = e.dataTransfer.getData("application/x-lunaria-shot");
            if (id) onReorderShot(id, doc.shots.at(-1)!.id);
          }}
        >
          {doc.shots.map((s, index) => {
            const duration = timing.shots[index];
            const caption = shotCaption(s);
            const hasAudio =
              !!s.audio ||
              !!s.sounds?.length ||
              !!doc.musicTracks?.some((t) => {
                const [a, b] = musicRange(doc, t.startShotId, t.endShotId);
                return index >= a && index <= b;
              });
            return (
              <button
                key={s.id}
                ref={shot.id === s.id ? active : undefined}
                aria-current={shot.id === s.id ? "step" : undefined}
                className={`shot-card ${shot.id === s.id ? "active" : ""}`}
                draggable={!disabled}
                disabled={disabled}
                data-testid={`shot-card-${index}`}
                data-shot-id={s.id}
                title={caption + " · " + timingHint(duration)}
                onClick={() => onSelectShot(s.id)}
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-lunaria-shot", s.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (
                    e.dataTransfer.types.includes("application/x-lunaria-shot")
                  )
                    e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  onReorderShot(
                    e.dataTransfer.getData("application/x-lunaria-shot"),
                    s.id,
                  );
                }}
              >
                <div className="shot-thumbnail">
                  {(visible.has(s.id) || s.id === shot.id) && (
                    <ShotThumbnail shot={s} byRef={assetByRef} assets={assets} project={project}
                      catalogMatches={!doc.presentationCatalog || doc.presentationCatalog.projectId === project.id} />
                  )}
                  <span className="shot-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {hasAudio && (
                    <span
                      className="shot-audio-badge"
                      title="Ce plan contient du son"
                    >
                      ♪
                    </span>
                  )}
                  {!!s.bubbles.length && (
                    <span className="shot-bubbles">
                      <Icon name="bubble" size={12} />
                      {s.bubbles.length}
                    </span>
                  )}
                </div>
                <span className="shot-name" title={caption}>
                  {caption}
                </span>
                <span className="shot-duration">
                  <span>Min. {durationLabel(duration.minimum)}</span>
                  <span>Auto {durationLabel(duration.automatic)}</span>
                </span>
              </button>
            );
          })}
        </div>
        <button className="add-shot" disabled={disabled} onClick={onAddShot}>
          <span>
            <Icon name="plus" size={24} />
          </span>
          Ajouter un plan
        </button>
      </div>
    </section>
  );
}
