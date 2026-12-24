# Plan de lecture automatique

Initiative `dialogue-reading` · [Besoin et versions](spec.md) · 23 décembre 2026

## Contexte et architecture

Dans `src/shared/textAnimation.ts`, isoler la partie réellement écrite. Le lecteur, les estimations et les inspecteurs du Studio utilisent ce calcul. Le port dans `godot/addons/lunaria_cinematics/CinematicText.gd` précède la synchronisation vers le jeu.

## Constitution et contrat

Rester dans les lecteurs existants décrits par `docs/ARCHITECTURE.md` et le contrat du Studio. Le réglage reste celui de l’auteur. La règle porte sur le temps mesuré pendant la lecture. Ni nouvelle donnée ni migration. Préserver les travaux en cours et utiliser des profils de test isolés.

## Validation

Suivre [le contrôle local](quickstart.md) et comparer les temps des bulles entre les deux dépôts. Conserver les preuves dans `validation.md`.
