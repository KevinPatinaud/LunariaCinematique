# Parcours

Lancer npm test, npm run build puis les scénarios Electron des bulles. Vérifier Radis et Rose, une pensée, le passage en manuel, une narration et le retour automatique. Générer les schémas puis contrôler la synchronisation du jeu.

## Résultats du 17 décembre 2026

- TypeScript et compilation de production réussis avec npm run build. Les avertissements de taille du paquet restent présents.
- npm test a réussi avec 1 396 tests réussis, 5 ignorés et aucun échec. La comparaison de la largeur utilise la valeur normalisée pour éviter un faux échec d’arrondi. Un problème TypeScript temporaire dans un test Play Store a disparu lors de la relance.
- npm run test:e2e:built -- tests/e2e/thought-bubbles.spec.ts a réussi en profil isolé. Le premier essai avait révélé des marges différentes après conversion d’une pensée en narration. Les trois styles de cartouche suivent maintenant la même règle de hauteur.
- Le contrôle du projet complet avec le code compilé confirme 126 compositions stables après recalcul et 89 copies identiques à celles du compilateur dans les films jouables. Les 10 narrations ont les dimensions de référence. Aucun dépassement ni recouvrement signalé par le contrôle géométrique des visages.
- npm run schema a régénéré les schémas. La synchronisation globale a été refusée par la revue automatique car elle aurait inclus du travail indépendant. Les fichiers de contrat des bulles ont été copiés avec vérification individuelle. Le contrôle global --check signale encore des écarts hors périmètre sur les outils de calibrage, de publication, les types de jeu et le manifeste.
- Vérification sur Windows. Aucun téléphone connecté, aucune publication distante. Le placement estime la position des visages, y compris à plusieurs instants du plan, sans reconnaissance du décor.
