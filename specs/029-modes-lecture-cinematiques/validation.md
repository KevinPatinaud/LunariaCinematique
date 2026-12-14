# Validation — Modes de lecture des cinématiques (Autoplay & Manuel) — Studio

**Date** : 2026-12-13  
**Initiative** : `cinematic-playback-modes`  
**Spec** : `specs/029-modes-lecture-cinematiques/spec.md`

## Vérifications exécutées

| Commande | Résultat | Détails |
| --- | --- | --- |
| `npm run typecheck` | PASS | Renderer + Main TypeScript strict sans erreur |
| `npm run schema` | PASS | Régénération des schémas sans dérive |
| `npm test` | PASS | 1 367 pass / 0 fail / 5 skipped |
| `npm run build` | PASS | Build main + renderer Vite complet |
| `node scripts/sync-game-contract.mjs --game C:/dev/Lunaria/game --check` | PASS | `ok: true` (`tools/design/shared/model.js` et `addons/lunaria_cinematics/CinematicPlayer.gd` synchronisés) |
| `npm run test:e2e:built -- tests/e2e/playback-session.spec.ts tests/e2e/thought-bubbles.spec.ts tests/e2e/audio-workflow.spec.ts` | PASS | 9/9 passed (Electron build réel) |
| `npm run test:e2e:built -- tests/e2e/studio.spec.ts -g "modes de lecture\|texte progressif\|retours vides\|texte des bulles"` | PASS | 4/4 passed (Autoplay, Manuel, clic sur bulle texturée/simple/parchemin, clic ignoré pendant animation texte, recalcul auto durée) |

## Note sur les suites Godot

- `godot/addons/lunaria_cinematics/CinematicPlayer.gd` et sa suite audio ont été vérifiés dans le projet Godot complet `C:/dev/Lunaria/game` (où l'import des assets est initialisé) via `node tools/test.mjs --suite cinematics` (11/11 suites passées, dont `audio_smoke` 35/35, `player_smoke` 70/70, `controls_smoke` 65/65, `text_fit_smoke` 6372/6372).

## État de livraison

- **Implémentation locale & synchronisation technique** : validées.
- **Publication de la campagne vers `C:/dev/Lunaria/game/content/`** : étape séparée, non lancée automatiquement (à déclencher depuis le Studio si souhaité pour propager les durées recalculées de `lunaria.game.json` dans le jeu compilé).
