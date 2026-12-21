# Validation du 21 décembre 2026

## Résultat dans la campagne

Le document d’auteur comporte 5 fiches actives et 20 archivées. Les identifiants actifs sont radish, rose, hazel, ivy et lavender. Après retrait des vingt attributs ajoutés, le document relu est identique à la copie initiale, y compris les conditions de l’accueil liées au Baobab, les 13 niveaux et les 18 films. Les changements locaux antérieurs sont conservés.

Le contrôle par gameIssues remonte zéro erreur et les deux avertissements déjà présents sur les niveaux et les films hors parcours. compileCampaign et toutes les sorties de compilePublishedCampaign sont identiques avant et après, y compris les 11 niveaux jouables, les films, médias et avertissements. Le champ original de ce dernier résultat est le document d’auteur et conserve les archives. Le schéma publié est identique. Seul le schéma d’auteur a été régénéré à partir de la définition compilée.

## Vérifications Studio

- npm run build avec vérification des types a réussi. Vite signale la taille du fichier JavaScript.
- npm test a réussi avec 1 423 succès et 5 tests ignorés sur 1 428.
- npm run test:e2e:built sur plant-archives, combat, balance-audit et lavender-relay a validé 8 scénarios. Le premier lancement des archives a rencontré une page introuvable pendant une autre reconstruction de dist. Les relances après compilation sont passées, avec annulation, sauvegarde et réouverture.
- Electron sur une copie de la campagne réelle, profil isolé, a affiché les 5 plantes et les 20 archives. La restauration du Baobab puis son annulation ont été vérifiées. Même catalogue actif constaté avec le serveur de développement et le processus principal recompilé.
- git diff --check sur les sources concernées a réussi.

Aucun changement des médias, du paquet Godot ni des sauvegardes. Aucune publication, synchronisation ou installation sur téléphone. La fenêtre déjà ouverte avant la recompilation conserve son ancien processus principal.
