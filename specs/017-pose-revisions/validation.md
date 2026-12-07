# Vérifications du 28 novembre 2026

- `npm run typecheck` et `npm run build` réussis.
- `npm test` compte 1 333 réussites et 4 tests ignorés. Le test de correction vérifie les octets de la pose parente, la priorité de la consigne, la relance après suppression de l’entrée parente et la provenance à l’import.
- `npm run test:e2e:built -- tests/e2e/pose-generation.spec.ts` compte 8 réussites et 1 test ignoré. Deux corrections successives de Radis ont été lancées depuis le formulaire et l’historique dans un profil isolé. Le scénario vérifie la présence des propositions, l’annulation, la reprise après redémarrage et l’affectation de la pose corrigée.
- L’essai avec le fournisseur réel est optionnel et a été ignoré. Les tests Electron emploient des images de référence locales.
