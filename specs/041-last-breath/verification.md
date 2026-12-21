# Vérification du 19 décembre 2026

Initiative last-breath. Révisions initiales Studio 2318980 et jeu ff2d654 avec changements locaux. Le format est défini dans le Studio, voir docs/FORMAT.md. Vérifications locales sur Windows.

Les seules utilisations de lastBreath dans lunaria.game.json sont les plans 05, 07 et 08 de CIN_a3d22159bda4. Fusion de la copie du brouillon avec le projet courant par mergeProject sans conflit. Son fondu de 1,2 s est repris au plan 05. Les autres plans sont identiques à leur état juste avant application. Le texte et la composition du plan 05 déjà présents dans le Studio ont remplacé l’ancienne version embarquée. compilePublishedCampaign reproduit exactement le film local film_9f89c570ebdd.cinematic.json. Aucun autre film ni média publié.

| Plan | Entrée et sortie | Premier mot | Lecture complète après révélation | Bulle en automatique |
| --- | --- | --- | --- | --- |
| 05 | 0,8 s | 1,2 s | 2,5 s | 7,915 s |
| 07 | 0,9 s | 1,35 s | 2,4 s | 7,070 s |
| 08 | 1 s | 1,5 s | 2,8 s | 7,895 s |

Le dernier dialogue commence à 1,8 s du plan 08. La durée automatique du film est de 75,38 s contre 65,80 s dans le brouillon. Les durées de bulle calculées côté Studio sont confirmées sur les trois plans du film par le lecteur Godot.

## Studio

- npm run schema, npm run typecheck et npm run build réussis.
- npm test a réussi avec 1 415 tests passés et 5 ignorés sur les liens symboliques Windows. Les tests de tests/animations.test.ts couvrent horloge, ponctuation, pause de lecture, mode manuel et validation du préréglage.
- npm run test:e2e:built -- tests/e2e/studio.spec.ts -g 'Last breath|Shouting triggers|preview animates the whole bubble' a réussi sur les trois scénarios Electron avec profils de test. Vérification du menu, du bouton, de l’annulation, de l’enregistrement et de la révélation.
- La fenêtre de travail existante n’a pas été pilotée. Un redémarrage charge les nouveaux validateurs du processus principal.

## Portée

Le contrôle global scripts/sync-game-contract.mjs --check relève encore des écarts antérieurs hors de cette modification dans les outils de calibrage, de publication, les modules types.js et cinematicAudio.js et le manifeste. Synchronisation limitée au lecteur, aux schémas et au validateur concernés, puis comparaison binaire concluante. Aucun contrôle sur téléphone physique ni envoi distant.
