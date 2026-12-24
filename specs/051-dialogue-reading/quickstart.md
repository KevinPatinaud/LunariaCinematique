# Vérifier la lecture

Depuis le Studio sous Node 22, lancer `npm test`, `npm run build`, puis `npm run test:e2e:built -- tests/e2e/cinematic-timing.spec.ts`. Vérifier la concordance des indicateurs de durée. Pour le lecteur de référence, copier le dossier `godot/` dans un espace temporaire. Avec Godot 4.7.2, lancer `godot --headless --path godot --editor --import --quit` puis `godot --headless --path godot --script res://tests/animations_parity.gd` depuis le parent de la copie.
