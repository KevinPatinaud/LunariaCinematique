# Contrôle du 18 décembre 2026

## Méthode

La campagne de travail a été copiée, validée et compilée avec le Studio. Le parcours contient onze niveaux jouables sur treize au catalogue. Godot 4.7.2 a exécuté cinq stratégies principales par tirage sans tutoriel, films, Compost ni relectures tactiques. Les tirages 41 à 43 servent de base commune. Les niveaux 7 à 11 ont été approfondis jusqu’au tirage 52 après des divergences de palier ou une absence de victoire. Les 165 essais de base sont inclus dans le total de 390.

Les données brutes ont été relues par le validateur de production du Studio. Pour chaque niveau, l’évaluation de chaque tirage isolé correspond au détail du résultat groupé. Changer la cible de 1 à 5 et inverser l’ordre des essais laisse le palier global inchangé. Les essais du niveau 2 ont reproduit les quinze mesures de l’audit à l’identique. Aucun essai principal n’a atteint la limite de dix minutes.

## Résultats

Les paliers vont de 1 (Découverte) à 5 (Expert). Le tiret indique un tirage sans victoire des cinq stratégies. Le palier global est calculé sur l’ensemble des essais individuels.

| Niveau | Ancien aperçu | 3 tirages | Victoires retenues | Palier global | Paliers par tirage |
| --- | --- | --- | --- | --- | --- |
| 01 - La serre assiégée | Accessible | Découverte | 15/15 | Découverte | 1 · 1 · 1 |
| 02 - La force des racines | Expert | Découverte | 15/15 | Découverte | 1 · 1 · 1 |
| 03 - Rose tient bon | Standard | Découverte | 15/15 | Découverte | 1 · 1 · 1 |
| 04 - Un passage pour tous | Accessible | Découverte | 15/15 | Découverte | 1 · 1 · 1 |
| 05 - Protéger Noisetier | Exigeant | Accessible | 9/15 | Accessible | 2 · 2 · 2 |
| 06 - Des regards dans l’ombre | Standard | Accessible | 9/15 | Accessible | 2 · 2 · 2 |
| 07 - L’embuscade de Plaque | Accessible | À vérifier | 0/60 | À vérifier | — · — · — · — · — · — · — · — · — · — · — · — |
| 08 - Sauver les jeunes pousses | Standard | Accessible | 41/60 | Accessible | 2 · 3 · 2 · 3 · 4 · 2 · 3 · 2 · 2 · 3 · 2 · 2 |
| 09 - La gare assiégée | Accessible | Standard | 32/60 | Standard | 4 · 2 · 2 · 2 · 2 · 2 · 4 · 2 · 3 · 3 · 5 · 3 |
| 10 - Radis a soif | Expert | Expert | 5/60 | Expert | 4 · — · — · 3 · — · — · — · — · — · 4 · — · — |
| 11 - chaud devant | Exigeant | À vérifier | 0/60 | À vérifier | — · — · — · — · — · — · — · — · — · — · — · — |

Les premières vagues programmées ne permettent pas de prédire le palier du combat. Le niveau 2 obtient quinze victoires sans perte ni Pluie. Aux niveaux 5 et 6, les ouvertures sans renfort échouent alors que les trois stratégies qui continuent à intervenir réussissent. Les écarts aux niveaux 8 à 10 demandent de comparer les stratégies par tirage. Prioriser un test en jeu des niveaux 7, 10 et 11. Le comportement de ces profils ne permet pas de déduire le taux de réussite des joueurs.

## Convergence

- SC-001 et FR-001 · Aucune difficulté avant mesure. Le test Electron vérifie la pression initiale sans marqueur de difficulté, la conservation de la cible et l’invalidation après modification.
- SC-002 et FR-002 à FR-003 · Les tests couvrent les doublons, les séries incomplètes, les interruptions, les mesures facultatives, les changements de contenu et de simulateur et les fichiers illisibles. Un profil de test séparé, alimenté avec les séries réellement jouées, restitue dans Electron les résultats des onze niveaux. Les contrôles portent sur les victoires, le marqueur, le palier global et le détail des tirages.
- SC-003 et FR-004 · Les onze niveaux sont couverts. Le guide indique la commande de vérification et les limites. La commande a été testée sur le niveau 4. La campagne complète a été mesurée par lots Godot séparés par tirage.
- SC-004 · Compilation réussie et suite de 1 410 tests, dont 1 405 réussis, aucun échec et cinq ignorés liés aux liens symboliques Windows. Le test Electron et Godot de calibrage, d’application et d’annulation passe. Les données d’auteur et les paramètres des combats n’ont pas été modifiés.

## Empreintes SHA-256

- Projet auteur avant et après · `FE12E4023302142CDF659B0732557655C72F16C5C7B64DFE13290A37E60B30C9`
- Brouillon compilé · `BD9D649E115CB0DBE9BCD9D796A7E1900452ACF621832DE474785FC0055B1BD3`

Le contrôle a été effectué sur PC. Il ne comprend aucun test auprès de joueurs, aucune mesure sur appareil Android et aucune publication.
