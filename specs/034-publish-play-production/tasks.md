# Tâches de publication Google Play

## Phase 1 — Préparation

- [x] T001 [US1] Examiner le parcours dans src/main/index.ts et le contrat dans docs/CONTRAT_STUDIO_GODOT.md.

## Phase 2 — Accès et livraison

- [x] T002 [US2] Protéger l’accès dans src/main/playAccount.ts et exposer uniquement son adresse via src/preload/index.cts.
- [x] T003 [US1] Livrer le bundle vérifié à Google dans src/main/playPublisher.ts et src/main/index.ts.

## Phase 3 — Parcours d’auteur

- [x] T004 [US1] Relier le choix, l’avancement et le résultat dans src/renderer/game/ProjectDelivery.ts et PlayStoreReleaseDialog.tsx.
- [x] T005 [US2] Expliquer l’import et les erreurs dans la fenêtre et docs/GOOGLE_PLAY.md.

## Phase 4 — Vérifications

- [x] T006 [US1] Vérifier les deux parcours dans tests/e2e/levels.spec.ts et les transactions dans tests/play-publisher.test.ts.
- [x] T007 [US2] Contrôler les erreurs et l’isolation des secrets, consigner les commandes et limites dans validation.md.

Les accès et types précèdent le branchement complet. Les vérifications portent sur le code intégré.
