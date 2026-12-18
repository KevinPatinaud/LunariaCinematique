# Générateur de terrains du Studio — Plan
18 décembre 2026 · terrain-soft-light · [Spécification](spec.md)

## Résumé et contexte technique
Studio 681bdf1 et jeu aef30bb avec modifications locales dont terrain-layout. Contrat docs/CONTRAT_STUDIO_GODOT.md du Studio et architectures locales. Le Studio (Electron, React, TypeScript) possède les prompts, le guide et la publication. Le jeu Godot 4.7.2 recadre avec world_art.gd et board_layout.gd.

## Constitution et structure
Profils isolés. Conserver les modifications locales. Pas de modification du contrat, des sauvegardes ni de la simulation. Sources anglaises, interface française. Respect des limites entre processus principal, affichage et contenu.

## Impact Studio → publication → Godot
Remplacer la référence de composition active par la proposition B. Aligner terrainLayout, terrainGuide, terrainGeneration, terrainGenerations et les aperçus sur le panorama, conserver le 16:9. Réutiliser les champs terrainImage et restoredTerrainImage de lunaria.game.json. Contrôler les seules différences du catalogue et les nouveaux médias du dossier studio_generated/terrains.

## Validation
Tests de format, génération et application, build et tests Electron. Vérifier les références de campagne et les empreintes des fichiers. Contrôler le nettoyage par terrain_cleanup_smoke et les rendus Godot aux formats de jeu.
