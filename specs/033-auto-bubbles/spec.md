# Feature Specification: Bulles des cinématiques

**Created** 2026-12-17 · Initiative commune AUTO-BUBBLES · Studio

## User Scenarios & Testing

### User Story 1 - Lire une réplique naturellement (P1)

L’auteur saisit le texte. Le joueur lit les mêmes lignes, centrées, dans la bulle adaptée à sa longueur. Dans le plan 12 de l’introduction, la seconde ligne commence par « qui ». Dans le plan 6, Rose respire après la virgule.

### User Story 2 - Garder des repères stables (P1)

À chaque changement de narration, le cartouche reste centré en bas. Une ou deux lignes occupent le même cadre. Une troisième ligne l’agrandit vers le haut. L’auteur peut ajuster un cadre en manuel, puis réactiver le mode automatique.

### Edge Cases

Préserver sauts explicites, accents, ponctuation liée, mots longs et texte animé. Avertir si une réplique demande plusieurs bulles. Conserver les pointes libres vers un locuteur du décor.

## Requirements

### Functional Requirements

- FR-001 — En automatique par défaut, équilibrer les lignes selon le sens et la ponctuation. Garder la taille du texte, les marges et la cible, éviter les visages et les sorties de champ aux deux formats.
- FR-002 — Réserver aux narrations un cadre de 880 × 174 sur la scène 1600 × 900, à 36 du bas, extensible en hauteur.
- FR-003 — Appliquer aux films existants et respecter le choix manuel, les textes et la chronologie.

### Exigence transversale obligatoire

Code anglais, interface française. Aucune URL concernée.

### Key Entities

Plan, bulle et lignes de lecture du contrat Studio.

## Périmètre Lunaria

Contrat Studio docs/CONTRAT_STUDIO_GODOT.md, src/shared/model.ts et schema.ts (681bdf1 avec modifications locales), jeu aef30bb avec modifications locales. Création, édition, enregistrement et publication, puis lecture dans le jeu specs/028-auto-bubbles. Aucun changement de média, de profil joueur ou de campagne.

## Success Criteria

### Measurable Outcomes

Les 126 bulles du projet et les 89 du jeu conservent leur texte. Les cadres automatiques restent dans le champ 16:9 et 20:9. Vérifier les lignes sur les deux lecteurs et les narrations courtes et longues.

## Assumptions

Les pointes manuelles sont des indications de mise en scène. Les visages sont estimés à partir des personnages et de leurs déplacements.
