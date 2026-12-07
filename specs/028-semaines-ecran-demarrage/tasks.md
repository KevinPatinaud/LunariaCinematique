# Tâches — Hiérarchie hebdomadaire de l’écran de démarrage

**Initiative commune** `startup-screen-weekly-hierarchy` (`Lunaria/specs/018-semaines-ecran-demarrage`).

- [x] **T01** Étendre `src/shared/game/startupScreen.ts` (`StartupWeek`, `MAX_STARTUP_WEEKS`, `STARTUP_SCREEN_SCHEMA`, calcul ISO 8601, `resolveStartupScreen`, `startupScreenIssues`).
- [x] **T02** Relier `weeks` à l’audit des médias (`src/shared/game/assetValidation.ts`), à la publication (`src/shared/game/publishCompiler.ts`) et aux tâches d’adaptation 20:9 (`src/shared/backgroundCorrection.ts`, `src/main/backgroundCorrections.ts`).
- [x] **T03** Refondre `src/renderer/game/StartupScreenEditor.tsx` et `src/renderer/game/startupScreen.css` (aperçu avec priorité active et semaine ISO, hiérarchie P1/P2/P3, vue dédiée des 53 semaines avec filtres et repère d’année).
- [x] **T04** Ajouter les tests unitaires (`tests/campaign-authoring.test.ts`) et E2E Electron (`tests/e2e/startup-screen.spec.ts`).
- [x] **T05** Regénérer le schéma (`npm run schema`) et synchroniser le contrat vers `C:/dev/Lunaria/game` via `scripts/sync-game-contract.mjs`.
- [x] **T06** Porter la résolution ISO 8601 et la priorité à 3 étages dans `C:/dev/Lunaria/game/app/startup/` et `game/tests/startup_screen_smoke.gd`.
- [x] **T07** Exécuter toutes les vérifications Studio (typecheck, unitaires, build, E2E Electron avec contrôle visuel des captures) et Godot (architecture, suite Node, scénarios Godot) puis consigner les preuves dans `validation.md`.
