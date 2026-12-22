import type {EnemyDefinition, GameProject} from "./types.js";
import type {AbilityDefinition} from "./combat.js";
import {DEFAULT_ABILITY_PRESENTATION, IDENTITY, type AnimationDefinition, type AnimationProfile,
  type SoundDefinition, type VfxDefinition} from "../presentation/types.js";

export const BATTERY_ZAP: SoundDefinition = {
  id: "sound_battery_arc", name: "Crépitement de la Pile", asset: "library://combat/audio/battery_arc.wav",
  bus: "sfx", volume: .36, loop: false, pitchVariation: .06, maxInstances: 4,
};
export const BATTERY_ARC: VfxDefinition = {
  id: "vfx_battery_arc", name: "Arc de la Pile", preset: "trail", duration: .24, size: 12,
  color: "#47d8ff", intensity: 1, quantity: 10, asset: "", attach: "launch", maxInstances: 24,
};
export const BATTERY_SPARK: VfxDefinition = {
  id: "vfx_battery_spark", name: "Étincelles de la Pile", preset: "impact", duration: .23, size: 24,
  color: "#87edff", intensity: 1, quantity: 7, asset: "", attach: "center", maxInstances: 24,
};
export const BATTERY_ATTACK: AbilityDefinition = {
  id: "ab_battery_arc", name: "Arc électrique",
  description: "La Pile charge sa fissure puis envoie une courte décharge au compagnon le plus proche de son allée.",
  delivery: "instant", projectileId: "", target: "opponent", selection: "one", priority: "nearest",
  rangeSource: "species", range: 1.1, rowRadius: 0, cooldownSource: "fixed", cooldown: 1, initialDelay: 0,
  effects: ["fx_attack"], mechanics: {},
  presentation: {
    ...structuredClone(DEFAULT_ABILITY_PRESENTATION),
    releaseCue: {soundId: BATTERY_ZAP.id, vfxId: BATTERY_ARC.id, attach: "launch"},
    impact: {soundId: "", vfxId: BATTERY_SPARK.id, attach: "center"},
  },
};

const anchor = {x: .355, y: .972};
export const BATTERY: EnemyDefinition = {
  id: "battery", name: "La Pile", hp: 185, speed: .38, attack: 16, reward: 12, reach: BATTERY_ATTACK.range,
  damage_type: "physical", armor: 0, resistances: {physical: 0, piercing: 0, toxic: 0}, special_damage: 0,
  ability_ids: [BATTERY_ATTACK.id], behaviorId: "ai_ground", animationProfileId: "profile_battery",
  rules: {
    spawn: {mode: "arrival", x: 8.45}, blocksEnemies: false, blocksPlanting: false,
    contact: "solid", boss: false, discharge: {radius: 1.5, damage: 45},
  },
  visual: {
    sprite: {asset: "library://03_enemies/battery/battery.png", anchor},
    width: 132, height: 99, baseline: 34, mirror: false, tint: "#ffffff",
    note: "Lance de petits arcs électriques sur un compagnon de son allée. À sa destruction, la Pile frappe tous les compagnons proches, même sur les allées voisines. Espacez vos compagnons.",
  },
};

function clip(slot: string, name: string, preset: AnimationDefinition["motion"]["preset"],
              duration: number, amplitude: number, loop = false): AnimationDefinition {
  return {
    id: "battery_" + slot, name: "Pile — " + name, ownerSpeciesId: BATTERY.id,
    kind: "procedural", frames: [], duration, loop, anchor: {...anchor}, transform: {...IDENTITY},
    motion: {preset, amplitude, period: duration},
    attachments: [
      {id: "center", x: .355, y: .46}, {id: "feet", ...anchor},
      {id: "head", x: .32, y: .21}, {id: "launch", x: slot === "attack" ? .43 : .16, y: .58},
    ],
    markers: slot === "attack" ? [{id: "battery_arc_release", at: .34, type: "release", ref: "", attach: "launch"}] : [],
  };
}

export const BATTERY_ANIMATIONS = [
  clip("idle", "sur ses ressorts", "breath", 1.4, .45, true),
  clip("move", "petits bonds", "bounce", .72, .8, true),
  clip("attack", "arc électrique", "pulse", .8, .55),
  clip("hit", "compression", "shake", .16, .6),
  clip("spawn", "arrivée", "fade_in", .24, 1),
  clip("death", "décharge", "fade_out", .56, 1),
];
export const BATTERY_PROFILE: AnimationProfile = {
  id: "profile_battery", name: "Profil de la Pile", events: [],
  slots: BATTERY_ANIMATIONS.map(a => ({slot: a.id.slice("battery_".length), animationId: a.id})),
};

export function installBattery(project: GameProject): void {
  if (project.combat && !project.combat.abilities.some(a => a.id === BATTERY_ATTACK.id))
    project.combat.abilities.push(structuredClone(BATTERY_ATTACK));
  if (!project.balance.enemies.some(e => e.id === BATTERY.id))
    project.balance.enemies.push(structuredClone(BATTERY));
  if (!project.presentation) return;
  if (!project.presentation.audio.some(a => a.id === BATTERY_ZAP.id))
    project.presentation.audio.push(structuredClone(BATTERY_ZAP));
  for (const effect of [BATTERY_ARC, BATTERY_SPARK])
    if (!project.presentation.vfx.some(v => v.id === effect.id))
      project.presentation.vfx.push(structuredClone(effect));
  for (const clip of BATTERY_ANIMATIONS)
    if (!project.presentation.animations.some(a => a.id === clip.id))
      project.presentation.animations.push(structuredClone(clip));
  if (!project.presentation.profiles.some(p => p.id === BATTERY_PROFILE.id))
    project.presentation.profiles.push(structuredClone(BATTERY_PROFILE));
}
