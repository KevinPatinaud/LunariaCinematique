# Validation — Hiérarchie hebdomadaire de l’écran de démarrage (Studio)

**Date** 6 décembre 2026
**Initiative commune** `startup-screen-weekly-hierarchy` (`Lunaria/specs/018-semaines-ecran-demarrage`).

## Vérifications exécutées

- **Schémas** (`npm run schema`) : **PASS** (`schema/game-project.schema.json` et `docs/game-project.schema.json` régénérés).
- **Synchronisation vers le jeu** (`node scripts/sync-game-contract.mjs --game C:/dev/Lunaria/game` puis `--check`) : **PASS** (`ok: true`, `written: 18`, `missing: []`, `different: []`, `extra: []`).
- **Tests unitaires complets** (`npm test`) : **PASS** (`1366 tests : 1361 pass, 0 fail, 5 skipped` — inclut les nouveaux tests ISO 8601 52/53 semaines, priorité P1 > P2 > P3 > intégrée, erreurs de validation et publication des illustrations hebdomadaires).
- **Typecheck + Build Electron** (`npm run build`) : **PASS** (`tsc` renderer + main + `vite build`, 0 erreur).
- **Tests E2E Electron** (`npm run test:e2e:built -- tests/e2e/startup-screen.spec.ts`) : **PASS** (`3 passed` : périodes annuelles + recadrage/IA + fenêtre étroite, sauvegarde barre d’outils/`Ctrl+S`/fermeture, et nouveau parcours complet de la vue dédiée des 53 semaines et de la hiérarchie dans l’aperçu).
- **Contrôle visuel des captures Electron** : `ecran-demarrage-hierarchie.png` et `ecran-demarrage-53-semaines.png` inspectées après correction d’un décalage CSS (`grid-area: name` limité à `.gd-startup-image-field`) ; grille 20:9, badges de priorité et filtres vérifiés.

## Limites et état

- Travail vérifié en local sur Windows (Node, Electron, Playwright et Godot 4.7.2).
- Le document d’auteur `lunaria.game.json` et la publication de campagne dans `C:/dev/Lunaria/game/content/design/game_content.json` n’ont pas été modifiés ni publiés ; aucune installation Android n’a été effectuée.
