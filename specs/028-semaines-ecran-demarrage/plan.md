# Plan — Hiérarchie hebdomadaire de l’écran de démarrage

**Initiative commune** `startup-screen-weekly-hierarchy` (`Lunaria/specs/018-semaines-ecran-demarrage`).

## Contrat partagé (source Studio)

- `src/shared/game/startupScreen.ts` :
  - Ajouter `MAX_STARTUP_WEEKS = 53`, `StartupWeek`, `weeks?: StartupWeek[]` sur `StartupScreen` / `StartupScreenDraft` et `STARTUP_SCREEN_SCHEMA` (`week` entier `1..53` via `multipleOf: 1`, `image` via `imageRule`, `maxItems: 53`, `additionalProperties: false`).
  - Implémenter les helpers ISO 8601 en arithmétique calendaire pure : `isoWeekNumber`, `isoWeekCount`, `isoWeekDateRange`, `isoWeekMonday`, `nearestYearWithIsoWeek`, `resolveStartupScreen` et `startupImageForDate`.
  - Étendre `startupScreenIssues` (bornes `1..53`, doublons, format d’image).
- `src/shared/game/assetValidation.ts` et `src/shared/game/publishCompiler.ts` :
  - Collecter et enregistrer chaque `weeks[].image` dans la fermeture de médias publiée et les diagnostics d’actifs manquants.
- `src/shared/backgroundCorrection.ts` et `src/main/backgroundCorrections.ts` :
  - Étendre `StartupImageTarget` avec `week?: number` (mutuellement exclusif avec `period`) pour prendre en charge l’adaptation 20:9 par l’IA sur n’importe quelle semaine.

## Interface Studio

- `src/renderer/game/StartupScreenEditor.tsx` et `src/renderer/game/startupScreen.css` :
  - Afficher la couche active et la semaine ISO dans le panneau d’aperçu.
  - Ordonner et étiqueter les 3 étages de priorité dans la vue `Aperçu et règles` : Priorité 1 (Périodes annuelles), Priorité 2 (Semaines de l’année avec réglage rapide de la semaine de l’aperçu et accès direct à la vue des 53 semaines), Priorité 3 (Image par défaut).
  - Ajouter la vue dédiée `Semaines de l’année (1–53)` avec barre de progression `X / 53`, filtres d’état (`Toutes`, `À définir`, `Définies`), filtres par trimestre (`T1`–`T4`), sélecteur d’année de référence pour les repères lundi–dimanche, indication de recouvrement éventuel par une période annuelle, aperçu 20:9, sélection/recadrage/adaptation IA, retrait et bouton d’aperçu rapide.

## Synchronisation et côté Godot

- Regénérer les schémas (`npm run schema`) puis synchroniser `C:/dev/Lunaria/game` via `scripts/sync-game-contract.mjs`.
- Porter la résolution ISO 8601 et la priorité Période > Semaine > Défaut > Intégrée dans `game/app/startup/startup_calendar.gd` et passer la date complète `AAAA-MM-JJ` depuis `game/app/startup/startup_screen.gd`.

## Vérifications

- Studio : `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e:built -- tests/e2e/startup-screen.spec.ts`.
- Contrat : `node scripts/sync-game-contract.mjs --game C:/dev/Lunaria/game --check`.
- Godot : `node tools/check_architecture.mjs`, `node tools/test.mjs --suite node`, scénarios Godot `startup_screen_smoke` et `content_contracts`.
