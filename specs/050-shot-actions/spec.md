# Actions sur les vignettes de plans
22 décembre 2026 · Studio

## Scénarios et vérification
### US1 — Agir sur un plan au clic droit (P1)
L’auteur sélectionne les plans au clic gauche. Le clic droit ouvre les actions de la vignette visée, même si elle était déjà sélectionnée.
1. Depuis le plan 3, faire un clic droit sur le plan 1, demander une copie puis la valider. La copie suit le plan 1 et devient la sélection courante.
2. Demander la suppression, la refuser puis la confirmer au second essai. Seul le plan visé disparaît et l’annulation le rétablit.
3. Fermer le menu par Échap ou en cliquant ailleurs. Le contenu reste intact et la sélection est conservée.

### Cas limites
Préserver le plan unique, les coupures, la lecture et le glisser-déposer. Vérifier également une fenêtre étroite et le passage direct d’une vignette à l’autre.

## Exigences
- FR-001 Le clic gauche, Entrée et Espace sélectionnent la vignette sans ouvrir le menu. Seul le clic droit sélectionne le plan et ouvre le menu associé.
- FR-002 Dupliquer et Supprimer reprennent les choix, protections et confirmations de l’inspecteur. Les actions visent le plan entier même si un objet était sélectionné.
- FR-003 Proposer aussi de continuer le plan et de lire depuis celui-ci. Fermer le menu lors d’une action, d’une sortie ou d’un changement de contexte.
- FR-004 Conserver le déplacement des plans et désactiver les modifications pendant la lecture. Code en anglais et interface en français.

## Périmètre Lunaria
Édition locale dans le Studio, à partir de c7b7e48 et des modifications locales des coupures. Les plans et leur enregistrement gardent leur format actuel. Aucun changement de contrat Studio/Godot, de publication, d’URL, de média ou du projet d’auteur.

## Critères de réussite
- SC-001 Un seul clic droit donne accès aux quatre actions. Un clic gauche sur une vignette ferme tout menu de plan ouvert.
- SC-002 Le scénario Electron vérifie le nombre de plans et leur ordre après copie, refus, suppression et annulation.
- SC-003 Le menu tient dans une fenêtre de 1 000 × 800 et laisse les vignettes accessibles.

## Hypothèses
Les commandes complémentaires reprennent deux raccourcis du Studio. Les autres commandes restent en place.
