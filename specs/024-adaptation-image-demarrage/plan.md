# Plan d’adaptation des images de démarrage

## Édition

Le sélecteur commun transmet le média importé ou choisi à l’éditeur de démarrage. L’éditeur vérifie les dimensions décodées et conserve le brouillon lors des changements de section. Le contexte de tâche identifie le projet, les dates de la période le cas échéant et l’image précédente.

## Génération

Réutiliser le service de panoramas, sa file et la comparaison dans Tâches IA. Pour un démarrage, conserver toute l’image dans le canevas et demander une extension des marges. La validation produit une variante PNG de rapport exact 20:9 dans `studio_generated/startup/`. Appliquer au projet reste l’étape de validation du brouillon.

## Contrat et validation

Le format reste celui de `src/shared/game/startupScreen.ts` et du [contrat Studio / Godot](../../docs/CONTRAT_STUDIO_GODOT.md). La variante est une image de bibliothèque ordinaire. Le jeu utilise la même référence et le même chargement. Les essais Electron utilisent un projet, une bibliothèque et un résultat de génération isolés. Vérifier également l’adaptation des décors, le typage et la compilation.
