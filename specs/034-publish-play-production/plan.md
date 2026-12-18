# Plan de publication Android

17 décembre 2026 · [Spécification](spec.md)

Le bouton AAB conserve son action par défaut. React transmet le choix de production à ProjectDelivery et réutilise la requête IPC existante. Le processus principal Electron garde le verrou de livraison, vérifie les accès avant la synchronisation et prend le résultat de runPlayStoreBuild comme unique entrée pour Google.

## Architecture et constitution

- [x] Electron, React, TypeScript, Node 22.18.0. Respect de docs/ARCHITECTURE.md, des opérations dans src/main et des types de src/shared/game/types.ts.
- [x] Sources consultées dans src/main/index.ts, playStoreRelease.ts et src/renderer/game/ProjectDelivery.ts. Ajout du client playPublisher.ts, stockage local chiffré et choix dans PlayStoreReleaseDialog.tsx.
- [x] Aucun contrat de jeu modifié selon docs/CONTRAT_STUDIO_GODOT.md. Le script Godot et son rapport signé restent la source du fichier à livrer. Aucun changement de sauvegarde, de site ou de média.
- [x] Code en anglais, textes en français, modifications existantes conservées. Profil Electron et serveur simulé pour les contrôles.

## Validation

Vérifier npm run typecheck, npm test, npm run build et le scénario Google Play de tests/e2e/levels.spec.ts après compilation. Couvrir les échecs du service et l’intégrité du fichier avec des réponses simulées. Consigner les limites dans validation.md.
