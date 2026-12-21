import { CampaignChanges } from './CampaignChanges.js';
import React, { useEffect, useState } from 'react';
import {
  PLAY_STORE_RELEASE_NOTES_MAX_LENGTH,
  PLAY_STORE_RELEASE_NOTE_TONES,
  detectPlayStoreReleaseNoteTone,
  formatPlayStoreReleaseNotes,
  type PlayStoreReleaseNoteTone,
} from '../../shared/game/playStoreReleaseNotes.js';
import { PLAY_PRODUCTION_PACKAGE, type PlayPublication, type PlayStoreReleaseResult } from '../../shared/game/types.js';
import { Icon } from '../components/Icon.js';
import { StudioDialog } from '../components/StudioDialog.js';
import type { PlayStoreDialogState } from './ProjectDelivery.js';
import './playStoreReleaseDialog.css';

const VERSION_NAME_PATTERN = /^[0-9A-Za-z._-]{1,40}$/;

const RELEASE_STEPS = [
  ['publish', 'Campagne'],
  ['version', 'Version'],
  ['key', 'Clé'],
  ['copy', 'Copie'],
  ['clean', 'Nettoyage'],
  ['fonts', 'Polices'],
  ['import', 'Import'],
  ['compress', 'Compression'],
  ['reimport', 'Réimport'],
  ['verify-assets', 'Médias'],
  ['export', 'Bundle AAB'],
  ['sign', 'Signature'],
  ['verify-bundle', 'Vérification'],
] as const;

const PRODUCTION_STEPS = [
  ['play-access', 'Accès Play'],
  ...RELEASE_STEPS,
  ['play-upload', 'Envoi'],
  ['play-submit', 'Production'],
  ['play-status', 'État'],
] as const;

const PUBLICATION_TITLES: Record<PlayPublication['status'], string> = {
  review: 'Google Play examine ta version',
  published: 'Version publiée sur Google Play',
  submitted: 'Version envoyée à Google Play',
  action: 'Vérifie la version dans la Play Console',
  unknown: 'Envoi à Google Play non confirmé',
  failed: 'Envoi à Google Play interrompu',
  simulated: 'Simulation de déploiement',
};

function BundleDetails({ result }: { result: PlayStoreReleaseResult }) {
  return (
    <div className="gd-ps-bundle">
      <code className="gd-ps-artifact" title={result.artifact}>
        {result.artifact}
      </code>
      <div className="gd-ps-badges" aria-label="Contrôles de conformité Google Play">
        <span className="ok">Signature ✓</span>
        <span className="ok">API cible {result.targetSdk} ✓</span>
        <span className="ok">
          {result.pageAlignment === 'PAGE_ALIGNMENT_16K' ? 'Pages 16 Ko ✓' : result.pageAlignment}
        </span>
        <span className="ok">
          {result.permissions.length === 0
            ? '0 permission ✓'
            : `${result.permissions.length} permission(s)`}
        </span>
        <span>
          {result.levels} niveau{result.levels > 1 ? 'x' : ''} · {result.films} film
          {result.films > 1 ? 's' : ''}
        </span>
      </div>
      <p className="gd-ps-sha">
        SHA-256 : <code>{result.sha256}</code>
      </p>
      {result.releaseNotes && (
        <div className="gd-ps-notes-preview" aria-label="Aperçu des notes de version">
          {result.releaseNotes}
        </div>
      )}
    </div>
  );
}

interface PlayStoreReleaseDialogProps {
  onImportAccount: () => void;
  state: PlayStoreDialogState;
  onFieldChange: (
    patch: Partial<
      Pick<
        PlayStoreDialogState,
        'versionCode' | 'versionName' | 'releaseNotes' | 'publishToProduction' | 'updatePresetVersion' | 'pruneOrphans'
      >
    >,
  ) => void;
  onConfirm: () => void;
  onClose: () => void;
  onRevealArtifact: () => void;
  onOpenConsole: () => void;
}

export function PlayStoreReleaseDialog({
  state,
  onFieldChange,
  onImportAccount,
  onConfirm,
  onClose,
  onRevealArtifact,
  onOpenConsole,
}: PlayStoreReleaseDialogProps) {
  const [elapsed, setElapsed] = useState(0);
  const [copiedNotes, setCopiedNotes] = useState(false);

  useEffect(() => {
    if (state.status !== 'running') {
      setElapsed(0);
      return;
    }
    const update = () => setElapsed(Math.floor((Date.now() - state.startedAt) / 1000));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [state.startedAt, state.status]);

  useEffect(() => {
    setCopiedNotes(false);
  }, [state.result?.artifact, state.releaseNotes]);

  const busy = state.status === 'preparing' || state.status === 'running' || Boolean(state.importingAccount);
  const production = state.publishToProduction;
  const steps = production ? PRODUCTION_STEPS : RELEASE_STEPS;
  const prep = state.preparation;
  const result = state.status === 'success' ? state.result : null;
  // A missing receipt after an automatic submission must never invite a second upload.
  const publication: PlayPublication | undefined = result?.publication ?? (production && result ? {
    status: 'unknown',
    message: 'Vérifie le statut de cette version dans la Play Console avant tout nouvel envoi.',
  } : undefined);
  const attention = publication && ['unknown', 'action', 'failed'].includes(publication.status);
  const pending = publication?.status === 'review' || publication?.status === 'submitted';
  const modeTitle = production ? 'Déploiement automatique sur Google Play' : 'Déploiement manuel sur Google Play';
  const title = publication ? PUBLICATION_TITLES[publication.status]
    : result ? 'Fichier prêt pour Google Play Console'
    : state.status === 'preparing' ? 'Préparation pour Google Play…' : modeTitle;
  const orphanTotal = prep
    ? prep.campaignDiff.orphanFilms + prep.campaignDiff.orphanVersionedAssets
    : 0;
  const currentStep = steps.findIndex(([phase]) => phase === state.phase);

  const versionCodeInvalid =
    !Number.isInteger(state.versionCode) ||
    state.versionCode < 1 ||
    state.versionCode > 2100000000;
  const versionCodeExists = prep ? prep.usedVersionCodes.includes(state.versionCode) : false;
  const versionNameInvalid = !VERSION_NAME_PATTERN.test(state.versionName.trim());
  const canStart =
    Boolean(prep?.preflightPassed) &&
    (!production || (Boolean(prep?.publisherEmail) && prep?.packageName === PLAY_PRODUCTION_PACKAGE)) &&
    !busy &&
    !versionCodeInvalid &&
    !versionCodeExists &&
    !versionNameInvalid;

  const campaignSummary = prep
    ? { levels: prep.campaignLevels, films: prep.campaignFilms }
    : null;
  const activeTone = campaignSummary
    ? detectPlayStoreReleaseNoteTone(state.releaseNotes, campaignSummary)
    : null;
  const activeToneOption = activeTone
    ? PLAY_STORE_RELEASE_NOTE_TONES.find((tone) => tone.id === activeTone) ?? null
    : null;
  const notesNearLimit = state.releaseNotes.length >= PLAY_STORE_RELEASE_NOTES_MAX_LENGTH - 50;

  const applyTone = (tone: PlayStoreReleaseNoteTone) => {
    if (!campaignSummary || busy) return;
    onFieldChange({ releaseNotes: formatPlayStoreReleaseNotes(tone, campaignSummary) });
  };

  const copyNotes = async () => {
    const text = result?.releaseNotes || state.releaseNotes.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotes(true);
    } catch {
      // Clipboard API may be restricted in headless contexts.
    }
  };

  return (
    <StudioDialog
      title={title}
      onClose={onClose}
      disabled={busy}
      wide={!publication}
    >
      <div className="gd-play-store-dialog">
        {state.status === 'preparing' && (
          <div className="gd-ps-progress" role="status">
            <strong>Préparation de la livraison Google Play…</strong>
            <p>{state.message}</p>
          </div>
        )}

        {state.status === 'running' && (
          <div className="gd-ps-progress" role="status">
            <div className="gd-ps-progress-head">
              <strong>{production ? 'Construction et publication en production…' : 'Construction du bundle Google Play (.aab) en cours…'}</strong>
              <span>
                {Math.floor(elapsed / 60)} min {String(elapsed % 60).padStart(2, '0')} s
              </span>
            </div>
            <ol className="gd-ps-steps" aria-label={modeTitle}>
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
            <small>
              L’optimisation des images et Gradle peuvent prendre plusieurs minutes. Garde le Studio ouvert jusqu’à la fin de l’opération.
            </small>
          </div>
        )}

        {state.status === 'error' && (
          <div className="gd-ps-error" role="alert">
            <strong>{production ? 'Livraison Google Play interrompue' : 'La construction Google Play a échoué'}</strong>
            <p>{state.error ?? state.message}</p>
          </div>
        )}

        {result && (
          <>
            <section
              className="gd-ps-receipt"
              data-status={publication?.status ?? 'manual'}
              role={attention ? 'alert' : 'status'}
            >
              <Icon name={attention ? 'warning' : pending ? 'clock' : publication ? 'check' : 'file'} size={24} />
              <div>
                <div className="gd-ps-receipt-head">
                  <strong>{publication ? 'Déploiement automatique · Production' : 'Déploiement manuel'}</strong>
                  <span>v{result.versionName} (code {result.versionCode})</span>
                </div>
                {publication ? (
                  <>
                    <p>{publication.message}</p>
                    {pending && <p>Tu peux fermer cette fenêtre. Aucun fichier à importer.</p>}
                    {publication.status === 'failed' && <p>Le fichier signé est conservé sur ton ordinateur.</p>}
                  </>
                ) : (
                  <p>
                    Le Studio n’a rien envoyé à Google. Importe le fichier <code>.aab</code> signé dans la Play Console
                    {result.releaseNotes ? ', puis colle les notes de version.' : '.'}
                  </p>
                )}
              </div>
            </section>
            {publication ? (
              <details className="gd-ps-details">
                <summary>Détails du fichier{result.releaseNotes && ' et notes de version'} · {(result.bytes / 1048576).toFixed(1)} Mo</summary>
                <BundleDetails result={result} />
                {publication.status === 'failed' && (
                  <button type="button" className="button subtle" onClick={onRevealArtifact}>
                    Ouvrir le dossier du .aab
                  </button>
                )}
              </details>
            ) : (
              <section className="gd-ps-manual">
                <div className="gd-ps-receipt-head">
                  <strong>Bundle Google Play signé et vérifié</strong>
                  <span>{(result.bytes / 1048576).toFixed(1)} Mo</span>
                </div>
                <BundleDetails result={result} />
              </section>
            )}
          </>
        )}

        {prep && (state.status === 'ready' || state.status === 'error') && (
          <>
            <section className="gd-ps-meta" aria-label="Cible Google Play">
              <div>
                <span className="gd-ps-label">Package Android</span>
                <strong>{prep.packageName}</strong>
              </div>
              <div>
                <span className="gd-ps-label">Clé d’envoi Play Store</span>
                <strong className={prep.signingKeyPresent ? 'ok' : 'bad'}>
                  {prep.signingKeyPresent
                    ? `Prête (${prep.signingAlias})`
                    : 'Introuvable'}
                </strong>
              </div>
              <div>
                <span className="gd-ps-label">Campagne du projet</span>
                <strong>
                  {prep.campaignLevels} niveaux · {prep.campaignFilms} films · {prep.campaignAssets}{' '}
                  ressources
                </strong>
              </div>
            </section>

            <div className="gd-publish-target"><div>
              <span className="gd-publish-label">Dossier Godot cible</span>
              <code>{prep.gameRoot}</code>
            </div></div>
            <CampaignChanges diff={prep.campaignDiff} prune={state.pruneOrphans} />

            {!prep.preflightPassed && (
              <section className="gd-ps-blockers" role="alert" aria-label="Prérequis manquants">
                <strong>Prérequis manquants pour Google Play</strong>
                <ul>
                  {prep.blockers.map((blocker) => (
                    <li key={blocker}>{blocker}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className="gd-ps-form" aria-label="Version Google Play">
              <div className="gd-ps-version-row">
                <label className="gd-ps-field">
                  <span>Code de version (versionCode)</span>
                  <input
                    type="number"
                    min={1}
                    max={2100000000}
                    step={1}
                    value={Number.isFinite(state.versionCode) ? state.versionCode : ''}
                    disabled={busy}
                    onChange={(event) =>
                      onFieldChange({ versionCode: Number(event.target.value) })
                    }
                  />
                  <small>
                    {prep.existingReleases.length > 0
                      ? `Dernier bundle local : code ${prep.existingReleases[0].versionCode}${prep.existingReleases[0].versionName ? ` (${prep.existingReleases[0].versionName})` : ''}`
                      : `Code actuel du preset : ${prep.presetVersionCode}`}
                  </small>
                  {versionCodeExists && (
                    <small className="gd-ps-field-error">
                      Un bundle avec le code {state.versionCode} existe déjà : choisis un numéro supérieur.
                    </small>
                  )}
                  {versionCodeInvalid && (
                    <small className="gd-ps-field-error">
                      Entre un entier strictement positif.
                    </small>
                  )}
                </label>

                <label className="gd-ps-field">
                  <span>Nom de version affiché (versionName)</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={state.versionName}
                    disabled={busy}
                    onChange={(event) =>
                      onFieldChange({ versionName: event.target.value })
                    }
                  />
                  <small>Version actuelle du preset : {prep.currentVersionName}</small>
                  {versionNameInvalid && (
                    <small className="gd-ps-field-error">
                      Utilise des lettres, chiffres, points ou tirets (ex. 7.2.1).
                    </small>
                  )}
                </label>
              </div>

              <div className="gd-ps-field gd-ps-notes-field">
                <div className="gd-ps-notes-head">
                  <label htmlFor="gd-ps-release-notes">
                    Notes de version (français · pour Play Console)
                  </label>
                  <div
                    className="gd-ps-tone-group"
                    role="group"
                    aria-label="Ton des notes de version"
                  >
                    {PLAY_STORE_RELEASE_NOTE_TONES.map((tone) => {
                      const selected = activeTone === tone.id;
                      return (
                        <button
                          key={tone.id}
                          type="button"
                          className={`gd-ps-tone-pill${selected ? ' active' : ''}`}
                          aria-pressed={selected}
                          title={tone.description}
                          disabled={busy}
                          onClick={() => applyTone(tone.id)}
                        >
                          <span aria-hidden="true">{tone.emoji}</span>
                          <span>{tone.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <textarea
                  id="gd-ps-release-notes"
                  className="gd-ps-notes-textarea"
                  rows={6}
                  maxLength={PLAY_STORE_RELEASE_NOTES_MAX_LENGTH}
                  value={state.releaseNotes}
                  disabled={busy}
                  onChange={(event) =>
                    onFieldChange({ releaseNotes: event.target.value })
                  }
                />
                <div className="gd-ps-notes-foot">
                  <small className={notesNearLimit ? 'gd-ps-notes-counter warn' : 'gd-ps-notes-counter'}>
                    {state.releaseNotes.length} / {PLAY_STORE_RELEASE_NOTES_MAX_LENGTH} caractères ·{' '}
                    {activeToneOption ? activeToneOption.description : 'Notes personnalisées'}
                  </small>
                  <button
                    type="button"
                    className="gd-ps-copy-inline"
                    disabled={busy || !state.releaseNotes.trim()}
                    onClick={() => void copyNotes()}
                  >
                    {copiedNotes ? 'Copié ✓' : 'Copier'}
                  </button>
                </div>
              </div>
            </section>

            <section className="gd-ps-options" aria-label="Options de livraison">
              <label className="gd-ps-option">
                <input
                  type="checkbox"
                  checked={state.updatePresetVersion}
                  disabled={busy}
                  onChange={(event) =>
                    onFieldChange({ updatePresetVersion: event.target.checked })
                  }
                />
                <span>
                  Mettre à jour <code>version/code</code> et <code>version/name</code> dans{' '}
                  <code>export_presets.cfg</code>
                </span>
              </label>
              {orphanTotal > 0 && (
                <label className="gd-ps-option">
                  <input
                    type="checkbox"
                    checked={state.pruneOrphans}
                    disabled={busy}
                    onChange={(event) =>
                      onFieldChange({ pruneOrphans: event.target.checked })
                    }
                  />
                  <span>
                    Nettoyer les {orphanTotal} ancien{orphanTotal > 1 ? 's' : ''} fichier
                    {orphanTotal > 1 ? 's' : ''} orphelin{orphanTotal > 1 ? 's' : ''} du Studio lors de la synchronisation
                  </span>
                </label>
              )}
            </section>

            {prep.campaignWarnings.length > 0 && (
              <section className="gd-ps-warnings" aria-label="Avertissements de campagne">
                <strong>À noter sur la campagne</strong>
                <ul>
                  {prep.campaignWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className={production ? 'gd-ps-production active' : 'gd-ps-production'}>
              <label className="gd-ps-option">
                <input type="checkbox" checked={production} disabled={busy}
                  onChange={event => onFieldChange({ publishToProduction: event.target.checked })} />
                <strong>Publier sur Google Play</strong>
              </label>
              {!production && <p>Le Studio crée uniquement le fichier signé. Tu l’importeras toi-même dans la Play Console.</p>}
              {production && (
                <>
                  <p>Production · 100 % des joueurs. Le Studio enverra automatiquement la version {state.versionName} (code {state.versionCode}) et ses notes après vérification. Google peut examiner la mise à jour avant sa diffusion.</p>
                  {prep.packageName !== PLAY_PRODUCTION_PACKAGE ? (
                    <small role="alert">La publication est réservée à {PLAY_PRODUCTION_PACKAGE}.</small>
                  ) : (
                    <div className="gd-ps-account">
                      <span>{prep.publisherEmail ?? 'Importe une fois la clé JSON du compte de service Google Cloud autorisé à publier Lunaria en production.'}</span>
                      <button type="button" className="button subtle" disabled={busy} onClick={onImportAccount}>
                        {state.importingAccount ? 'Import en cours…' : prep.publisherEmail ? 'Changer de compte' : 'Importer la clé JSON'}
                      </button>
                    </div>
                  )}
                  {state.accountError && <small role="alert">{state.accountError}</small>}
                </>
              )}
            </section>

            <p className="gd-ps-note">
              Sortie : <code>{prep.outputDir}\Lunaria-Founder-Edition-{Number.isFinite(state.versionCode) ? state.versionCode : '?'}.aab</code> · API cible 36 · ARM64 16 Ko · signé localement via DPAPI.
            </p>
          </>
        )}

        <footer className="gd-ps-actions">
          {result && !publication && (
            <>
              <button type="button" className="button primary" onClick={onRevealArtifact}>
                Ouvrir le dossier du .aab
              </button>
              {result.releaseNotes && (
                <button type="button" className="button subtle" onClick={() => void copyNotes()}>
                  {copiedNotes ? 'Notes copiées ✓' : 'Copier les notes de version'}
                </button>
              )}
            </>
          )}
          {result && (
            <button type="button" className={attention ? 'button primary' : 'button subtle'} onClick={onOpenConsole}>
              Ouvrir Google Play Console
            </button>
          )}
          <button
            type="button"
            className={publication && !attention ? 'button primary' : 'button subtle'}
            disabled={busy}
            onClick={onClose}
          >
            {state.status === 'success' || state.status === 'error' ? 'Fermer' : 'Annuler'}
          </button>
          {(state.status === 'ready' || state.status === 'error') && prep && (
            <button
              type="button"
              className="button primary"
              disabled={!canStart}
              onClick={onConfirm}
            >
              {production ? 'Construire et publier en production' : 'Synchroniser et construire le .aab signé'}
            </button>
          )}
        </footer>
      </div>
    </StudioDialog>
  );
}
