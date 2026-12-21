# Plan — Archives des plantes
21 décembre 2026 · [Spécification](spec.md)

## Summary
Réutiliser le parcours d’archivage des ennemis, avec des filtres pour les références multiples des niveaux.

## Technical Context
Studio main 2318980, jeu ff2d654. Electron, React, TypeScript. Modifications locales déjà présentes, en particulier types.ts, combatRevision.ts et schémas. Le document réel est déjà modifié.

## Constitution Check
- [x] Parcours d’auteur et références conservés. Source et sortie séparées.
- [x] Architecture de docs/ARCHITECTURE.md, pont et historique existants. Aucun changement de lecteur, de URL ou de sauvegarde.
- [x] Code en anglais et interface en français. Essais isolés. Écritures limitées à la demande.

## Project Structure
src/shared/game/{types,schema,campaign,combatRevision,levelManagement}.ts, src/renderer/game/BalanceEditor.tsx et choix associés dans game, presentation et images. Document d’auteur sous HISTOIRE DE LUNARIA/Cinematiques studio.

## Impact Studio → publication → Godot
Le schéma d’auteur porte seul le marqueur des plantes. La compilation le retire et conserve les espèces. Aucune modification du schéma publié, du lecteur, du paquet ou de la sauvegarde. Référence dans docs/CONTRAT_STUDIO_GODOT.md.

## Validation
Génération du schéma, tests Node et Electron, build avec vérification des types, comparaison des campagnes compilées avant et après. Voir quickstart.md et validation.md.
