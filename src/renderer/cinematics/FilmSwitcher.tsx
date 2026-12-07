import React, { useId, useRef, useState } from "react";
import { ArchiveDisclosure } from "../components/ContentArchive.js";
import { Icon } from "../components/Icon.js";
import "./filmSwitcher.css";

type FilmChoice = { id: string; title: string };
type RowPanel = { filmId: string; kind: "actions" | "rename" };

export function FilmSwitcher({
  films, archivedIds, activeId, disabled, selectFilm, onCreate, onRename, onDuplicate, onArchive, onManage,
}: {
  films: FilmChoice[];
  archivedIds?: string[];
  activeId: string;
  disabled: boolean;
  selectFilm: (id: string) => void;
  onCreate: () => void;
  onRename: (id: string, title: string) => void;
  onDuplicate: (id: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onManage: () => void;
}) {
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const archives = useRef<HTMLDetailsElement>(null);
  const moreButton = useRef<HTMLButtonElement | null>(null);
  const [panel, setPanel] = useState<RowPanel | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const archived = new Set(archivedIds);
  const activeFilms = films.filter((film) => !archived.has(film.id));
  const archivedFilms = films.filter((film) => archived.has(film.id));
  const current = films.find((film) => film.id === activeId);
  const label = current
    ? current.title + (archived.has(current.id) ? " · Archivé" : "")
    : "Choisir un film";

  function runFromMenu(action: () => void) {
    menu.current?.hidePopover();
    trigger.current?.focus();
    action();
  }

  function closePanel() {
    moreButton.current?.focus();
    setPanel(null);
  }

  function handleNavigation(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && panel) {
      event.preventDefault();
      closePanel();
      return;
    }
    if (event.shiftKey || event.target instanceof HTMLInputElement) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      ".film-switcher-header button:not(:disabled), .film-switcher-title, summary, .film-switcher-footer button:not(:disabled)",
    )).filter((item) => item.matches("summary") || !item.closest("details:not([open])"));
    const index = items.findIndex((item) => item === document.activeElement);
    if (index < 0) return;
    const target = event.key === "Home" ? 0
      : event.key === "End" ? items.length - 1
      : event.key === "ArrowUp" ? Math.max(0, index - 1)
      : Math.min(items.length - 1, index + 1);
    event.preventDefault();
    items[target]?.focus();
  }

  function renderFilm(film: FilmChoice) {
    const filmPanel = panel?.filmId === film.id ? panel.kind : null;
    const isArchived = archived.has(film.id);
    const trimmedTitle = titleDraft.trim();

    return (
      <div className="film-switcher-choice" key={film.id}>
        <div className="film-switcher-row">
          {filmPanel === "rename" ? (
            <form className="film-switcher-rename" onSubmit={(event) => {
              event.preventDefault();
              if (!disabled && trimmedTitle) {
                if (trimmedTitle !== film.title) onRename(film.id, trimmedTitle);
                closePanel();
              }
            }}>
              <input
                autoFocus
                aria-label={`Nouveau titre de « ${film.title} »`}
                value={titleDraft}
                maxLength={200}
                disabled={disabled}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setTitleDraft(event.target.value)}
              />
              <button type="submit" title="Enregistrer le titre" aria-label="Enregistrer le titre"
                disabled={disabled || !trimmedTitle}>
                <Icon name="check" size={14} />
              </button>
              <button type="button" title="Annuler le renommage" aria-label="Annuler le renommage" onClick={closePanel}>
                <Icon name="close" size={14} />
              </button>
            </form>
          ) : (
            <button
              className="film-switcher-title"
              type="button"
              aria-current={film.id === activeId ? "true" : undefined}
              onClick={() => runFromMenu(() => selectFilm(film.id))}
            >
              {film.title}
            </button>
          )}
          <button
            className="film-switcher-more"
            type="button"
            disabled={disabled}
            aria-label={`Actions pour « ${film.title} »`}
            aria-expanded={filmPanel === "actions"}
            onClick={(event) => {
              moreButton.current = event.currentTarget;
              setPanel(filmPanel === "actions" ? null : { filmId: film.id, kind: "actions" });
            }}
          >
            <span aria-hidden="true">⋯</span>
          </button>
        </div>
        {filmPanel === "actions" && (
          <div className="film-switcher-actions">
            <button type="button" disabled={disabled} onClick={() => {
              setTitleDraft(film.title);
              setPanel({ filmId: film.id, kind: "rename" });
            }}>
              <Icon name="pencil" size={13} /> Renommer
            </button>
            <button type="button" disabled={disabled} onClick={() => runFromMenu(() => onDuplicate(film.id))}>
              <Icon name="duplicate" size={13} /> Dupliquer
            </button>
            <button type="button" disabled={disabled} onClick={() => runFromMenu(() => onArchive(film.id, !isArchived))}>
              <Icon name={isArchived ? "unarchive" : "archive"} size={13} /> {isArchived ? "Désarchiver" : "Archiver"}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="film-switcher"
        popoverTarget={menuId}
        aria-label="Cinématique du projet"
        aria-describedby={`${menuId}-current`}
        title={label}
      >
        <span id={`${menuId}-current`}>{label}</span>
        <Icon name="down" size={13} />
      </button>
      <div
        id={menuId}
        ref={menu}
        popover="auto"
        className="film-switcher-menu"
        role="region"
        aria-label="Choisir une cinématique"
        onKeyDown={handleNavigation}
        onBeforeToggle={(event) => {
          if (event.target !== event.currentTarget || event.newState !== "closed") return;
          if (archives.current) archives.current.open = false;
          setPanel(null);
        }}
        onToggle={(event) => {
          if (event.target === event.currentTarget && event.newState === "open") {
            const initial = event.currentTarget.querySelector<HTMLElement>(
              ".film-switcher-list > .film-switcher-choice button[aria-current='true']",
            ) ?? event.currentTarget.querySelector<HTMLElement>(".film-switcher-list > .film-switcher-choice button, summary");
            initial?.focus();
          }
        }}
      >
        <div className="film-switcher-header">
          <button type="button" disabled={disabled} onClick={() => runFromMenu(onCreate)}>
            <Icon name="plus" size={14} /> Nouvelle cinématique
          </button>
        </div>
        <div className="film-switcher-list">
          {activeFilms.map(renderFilm)}
          {archivedFilms.length > 0 && (
            <ArchiveDisclosure ref={archives} count={archivedFilms.length} onToggle={(event) => {
              if (!event.currentTarget.open && panel && archived.has(panel.filmId)) setPanel(null);
            }}>
              {archivedFilms.map(renderFilm)}
            </ArchiveDisclosure>
          )}
        </div>
        <div className="film-switcher-footer">
          <button type="button" disabled={disabled} onClick={() => runFromMenu(onManage)}>
            <Icon name="list" size={14} /> Gérer les cinématiques…
          </button>
        </div>
      </div>
    </>
  );
}
