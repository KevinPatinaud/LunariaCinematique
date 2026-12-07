# Vérifier le parcours

Exécuter `npm test`, puis `npm run build` et `npm run test:e2e:built -- tests/e2e/pose-generation.spec.ts`.

Le scénario Electron corrige une pose de Radis dans le formulaire puis dans l’historique, avec une image de test pour chaque réponse. Vérifier l’aperçu de la pose précédente, la disponibilité des versions et l’affectation explicite du résultat. Les tests du service vérifient l’image réellement transmise au générateur et le redémarrage.
