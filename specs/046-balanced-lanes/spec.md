# Tirage équilibré dans l’aperçu du Studio

21 décembre 2026 · LUNARIA-BALANCED-LANES · C:/dev/Lunaria/specs/042-balanced-lanes/spec.md

## Scénarios et tests
US1 (P1) · En tant que créateur, je veux visualiser la répartition des groupes que je compose.
US2 (P1) · Je veux conserver les attaques de scénario et pouvoir comparer les difficultés.

## Exigences
- FR1. Traiter les arrivées mobiles aléatoires de toute la vague par heure croissante, dans l’ordre des groupes à égalité. Chaque paquet de cinq est une permutation, le dernier peut être incomplet. Deux tirages successifs diffèrent, même entre paquets.
- FR2. Les allées fixes, les placements par case ou zone et les renforts liés à une position restent indépendants. Une conquête annule sa part. Aucun changement de coût, d’effectif ou d’horloge.
- FR3. Montrer un exemple stable et distinct des choix imposés sans écrire dans le projet.

## Périmètre
Contrat du Studio docs/CONTRAT_STUDIO_GODOT.md, SpawnGroup dans src/shared/game/types.ts. Jeu ff2d654 et Studio 2318980 avec modifications locales conservées. Aucun nouveau champ, aucune migration, aucun média. Code anglais, affichage français.

## Critères de réussite
SC1 · Une rafale de vingt arrivées aléatoires commençant en début de paquet donne quatre par allée. SC2 · Tester les groupes imbriqués, la frontière de paquet et les cas imposés. SC3 · Comparer les onze niveaux avec les mêmes pilotes et tirages, hors tutoriel.

## Hypothèses
Chaque vague redémarre le tirage. Un événement déclenché en cours de jeu forme un lot indépendant, sans modifier les annonces déjà programmées.
