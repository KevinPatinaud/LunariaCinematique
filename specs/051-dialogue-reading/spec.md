# Lecture des dialogues pendant l’écriture

23 décembre 2026 · Initiative commune `dialogue-reading` · Studio · [Autre dépôt](../../../Lunaria/specs/052-dialogue-reading/spec.md)

## Scénarios et vérification

### US1 — Lire à mesure que le texte apparaît (P1)

L’auteur voit une durée cohérente entre l’inspecteur, la frise, la lecture automatique et le jeu.

1. Quand une phrase apparaît en 3,375 s pour 6,5 s de lecture, la bulle se ferme à 6,5 s.
2. Quand l’écriture prend 4,375 s pour 3,5 s de lecture, le texte complet reste lisible 1,5 s.

### Cas limites

Le délai avant écriture ne permet pas de lire. Les changements de mode, la pause, les fondus et les durées minimales de plan gardent leur fonctionnement.

## Exigences

- FR-001 — En automatique, déduire le temps d’écriture lettre par lettre ou mot par mot du temps de lecture réglé. Conserver au moins 1,5 s après l’écriture.
- FR-002 — Préserver les autres apparitions, la lecture manuelle, les réglages et le contenu de tous les films.
- FR-003 — Indiquer dans l’inspecteur quand le temps de lecture inclut l’écriture.

Le code reste en anglais et les libellés en français.

## Périmètre Lunaria

Contrat du Studio dans `docs/CONTRAT_STUDIO_GODOT.md` et `docs/FORMAT.md`. Bases locales du Studio `09177a2` et du jeu `d4ee601`. Seule la lecture change. Aucun changement de format, média, sauvegarde ou publication.

## Critères de réussite

- SC-001 — Sur les sept plans du montage d’auteur de « Une épine de plus », les plans 2 et 3 durent chacun 6,9 s à l’arrondi au dixième. Dans le montage du jeu à six plans, le plan 3 dure 6,3 s car il se termine sans le fondu de 0,6 s.
- SC-002 — Comparer les deux lecteurs sur tous les films d’auteur et du jeu sans modifier les fichiers.

## Hypothèse

L’écriture progressive inclut l’affichage mot par mot. Les effets instantanés et les fondus conservent leur rythme.
