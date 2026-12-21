# Plan des écarts d’export et de l’audit
## Summary
Réutiliser la préparation de campagne avant les builds et la lecture du cache de calibrage dans l’audit.
## Technical Context
Electron, React, TypeScript. Le processus principal détient les fichiers et les applications externes. Le renderer utilise le preload et la session existante. Les calculs communs sont dans src/shared.
## Constitution Check
- [x] Expérience de création en français, code anglais, aucun nouveau format de projet.
- [x] Aucun changement du contrat Studio → publication → Godot, aucun envoi.
- [x] Essais sur cibles isolées.
## Project Structure
src/main, src/preload, src/shared/game, src/renderer/game et tests. Voir research.md et quickstart.md.
