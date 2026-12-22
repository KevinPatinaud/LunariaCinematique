# Plan · 048-infernal-cart

[Spécification](spec.md) · [Autre dépôt](../../../Lunaria/specs/048-infernal-cart/spec.md)

## Architecture et contrat

Le Studio possède la propriété facultative de combat rules.ram et les profils. Le jeu valide le contrat, utilise son horloge de simulation pour les déplacements, les impacts et les réceptions, et réserve le dessin à la présentation. Le modèle garde le nombre de passagères, la position du choc et la phase. Une reprise ne rejoue aucun impact. Les ressources de combat proviennent de la bibliothèque de Lunaria. Les niveaux et les sauvegardes réelles restent intacts.

## Exécution

Réutiliser le catalogue et l’éditeur de règles du Journal, compiler le projet, tester la validation et ne transférer que les changements concernés.

## Vérification

Consigner les preuves locales, les éventuels écarts existants et les limites dans validation.md. Aucun déploiement.
