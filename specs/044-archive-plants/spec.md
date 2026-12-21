# Archivage des plantes alliées

21 décembre 2026 · Studio · Demande validée d’archivage des 20 autres plantes

## User Scenarios & Testing

### US1 – Gérer les plantes comme les ennemis (P1)

L’auteur se concentre sur ses cinq alliés tout en gardant les autres fiches pour la suite.
Sur une copie, archiver une plante déjà utilisée, enregistrer puis rouvrir le projet.

1. Elle disparaît des nouveaux choix et devient consultable par recherche dans les archives. Ses usages restent lisibles.
2. La restaurer la rend disponible immédiatement, avec les mêmes caractéristiques. L’historique permet d’annuler l’opération.

### Edge Cases

Le dernier choix actif peut être archivé. Le catalogue vide offre toujours la restauration. Les niveaux et les conditions du Baobab sur l’accueil restent valides.

## Requirements

### Functional Requirements

- FR-001. Séparer le catalogue actif des archives avec un compteur, la recherche et la restauration individuelle.
- FR-002. Filtrer les nouveaux choix et préserver les références existantes même lors d’une sélection groupée.
- FR-003. Conserver l’état par projet et toutes les données nécessaires au jeu.
- FR-004. Archiver les vingt plantes hors sélection uniquement dans la campagne principale.

### Exigence transversale obligatoire

Interface française, code en anglais. Aucune adresse Web concernée.

### Key Entities

Plante alliée, catalogue, niveau, animation, écran d’accueil et campagne.

## Périmètre Lunaria

Studio, document d’auteur de Lunaria. Le contrat de publication décrit dans docs/CONTRAT_STUDIO_GODOT.md, les médias et les sauvegardes des joueurs restent inchangés.

## Success Criteria

### Measurable Outcomes

- SC-001. Les cinq fiches actives sont Radis, Rose, Noisetier, Lierre et Lavande. Les vingt autres sont restaurables.
- SC-002. Les treize niveaux du document, les films et l’accueil sont inchangés, avec une sortie de jeu identique avant et après archivage.

## Assumptions

Le modèle de nouveau projet conserve son catalogue initial. Aucun déploiement demandé.
