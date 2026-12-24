# Validation de la lecture automatique

23 décembre 2026 · Initiative `dialogue-reading` · [Critères](spec.md)

## Contrôles locaux

- Sous Node 22.18.0, `npm run build` a réussi, vérification des types incluse. `npm test` a donné 1 439 réussites et aucun échec. Windows a ignoré 5 tests de liens symboliques.
- Après `npm run schema`, le contrôle de `scripts/sync-game-contract.mjs` a signalé un seul fichier à synchroniser. La copie de `CinematicText.gd` a été mise à jour dans le jeu. Le second contrôle n’a signalé aucun écart. Aucun changement de schéma.
- Les deux jeux de données de test ont reçu les 360 nouvelles valeurs de durée des cas progressifs. Le mini-projet importé dans une copie temporaire passe les 46 933 comparaisons natives sous Godot 4.7.2.
- Le scénario Electron de la frise a été corrigé pour créer un film au format 3, qui accepte l’animation du texte. Il valide les durées, le libellé et le changement de vitesse sans réécriture du temps de lecture.

- Les 14 scénarios Electron de `npm run test:e2e:built -- tests/e2e/cinematic-timing.spec.ts tests/e2e/playback-session.spec.ts tests/e2e/inspector-selection.spec.ts --workers=1` ont réussi.

## Contrôle des films

Une copie temporaire des films a servi à comparer les mesures de `measureCinematic`, les passages de plan de `tickPlayback` et ceux de `CinematicPlayer.advance_time`. Godot a lu chaque plan jusqu’à 0,1 ms de la borne calculée, puis jusqu’à la borne. Les 219 durées de bulle et les 264 fins de plan concordent. Les deux films d’auteur avec animations partagées ont utilisé la bibliothèque du jeu.

Les 18 films d’auteur comprennent 153 plans et 128 bulles. Neuf bulles raccourcissent et trois s’allongent. Les 116 autres gardent leur durée.

| Montage de « Une épine de plus » | Plan 2 | Plan 3 | Total avant | Total après |
| --- | ---: | ---: | ---: | ---: |
| Studio, 7 plans | 6,900 s | 6,875 s | 34,800 s | 29,425 s |
| Jeu, 6 plans | 6,900 s | 6,275 s | 32,600 s | 27,225 s |

La différence sur le plan 3 vient du fondu de sortie de 0,6 s dans le projet d’auteur. Dans « Une noisette pour tous », les trois attentes inférieures à 1,5 s s’allongent. La durée totale du film passe de 62,85 s à 64 s.

## Limites

La mesure utilise l’horloge de lecture à vitesse normale, hors temps de chargement, sans intervention du joueur. Aucun fichier d’auteur, montage ni média modifié. Vérification locale sur ordinateur, sans publication de campagne ni installation sur téléphone.
