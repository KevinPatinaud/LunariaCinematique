# Mise en œuvre des corrections de pose

**28 novembre 2026** · [Spécification](spec.md)

## Parcours

Un formulaire réutilisé dans `PoseGenerationDialog.tsx` et `ImageTasks.tsx` recueille la correction sous la comparaison. Il ouvre la nouvelle tâche. L’action de nouvelle génération continue de lire la description et la référence choisie.

## Traitement et historique

Le pont Electron expose une correction par identifiant de tâche. `poseGenerations.ts` vérifie la bibliothèque et le résultat, puis enregistre une copie isolée du PNG en entrée de la nouvelle tâche. Le service de pose conserve la référence d’origine pour le dossier de sortie et confie le traitement à la file habituelle. Le générateur existant reçoit la pose à retoucher et les deux consignes, avec la priorité décrite dans [data-model.md](data-model.md). La relance réutilise la copie de la tâche.

## Constitution et validation

Le renderer passe par le preload. Le processus principal vérifie et écrit les médias. Les métadonnées de correction concernent l’historique du Studio et la provenance du PNG. Le flux d’affectation et la publication gardent le contrat illustré dans `docs/CONTRAT_STUDIO_GODOT.md`. Les tests utilisent un projet, une bibliothèque et un profil isolés. Les contrôles sont détaillés dans [quickstart.md](quickstart.md).
