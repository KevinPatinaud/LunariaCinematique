# Plan de réalisation

1. Étendre `ObjectMovement` dans `src/shared/model.ts` et `src/shared/schema.ts` avec le champ optionnel `mode?: 'depart' | 'arrive'` (l’absence équivaut à `'depart'`). Mettre à jour `docs/FORMAT.md` et régénérer `docs/cinematic.schema.json` et `godot/addons/lunaria_cinematics/cinematic.schema.json`.
2. Faire évoluer le moteur déterministe (`src/shared/motion.ts`), la cadence de marche synchronisée (`src/shared/presentation/cinematicMotion.ts`), les repères audio (`src/shared/cinematicAudio.ts`) et les diagnostics (`src/shared/diagnostics.ts`) :
   - Décomposition géométrique commune : position initiale `A = rest + originOffset`, application de l’entrée sur `A`, puis ajout du déplacement `A → B` (`sampleMovementPath`).
   - En mode `arrive`, `movementCurve` oriente la corde et la tangente de `A` vers `B` (`(-dx, -dy)`), et `movementStart` démarre à `entry.delay + movement.delay` lorsque `entry.preset === 'fade'`.
3. Adapter l’interface du Studio (`MotionInspector.tsx`, `Inspector.tsx`, `Scene.tsx`) : sélecteur de sens, libellés et indications contextuels, poignée `A` déplaçable (`data-testid="movement-origin"`) avec fantôme au départ et point `B` fixe sur l’acteur.
4. Porter exactement la même mathématique et le même déclenchement audio dans `godot/addons/lunaria_cinematics/` (`CinematicMotion.gd`, `CinematicPresentation.gd`, `CinematicAudio.gd`, `CinematicPlayer.gd`).
5. Ajouter les tests unitaires TypeScript, les vecteurs de parité TS ↔ Godot (`scripts/motion-fixtures.mjs`), un scénario Electron E2E, synchroniser le contrat vers `C:/dev/Lunaria/game` avec `scripts/sync-game-contract.mjs`, puis exécuter les suites Studio et Godot.
