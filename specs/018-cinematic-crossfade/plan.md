# Plan

La base Git du Studio est `1cec6c0`. Les modifications locales existantes sont conservées. La source du contrat se trouve dans `src/shared/model.ts` et `src/shared/schema.ts`. Le lecteur commun se trouve dans `godot/addons/lunaria_cinematics`.

Réutiliser la phase de sortie et le préchargement des deux plans. Composer la première image suivante avec une opacité progressive, puis reprendre l’horloge normale. Conserver le calcul des fondus sonores. Contrôler le schéma, le cycle de lecture et le rendu en Electron et Godot.

Dossier consommateur correspondant dans le jeu : `specs/015-cinematic-crossfade`. Les documents d’auteur et les médias restent hors des tests.
