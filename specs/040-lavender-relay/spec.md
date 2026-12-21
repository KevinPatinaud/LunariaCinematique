# Relais de Lavande · création et aperçu
19 décembre 2026 · Initiative commune lavender-relay · Godot 038-lavender-relay

## User Scenarios & Testing
### US1 – Préparer une Lavande soigneuse (P1)
Un auteur crée un projet, choisit Lavande et vérifie les quatre soins ainsi que la règle du relais. Le projet de campagne existant doit publier la même capacité.
### US2 – Conserver les choix de campagne (P1)
Le test du niveau et le calibrage utilisent le moteur du jeu avec les valeurs du document.
### Edge Cases
Blessure absente, soins interrompus ou superposés, compost, disparition, pause et reprise. Aucun changement de rythme des groupes indépendants.

## Requirements
- FR-001 · Soigner les blessés des huit cases voisines, hors lanceuse, de 9 PV par seconde pendant 4 s, avec un cycle de 6 s.
- FR-002 · Relais automatique local, préférence de 3 s pour deux sources, ajustement exceptionnel des anciennes uniquement si utile après émission effective. Aucun cumul ni remise à zéro du prochain soin.
- FR-003 · Respecter le compost, conserver une brume libérée et ne jamais raccourcir la récupération par une réorganisation.
- FR-004 · Présenter la règle en français, conserver les missions et les autres compagnons. Code et commentaires techniques en anglais.

## Périmètre Lunaria
Studio · modèles, aperçu, projet auteur et compilation. Référence commune dans docs/CONTRAT_STUDIO_GODOT.md du Studio. Pas de nouvelle mission, migration ni diffusion.

## Success Criteria
- SC-001 · Un cycle complet rend 36 PV au maximum. Deux brumes en relais couvrent 6 secondes sur 6 pour une cible continuellement blessée, sans dépasser 9 PV/s.
- SC-002 · Aperçu à quatre paliers de 9 PV sur une cible blessée. Concordance des valeurs entre création, auteur et jeu.

## Assumptions
Le soin est attribué au moment de la libération. Les états de campagne et médias existants restent en place.