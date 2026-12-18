# Validation de Lumière douce

18 décembre 2026 · [Périmètre](spec.md) · [Plan](plan.md)

## US1 · Cadrage et génération

La référence de composition du Studio et le décor initial de La serre assiégée ont la même empreinte SHA-256 que l’image retenue, `130a2668b2f49fc96398d5620e64926327251e24ce6514ad1923a0ef4371c619`. Chaque niveau du parcours retrouve le fond du dernier plan illustré de sa cinématique précédente. Le guide de placement est centré sur les cinq allées. L’aperçu permet de vérifier le recadrage en quatre formats.

Le Studio a passé la compilation et les contrôles de types. La suite npm compte 1 413 réussites, 5 tests ignorés et aucun échec. Les huit scénarios Electron de terrain et de suivi des tâches ont réussi avec des images de test déterministes. Les illustrations de campagne ont été produites avec ImageGen à partir des décors et du modèle retenu, puis intégrées avec les outils de publication du Studio. Aucun appel en production aux fournisseurs depuis la fenêtre Electron pendant ces tests.

## US2 · Dépollution et publication locale

Les 11 niveaux de la campagne ont chacun deux PNG opaques distincts. La version dépolluée des niveaux 1, 3, 6 et 10 a été ajustée d’un pixel en largeur pour correspondre à la version initiale. Vérification des dimensions, des empreintes de la bibliothèque et des copies du jeu, et de la présence des 22 fichiers d’import. Chaque document de campagne diffère de sa sauvegarde uniquement sur les 22 références de terrain. Les anciens médias restent disponibles.

Le contrôle d’architecture, les 159 tests Node du jeu, les 90 contrôles de terrain_cleanup_smoke et les 27 contrôles de cinematics/integration_smoke ont réussi.

## Inspection dans Godot

88 captures du jeu sous Windows avec un profil isolé. Pour chacun des onze niveaux, comparaison de l’ancien terrain, du nouvel état initial, du nettoyage à 50 % et du terrain dépollué en 1 280 × 591. Vérification des 40 cases en mode plantation en 1 280 × 591, 1 600 × 720, 1 280 × 720 et 1 024 × 768.

Le contrôle de contraste signale trois zones dans les deux états. Il s’agit des abords de l’établi à droite au niveau 1, des racines à droite au niveau 2 et de la fontaine à gauche au niveau 10. Les détails restent hors des cases de plantation. Six captures complémentaires avec un ennemi placé à ces extrémités ont permis de vérifier sa lisibilité. Le comparateur local a chargé ses 88 vues et les 22 illustrations dans Chromium.

Les cadrages mobiles ont été simulés dans Godot sur ordinateur. Aucune vérification sur appareil Android physique.
