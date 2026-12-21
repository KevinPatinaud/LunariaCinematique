# Tâches — Archivage des plantes
[Plan](plan.md) · [Spécification](spec.md)

## Phase 1 — Préparation
- [X] T001 Examiner le projet, les sélecteurs et src/renderer/game/BalanceEditor.tsx.

## Phase 2 — Édition
- [X] T002 Accepter un booléen facultatif dans src/shared/game/schema.ts côté auteur, le retirer à la compilation dans src/shared/game/campaign.ts et neutraliser son impact dans src/shared/game/combatRevision.ts.

## Phase 3 — US1
Objectif et réception indépendante dans quickstart.md. Après T002, le catalogue et les filtres peuvent évoluer en parallèle.
- [X] T003 [P] [US1] Mutualiser le parcours dans src/renderer/game/BalanceEditor.tsx et GameEditor.tsx.
- [X] T004 [P] [US1] Respecter les archivages dans src/shared/game/levelManagement.ts et les choix de src/renderer.
- [X] T005 [US1] Vérifier la réouverture et les usages avec tests/game-authoring.test.ts et tests/e2e/plant-archives.spec.ts.

## Phase 4 — Vérification
- [X] T006 Appliquer et comparer les vingt marqueurs dans HISTOIRE DE LUNARIA/Cinematiques studio/lunaria.game.json après validation du Studio.
- [X] T007 Consigner les résultats dans validation.md et actualiser docs/ARCHITECTURE.md.
