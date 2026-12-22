# Validation locale du Chariot infernal

Essais du 22 décembre 2026 sous Windows.

- `npm test` réussit avec 1 434 tests passés et 5 ignorés. `npm run build` et la génération du schéma réussissent.
- Les tests vérifient l’installation sans doublon, la création d’une vague, la relecture du document, les animations, la présence de la Canette parmi les ennemis produits et la compilation de la campagne. Ils rejettent une référence absente ou récursive et les réglages qui inversent les deux phases.
- Les règles d’import rétablissent le comportement par défaut quand les règles de plateau manquent. Un document contenant des réglages d’auteur les conserve.
- `node scripts/sync-game-contract.mjs --game C:/dev/Lunaria/game --check` confirme la concordance des modules, des alias et de l’extension. Le profil de la publication correspond à celui du projet. Les niveaux et les cinématiques existants restent identiques.
- L’éditeur expose les deux durées de préparation, le pourcentage de vitesse et les dégâts à vide. Le jeu vérifie les impacts et les éjections dans une bataille isolée. Aucun déploiement.
