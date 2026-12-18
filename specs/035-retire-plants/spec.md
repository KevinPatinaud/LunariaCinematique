# Retrait d’Aloès et Lotus dans le Studio
17 décembre 2026 · Initiative retire-plants-20261217 · [Autre dépôt](C:/dev/Lunaria/specs/034-retire-plants/spec.md)
## User Scenarios & Testing
### US1 – Jouer et créer sans Aloès ni Lotus (P1)
Un joueur consulte l’herbier. L’auteur ouvre le projet ou crée un document. Les deux anciennes soigneuses sont absentes des choix et des profils. Lavande reste accessible.
### Edge Cases
Les anciennes illustrations et esquisses demeurent dans la bibliothèque. Scindapsus reste disponible dans un nouveau projet Studio.
## Requirements
### Functional Requirements
- FR-01. Retirer les deux espèces, leurs capacités et leurs profils des catalogues actifs, des choix de mission et des silhouettes.
- FR-02. Préserver tous les autres personnages, les missions et les films.
- FR-03. Conserver les sources graphiques à l’identique et exclure les sprites de jeu retirés des paquets.
### Exigence transversale obligatoire
Limiter le changement aux deux espèces. Respecter les changements locaux existants et utiliser des essais isolés.
### Key Entities
Espèce, capacité, profil, sprite et niveau.
## Périmètre Lunaria
Catalogue réel du jeu, modèle d’édition, schémas et tests. Aucun changement du récit.
## Success Criteria
### Measurable Outcomes
Les 25 plantes du jeu, les 26 du modèle d’édition, les 11 niveaux existants et cinq illustrations sources sont vérifiables. Aucune référence active aux deux personnages.
## Assumptions
Les documents historiques sont distincts du projet courant.