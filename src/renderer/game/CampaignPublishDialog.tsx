import { CampaignChanges } from './CampaignChanges.js';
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
  const local = state.localExport;
  const phone = local?.kind === 'deployAndroid';
  const pc = local?.kind === 'build' && local.target === 'windows';
  const purpose = phone ? 'Le Studio générera un APK et le lancera sur le téléphone sélectionné.'
    : pc ? 'Le Studio générera la version PC.' : 'Le Studio générera un APK local.';
  const label = phone ? 'déployer sur le téléphone' : pc ? 'exporter sur PC' : 'générer l’APK';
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
      title={state.comparing ? 'Comparer au jeu local' : local ? phone ? 'Déployer sur Android' : pc ? 'Exporter sur PC' : 'Générer un APK Android' : 'Publier la campagne'}
      onClose={onClose}
      disabled={busy}
      wide
    >
      <div className="gd-publish-dialog">
        {state.status === 'preparing' && (
          <div className="gd-publish-progress" role="status">
            <strong>Comparaison avec le jeu local…</strong>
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

            <CampaignChanges diff={diff} prune={state.pruneOrphans} />
            {local && <p className="gd-publish-purpose">{purpose} Aucun envoi vers Google Play.</p>}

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

            {!state.comparing && <section className="gd-publish-options" aria-label="Options de publication">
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
              {!local && preview.godotAvailable && hasMediaChanges && (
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
            </section>}

            <p className="gd-publish-note">
              {state.comparing ? 'Comparaison du brouillon en lecture seule. Aucun enregistrement ni export. Les anciens fichiers du Studio sont comptés avec le nettoyage proposé.'
                : 'La progression du joueur est conservée. Un combat suspendu devenu incompatible devra être recommencé.'}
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
            {state.status === 'error' || state.comparing ? 'Fermer' : 'Annuler'}
          </button>
          {state.status === 'ready' && preview && !state.comparing && (
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={preview.upToDate && !local ? onClose : onConfirm}
            >
              {local ? (preview.upToDate ? 'Continuer' : 'Synchroniser et ' + label)
                : preview.upToDate ? 'Fermer' : 'Confirmer la publication'}
            </button>
          )}
        </footer>
      </div>
    </StudioDialog>
  );
}
