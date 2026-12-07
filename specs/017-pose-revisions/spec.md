# Corriger une pose générée

**Créé le 28 novembre 2026**

## Scénario

L’auteur constate que Radis regarde trop bas. Sous la proposition, il décrit le changement voulu puis relance la génération. Le résultat est comparé à la pose qui a servi de base. L’auteur peut corriger le résultat à son tour, valider une des versions ou retrouver une version précédente dans « Tâches et résultats ».

## Exigences

- **FR-001** La correction est accessible sur une proposition prête ou déjà ajoutée à la bibliothèque, dans le formulaire et dans l’historique des tâches.
- **FR-002** La nouvelle génération reprend l’image proposée, la demande initiale comme contexte et la nouvelle consigne comme changement prioritaire. Le fournisseur et le modèle de la proposition servent à la correction.
- **FR-003** Chaque correction crée une nouvelle proposition. Les versions précédentes restent consultables et peuvent toujours être utilisées.
- **FR-004** Une correction peut être annulée ou relancée via la file existante. Une correction enregistrée reste autonome après redémarrage, même si sa proposition parente est retirée de l’historique.
- **FR-005** L’auteur choisit explicitement quand importer ou affecter un résultat. Les mécanismes habituels d’affectation s’appliquent à chaque proposition.

## Périmètre Lunaria

Le parcours relève du Studio et de son historique local. Il aboutit au même média PNG et à la même affectation que la génération initiale. Le projet d’auteur et le lecteur Godot utilisent les références de média existantes.

## Critères de réception

- **SC-001** Depuis un résultat prêt, saisir seulement « Remonte un peu le regard » et retrouver deux propositions distinctes.
- **SC-002** Depuis l’historique, corriger la deuxième proposition et vérifier que l’aperçu de référence correspond à cette deuxième version.
- **SC-003** Après redémarrage, reprendre une correction annulée et valider son résultat sur le personnage d’origine.
