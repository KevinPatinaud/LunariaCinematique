# Montage et recherche des dialogues

21 décembre 2026 · Studio · Points 1 et 2 de l’analyse critique.

## User Scenarios & Testing

### US1 – Reprendre une scène (P1)
L’auteur continue un plan, annule et rétablit sans perdre sa place. Il parcourt le film sans déplacer les plans et agrandit la scène en conservant ses réglages.
### US2 – Retrouver un passage (P1)
À partir de quelques mots, l’auteur atteint la bulle exacte dans un autre film. Il distingue les plans voisins par leur composition et leur légende.
### Edge Cases
Bords du film, ajout, suppression, réordonnancement, redimensionnement, lecture, projet remplacé, texte absent, personnage non lié, média manquant et archives.

## Requirements
- FR-001. Restaurer plan et sélection valides dans les deux sens de l’historique. Maintenir la vignette active visible.
- FR-002. Séparer navigation et déplacement. Proposer une scène agrandie réversible, des commandes de lecture sans doublon et un inspecteur contextualisé.
- FR-003. Chercher les répliques avec ou sans accents et la casse de son choix. Respecter les filtres et ouvrir le bon plan avec sa bulle. Exploiter les locuteurs explicitement liés sans inférence.
- FR-004. Montrer décor, cadrage, personnages ou objets, extrait ou nom significatif. Préserver les titres choisis et éviter les suffixes à répétition.
- Code anglais, interface française. Aucune URL concernée.

## Périmètre Lunaria
Studio local à partir de 2318980 avec les modifications en cours. Montage seul, aucune modification du contrat docs/CONTRAT_STUDIO_GODOT.md, du lecteur, du format de sauvegarde, des médias, de la publication ou du contenu réel.

## Success Criteria
À 1000, 1366 et 1540 px, vérifier 5 → 6 → 5 → 6 et la visibilité. Chercher « nuages » et atteindre les plans 3 et 4 de l’introduction. Vérifier les vignettes du film 6 ainsi que la lecture, les archives et l’absence de modification par navigation.

## Assumptions
Le mode agrandi reste un choix local. Les extraits sont calculés à l’affichage. Les noms personnalisés sont prioritaires.
