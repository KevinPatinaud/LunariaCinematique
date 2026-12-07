import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  countArchivedContent,
  listCampaignArchiveEntries,
  type CampaignArchiveEntry,
} from "../../shared/game/contentArchives.js";
import { CONTINENTS, type ContentArchives, type GameProject } from "../../shared/game/types.js";
import {
  ArchiveStamp,
  ContentArchiveFilter,
  matchesArchiveFilter,
  type ArchiveFilter,
} from "../components/ContentArchive.js";
import { Icon } from "../components/Icon.js";
import { StudioDialog } from "../components/StudioDialog.js";
import "./campaignArchivesDialog.css";

type KindFilter = "all" | keyof ContentArchives;
type PlacementFilter = "all" | "placed" | "outside";

const normalizeSearch = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();

function formatCount(count: number, singular: string, plural = singular + "s") {
  return `${count} ${count > 1 ? plural : singular}`;
}

interface Props {
  project: GameProject;
  busy: boolean;
  onClose: () => void;
  onToggleArchive: (kind: keyof ContentArchives, id: string, archived: boolean) => void;
  onOpen: (entry: CampaignArchiveEntry) => void;
  onJumpToStep: (stepId: string) => void;
  onRemoveFromCampaign: (entry: CampaignArchiveEntry) => Promise<void>;
  onDelete: (entry: CampaignArchiveEntry) => Promise<{ deleted: boolean; error?: string } | undefined>;
}

export function CampaignArchivesDialog({
  project,
  busy,
  onClose,
  onToggleArchive,
  onOpen,
  onJumpToStep,
  onRemoveFromCampaign,
  onDelete,
}: Props) {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [placementFilter, setPlacementFilter] = useState<PlacementFilter>("all");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>("archived");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const archiveFilterRef = useRef<HTMLSelectElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const summary = useMemo(() => countArchivedContent(project), [project]);
  const entries = useMemo(() => listCampaignArchiveEntries(project), [project]);

  const visible = useMemo(() => {
    const term = normalizeSearch(query.trim());
    return entries.filter((entry) => {
      if (kindFilter !== "all" && entry.kind !== kindFilter) return false;
      if (!matchesArchiveFilter(archiveFilter, entry.archived)) return false;
      const placed = entry.stepIds.length > 0;
      if (placementFilter !== "all" && placed !== (placementFilter === "placed")) return false;
      if (!term) return true;
      const continent = entry.act !== undefined ? CONTINENTS[entry.act] ?? "" : "";
      return normalizeSearch(`${entry.title} ${entry.id} ${entry.category ?? ""} ${continent}`).includes(term);
    });
  }, [entries, query, kindFilter, placementFilter, archiveFilter]);

  const locked = busy || pending;
  const hasFilters =
    !!query.trim() || kindFilter !== "all" || placementFilter !== "all" || archiveFilter !== "all";

  function resetListScroll() {
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  function resetAllFilters(nextArchiveFilter: ArchiveFilter = "all") {
    setQuery("");
    setKindFilter("all");
    setPlacementFilter("all");
    setArchiveFilter(nextArchiveFilter);
    setError("");
    resetListScroll();
  }

  async function handleRemoveFromCampaign(entry: CampaignArchiveEntry) {
    setError("");
    setPending(true);
    try {
      await onRemoveFromCampaign(entry);
    } finally {
      setPending(false);
    }
  }

  async function handleDelete(entry: CampaignArchiveEntry) {
    setError("");
    setPending(true);
    try {
      const result = await onDelete(entry);
      if (result?.error) setError(result.error);
    } finally {
      setPending(false);
    }
  }

  const archivedSummaryText = summary.total
    ? `${formatCount(summary.total, "archivé")} (${formatCount(summary.cinematics, "cinématique")}, ${formatCount(summary.levels, "niveau", "niveaux")})`
    : "Aucun contenu archivé";

  const visibleCountText = visible.length === entries.length
    ? `${formatCount(entries.length, "élément")} dans le projet`
    : `${visible.length} sur ${formatCount(entries.length, "élément")}`;

  return (
    <StudioDialog title="Archives de la campagne" onClose={onClose} disabled={locked} wide>
      <div className="campaign-archives">
        <div className="campaign-archives-filters">
          <div className="campaign-archives-search">
            <Icon name="search" size={16} />
            <input
              ref={searchRef}
              type="search"
              aria-label="Rechercher dans les archives"
              placeholder="Titre, identifiant ou catégorie…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setError("");
                resetListScroll();
              }}
            />
          </div>
          <select
            aria-label="Filtrer par type de contenu"
            value={kindFilter}
            onChange={(event) => {
              setKindFilter(event.target.value as KindFilter);
              setError("");
              resetListScroll();
            }}
          >
            <option value="all">Tous les types</option>
            <option value="cinematics">Cinématiques</option>
            <option value="levels">Niveaux</option>
          </select>
          <select
            aria-label="Filtrer par place dans la campagne"
            value={placementFilter}
            onChange={(event) => {
              setPlacementFilter(event.target.value as PlacementFilter);
              setError("");
              resetListScroll();
            }}
          >
            <option value="all">Tous les emplacements</option>
            <option value="placed">Dans le parcours</option>
            <option value="outside">Hors parcours</option>
          </select>
          <ContentArchiveFilter
            controlRef={archiveFilterRef}
            value={archiveFilter}
            onChange={(filter) => {
              setArchiveFilter(filter);
              setError("");
              resetListScroll();
            }}
          />
        </div>

        <div className="campaign-archives-summary">
          <span role="status">{archivedSummaryText}</span>
          <small>{visibleCountText}</small>
        </div>

        {error && (
          <div className="campaign-archives-error" role="alert">
            <Icon name="warning" size={16} />
            <span>{error}</span>
            <button
              type="button"
              className="campaign-archives-dismiss"
              aria-label="Fermer l’alerte"
              onClick={() => setError("")}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        <div
          ref={listRef}
          className="campaign-archives-list"
          role="list"
          aria-label="Contenus gérés depuis la campagne"
        >
          {visible.map((entry) => {
            const isCinematic = entry.kind === "cinematics";
            const archiveAction = entry.archived ? "Désarchiver" : "Archiver";
            const subtitle = isCinematic
              ? `Cinématique · ${formatCount(entry.shotCount ?? 0, "plan")}${entry.category ? ` · ${entry.category}` : ""}`
              : `Niveau · ${CONTINENTS[entry.act ?? 0] ?? "Acte"} · ${formatCount(entry.waveCount ?? 0, "vague")}`;
            const stepLabel = entry.stepIndices.length > 1
              ? `Étapes ${entry.stepIndices.map((index) => index + 1).join(", ")}`
              : entry.stepIndices.length === 1
                ? `Étape ${entry.stepIndices[0] + 1}`
                : "";
            const deleteTitle = entry.references.length && isCinematic
              ? `Supprimer · Références : ${entry.references.join(", ")}`
              : "Supprimer définitivement du projet";

            return (
              <div
                key={`${entry.kind}:${entry.id}`}
                role="listitem"
                className={`campaign-archive-row ${isCinematic ? "cinematic" : "level"}`}
                data-archived={entry.archived ? "" : undefined}
              >
                <span className={`gd-step-symbol ${isCinematic ? "cinematic" : "level"}`}>
                  <Icon name={isCinematic ? "play" : "layers"} size={16} />
                </span>

                <div className="campaign-archive-info">
                  <div className="campaign-archive-title">
                    <strong>{entry.title}</strong>
                    {entry.archived && <ArchiveStamp />}
                  </div>
                  <div className="campaign-archive-meta">
                    <span>{subtitle}</span>
                    {stepLabel ? (
                      <button
                        type="button"
                        className="campaign-archive-step-link"
                        disabled={locked}
                        aria-label={`Voir « ${entry.title} » dans le parcours`}
                        title="Voir dans le parcours"
                        onClick={() => {
                          onClose();
                          onJumpToStep(entry.stepIds[0]);
                        }}
                      >
                        {stepLabel}{entry.afterEnd ? " · En préparation" : ""}
                      </button>
                    ) : (
                      <span className="campaign-archive-outside">Hors parcours</span>
                    )}
                    {entry.externalReferences.length > 0 && (
                      <span className="campaign-archive-refs" title={entry.externalReferences.join(", ")}>
                        Utilisé dans : {entry.externalReferences.join(", ")}
                      </span>
                    )}
                  </div>
                </div>

                <div className="campaign-archive-actions">
                  <button
                    type="button"
                    disabled={locked}
                    aria-label={`Modifier « ${entry.title} »`}
                    title="Modifier"
                    onClick={() => {
                      onClose();
                      onOpen(entry);
                    }}
                  >
                    <Icon name="pencil" size={14} /> <span>Modifier</span>
                  </button>
                  {entry.stepIds.length > 0 && (
                    <button
                      type="button"
                      disabled={locked}
                      aria-label={`Retirer « ${entry.title} » du parcours`}
                      title="Retirer du parcours (conserve le contenu dans le projet)"
                      onClick={() => void handleRemoveFromCampaign(entry)}
                    >
                      <Icon name="close" size={14} /> <span>Retirer du parcours</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={entry.archived ? "campaign-archive-restore" : undefined}
                    disabled={locked}
                    aria-label={`${archiveAction} « ${entry.title} »`}
                    title={archiveAction}
                    onClick={() => {
                      setError("");
                      if (archiveFilter !== "all") archiveFilterRef.current?.focus();
                      onToggleArchive(entry.kind, entry.id, !entry.archived);
                    }}
                  >
                    <Icon name={entry.archived ? "unarchive" : "archive"} size={14} />
                    <span>{archiveAction}</span>
                  </button>
                  <button
                    type="button"
                    className="campaign-archive-delete"
                    disabled={locked}
                    aria-label={`Supprimer « ${entry.title} »`}
                    title={deleteTitle}
                    onClick={() => void handleDelete(entry)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
            );
          })}

          {!visible.length && (
            <div className="campaign-archives-empty" role="listitem">
              <Icon name={summary.total ? "search" : "archive"} size={22} />
              <p>
                {archiveFilter === "archived" && summary.total === 0
                  ? "Aucune cinématique ni aucun niveau n’est archivé."
                  : "Aucun élément ne correspond à ces filtres."}
              </p>
              {entries.length > 0 && hasFilters && (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => resetAllFilters("all")}
                >
                  {archiveFilter === "archived" && summary.total === 0
                    ? "Afficher tous les contenus"
                    : "Réinitialiser les filtres"}
                </button>
              )}
            </div>
          )}
        </div>

        <footer className="campaign-archives-footer">
          <span>
            <Icon name="help" size={14} /> L’archivage retire les étapes du parcours et conserve les contenus dans le projet.
          </span>
          <button type="button" disabled={locked} onClick={onClose}>
            Fermer
          </button>
        </footer>
      </div>
    </StudioDialog>
  );
}
