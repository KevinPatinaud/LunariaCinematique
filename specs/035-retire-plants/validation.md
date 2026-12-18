# Validation du retrait dans le Studio · 17 décembre 2026

Initiative retire-plants-20261217 · [Jeu](C:/dev/Lunaria/specs/034-retire-plants/validation.md)

## Contrat et interface

- FR-01. Le schéma, le modèle, les capacités et les profils ne proposent plus Aloès ni Lotus. Le modèle d’un nouveau document comprend 26 espèces, dont Lavande et Scindapsus. Le projet d’auteur courant en utilise 25. Les fichiers d’auteur plus anciens qui utilisent ces deux identifiants doivent être adaptés avant validation.
- FR-02. Le compilateur produit les 11 niveaux jouables et conserve les autres plantes, les 26 étapes et les films. Les projets historiques restent archivés, y compris les données de départ des tests, adaptées à la lecture par currentPlants.ts.
- FR-03. Les cinq images sources restent intactes dans la bibliothèque. Le paquet Godot exclut les copies de combat des deux espèces.

## Vérifications

- npm run schema et npm run build réussissent, contrôle de types compris.
- Compilation isolée de tsconfig.tests.json puis exécution des trois fichiers de tests de combat, d’édition du jeu et de présentation. 234 réussites sur 235, un test de liens symboliques ignoré sous Windows. Vérification ciblée, sans relancer la suite Studio complète.
- Electron sur la compilation locale, scénario « compact tools » de friendly-workflow.spec.ts réussi. Vérification de l’absence des deux entrées dans la recherche et du résultat pour Séquoia.
- Synchronisation de contrôle dans un répertoire isolé réussie pour 67 modules, 42 alias et 14 extensions. Le schéma et les quatre modules générés pour cette demande correspondent au jeu à l’octet près.
- Le contrôle intégral de la copie Godot avait aussi signalé huit fichiers absents liés au calibrage et à la livraison et deux divergences dans types.js et sync-manifest.json. Ces écarts hors périmètre restent en place afin de respecter les modifications en cours. Aucune synchronisation intégrale vers le dépôt du jeu.

## Bilan

Les trois exigences du retrait sont vérifiées dans les deux dépôts. Les principes de séparation du contrat, de la publication et de la lecture dans le moteur sont respectés. Aucun changement de récit ou de sauvegarde. Aucun déploiement.