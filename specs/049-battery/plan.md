# Plan · 049-battery

[Spécification](spec.md) · [Autre dépôt](../../../Lunaria/specs/049-battery/spec.md)

## Architecture et contrat

Conformément à docs/CONTRAT_STUDIO_GODOT.md du Studio, définir la règle facultative de décharge dans les types et le schéma Studio. Ajouter l’ennemi et son profil au catalogue initial, au document d’auteur puis au catalogue du jeu à partir de la compilation. Préserver les modifications du Chariot et les médias déjà utilisés. La bibliothèque et sa copie embarquée conservent le PNG approuvé.

## Exécution et vérification

Pour la pluie, les multiplicateurs de combat sont fixés dans les règles de Godot. Évaluer la météo au moment du tir et de la destruction, puis transmettre ces valeurs aux effets visuels. Doubler le carré du rayon configuré dans le Studio. Vérifier la lisibilité en mouvement réduit et la reprise en pleine charge. Aucun nouveau champ de publication ou de sauvegarde.

L’attaque ordinaire utilise la capacité instantanée `ab_battery_arc` et le marqueur de tir du profil de la Pile. Le ciblage et la cadence sont définis dans le Studio. Après validation de la cible, Godot transmet sa position à la traînée lumineuse. Le son et l’arc utilisent le même déclenchement. La règle `discharge` conserve sa fonction de décharge à la destruction.

Utiliser le retrait unique des ennemis, les protections et l’horloge de combat de Godot. Le rendu articule les ressorts, la cape et le corps séparément, sans déclencher de dégâts. Tester la publication d’une vague de test, la persistance, le rayon, les pertes et une capture en jeu. Utiliser des profils isolés. Consigner les résultats et limites dans validation.md. Interfaces en français et code en anglais.
