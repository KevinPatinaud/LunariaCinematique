# Tâches — Déplacement d’arrivée vers la position actuelle

- [x] Ajouter `MovementMode` (`'depart' | 'arrive'`) dans `src/shared/model.ts` et `src/shared/schema.ts`, et documenter dans `docs/FORMAT.md`.
- [x] Implémenter `isArrivalMovement`, `movementOriginOffset`, `movementStart`, `travelDelta` et l’orientation `A → B` dans `src/shared/motion.ts`.
- [x] Aligner `src/shared/presentation/cinematicMotion.ts`, `src/shared/cinematicAudio.ts` et `src/shared/diagnostics.ts`.
- [x] Mettre à jour `MotionInspector.tsx`, `Inspector.tsx` et `Scene.tsx` (sélecteur de sens, poignée `A` et fantôme de départ, libellés contextuels).
- [x] Porter les calculs et déclencheurs dans `godot/addons/lunaria_cinematics/` (`CinematicMotion.gd`, `CinematicPresentation.gd`, `CinematicAudio.gd`, `CinematicPlayer.gd`).
- [x] Ajouter les tests unitaires (`tests/motion.test.ts`, `tests/cinematicAudio.test.ts`), les vecteurs de parité (`scripts/motion-fixtures.mjs`) et le scénario Electron E2E (`tests/e2e/studio.spec.ts`).
- [x] Régénérer les schémas (`npm run schema`), synchroniser `C:/dev/Lunaria/game` (`scripts/sync-game-contract.mjs`) et valider côté Studio et côté jeu Godot.

## Vérifications consignées (2026-12-14)

- Studio : `npm run schema`, `node scripts/motion-fixtures.mjs` (2 101 vecteurs), `npm run typecheck`, `npm test` (1 370 / 1 370 réussis, 5 ignorés), `npm run build`.
- Electron E2E : `npm run test:e2e:built -- tests/e2e/studio.spec.ts tests/e2e/character-animation-workshop.spec.ts` (38/40 au premier passage, puis les 2 tests en début de fichier relancés individuellement passent en 2,9 s et 3,8 s ; le nouveau test `le personnage arrive depuis A vers sa position actuelle en fondu` passe en 8,3 s).
- Synchronisation contrat : `node scripts/sync-game-contract.mjs --game C:/dev/Lunaria/game` (9 fichiers mis à jour), recontrôlé par `--check` (`ok: true`).
- Jeu Godot (`C:/dev/Lunaria`) : `node tools/check_architecture.mjs` (`PASS`), `node tools/test.mjs --suite node` (155/155 `PASS`), `node tools/test.mjs --suite cinematics` (11/11 suites `PASS`, dont `motion_parity` sur 18 651 comparaisons et `audio_smoke` 37/37).
- Limites : aucune publication de campagne, aucune modification de `lunaria.game.json` ni d’installation Android n’ont été effectuées.
