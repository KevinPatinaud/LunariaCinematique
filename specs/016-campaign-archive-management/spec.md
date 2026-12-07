# Gestion des archives dans le Studio

**Mise à jour** 28 novembre 2026

## Scénarios

1. Archiver un niveau ou une cinématique retire immédiatement toutes ses étapes du **Parcours**. Le contenu reste éditable et l’historique permet de rétablir ses étapes et son statut ensemble.
2. Dans **À placer**, le volet **Archives** affiche le nombre de contenus archivés et est replié à l’ouverture de **Campagne**. En le dépliant, l’auteur retrouve les niveaux et les cinématiques archivés.
3. **Désarchiver** remet le contenu dans les vignettes ordinaires de **À placer**. L’auteur choisit ensuite où l’insérer. Archiver une vignette ordinaire la déplace dans le volet **Archives**.
4. Dans ce gestionnaire, l’auteur peut filtrer cinématiques et niveaux par recherche, type, emplacement dans le parcours et statut d’archivage (**Archivés** par défaut, **Actifs**, **Tous**), puis **Modifier**, **Voir dans le parcours**, **Retirer du parcours**, **Archiver / Désarchiver** ou **Supprimer** en conservant les confirmations et vérifications de références existantes.
5. Le sélecteur de cinématiques du bandeau et la liste des niveaux affichent d’abord les contenus actifs. Un volet **Archives** replié par défaut donne accès aux contenus archivés et permet de les ouvrir pour les modifier. Dans **Niveaux**, sélectionner le filtre **Archivés** déplie ce volet.

## Exigences

- **FR-001** Réutiliser `contentArchives` dans le projet d’auteur sans modifier le contrat de publication Godot.
- **FR-002** Appliquer le retrait du parcours depuis **Campagne**, **Niveaux** et **Cinématiques**, y compris aux contenus déjà archivés à l’ouverture d’un projet.
- **FR-003** Permettre le retrait du parcours et la suppression définitive depuis le gestionnaire d’archives avec les confirmations et vérifications de références en vigueur.
- **FR-004** Préserver la lisibilité et l’absence de défilement horizontal à 1 000 × 680 dans Campagne.
- **FR-005** Présenter l’ensemble des libellés et messages en français, avec un code source en anglais.
- **FR-006** Dans les deux listes de sélection, regrouper les contenus archivés sous **Archives**, avec un nombre d’éléments et une ouverture au clavier.

## Périmètre Lunaria

Le parcours d’auteur détermine les étapes de la prochaine publication. Les événements et comportements gardent leurs références aux cinématiques, et le format de publication et le lecteur Godot restent compatibles.
