import type { GameProject, LevelDefinition } from "./types.js";
import type { LogicAction } from "./logic.js";

// Keep the complete draft for Godot. This projection is only for comparing combats.
export function combatRevision(project: GameProject, level: LevelDefinition) {
  const {
    title, subtitle, tip, objectiveText, objectiveTextMode, location,
    terrainImage, restoredTerrainImage, ...battle
  } = level;
  const plants = project.balance.plants.filter(p => level.allowedPlants.includes(p.id));
  const enemies = new Set(level.waves.flatMap(w => w.groups.map(g => g.enemyId)));
  const add = (id?: string) => { if (id) enemies.add(id); };
  const spawns = (actions: LogicAction[]) => {
    for (const action of actions) if (action.type === "spawn") add(action.enemyId);
  };
  const behaviors = new Set<string>();
  const include = (id?: string) => {
    if (!id || behaviors.has(id)) return;
    behaviors.add(id);
    const behavior = project.logic?.behaviors.find(b => b.id === id);
    for (const phase of behavior?.phases ?? []) spawns(phase.onEnter);
  };
  add(level.invasiveFoci?.focusEnemyId);
  add(level.invasiveFoci?.reinforcementEnemyId);
  for (const event of level.events ?? []) spawns(event.actions);
  for (const plant of plants) include(plant.behaviorId);
  // Set iteration includes newly discovered reinforcements, even with cyclic rules.
  for (const id of enemies) {
    const enemy = project.balance.enemies.find(e => e.id === id);
    include(enemy?.behaviorId);
    add(enemy?.rules?.reinforcements?.enemyId);
    add(enemy?.rules?.pushing?.escortEnemyId);
  }
  const roster = project.balance.enemies.filter(e => enemies.has(e.id))
    .map(({ archived, name, visual, ...stats }) => stats);
  const position = (project.campaign?.steps ?? []).filter(s => s.kind === "level")
    .findIndex(s => s.levelId === level.id);
  // Shared effects, projectile mechanics and release markers can affect timing.
  return JSON.stringify([
    "combat-v2", project.schemaVersion, position, battle,
    plants.map(({ archived, name, description, personality, visual, ...stats }) => stats),
    roster, project.logic?.variables, project.logic?.behaviors.filter(b => behaviors.has(b.id)),
    project.combat, project.presentation, project.lunas,
  ]);
}
