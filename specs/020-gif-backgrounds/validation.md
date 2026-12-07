# Validation des décors GIF

## Vérifications du Studio

- `npm run build` a réussi, avec l’avertissement Vite sur la taille du module principal.
- `npm test` a compté 1 346 réussites et cinq tests de liens symboliques ignorés sous Windows. Les contrôles de validation et de publication GIF sont passés.
- Les six scénarios Electron de GIF, de JPG et de lecture sont passés. Le scénario GIF a aussi été rejoué avec succès sur la dernière compilation.
- Le contrôle de convergence couvre l’import du fichier intact, les rôles graphiques, le cadrage, l’horloge de lecture, la pause, le JPG fixe, ainsi que l’exclusion des films GIF de la publication Android lorsqu’ils sont inclus dans la campagne.

## Plan 04 de la cinématique « 10 »

Le projet d’auteur sauvegardé référence directement `Lunaria-pousse-01-apparition-au-quai-v2.gif` comme décor. Dans son dossier de bibliothèque, ce GIF est le seul fichier. Les trois PNG intermédiaires ont été retirés après sauvegarde. Les empreintes SHA-256 du fichier source et de la copie sont identiques. Le GIF conserve ses 72 images et ses 3,56 secondes. Les trois premiers plans ont été comparés avant et après intégration.

Le Studio Windows recompilé a été relancé sur le projet d’auteur. Le plan 04 s’est affiché dans l’éditeur et en lecture à 3 secondes. Le Studio a affiché le projet enregistré, sans alerte sur ce plan.
