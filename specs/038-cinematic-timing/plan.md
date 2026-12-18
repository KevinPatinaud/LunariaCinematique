# Plan · Durées

Réutiliser le passage d’un événement au suivant du lecteur TypeScript. Relever les fins de plans sans simuler image par image. Conserver les secondes précises, puis arrondir uniquement dans l’interface.

## Constitution et structure

La logique partagée reste dans src/shared/playback.ts, cinematicAudio.ts et balanceAudit.ts. Le rendu React utilise la même mesure dans CinematicWorkspace, StoryboardStrip, Inspector, CinematicsBrowser et BalanceAuditView. Maintenir les frontières de docs/ARCHITECTURE.md. Aucun changement de schéma, IPC, publication ou consommateur Godot. Aucune dépendance ni modification des médias.

## Vérification

Comparer aux lectures à pas fixe, contrôler les totaux et les changements de durée sous Electron sur des données isolées. Vérifier compilation, tests partagés et suites d’interface concernées.
