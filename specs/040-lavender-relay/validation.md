# Vérification du 19 décembre 2026 · lavender-relay
Studio 2318980 et jeu ff2d654 avec leurs modifications locales. Voir aussi la [vérification dans le jeu](../../../Lunaria/specs/038-lavender-relay/validation.md).

## Création et simulation
Le modèle des nouveaux projets comportait encore une attaque de zone. La création partage maintenant avec les valeurs de combat par défaut la capacité et son effet périodique. La campagne et son catalogue portent les quatre mêmes entrées de gameplay et de présentation, ainsi que le profil de Lavande. La comparaison automatisée des cinq objets entre le modèle neuf, le document auteur et le catalogue a réussi. Le schéma reste inchangé.

L’aperçu prend une cible à mi-vie pour rendre les soins visibles. Il calcule la quantité, la moyenne par cycle et le décalage souhaité depuis les réglages. Le bouton de test passe par prepareCapabilityWorkshop. Le moteur Godot permet d’ajouter ou de retirer des Lavandes autour de la cible. Un essai avec un nouveau projet du Studio compilé et le moteur 4.7.2 a montré Rose à 209 sur 400 PV après le premier soin.

## Contrôles
- npm test sous Node 22.18.0, 1 414 tests réussis, 5 ignorés et aucun échec. La première exécution a signalé une animation personnelle supplémentaire. Le contrôle vérifie désormais les 42 animations et le propriétaire de lavender_mist.
- npm run build, dont la vérification des types, réussi. Avertissement de taille du paquet renderer.
- npm run test:e2e:built avec les scénarios lavender-relay.spec.ts et ivy-attack.spec.ts, réussis dans Electron sur des profils temporaires. La fiche de Lavande présente quatre soins et le fichier enregistré contient les valeurs attendues.
- Dans capabilities.spec.ts, deux scénarios réussis et un échec indépendant. Le test de duplication filtre sur « Crosse » avant de chercher « Étreinte de lierre ». Une copie temporaire filtrée sur le nom réel a réussi. Le test original reste inchangé.
- Le contrôle scripts/sync-game-contract.mjs --check relève après intégration exactement les mêmes écarts qu’avant. Huit fichiers absents concernent le calibrage, l’analyse tactique et les notes Play. Les trois différences portent sur types.js, cinematicAudio.js et le manifeste. Les quatre sorties générées propres à cette modification sont identiques dans les deux dépôts.
- git diff --check réussi. Aucune publication, modification de niveau ou validation sur téléphone.

## Bilan
FR-001 à FR-004 et SC-001 à SC-002 vérifiés sur le modèle, le document courant et le moteur. Aucun défaut de Lavande observé dans ce périmètre.
