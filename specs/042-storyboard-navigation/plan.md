# Montage et dialogues · Plan du 21 décembre 2026
## Summary
Réutiliser la session, la géométrie des plans et le catalogue existants. Édition uniquement.
## Technical Context
Studio Electron / React / TypeScript. Dans src/renderer/App.tsx et src/shared/projectSession.ts, séparer les positions avant et après. Le bandeau suit le plan actif, la fenêtre et la lecture. Le catalogue cible les bulles par identifiants.
## Constitution Check
- [x] Expérience de création, historique unique, français affiché, code anglais.
- [x] Contrat docs/CONTRAT_STUDIO_GODOT.md intact. Aucun accès disque depuis le renderer, nouveau format ou effet sur le jeu.
- [x] Modifications locales conservées. Données et profils d’essai isolés.
## Project Structure
src/renderer/cinematics pour navigation, aperçu et scène. src/renderer/components pour le catalogue. src/shared pour historique et calculs purs.
## Impact Studio → publication → Godot
Le changement se limite au Studio. Aucune migration, synchronisation ou publication nécessaire.
## Validation
Compilation, tests Node et Electron, puis contrôle visuel du projet copié.
