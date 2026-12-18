# Implementation Plan: Bulles des cinématiques

2026-12-17 · AUTO-BUBBLES · [Spécification](spec.md)

## Summary

Le Studio détermine les retours, dimensions et ancrages une fois par modification. Godot lit la composition publiée sans recomposer les mots.

## Technical Context

Electron, React, TypeScript. Le Studio possède src/shared/model.ts, schema.ts, geometry.ts et godot/addons/lunaria_cinematics. Contrat de référence du Studio à 681bdf1 avec modifications locales, jeu à aef30bb avec modifications locales.

## Constitution Check

- [x] Expérience de lecture et édition vérifiables en profils isolés.
- [x] Sources, sorties, contrat et architecture distingués. Aucun changement de sauvegarde.
- [x] Code anglais, interface française, aucun changement web.

## Project Structure

Calculs dans src/shared, intégration dans src/renderer et src/shared/game/publishCompiler.ts. Lecteur dans godot/addons/lunaria_cinematics.

## Impact Studio → publication → Godot

Le contrat de docs/CONTRAT_STUDIO_GODOT.md est complété à la source. Champs de composition facultatifs, données sans mode toujours lisibles. Synchroniser les schémas et le lecteur, vérifier leurs différences, transférer uniquement les bulles des films déjà en jeu.

## Validation

Voir [Parcours](quickstart.md).

## Complexity Tracking

Aucun service ou module tiers ajouté.
