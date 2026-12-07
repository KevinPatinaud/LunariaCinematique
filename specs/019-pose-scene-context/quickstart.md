# Vérification rapide

Exécuter `npm test`, puis `npm run build` et `npm run test:e2e:built -- tests/e2e/pose-generation.spec.ts`. Le scénario de contexte de plan utilise les données de test isolées et compare l’aperçu à la référence stockée.

Dans le Studio, ouvrir un plan contenant deux personnages, cocher **Tenir compte du plan actuel**, puis demander un geste dirigé vers l’autre personnage. Vérifier la miniature et l’orientation de la proposition sur fond transparent.
