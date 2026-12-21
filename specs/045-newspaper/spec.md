# Feature Specification — Le Journal

**Création** 21 décembre 2026 · Initiative commune lunaria-newspaper · Lunaria/specs/040-newspaper

## User Scenarios & Testing

### User Story 1 — Vol et changement d’allée (P1)

L’auteur choisit le Journal dans une vague. Le joueur voit le journal déployé, qui s’enroule avant de rejoindre une allée voisine et se plie en planeur pour frapper la première plante. Vérifier un bord de grille et un chemin déjà conquis.

### User Story 2 — Roulement et séchage (P1)

Le joueur déclenche la pluie. Le papier tombe et roule à 30 % de sa vitesse sans dériver, laisse des gouttes et donne de petits coups de tête. Il sèche, se déplie et décolle après l’averse. Vérifier l’arrivée sous la pluie, une nouvelle averse et la reprise de partie.

### Edge Cases

Ne jamais changer d’allée en plein contact ou franchir un obstacle pendant la transition. Préserver la réduction des animations. Ne pas cumuler mécaniquement les deux pénalités de pluie.

## Requirements

- FR-001 — Garder les formes A, F, D, E reconnaissables en combat.
- FR-002 — Proposer le Journal au catalogue sans ajouter de vagues ou changer les films existants.
- FR-003 — Garder une reprise fidèle de la trajectoire et de la météo.

### Exigence transversale obligatoire

Code en anglais, textes utilisateur en français, aucune URL du site modifiée.

### Key Entities

Pollueur, état individuel, pluie commune, profil d’animation et capacité de contact.

## Périmètre Lunaria

Dépôt C:/dev/Lunaria cinematic studio. Référence du Studio, docs/CONTRAT_STUDIO_GODOT.md, révisions locales 2318980 et ff2d654 avec travaux en cours, notamment profils, édition et simulation. Édition, compilation, lecture et sauvegarde. Aucun déploiement.

## Success Criteria

- SC-001 — À terrain libre et sans autre altération, le rapport des distances mouillé/sec vaut 0,30. Le séchage restitue le vol.
- SC-002 — Un exemple du Studio se charge dans le jeu et ses poses sont visibles. Rejeter une reprise invalide.

## Assumptions

Délai de séchage initial de trois secondes. Choisir les changements d’allée toutes les quatre à sept secondes de vol libre.
