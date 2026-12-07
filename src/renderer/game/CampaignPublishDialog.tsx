import React from 'react';
import { StudioDialog } from '../components/StudioDialog.js';
import type { CampaignPublishDialogState } from './ProjectDelivery.js';
import './campaignPublishDialog.css';

const PUBLISH_STEPS = [
  ['plan', 'Vérifier'],
  ['assets', 'Synchroniser'],
  ['commit', 'Valider'],
  ['cleanup', 'Nettoyer'],
  ['import', 'Import Godot'],
] as const;

interface CampaignPublishDialogProps {
  state: CampaignPublishDialogState;
  onConfirm: () => void;
  onChangeFolder: () => void;
  onOptionChange: (patch: { pruneOrphans?: boolean; importGodot?: boolean }) => void;
  onClose: () => void;
}

export function CampaignPublishDialog({
  state,
  onConfirm,
  onChangeFolder,
  onOptionChange,
  onClose,
}: CampaignPublishDialogProps) {
  const busy = state.status === 'preparing' || state.status === 'running';
  const preview = state.preview;
  const diff = preview?.diff;
  const orphanTotal = diff ? diff.orphanFilms + diff.orphanVersionedAssets : 0;
  const hasMediaChanges = diff
    ? diff.assetsAdded + diff.assetsUpdated + diff.orphanVersionedAssets > 0
    : false;
  const steps = state.importGodot
    ? PUBLISH_STEPS
    : PUBLISH_STEPS.filter(([phase]) => phase !== 'import');
  const currentStep = steps.findIndex(([phase]) => phase === state.phase);

  return (
    <StudioDialog
      title="Publier la campagne"
      onClose={onClose}
      disabled={busy}
      wide
    >
      <div className="gd-publish-dialog">
        {state.status === 'preparing' && (
          <div className="gd-publish-progress" role="status">
            <strong>Préparation de la publication…</strong>
            <p>{state.message}</p>
          </div>
        )}

        {state.status === 'running' && (
          <div className="gd-publish-progress" role="status">
            <strong>Publication en cours…</strong>
            <ol className="gd-publish-steps" aria-label="Étapes de publication">
              {steps.map(([phase, label], index) => (
                <li
                  key={phase}
                  className={
                    index < currentStep
                      ? 'done'
                      : index === currentStep
                        ? 'current'
                        : ''
                  }
                >
                  {label}
                </li>
              ))}
            </ol>
            <p>{state.message}</p>
            {typeof state.total === 'number' && state.total > 0 && (
              <progress value={state.completed ?? 0} max={state.total} />
            )}
          </div>
        )}

        {state.status === 'error' && (
          <div className="gd-publish-error" role="alert">
            <strong>La publication a été interrompue</strong>
            <p>{state.error ?? state.message}</p>
          </div>
        )}

        {preview && diff && (state.status === 'ready' || state.status === 'error') && (
          <>
            <section className="gd-publish-target" aria-label="Dossier Godot cible">
              <div>
                <span className="gd-publish-label">Dossier Godot cible</span>
                <code title={preview.gameRoot}>{preview.gameRoot}</code>
              </div>
              <button
                type="button"
                className="button subtle"
                disabled={busy}
                onClick={onChangeFolder}
              >
                Changer de dossier…
              </button>
            </section>

            <section className="gd-publish-counts" aria-label="Contenu publié">
              <div>
                <strong>{preview.steps}</strong>
                <span>étape{preview.steps > 1 ? 's' : ''}</span>
              </div>
              <div>
                <strong>{preview.levels}</strong>
                <span>niveau{preview.levels > 1 ? 'x' : ''}</span>
              </div>
              <div>
                <strong>{preview.films}</strong>
                <span>film{preview.films > 1 ? 's' : ''}</span>
              </div>
              <div>
                <strong>{preview.assets}</strong>
                <span>ressource{preview.assets > 1 ? 's' : ''}</span>
              </div>
            </section>

            <section className="gd-publish-diff" aria-label="Changements détectés">
              <div className="gd-publish-diff-header">
                <h3>Changements détectés</h3>
                {preview.upToDate && (
                  <span className="gd-publish-badge-ok">Déjà à jour</span>
                )}
              </div>
              <ul>
                <li>
                  <span>Médias</span>
                  <strong>
                    {diff.assetsAdded > 0 && `+${diff.assetsAdded} ajouté${diff.assetsAdded > 1 ? 's' : ''}`}
                    {diff.assetsAdded > 0 && diff.assetsUpdated > 0 && ' · '}
                    {diff.assetsUpdated > 0 && `${diff.assetsUpdated} mis à jour`}
                    {diff.assetsAdded === 0 && diff.assetsUpdated === 0 && 'Aucun changement'}
                    {diff.assetsUnchanged > 0 && ` (${diff.assetsUnchanged} inchangé${diff.assetsUnchanged > 1 ? 's' : ''})`}
                  </strong>
                </li>
                <li>
                  <span>Cinématiques</span>
                  <strong>
                    {diff.filmsAdded > 0 && `+${diff.filmsAdded} ajoutée${diff.filmsAdded > 1 ? 's' : ''}`}
                    {diff.filmsAdded > 0 && diff.filmsUpdated > 0 && ' · '}
                    {diff.filmsUpdated > 0 && `${diff.filmsUpdated} mise${diff.filmsUpdated > 1 ? 's' : ''} à jour`}
                    {diff.filmsAdded === 0 && diff.filmsUpdated === 0 && 'Aucun changement'}
                    {diff.filmsUnchanged > 0 && ` (${diff.filmsUnchanged} inchangée${diff.filmsUnchanged > 1 ? 's' : ''})`}
                  </strong>
                </li>
                <li>
                  <span>Catalogue du jeu</span>
                  <strong>
                    {diff.contentChanged ? 'Modifié (copie .bak conservée)' : 'Inchangé'}
                    {diff.startupScreenChanged && ' · Écran de démarrage mis à jour'}
                  </strong>
                </li>
                {orphanTotal > 0 && (
                  <li>
                    <span>Anciens fichiers orphelins</span>
                    <strong>
                      {diff.orphanFilms > 0 && `${diff.orphanFilms} film${diff.orphanFilms > 1 ? 's' : ''}`}
                      {diff.orphanFilms > 0 && diff.orphanVersionedAssets > 0 && ' · '}
                      {diff.orphanVersionedAssets > 0 && `${diff.orphanVersionedAssets} ancienne${diff.orphanVersionedAssets > 1 ? 's' : ''} image${diff.orphanVersionedAssets > 1 ? 's' : ''} versionnée${diff.orphanVersionedAssets > 1 ? 's' : ''}`}
                    </strong>
                  </li>
                )}
              </ul>

              {diff.changedPaths.length > 0 && (
                <details className="gd-publish-files">
                  <summary>
                    Voir les fichiers mis à jour ({diff.changedPaths.length})
                  </summary>
                  <ul>
                    {diff.changedPaths.map((relative) => (
                      <li key={relative}>
                        <code>{relative}</code>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>

            {preview.warnings.length > 0 && (
              <section className="gd-publish-warnings" aria-label="Avertissements">
                <strong>À noter</strong>
                <ul>
                  {preview.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className="gd-publish-options" aria-label="Options de publication">
              {orphanTotal > 0 && (
                <label className="gd-publish-option">
                  <input
                    type="checkbox"
                    checked={state.pruneOrphans}
                    disabled={busy || state.status !== 'ready'}
                    onChange={(event) =>
                      onOptionChange({ pruneOrphans: event.target.checked })
                    }
                  />
                  <span>
                    Nettoyer les {orphanTotal} ancien{orphanTotal > 1 ? 's' : ''} fichier
                    {orphanTotal > 1 ? 's' : ''} orphelin{orphanTotal > 1 ? 's' : ''} du Studio après validation
                  </span>
                </label>
              )}
              {preview.godotAvailable && hasMediaChanges && (
                <label className="gd-publish-option">
                  <input
                    type="checkbox"
                    checked={state.importGodot}
                    disabled={busy || state.status !== 'ready'}
                    onChange={(event) =>
                      onOptionChange({ importGodot: event.target.checked })
                    }
                  />
                  <span>
                    Importer les nouveaux médias dans Godot après publication (ferme l’éditeur Godot d’abord)
                  </span>
                </label>
              )}
            </section>

            <p className="gd-publish-note">
              Les fichiers sont mis à jour de façon atomique avec retour arrière en cas d’erreur. La progression du joueur est conservée (un combat suspendu devenu incompatible devra être recommencé).
            </p>
          </>
        )}

        <footer className="gd-publish-actions">
          <button
            type="button"
            className="button subtle"
            disabled={busy}
            onClick={onClose}
          >
            {state.status === 'error' ? 'Fermer' : 'Annuler'}
          </button>
          {state.status === 'ready' && preview && (
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={onConfirm}
            >
              {preview.upToDate ? 'Republier quand même' : 'Confirmer la publication'}
            </button>
          )}
        </footer>
      </div>
    </StudioDialog>
  );
}
