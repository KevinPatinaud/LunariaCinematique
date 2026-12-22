# Validation du 22 décembre 2026
Initiative split-cinematics · Studio c7b7e48 et jeu b930085 avec modifications locales

## Résultats
- npm run build avec vérification TypeScript, npm test avec 1 432 réussites, 5 tests ignorés et aucun échec. La première version des trois nouveaux tests utilisait un projet sans niveau. Le jeu de données corrigé contient un niveau.
- npm run schema puis contrôle, synchronisation et nouveau contrôle via scripts/sync-game-contract.mjs. 24 fichiers techniques écrits, aucune suppression. Les copies incluent aussi les modules du Studio déjà absents du jeu avant ce travail, notamment le calibrage et les lignes équilibrées. Contrôle final sans écart.
- Scénarios Electron de campaign.spec.ts et storyboard-navigation.spec.ts ciblés sur la découpe, les actions d’historique, les aperçus, les insertions et la navigation. Huit réussites. Contrôle visuel du dialogue, de la bande des plans et de la campagne.
- Essai Electron sur une copie de lunaria.game.json avec la bibliothèque source. Découpe au plan 12, fiche de Noisetier, sauvegarde puis réouverture sous un nouveau processus. Les plans et pistes musicales sont identiques et le document original est resté intact.
- Compilation isolée de la campagne avec Noisetier après le plan 12 et Lierre après le plan 7. Le parcours compte 30 étapes, 12 films et 400 ressources. Les films et leurs médias sont inchangés. Le jeu a consommé cette copie avec succès, voir la validation liée au dépôt Godot 045.

## Limites
Aucune publication de la campagne, aucune installation sur téléphone ni diffusion Android. Les modifications préexistantes restent en place. Les contrôles portent sur le code local et des données de test.
