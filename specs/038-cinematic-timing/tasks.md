# Tâches · Durées

## Phase 1 · Référence

- [x] T001 [US1] Relever les temps du lecteur actuel sur les douze films pour validation.md.

## Phase 2 · Mesure partagée

- [x] T002 [US1] Tester les dialogues, délais et sorties simultanées dans tests/cinematic-timing.test.ts.
- [x] T003 [US1] Réutiliser les événements du lecteur et ventiler les dépassements dans src/shared/playback.ts et cinematicAudio.ts.
- [x] T004 [US1] Afficher les temps du plan et du film dans CinematicWorkspace, StoryboardStrip et Inspector.

## Phase 3 · Catalogue et Audit

- [x] T005 [US2] Afficher les deux temps et leur écart dans CinematicsBrowser.
- [x] T006 [US3] Cumuler sans arrondi intermédiaire et expliquer les temps dans balanceAudit.ts et BalanceAuditView. Tester les occurrences avant la fin du parcours dans tests/balance-audit.test.ts.

## Phase 4 · Vérification

- [x] T007 [US1] Vérifier la réaction aux modifications et à l’annulation dans tests/e2e/cinematic-timing.spec.ts.
- [x] T008 [US3] Comparer les douze films aux lectures à pas fixe, compiler, exécuter les suites concernées et consigner les vérifications dans validation.md.
