# Tâches · Démo Web autonome

Initiative `standalone-web-demo` · [Critères](spec.md) et [plan](plan.md)

## Préparation

- [x] T001 Vérifier les chemins de publication et le contenu du paquet `LunariaWebsite/public/game/lunaria/index.pck`.

## US1 · Livraison du Studio

L’auteur garde le parcours normal du jeu. Contrôler le menu et l’interface de la fenêtre Electron.

- [x] T002 [US1] Remplacer l’ancien scénario dans `tests/e2e/web-publication.spec.ts` et ajuster `tests/project-delivery.test.ts`.
- [x] T003 [US1] Retirer l’action de `src/renderer/game/DeliveryMenu.tsx`, `ProjectDelivery.ts`, `bridge.ts`, `src/shared/game/types.ts`, `src/preload/index.cts` et le service appelé par `src/main/index.ts`.
- [x] T004 [US1] Vérifier la compilation, les tests et la livraison Electron. Documenter la frontière dans `docs/ARCHITECTURE.md`.

## US2 · Mission indépendante

Le visiteur garde la même bataille. Reconstruire sans Studio ni jeu Android.

- [x] T005 [US2] Tester la mission, le refus de l’ancienne commande et la cohérence du paquet dans `LunariaWebsite/tests/`.
- [x] T006 [US2] Isoler les sources dans `LunariaWebsite/godot-demo/` et adapter `tools/build-godot-demo.mjs`, `tools/verify-godot-demo.mjs` ainsi que le lecteur et ses textes.
- [x] T007 [US2] Vérifier la reconstruction, le navigateur, les contrôles du site et la documentation de `LunariaWebsite/docs/DEMO_GODOT_WEB.md`.

## Validation

- [x] T008 Rapprocher les preuves des critères dans `validation.md` et vérifier la portée, la langue et les URL.

Après T001, les deux parcours sont indépendants. Pendant la compilation du Studio, la préparation des sources Web peut avancer. Après la construction du paquet, le contrôle du navigateur et les tests du site peuvent se dérouler en parallèle. T008 vient en dernier.
