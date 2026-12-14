# Hiérarchie hebdomadaire de l’écran de démarrage

**Date** 6 décembre 2026
**Initiative commune** `startup-screen-weekly-hierarchy` — liée à `Lunaria/specs/018-semaines-ecran-demarrage`.

## Scénario de réception

L’auteur ouvre l’écran de démarrage et visualise l’ordre de priorité entre les périodes annuelles (priorité 1), les semaines ISO de l’année (priorité 2) et l’image par défaut (priorité 3). Il peut ouvrir une vue dédiée recensant les 53 semaines de l’année (du lundi au dimanche, norme ISO 8601) pour associer une illustration 20:9 à chaque semaine souhaitée, contrôler dans l’aperçu quelle couche de priorité s’applique à une date donnée, puis enregistrer et publier le projet vers le jeu Godot.

## Critères

- **FR-001** Résoudre l’illustration d’une date complète `AAAA-MM-JJ` selon trois niveaux de priorité : (1) période annuelle couvrant le mois et le jour, (2) image associée au numéro de semaine ISO 8601 (1 à 53, semaine commençant le lundi), (3) image par défaut, puis illustration Lunaria intégrée si le média retenu est indisponible.
- **FR-001a** Si plusieurs périodes ou événements couvrent la date, retenir la période de plus courte durée avec une image disponible. Compter les deux bornes et la durée entière de l’occurrence, y compris au-delà du Nouvel An. À durée égale, la première période dans la liste l’emporte. L’aperçu et les indications de chevauchement appliquent la même règle.
- **FR-002** Étendre le contrat `startupScreen` dans `src/shared/game/startupScreen.ts` avec un tableau optionnel `weeks` d’entrées `{ week: 1..53, image: AssetRef }` sans doublon, validé par le schéma JSON, l’audit des médias et le compilateur de publication. L’absence de semaines configurées conserve un JSON sans champ `weeks`.
- **FR-003** Présenter la hiérarchie dans la page Écran de démarrage du Studio, afficher dans l’aperçu la semaine ISO et la couche de priorité active pour la date choisie, et offrir une vue dédiée des 53 semaines permettant d’assigner, recadrer en 20:9, adapter par l’IA, prévisualiser ou retirer l’illustration de chaque semaine.
- **FR-004** Préserver l’édition par brouillon, le suivi d’état non enregistré, l’annulation, l’application au projet, la sauvegarde (`Ctrl+S` / barre d’outils / fermeture) et la lisibilité sur fenêtre étroite (`800 px`).
- **SC-001** Vérifier en tests unitaires la numérotation ISO 8601 (années de 52 et 53 semaines, transitions de Nouvel An, année bissextile), la priorité Période > Semaine > Défaut > Intégrée, la validation des erreurs et la publication des médias hebdomadaires.
- **SC-002** Vérifier dans Electron l’assignation d’images dans la vue dédiée des 53 semaines, la prévisualisation de la couche active, le recadrage/adaptation 20:9 sur une semaine et la persistance dans un fichier projet isolé.

## Périmètre

Contrat partagé (`src/shared/game/startupScreen.ts`, schéma, validation d’actifs, compilateur de publication), adaptation IA (`StartupImageTarget`), interface Studio (`StartupScreenEditor.tsx`, `startupScreen.css`) et synchronisation technique vers `C:/dev/Lunaria/game`. La résolution d’exécution Godot est portée par `Lunaria/specs/018-semaines-ecran-demarrage`.
