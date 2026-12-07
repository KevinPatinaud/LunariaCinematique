import React, { useEffect, useId, useRef, useState } from "react";
import type { GameProject, LevelDefinition } from "../../shared/game/types.js";
import type { Asset, Cinematic } from "../../shared/model.js";
import { isContentArchived } from "../../shared/game/contentArchives.js";
import { Icon } from "../components/Icon.js";
import { CampaignLevelImage, CampaignShotFrame } from "./CampaignStepPreview.js";

export type ReserveItem = { kind: "cinematic" | "level"; id: string };

const FRAME_DELAY_MS = 2400;

function ReserveFilmFrame({ film, assets, project, active, playing }: {
  film: Cinematic;
  assets: Asset[];
  project: GameProject;
  active: boolean;
  playing: boolean;
}) {
  const frame = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [index, setIndex] = useState(0);
  const count = film.shots.length;
  const shot = film.shots[index] ?? film.shots[0];

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!active || !visible || !playing || count < 2) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), FRAME_DELAY_MS);
    return () => window.clearInterval(timer);
  }, [active, count, playing, visible]);

  return (
    <span className="gd-reserve-frame gd-film-frame" ref={frame} data-preview-shot={shot?.id} aria-hidden="true">
      {active && visible && shot
        ? <CampaignShotFrame shot={shot} assets={assets} project={project} />
        : <Icon name="image" size={22} />}
    </span>
  );
}

interface Props {
  active: boolean;
  busy: boolean;
  films: Cinematic[];
  levels: LevelDefinition[];
  assets: Asset[];
  assetByRef: ReadonlyMap<string, Asset>;
  project: GameProject;
  choice: ReserveItem | null;
  full: boolean;
  archivesSummary: React.RefObject<HTMLElement | null>;
  onManageArchives: () => void;
  onChoose: (item: ReserveItem | null, keyboard?: boolean) => void;
  onArchive: (item: ReserveItem, archived: boolean) => void;
  onDragStart: (event: React.DragEvent, item: ReserveItem) => void;
  onDragEnd: () => void;
}

export function CampaignReserve({
  active, busy, films, levels, assets, assetByRef, project, choice, full,
  archivesSummary, onManageArchives, onChoose, onArchive, onDragStart, onDragEnd,
}: Props) {
  const id = useId();
  const [tab, setTab] = useState<ReserveItem["kind"]>("cinematic");
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pauseOnReducedMotion = (event: MediaQueryListEvent) => {
      if (event.matches) setPlaying(false);
    };
    reducedMotion.addEventListener("change", pauseOnReducedMotion);
    return () => reducedMotion.removeEventListener("change", pauseOnReducedMotion);
  }, []);

  function selectTab(next: ReserveItem["kind"]) {
    if (next === tab) return;
    setTab(next);
    onChoose(null);
    if (scroller.current) scroller.current.scrollTop = 0;
  }

  const entries = tab === "cinematic" ? films : levels;
  const selectedTitle = choice?.kind === tab ? entries.find((entry) => entry.id === choice.id)?.title : undefined;
  const archives = [
    ...(project.cinematics ?? [])
      .filter((film) => isContentArchived(project, "cinematics", film.id))
      .map(({ id, title }) => ({ id, title, kind: "cinematic" as const })),
    ...project.levels
      .filter((level) => isContentArchived(project, "levels", level.id))
      .map(({ id, title }) => ({ id, title, kind: "level" as const })),
  ];

  function renderTile(item: ReserveItem, title: string, frame: React.ReactNode) {
    return (
      <li key={item.id} className="gd-reserve-item">
        <button
          type="button"
          className="gd-reserve-tile"
          aria-label={`Sélectionner « ${title} » pour l’insérer`}
          aria-pressed={choice?.kind === item.kind && choice.id === item.id}
          disabled={full}
          draggable={!full}
          onClick={(event) => onChoose(item, event.detail === 0)}
          onDragStart={(event) => onDragStart(event, item)}
          onDragEnd={onDragEnd}
        >
          {frame}
          <span className="gd-reserve-tile-title">{title}</span>
        </button>
        <button
          type="button"
          className="gd-reserve-archive"
          disabled={busy}
          aria-label={`Archiver « ${title} »`}
          title="Archiver"
          onClick={() => {
            archivesSummary.current?.focus();
            onArchive(item, true);
          }}
        >
          <Icon name="archive" size={14} />
        </button>
      </li>
    );
  }

  return (
    <aside className="gd-campaign-reserve" aria-labelledby={`${id}-heading`}>
      <div className="gd-campaign-panel-heading">
        <h2 id={`${id}-heading`}>À placer</h2>
        {tab === "cinematic" && films.some((film) => film.shots.length > 1) && (
          <button type="button" className="gd-reserve-play"
            aria-label={playing ? "Mettre en pause les aperçus" : "Lancer les aperçus"}
            title={playing ? "Mettre en pause les aperçus" : "Lancer les aperçus"}
            onClick={() => setPlaying((current) => !current)}>
            <Icon name={playing ? "pause" : "play"} size={15} />
          </button>
        )}
      </div>
      <div
        className="gd-reserve-tabs"
        role="tablist"
        aria-label="Contenus à placer"
        onKeyDown={(event) => {
          let next: ReserveItem["kind"];
          if (event.key === "Home") next = "cinematic";
          else if (event.key === "End") next = "level";
          else if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = tab === "cinematic" ? "level" : "cinematic";
          else return;
          event.preventDefault();
          selectTab(next);
          event.currentTarget.querySelectorAll("button")[next === "cinematic" ? 0 : 1]?.focus();
        }}
      >
        <button type="button" role="tab" id={`${id}-cinematic-tab`} aria-controls={`${id}-panel`}
          aria-selected={tab === "cinematic"} tabIndex={tab === "cinematic" ? 0 : -1}
          onClick={() => selectTab("cinematic")}>
          Cinématiques
        </button>
        <button type="button" role="tab" id={`${id}-level-tab`} aria-controls={`${id}-panel`}
          aria-selected={tab === "level"} tabIndex={tab === "level" ? 0 : -1}
          onClick={() => selectTab("level")}>
          Niveaux
        </button>
      </div>
      <div className="gd-reserve-scroll" ref={scroller}>
        <details className="gd-reserve-archives">
          <summary ref={archivesSummary}>
            <Icon name="chevron" size={14} />
            Archives{archives.length > 0 && ` (${archives.length})`}
          </summary>
          <div className="gd-reserve-archives-content">
            {archives.length > 0 ? (
              <ul aria-label="Contenus archivés">
                {archives.map(({ id, title, kind }) => (
                  <li key={`${kind}:${id}`}>
                    <span>
                      <strong>{title}</strong>
                      <small>{kind === "cinematic" ? "Cinématique" : "Niveau"}</small>
                    </span>
                    <button type="button" disabled={busy} title="Désarchiver"
                      aria-label={`Désarchiver « ${title} »`}
                      onClick={() => {
                        archivesSummary.current?.focus();
                        onArchive({ id, kind }, false);
                      }}>
                      <Icon name="unarchive" size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Aucun contenu archivé.</p>
            )}
            <button type="button" disabled={busy} onClick={onManageArchives}>
              Gérer les archives
            </button>
          </div>
        </details>
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}-tab`}>
          {entries.length ? (
            <>
              <p className="gd-reserve-hint" role="status">
                {full ? "Le parcours contient déjà 1 000 étapes."
                  : selectedTitle ? `Choisis un « + » pour placer « ${selectedTitle} ».`
                  : "Glisse une vignette vers le parcours ou sélectionne-la, puis choisis un « + »."}
              </p>
              <ul className="gd-reserve-tiles">
                {tab === "cinematic"
                  ? films.map((film) => renderTile({ kind: "cinematic", id: film.id }, film.title,
                    <ReserveFilmFrame film={film} assets={assets} project={project} active={active} playing={playing} />))
                  : levels.map((level) => renderTile({ kind: "level", id: level.id }, level.title,
                    <span className="gd-reserve-frame gd-reserve-terrain" aria-hidden="true">
                      <CampaignLevelImage level={level} asset={level.terrainImage ? assetByRef.get(level.terrainImage) : undefined} />
                    </span>))}
              </ul>
            </>
          ) : (
            <p className="gd-reserve-empty" role="status">
              {tab === "cinematic" ? "Aucune cinématique à placer." : "Aucun niveau à placer."}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
