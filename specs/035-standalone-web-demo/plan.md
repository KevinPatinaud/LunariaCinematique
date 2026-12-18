# Plan de séparation

17 décembre 2026 · [Spécification](spec.md) · `standalone-web-demo`

## Contexte

Studio 681bdf1 avec modifications locales de publication Google Play et de prévisualisation. Electron, React, TypeScript, Node 22. Site bcb77ae avec la nouvelle page de démo locale. Le précédent export Godot 4.7.2 date du 16 novembre. Son catalogue a été comparé octet par octet à la copie de travail correspondante.

## Architecture et constitution

- [x] Conserver la responsabilité du parcours de livraison dans `ProjectDelivery.ts` et du disque dans le processus principal, conformément à `docs/ARCHITECTURE.md`. Supprimer uniquement la route Web du menu jusqu'au service.
- [x] Distinguer les sources du site de son paquet public. Figer les sources et médias réellement utilisés dans `LunariaWebsite/godot-demo/`. Construire dans une copie temporaire. Refuser l'ancienne source externe et contrôler l'identité de la mission avant installation.
- [x] Aucun changement dans le contrat de publication Studio vers Android ou les sauvegardes. Les copies de travail, profils et exports de test sont isolés. Conserver les changements locaux, les URL et le français de l’interface. Les nouveaux identifiants sont en anglais.

## Effet sur le parcours

| Étape | Modification | Contrôle |
| --- | --- | --- |
| Édition et enregistrement | Aucun changement du projet | Tests de livraison |
| Types et validation | Retirer uniquement l’opération Web de l’interface interne | Compilation |
| Publication | Supprimer le service Electron Web, préserver la campagne | Scénario Electron |
| Lecture | Godot Web utilise une mission propre au site | Export isolé et navigateur |
| Sauvegarde | Aucune migration | Absence de modification du jeu |

## Vérifications

Voir [le protocole](quickstart.md) et `validation.md`. La référence de l’export autonome est `LunariaWebsite/docs/DEMO_GODOT_WEB.md`.
