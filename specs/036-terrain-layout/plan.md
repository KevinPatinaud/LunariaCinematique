# Plan — Studio
Initiative terrain-layout · Jeu, specs/035-terrain-layout · 17 décembre 2026

## Approche
Suivre les définitions de game/presentation/battle/board_layout.gd et world_art.gd. Le Studio partage la géométrie entre le guide de génération et le contrôle visuel, en tenant compte du centrage et du recadrage. Le processus principal conserve la gestion des médias. Le moteur de combat reste inchangé.

## Contrat et constitution
Pas de nouveau champ, dépendance ou changement du format de sauvegarde. Références library:// et validation du Studio conservées. Respect des frontières de docs/ARCHITECTURE.md, sources distinctes des sorties et profils de test isolés. Conserver les modifications non liées. L’auteur garde le choix de l’image, y compris en l’absence de film. Aucun changement de règles, de diffusion externe ni de prise en charge des anciens formats.

## Validation
Contrôler le Studio par tests TypeScript, build et scénario Electron. Vérifier les références compilées, empreintes et rendus Godot en début, transition et fin de nettoyage. Consigner limites et résultats dans validation.md.
