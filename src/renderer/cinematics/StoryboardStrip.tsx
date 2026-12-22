import { cutMarkers, filmPlacements, type CutEdit } from "../../shared/game/cinematicSegments.js";
import { SplitDialog } from "./SplitDialog.js";
import React, { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  shotSelected: boolean;
  onSelectShot: (id: string) => void;
  onDuplicateShot: () => void;
  onRemoveShot: () => void;
  onPlayFromShot: (id: string) => void;
  onMoveShotToIndex: (sourceId: string, index: number) => void;
  onReorderShot: (sourceId: string, targetId: string) => void;
  onContinueShot: (template: ShotTemplate) => void;
  project: GameProject;
  onCut: (edit: CutEdit) => void;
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
  shotSelected,
  onSelectShot,
  onDuplicateShot,
  onRemoveShot,
  onPlayFromShot,
  onMoveShotToIndex,
  onReorderShot,
  onContinueShot,
  project,
  onCut,
  onAddShot,
}: StoryboardStripProps) {
  const assetByRef = useMemo(
    () => new Map(assets.map((item) => [item.ref, item])),
    [assets],
  );
  const disabled = playing || locked;
  const strip = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const number = String(selectedShotIndex + 1).padStart(2, "0");
  const [visible, setVisible] = useState<Set<string>>(new Set());
  const placements = useMemo(() => filmPlacements(project, doc.id), [project, doc.id]);
  const markers = useMemo(() => cutMarkers(project, doc), [project, doc]);
  const [cut, setCut] = useState<{id: string; after: string}>();
  const unavailable = !placements.length ? "Place cette cinématique dans la campagne pour la scinder."
    : selectedShotIndex === doc.shots.length - 1 ? "Choisis un plan avant le dernier." : "";
  const order = JSON.stringify([doc.shots.map(s => s.id), markers.map(m => m.first.splitAfterShotId)]);

  useLayoutEffect(() => {
    if (disabled || !shotSelected) menu.current?.hidePopover();
  }, [disabled, shotSelected]);

  useLayoutEffect(() => {
    menu.current?.hidePopover();
  }, [doc.id, order]);

  function runAction(action: () => void) {
    menu.current?.hidePopover();
    if (!disabled && shotSelected) action();
  }

  function navigateActions(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.key === "Delete" ||
        event.key === "Tab" || (event.shiftKey && event.code === "Space")) {
      event.currentTarget.hidePopover();
      return;
    }
    event.stopPropagation();
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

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
        const id = (entry.target as HTMLElement).dataset.shotId;
        if (!id) continue;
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
        <button type="button" className="link-button split-film" aria-label="Scinder après ce plan"
          title={unavailable || "Scinder après ce plan"} disabled={disabled || !!unavailable}
          onClick={() => setCut({id: placements[0].id, after: selectedShot.id})}>
          ✂ <span>Scinder<span className="split-long"> après ce plan</span></span>
        </button>
        {cut && !disabled && placements.some(s => s.id === cut.id) && <SplitDialog
          doc={doc} project={project} placements={placements} initial={cut}
          close={() => setCut(undefined)} apply={edit => { onCut(edit); setCut(undefined); }} />}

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
              <React.Fragment key={s.id}>
              <button
                ref={shot.id === s.id ? active : undefined}
                aria-current={shot.id === s.id ? "step" : undefined}
                aria-haspopup="menu"
                aria-expanded={menuOpen && selectedShot.id === s.id}
                aria-controls={menuId}
                className={`shot-card ${shot.id === s.id ? "active" : ""}`}
                draggable={!disabled}
                disabled={disabled}
                data-testid={`shot-card-${index}`}
                data-shot-id={s.id}
                title={caption + " · " + timingHint(duration) + " · Clic droit pour les actions du plan"}
                onClick={() => {
                  menu.current?.hidePopover();
                  onSelectShot(s.id);
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  if (disabled || event.button !== 2) return;
                  menu.current?.hidePopover();
                  event.currentTarget.focus({ preventScroll: true });
                  onSelectShot(s.id);
                  menu.current?.showPopover();
                }}
                onDragStart={(e) => {
                  menu.current?.hidePopover();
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
              {markers.filter(m => m.first.splitAfterShotId === s.id).map(({first, label}) =>
                <button key={first.id} type="button" className="cut-marker" disabled={disabled}
                  title={"Modifier la coupure après le plan " + (index + 1)}
                  aria-label={"Coupure après le plan " + (index + 1) + " · " + label}
                  onClick={() => setCut({id: first.id, after: s.id})}>
                  <span aria-hidden="true">✂</span><strong>{label}</strong>
                </button>)}
              </React.Fragment>
            );
          })}
        </div>
        <button className="add-shot" disabled={disabled} onClick={onAddShot}>
          <span>
            <Icon name="plus" size={24} />
          </span>
          Ajouter un plan
        </button>
        <div
          id={menuId}
          ref={menu}
          className="shot-actions"
          popover="auto"
          role="menu"
          aria-label={`Actions du plan ${number}`}
          onKeyDown={navigateActions}
          onToggle={event => {
            const open = event.newState === "open";
            setMenuOpen(open);
            if (open) event.currentTarget.querySelector<HTMLButtonElement>("button:enabled")?.focus();
          }}
        >
          <div className="shot-actions-heading" aria-hidden="true">
            <strong>Plan {number}</strong>
            <span>{shotCaption(selectedShot)}</span>
          </div>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => runAction(onDuplicateShot)}>
            <Icon name="duplicate" size={15} /> Dupliquer <kbd aria-hidden="true">Ctrl+D</kbd>
          </button>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => runAction(() => onContinueShot("continue"))}>
            <Icon name="layers" size={15} /> Continuer ce plan
          </button>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => runAction(() => onPlayFromShot(selectedShot.id))}>
            <Icon name="play" size={15} /> Lire depuis ce plan <kbd aria-hidden="true">Maj+Espace</kbd>
          </button>
          <hr />
          <button type="button" role="menuitem" tabIndex={-1} className="danger"
            disabled={doc.shots.length === 1}
            title={doc.shots.length === 1 ? "La cinématique doit garder au moins un plan." : undefined}
            onClick={() => runAction(onRemoveShot)}>
            <Icon name="trash" size={15} /> Supprimer <kbd aria-hidden="true">Suppr</kbd>
          </button>
        </div>
      </div>
    </section>
  );
}
