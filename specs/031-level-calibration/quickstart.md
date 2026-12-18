# Validation
Ouvrir une copie de travail, comparer les escortes 3 et 7 avec cinq Roses. Essayer Découverte, générer des propositions, retoucher puis annuler. Vérifier la stabilité du catalogue et du fichier source. Exécuter typecheck, tests, build et le scénario Electron.

## Résultats du 17 décembre 2026

- `npm run build` réussi avec contrôle TypeScript et avertissement de taille du paquet Vite. `npm test` donne 1 382 réussites, 5 tests ignorés et aucun échec. La comparaison de découverte est vérifiée indépendamment du palier.
- `npm run test:e2e:built -- tests/e2e/level-calibration.spec.ts tests/e2e/escort-level.spec.ts tests/e2e/levels.spec.ts` avec Godot 4.7.2 et profil temporaire. 18 réussites. Après les dernières corrections de libellés et de classement, reconstruction et nouvel essai du calibrage réussis. Vérification des captures de la commande et des trois propositions sur le niveau 3. Application, Ctrl+Z, conservation de la cible, arrêt et retouches du budget et de l’intervalle contrôlés. Le document utilisé en test est une copie.
- 536 propositions vérifiées par gameIssues sur 12 niveaux du document de travail avec les cinq intentions et trois cibles. Aucune erreur de format. Sur sept configurations distinctes compilées, chaque objectif a aussi été joué dans Godot par les trois profils rapides. Le répertoire de résultats de l’outil est temporaire.
- Pas de publication, d’installation Android, de test sur téléphone ou de mesure de la difficulté humaine. Le bouton Jouer réutilise la prévisualisation existante. Le scénario automatisé de calibrage vérifie les parties sans affichage et l’application des réglages, sans jouer manuellement la variante en fenêtre.

[Guide de l’auteur](../../docs/CALIBRAGE.md)
