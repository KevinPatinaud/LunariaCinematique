# Implementation Plan — Le Journal

21 décembre 2026 · Initiative lunaria-newspaper · [Spécification](spec.md)

## Summary

Publier une propriété de vol, exploiter la pluie du plateau et animer les transformations du même acteur.

## Technical Context

src/shared/game/newspaper.ts, enemyRules.ts et src/shared/presentation/artisticDefaults.ts. Révisions et travaux en cours décrits dans la spécification, projet associé Lunaria/specs/040-newspaper. TypeScript et Godot existants.

## Constitution Check

Conserver le modèle tactile et les animations réduites, les versions en cours et les vagues. Code anglais, présentation française. Le moteur décide du déplacement, le dessin lit cet état. Pas de service ajouté ou de migration. Contrôles sur copies isolées.

## Project Structure

src/shared/game/newspaper.ts, enemyRules.ts et src/shared/presentation/artisticDefaults.ts

## Impact Studio → publication → Godot

Le Studio possède la propriété facultative de vol dans enemyRules.ts et enemyRulesSchema.ts, le profil et l’installation au catalogue. Valider les valeurs, comparer les différences de publication et les régions. Godot exécute la règle et persiste l’état du pliage et la trajectoire dans la partie. Voir docs/CONTRAT_STUDIO_GODOT.md du Studio.

## Validation

npm run schema, npm run build, test Node du catalogue et essai Electron. Consigner résultats et limites dans validation.md.
