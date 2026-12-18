# Fiabilité du calibrage des combats

Demande du 18 décembre 2026 · Lunaria Studio · Point 2 de l’audit

## Scénarios prioritaires

### US1 · Lire une estimation sans ambiguïté (P1)

L’auteur qui ouvre le niveau 2 veut comprendre la pression du départ et la difficulté observée. Sans mesure, il voit les arrivées prévues et sa cible. Une fois les combats joués, il identifie les réussites, les limites de l’échantillon et les raisons de l’écart à sa cible. Il peut distinguer deux tirages qui conduisent à des paliers différents.

### US2 · Retrouver un résultat fiable (P1)

L’auteur revient sur un combat déjà mesuré. Il retrouve le résultat pertinent sans relancer les mêmes combats. Une modification du combat ou du simulateur empêche de réutiliser une ancienne mesure. Une analyse interrompue ou un fichier illisible ne doit ni écraser un résultat valide ni empêcher une nouvelle analyse.

### US3 · Contrôler tout le parcours (P1)

L’auteur peut comparer chaque niveau jouable avec les mêmes stratégies et tirages, repérer les écarts et choisir les essais humains à mener. La campagne et ses contenus restent intacts.

## Exigences fonctionnelles

- FR-001 · Séparer pression programmée, difficulté cible, simulation et ressenti humain. Aucun palier ni écart à la cible déduit du nombre d’ennemis seul.
- FR-002 · Distinguer une première tendance d’une estimation répétée. Signaler les tirages divergents, les absences de victoire et les essais principaux incomplets. Une comparaison avec ou sans plante ne modifie pas le palier.
- FR-003 · Retrouver localement une mesure vérifiée pour le même brouillon et le même simulateur. Écarter les mesures périmées, corrompues ou annulées.
- FR-004 · Documenter les résultats des combats du parcours dans leur ordre actuel et les limites de la simulation.

## Périmètre et cas limites

Le Studio est seul concerné. Le code et les identifiants sont en anglais, les libellés en français. Aucune URL, règle du jeu, donnée d’auteur, sauvegarde ou publication à modifier. Les deux niveaux archivés ne font pas partie du parcours. Le premier combat est mesuré sans son tutoriel. Les variantes restent soumises à une application explicite.

## Critères de réussite

- SC-001 · Zéro palier de difficulté avant simulation, y compris au niveau 2. La cible reste stable.
- SC-002 · La mesure d’un combat identique survit à la réouverture. Modifier le combat ou le moteur invalide sa réutilisation.
- SC-003 · Les onze niveaux sont contrôlés sur cinq stratégies et trois tirages, avec les écarts et éventuelles limites signalés individuellement.
- SC-004 · La campagne source garde la même empreinte. Les tests de calibrage, de compilation et d’interface passent.
