# Contrôles Studio
17 décembre 2026 · terrain-layout · Jeu associé dans specs/035-terrain-layout

Les niveaux sont identifiés par le parcours actif. Les deux archives sont exclues. Aucune modification du schéma, des cinématiques, de la logique de combat ni des sauvegardes. Aucun déploiement externe. Le format 16:9 des images se recadre autour du centre. Le 20:9 réduit donc la partie visible du décor haut et bas et le 4:3 coupe les côtés.

- npm run build, dont les deux contrôles TypeScript, réussi. Avertissement de taille du paquet JavaScript de Vite.
- npm test, 1 399 réussites, 5 ignorés, 0 échec. Contrôle du masque, de l’ordre des images, du rejet d’une copie du guide et des zones chargées.
- npm run test:e2e:built -- tests/e2e/terrain-generation.spec.ts tests/e2e/image-tasks.spec.ts --workers=1, 8 réussites. Tests avec résultats simulés dans des profils isolés. Vérification complémentaire dans Electron avec des copies des images de la campagne, deux personnages, curseur et avertissement sur la première allée.
- Les illustrations livrées ont été réalisées directement par ImageGen à partir du modèle fourni et du dernier décor de chaque film. La paire du niveau 5 a reçu une retouche latérale. La version nettoyée du niveau 4 issue de ce travail fournit les proportions de la référence embarquée dans resources/terrain-composition.png.
- Essais ImageGen séparés du transport du Studio. Le masque seul avec la cinématique surchargeait la serre. Ajouter la référence de composition et remonter la frise a dégagé les entrées dans le nouvel essai de gare. Le test de densité des contours signale respectivement 5, 1 puis 0 allée sur les trois essais successifs. Les 22 images livrées ne déclenchent aucune alerte. Il s’agit d’un indice de contraste local, sans garantie de reconnaissance d’objet. Le choix reste manuel.
- Les trois images du premier passage sont la composition, le film et le guide de placement. Le nettoyage reçoit uniquement son terrain à retoucher. Le guide est généré par le processus principal et les repères visuels restent hors des livrables.
- Aucun appel distant depuis les fournisseurs configurés dans le Studio, aucun installateur ni essai sur appareil Android. Les résultats moteur figurent dans la validation du jeu.
