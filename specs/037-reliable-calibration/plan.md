# Plan de mise en œuvre · Fiabilité du calibrage

## Résumé

Remplacer le palier heuristique par des quantités observables, comparer les tirages avec les mêmes cinq stratégies et conserver localement les mesures compatibles. Tester les résultats sur le brouillon compilé de la campagne.

## Contexte et constitution

TypeScript strict, Electron, React et outil Godot existant. Respect des règles de docs/ARCHITECTURE.md, docs/CONTRAT_STUDIO_GODOT.md et de la constitution du Studio. Le processus principal reste propriétaire des fichiers et de Godot. Le rendu ne manipule que les mesures validées. Aucun nouveau canal, aucune modification du format auteur, du contrat publié, des contenus du jeu ou des URL.

## Structure et vérification

- src/shared/game/calibration*.ts définit les stratégies, la pression, la validité d’un palier et la dispersion.
- src/main/levelCalibration.ts gère les mesures, le cache local borné et l’annulation.
- src/renderer/game/LevelCalibration.tsx et useCalibration.ts présentent les informations et isolent les résultats périmés.
- tests/level-calibration.test.ts, tests/e2e/level-calibration.spec.ts et docs/CALIBRAGE.md couvrent les usages et les limites.
- Rejouer les cinq stratégies sur trois tirages dans l’ordre du parcours et documenter les exceptions. Vérifier l’empreinte source et les résultats des tests.

Le stockage est facultatif. En cas d’échec, la simulation reste exploitable. Aucun service externe.
