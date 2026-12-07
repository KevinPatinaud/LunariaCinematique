# Décors GIF dans le Studio

**Créé le** 5 décembre 2026  
**Périmètre** Édition et lecture des cinématiques dans le Studio

## Scénarios de validation

### P1 — Utiliser un GIF d’origine comme décor

L’auteur choisit un GIF dans la bibliothèque de décors ou l’importe. Lorsqu’il l’applique à un plan, le projet enregistre une référence au fichier GIF. Après sauvegarde et réouverture, la lecture démarre avec la première image du GIF et respecte ses durées et sa répétition. La pause immobilise le décor et le redémarrage revient au début. En composition, la première image permet le placement des autres éléments.

Le plan 04 de la cinématique « 10 » utilise directement le GIF de la pousse à la fenêtre et dure 3,56 s. Le fichier d’origine est copié dans la bibliothèque avec ses octets intacts. Le montage intermédiaire est retiré de ce plan et du catalogue quand il n’a plus d’usage.

### P2 — Exporter et repérer une limite de publication

L’export JPG d’un plan GIF présente sa première image. Une cinématique de réserve peut contenir un GIF pendant l’édition de la campagne. Si elle doit être incluse dans une publication Godot, la vérification indique le titre et le plan concerné, car cette version du jeu ne décode pas ce format.

Un GIF absent ou illisible produit un message dans le Studio. Un GIF à une seule image reste visible. Les rôles existants d’acteur, bulle et décor fixe conservent leurs formats.

## Exigences

- FR-001. Le GIF est sélectionnable comme décor de plan depuis la bibliothèque et depuis l’import local.
- FR-002. L’aperçu utilise l’horloge du plan et respecte cadrage, pause, reprise et redémarrage.
- FR-003. Le document d’auteur conserve une référence `library://` au GIF original. Le rendu ne crée aucun média intermédiaire dans la bibliothèque.
- FR-004. L’export JPG capture la première image. La vérification de publication protège uniquement les films inclus dans la campagne.
- FR-005. Les messages destinés à l’auteur sont en français. Le code est en anglais.

## Périmètre Lunaria

Le Studio possède le lecteur de composition, l’import et la validation d’auteur. Le fichier `lunaria.game.json` conserve la structure existante de `background.asset`. Le contrat publié et les lecteurs Godot restent à leur version actuelle. Voir `docs/CONTRAT_STUDIO_GODOT.md`.

## Critères de réussite

- SC-001. Un scénario Electron vérifie le GIF stocké, l’évolution des images dans le plan, ainsi que l’immobilité en pause et la reprise.
- SC-002. Le GIF original de la cinématique « 10 » garde la même empreinte dans la bibliothèque. Le plan 04 s’ouvre et se lit dans le Studio.
- SC-003. Les essais couvrent un fond fixe, la capture JPG et la limite de publication.
