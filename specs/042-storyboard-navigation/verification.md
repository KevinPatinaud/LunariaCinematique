# Vérification du montage et des dialogues

Le 21 décembre 2026, sur Windows, dans le Studio local. Les essais Electron utilisent des profils isolés.

## Vérifications automatiques

- `npm run build` a réussi, y compris les contrôles TypeScript du renderer et du processus principal. Vite signale la taille du fichier JavaScript principal.
- `npm test` a terminé avec 1 418 réussites, 0 échec et 5 tests de liens symboliques ignorés sous Windows. Lors d’un premier passage, le nettoyage du répertoire temporaire d’AnimationGenerations a échoué avec ENOTEMPTY. Le test a réussi isolément puis dans la suite complète, sans modification de ce test.
- `npm run test:e2e:built --` suivi des 11 fichiers ci-dessous a donné 26 réussites sur 26 après la dernière compilation.
  - Dans `tests/e2e/`, montage et recherche avec `storyboard-navigation.spec.ts`, `shot-order.spec.ts`, `cinematic-timing.spec.ts`, `cinematics-browser.spec.ts`, `cinematic-reorder.spec.ts`, `cinematic-selections.spec.ts`.
  - Sélection et historique avec `inspector-selection.spec.ts` et `project-session.spec.ts`.
  - Affichage et lecture avec `static-actor.spec.ts`, `playback-session.spec.ts` et `animated-elements.spec.ts`.
- Le nouveau scénario couvre deux bulles d’un même plan, les filtres de catégorie et d’archives, la recherche sans accent par personnage lié, la conservation de la sélection, la visibilité, les limites du film et l’absence de modification par navigation. Les tests Node couvrent aussi les titres personnalisés, le plan muet, la répétition de « suite » et les références par identifiants.

## Essai sur une copie de la campagne

Dans « 06 - Une noisette pour tous », continuer, annuler, rétablir et annuler depuis le plan 5 donne 5 → 6 → 5 → 6 → 5, avec 14 → 15 → 14 → 15 → 14 plans. La vignette active est restée entièrement dans le bandeau à chaque étape. Un essai avec un personnage sélectionné a restauré le même calque après annulation.

Dimensions de l’aperçu du plan 5 en pixels CSS, au format téléphone 20:9 dans une fenêtre Electron.

| Fenêtre | Bibliothèque ouverte | Scène agrandie |
| --- | --- | --- |
| 1 000 × 680 | 354 × 159 | 499 × 224 |
| 1 366 × 768 | 650 × 293 | 736 × 331 |
| 1 540 × 920 | 824 × 371 | 971 × 437 |

« NUAGES » a trouvé deux répliques dans « 01 - Les racines de Lunaria ». Chaque résultat a sélectionné la bonne bulle dans l’inspecteur, aux plans 3 et 4. Dans la petite fenêtre, l’ouverture du plan 3 a rendu le champ de texte visible. Une association temporaire à un personnage a permis de retrouver cette bulle par le nom lié. L’annulation a retiré le résultat. Le projet est revenu à l’état enregistré et aucun fichier de campagne n’a été réécrit.

L’empreinte SHA-256 de l’original est restée identique à celle relevée avant les essais et à celle de la copie après les essais.

## Limites

Les vignettes montrent une pose fixe dans le cadre de composition 16:9. La lecture dans le Studio reste le contrôle du mouvement et des transitions. La recherche par nom de personnage s’appuie sur les liens saisis. Aucune attribution automatique n’a été faite. Le jeu, le projet original et les médias n’ont pas été modifiés par ces travaux. Aucune publication vers le jeu réel ni essai sur appareil Android.
