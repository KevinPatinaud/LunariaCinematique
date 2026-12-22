# Plan — segments liés
22 décembre 2026 · [Spécification](spec.md) · split-cinematics

## Synthèse et contexte
Electron, React, TypeScript. Appliquer une commande d’historique dans src/renderer/App.tsx et centraliser les liens dans src/shared/game/cinematicSegments.ts.

## Constitution
Parcours tactile conservé. Un film source unique, médias inchangés, tests sur copies. Suivre docs/ARCHITECTURE.md, contrat du Studio et séparation des couches. Sauvegarder le curseur courant. Code anglais, interface française. Respect des travaux locaux et des règles des livres et du combat.

## Impact et vérification
Le Studio c7b7e48 enrichit src/shared/game/types.ts, la validation et son lecteur godot/addons/lunaria_cinematics. Le jeu b930085 reçoit les copies générées, valide la campagne et enchaîne les étapes. Aucun nouveau média. Initiative commune entre Studio 047 et jeu 045.
Vérifier types, tests unitaires, schémas, build et scénario Electron.
Consigner les résultats et limites dans validation.md.
