import React from 'react';
import type { CampaignPublishDiff } from '../../shared/game/types.js';
import './campaignPublishDialog.css';

export function CampaignChanges({ diff, prune }: { diff: CampaignPublishDiff; prune: boolean }) {
  const orphanTotal = diff.orphanFilms + diff.orphanVersionedAssets;
  const count = diff.assetsAdded + diff.assetsUpdated + diff.filmsAdded + diff.filmsUpdated
    + Number(diff.contentChanged) + (prune ? orphanTotal : 0);
  const positions = (ids: number[], verb: string) => ids.length
    ? ' · ' + verb + (ids.length > 1 ? ' des plans ' : ' du plan ') + ids.join(', ') : '';
  return (
    <section className="gd-publish-diff" aria-label="Changements détectés">
      <div className="gd-publish-diff-header">
        <h3>{count ? 'Jeu local à actualiser' : 'Jeu local à jour'}</h3>
        <span className="gd-publish-count">{count} fichier{count > 1 ? 's' : ''} à modifier</span>
      </div>
      {!!diff.filmChanges?.length && <div className="gd-publish-films">
        {diff.filmChanges.map((film, i) => <div key={i}>
          <strong>{film.title}</strong>
          <span>{film.before === 0 ? 'Nouveau film · ' : film.before === null ? '' : film.before + ' → '}
            {film.after} plan{film.after > 1 ? 's' : ''}
            {positions(film.added, 'ajout')}{positions(film.removed, 'retrait')}</span>
        </div>)}
      </div>}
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
            {diff.contentChanged ? 'À mettre à jour' : 'Inchangé'}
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
  );
}
