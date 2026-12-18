# Tâches · Fiabilité du calibrage

## Phase 1 · Référence

- [x] T001 [US3] Recenser les niveaux jouables dans le brouillon compilé et figer l’empreinte de la source dans validation.md.

## Phase 2 · Mesure et lecture

- [x] T002 [US1] Tester la pression, les profils et les limites dans tests/level-calibration.test.ts.
- [x] T003 [US1] Séparer la pression et les mesures par tirage dans src/shared/game/calibrationAssessment.ts et calibration.ts.
- [x] T004 [US1] Présenter la qualité des mesures et les écarts dans src/renderer/game/LevelCalibration.tsx.

## Phase 3 · Réutilisation

- [x] T005 [US2] Vérifier la réutilisation et les invalidations dans tests/level-calibration.test.ts.
- [x] T006 [US2] Valider les résultats et conserver les mesures compatibles dans src/main/levelCalibration.ts et src/renderer/game/useCalibration.ts.
- [x] T007 [US2] Vérifier le parcours complet dans tests/e2e/level-calibration.spec.ts.

## Phase 4 · Campagne et convergence

- [x] T008 [US3] Comparer les résultats par tirage et par niveau dans validation.md.
- [x] T009 [US3] Documenter les limites et l’interprétation dans docs/CALIBRAGE.md.
- [x] T010 Compiler, exécuter les suites et vérifier la couverture des critères dans validation.md.

- [x] T011 [US3] Ajouter et tester la commande scripts/check-campaign-calibration.mjs pour les contrôles ultérieurs.

Les tests de la phase 2 précèdent les changements de lecture. La phase 4 consolide les deux parcours avec le même brouillon.
