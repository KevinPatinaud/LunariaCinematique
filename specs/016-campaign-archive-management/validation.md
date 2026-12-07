# Validation — Gestion des archives depuis Campagne

**Date** 27 novembre 2026

| Contrôle | Résultat |
| --- | --- |
| `npm run build` (`typecheck` renderer + main + `vite build`) | Réussi sans erreur. |
| `npm test` | 1 326 réussites, 4 tests ignorés (liens symboliques Windows), 0 échec. |
| `npm run test:e2e:built -- tests/e2e/levels-campaign.spec.ts tests/e2e/campaign.spec.ts tests/e2e/cinematics-browser.spec.ts` | 22 scénarios réussis dans Electron. |
| Contrôle Electron final après retouche CSS (`npm run build && npm run test:e2e:built -- tests/e2e/levels-campaign.spec.ts`) | 9 scénarios réussis dans Electron. |
| Inspection visuelle des captures Electron (`1462 × 900` et `1000 × 680`) | Boutons d’archivage sur les étapes du Parcours et les vignettes de À placer, modale « Archives de la campagne » (champ de recherche, filtres, statuts, actions), et absence de défilement horizontal à 1 000 × 680 vérifiés. |
| `git diff --check` | Aucun écart d’espacement. |

Les tests utilisent des projets et profils isolés ; le document d’auteur réel et le jeu Android n’ont pas été modifiés ni testés sur téléphone.

## Retrait du parcours et volet dans À placer · 28 novembre 2026

| Contrôle | Résultat |
| --- | --- |
| `npm run build` et `npm test` | Compilation réussie, 1 332 tests réussis et 4 ignorés. |
| Scénarios Electron de Campagne, Niveaux et Cinématiques | 22 réussites. Les 3 scénarios ciblés relancés après la compilation finale couvrent aussi l’essai isolé d’un niveau archivé. |
| Captures Electron | Volet replié et déplié à 1 462 × 900, ouverture au clavier et absence de défilement horizontal à 1 000 × 680. |
| Ouverture dans Electron d’une copie du projet d’auteur Lunaria | Le parcours passe de 26 à 20 étapes. Les six éléments archivés apparaissent dans le volet replié à l’ouverture. |
| Publication en environnement de test | Les étapes archivées quittent le catalogue. Une cinématique toujours référencée par un événement reste publiée. |

## Volets dans les listes de niveaux et de cinématiques · 28 novembre 2026

| Contrôle | Résultat |
| --- | --- |
| `npm run build` et `npm test` | Compilation réussie, 1 332 tests réussis et 4 ignorés. |
| Scénarios Electron ciblés | 10 réussites. Les vérifications incluent les volets repliés par défaut, les filtres de niveaux, le changement de film pendant le chargement de l’aperçu, la saisie, l’historique et la réouverture. |
| Contrôle visuel à 1 000 × 720 et à 1 462 × 900 | Le sélecteur s’ouvre sous son bouton. Les volets sont lisibles et la navigation au clavier permet d’ouvrir et de sélectionner une cinématique archivée. |
| Ouverture d’une copie du projet Lunaria dans Electron | Quatre cinématiques et deux niveaux sont regroupés dans leurs volets repliés. Un élément de chaque type s’ouvre depuis son volet. |
