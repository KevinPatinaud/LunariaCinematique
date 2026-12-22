# Scinder une cinématique et intercaler des fiches
Création le 22 décembre 2026 · Initiative commune split-cinematics · Studio

## Scénarios et vérification
### US1 — Choisir et modifier une coupure (P1)
Dans le storyboard, choisir le plan 12 sur 14, scinder avec Noisetier puis déplacer la coupure. La campagne et son aperçu montrent les deux plages et la fiche. L'annulation rétablit le montage précédent.
### US2 — Maîtriser les présentations (P1)
Une fiche placée librement remplace le déclenchement automatique de ce compagnon. Sans fiche, le jeu conserve son comportement.
### Cas limites
Dernier plan, plan retiré, film répété, fiche sans animation, fin de campagne entre segments, retour à l'accueil et reprise.

## Exigences
- FR-001 Conserver un film unique et deux segments non vides. Permettre une coupure sans fiche, déplaçable et réversible.
- FR-002 Insérer, déplacer et retirer une fiche dans le parcours. La découverte reste indépendante du combat.
- FR-003 Préserver le récit, la musique et la lecture intégrale depuis le carnet. Ne jamais valider une étape en erreur.
- FR-004 Conserver les textes français et le code anglais. Aucune URL concernée.

## Périmètre Lunaria
Film, plans et étapes du parcours. Voir docs/CONTRAT_STUDIO_GODOT.md du Studio et src/shared/game/types.ts (c7b7e48 et évolution locale), consommateur Godot b930085 et évolution locale. Du storyboard à la reprise du jeu. Aucun changement de dialogue, de média ni de sauvegarde historique. Les essais utilisent des copies.

## Critères de réussite
- SC-001 Sur les 14 plans de Noisetier, chaque plan est lu une seule fois et la présentation intervient une seule fois.
- SC-002 Avec Lierre la reprise après la fiche commence au plan 8. La relecture complète ignore la coupure.
- SC-003 Les projets sans coupure restent utilisables. Une référence invalide est signalée.

## Hypothèses
Les démonstrations disponibles sont celles de Noisetier, Lierre et Lavande.
