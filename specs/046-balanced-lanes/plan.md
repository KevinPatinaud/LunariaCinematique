# Plan · LUNARIA-BALANCED-LANES
[Spécification](spec.md) · 21 décembre 2026
## Contexte et structure
src/renderer/game/WaveEditor.tsx et src/shared/game/balancedLanes.ts. React et TypeScript. Garder waveSchedule intact et dériver un tirage illustratif stable.
## Constitution et impact
Respect des frontières de docs/ARCHITECTURE.md. Le Studio conserve lane = -1 dans les projets et publications. Godot calcule et sauvegarde les allées concrètes. Schéma, médias et format de partie inchangés. Aucun besoin de synchroniser les modules techniques si les imports existants ne changent pas.
## Validation
npm run typecheck, tests du planning, build et scénario Electron. Vérifier la sémantique commune avec C:/dev/Lunaria/specs/042-balanced-lanes/spec.md sur copies isolées.
