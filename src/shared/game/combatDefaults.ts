import {importCombatMechanics} from './combatMechanics.js';
import type { GameProject } from './types.js';
import type { CombatCatalog } from './combat.js';
export const LAVENDER_ABILITY:CombatCatalog['abilities'][number]={
  "id": "ab_lavender",
  "name": "Brume bienfaisante",
  "description": "Toutes les 6 s, Lavande rend 9 PV par seconde pendant 4 s aux plantes blessées des huit cases voisines. Les Lavandes se relaient automatiquement. Leurs soins ne se cumulent pas.",
  "delivery": "instant",
  "projectileId": "",
  "target": "ally",
  "selection": "all",
  "priority": "wounded",
  "rangeSource": "species",
  "range": 1,
  "rowRadius": 1,
  "cooldownSource": "species",
  "cooldown": 6,
  "initialDelay": 0.35,
  "effects": [
    "fx_lavender_mist"
  ],
  "presentation": {
    "slot": "attack",
    "release": "marker",
    "delay": 0,
    "fitCadence": true,
    "start": {
      "soundId": "",
      "vfxId": "",
      "attach": "launch"
    },
    "releaseCue": {
      "soundId": "",
      "vfxId": "",
      "attach": "launch"
    },
    "impact": {
      "soundId": "",
      "vfxId": "",
      "attach": "center"
    }
  },
  "mechanics": {},
  "excludeSelf": true
};
export const LAVENDER_MIST:CombatCatalog['effects'][number]={
  "id": "fx_lavender_mist",
  "name": "Brume bienfaisante",
  "description": "Rend 9 PV par seconde pendant 4 s. Une autre brume prolonge le soin sans le doubler ni retarder le prochain gain de PV.",
  "kind": "regeneration",
  "valueSource": "fixed",
  "amount": 9,
  "damageType": "inherit",
  "duration": 4,
  "tickInterval": 1
};
/** Import presets for authored V1.7 projects, not a runtime fallback. No saved game is converted. */
export const DEFAULT_COMBAT:CombatCatalog={
  "abilities": [
    {
      "id": "ab_basic_shot",
      "name": "Tir simple",
      "description": "Modèle partagé entre les espèces qui utilisent exactement la même attaque.",
      "delivery": "projectile",
      "projectileId": "proj_seed",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_root_shot",
      "name": "Tir enracinant",
      "description": "Modèle partagé entre les espèces qui utilisent exactement la même attaque.",
      "delivery": "projectile",
      "projectileId": "proj_seed",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack",
        "fx_root"
      ]
    },
    {
      "id": "ab_personal_regeneration",
      "name": "Régénération personnelle",
      "description": "Modèle partagé entre les espèces qui utilisent exactement la même attaque.",
      "delivery": "instant",
      "projectileId": "",
      "target": "self",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "fixed",
      "cooldown": 1,
      "initialDelay": 0,
      "effects": [
        "fx_regen"
      ]
    },
    {
      "id": "ab_ivy_binding",
      "name": "Étreinte de lierre",
      "description": "Enroule une liane qui ralentit et grignote la vie du pollueur. Il se libère après un délai aléatoire ; un coup d’une autre plante brise la liane et provoque une explosion autour de lui.",
      "delivery": "projectile",
      "projectileId": "proj_ivy_vine",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_ivy_impact",
        "fx_ivy_bind"
      ]
    },
    {
      "id": "ab_dandelion",
      "name": "Aigrettes éclaireuses",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_nettle",
      "name": "Garde urticante",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "opponent",
      "selection": "all",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack",
        "fx_poison_light"
      ]
    },
    {
      "id": "ab_piercing_shot",
      "name": "Tir traversant",
      "description": "Modèle partagé entre les espèces qui utilisent exactement la même attaque.",
      "delivery": "projectile",
      "projectileId": "proj_piercing",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_ally_protection",
      "name": "Protection alliée",
      "description": "Modèle partagé entre les espèces qui utilisent exactement la même attaque.",
      "delivery": "instant",
      "projectileId": "",
      "target": "ally",
      "selection": "all",
      "priority": "nearest",
      "rangeSource": "fixed",
      "range": 1.6,
      "rowRadius": 1,
      "cooldownSource": "fixed",
      "cooldown": 1,
      "initialDelay": 0,
      "effects": [
        "fx_protect"
      ]
    },
    {
      "id": "ab_papyrus",
      "name": "Réseau de rigoles",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "ally",
      "selection": "all",
      "priority": "wounded",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 2,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_repair",
        "fx_cleanse"
      ]
    },
    {
      "id": "ab_hibiscus",
      "name": "Appel du jardin",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_seed",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 1,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_hibiscus_aura",
      "name": "Aura de Hibiscus",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "ally",
      "selection": "all",
      "priority": "nearest",
      "rangeSource": "fixed",
      "range": 1.5,
      "rowRadius": 1,
      "cooldownSource": "fixed",
      "cooldown": 1,
      "initialDelay": 0,
      "effects": [
        "fx_boost"
      ]
    },
    structuredClone(LAVENDER_ABILITY),
    {
      "id": "ab_ginger",
      "name": "Racine explosive",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_splash",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_chrysanthemum",
      "name": "Signal des terrasses",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_seed",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_armor_break",
        "fx_attack",
        "fx_weaken"
      ]
    },
    {
      "id": "ab_coconut",
      "name": "Noix de vigie",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack",
        "fx_root"
      ]
    },
    {
      "id": "ab_pandanus",
      "name": "Attaches tressées",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "ally",
      "selection": "all",
      "priority": "wounded",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 1,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_repair",
        "fx_cleanse"
      ]
    },
    {
      "id": "ab_eucalyptus",
      "name": "Souffle argenté",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_splash",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 1,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack",
        "fx_weaken"
      ]
    },
    {
      "id": "ab_banksia",
      "name": "Réserve de demain",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_seed",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_reward",
        "fx_attack"
      ]
    },
    {
      "id": "ab_mushroom",
      "name": "Réseau vivant",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "opponent",
      "selection": "all",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 1,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack",
        "fx_poison"
      ]
    },
    {
      "id": "ab_sequoia_protection",
      "name": "Protection de Séquoia",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "ally",
      "selection": "all",
      "priority": "nearest",
      "rangeSource": "fixed",
      "range": 1.6,
      "rowRadius": 1,
      "cooldownSource": "fixed",
      "cooldown": 1,
      "initialDelay": 0,
      "effects": [
        "fx_protect_strong"
      ]
    },
    {
      "id": "ab_cactus",
      "name": "Mauvaise étreinte",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "opponent",
      "selection": "all",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_agave",
      "name": "Pointe de brèche",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_piercing",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_armor_break",
        "fx_attack"
      ]
    },
    {
      "id": "ab_dahlia",
      "name": "Accord des jardins",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_seed",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 2,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_dahlia_aura",
      "name": "Aura de Dahlia",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "ally",
      "selection": "all",
      "priority": "nearest",
      "rangeSource": "fixed",
      "range": 2.2,
      "rowRadius": 2,
      "cooldownSource": "fixed",
      "cooldown": 1,
      "initialDelay": 0,
      "effects": [
        "fx_boost"
      ]
    },
    {
      "id": "ab_passionflower",
      "name": "Passage secret",
      "description": "",
      "delivery": "projectile",
      "projectileId": "proj_seed",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "species",
      "cooldown": 1,
      "initialDelay": 0.35,
      "effects": [
        "fx_attack",
        "fx_root",
        "fx_weaken"
      ]
    },
    {
      "id": "ab_enemy_contact",
      "name": "Attaque de contact",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "fixed",
      "cooldown": 1,
      "initialDelay": 0,
      "effects": [
        "fx_attack"
      ]
    },
    {
      "id": "ab_jammer_pulse",
      "name": "Impulsion du brouilleur",
      "description": "",
      "delivery": "instant",
      "projectileId": "",
      "target": "opponent",
      "selection": "one",
      "priority": "nearest",
      "rangeSource": "species",
      "range": 5,
      "rowRadius": 0,
      "cooldownSource": "fixed",
      "cooldown": 6,
      "initialDelay": 3,
      "effects": [
        "fx_stun"
      ]
    },
    {
      "id": "ab_plaque_spit",
      "name": "Crachat de la Plaque",
      "description": "Tir toxique vers la plante la plus proche dans la même allée, à gauche ou à droite ; à distance égale, celle de droite est prioritaire.",
      "delivery": "projectile",
      "projectileId": "proj_plaque_slime",
      "target": "opponent",
      "allowBehind": true,
      "selection": "one",
      "priority": "nearest_right",
      "rangeSource": "species",
      "range": 8,
      "rowRadius": 0,
      "cooldownSource": "fixed",
      "cooldown": 2.7,
      "initialDelay": 1,
      "effects": [
        "fx_attack"
      ]
    }
  ],
  "effects": [
    structuredClone(LAVENDER_MIST),
    {
      "id": "fx_attack",
      "name": "Dégâts de l’espèce",
      "description": "",
      "kind": "damage",
      "valueSource": "attack",
      "amount": 1,
      "damageType": "inherit",
      "duration": 3,
      "tickInterval": 1
    },
    {
      "id": "fx_slow",
      "name": "Ralentissement de 45 %",
      "description": "",
      "kind": "slow",
      "valueSource": "fixed",
      "amount": 0.45,
      "damageType": "inherit",
      "duration": 3,
      "tickInterval": 1
    },
    {
      "id": "fx_root",
      "name": "Immobilisation",
      "description": "",
      "kind": "root",
      "valueSource": "fixed",
      "amount": 0,
      "damageType": "inherit",
      "duration": 1,
      "tickInterval": 1
    },
    {
      "id": "fx_weaken",
      "name": "Attaque réduite de 35 %",
      "description": "",
      "kind": "weaken",
      "valueSource": "fixed",
      "amount": 0.35,
      "damageType": "inherit",
      "duration": 4,
      "tickInterval": 1
    },
    {
      "id": "fx_armor_break",
      "name": "Armure neutralisée",
      "description": "",
      "kind": "armor_break",
      "valueSource": "fixed",
      "amount": 0,
      "damageType": "inherit",
      "duration": 4,
      "tickInterval": 1
    },
    {
      "id": "fx_poison",
      "name": "Poison (7 PV par seconde × puissance)",
      "description": "",
      "kind": "poison",
      "valueSource": "strength",
      "amount": 7,
      "damageType": "toxic",
      "duration": 3.5,
      "tickInterval": 1
    },
    {
      "id": "fx_poison_light",
      "name": "Poison (4 PV par seconde × puissance)",
      "description": "",
      "kind": "poison",
      "valueSource": "strength",
      "amount": 4,
      "damageType": "toxic",
      "duration": 3.5,
      "tickInterval": 1
    },
    {
      "id": "fx_heal",
      "name": "Soin (22 PV × puissance)",
      "description": "",
      "kind": "heal",
      "valueSource": "strength",
      "amount": 22,
      "damageType": "inherit",
      "duration": 3,
      "tickInterval": 1
    },
    {
      "id": "fx_repair",
      "name": "Réparation (12 PV × puissance)",
      "description": "",
      "kind": "heal",
      "valueSource": "strength",
      "amount": 12,
      "damageType": "inherit",
      "duration": 3,
      "tickInterval": 1
    },
    {
      "id": "fx_cleanse",
      "name": "Purification des altérations",
      "description": "",
      "kind": "cleanse",
      "valueSource": "fixed",
      "amount": 0,
      "damageType": "inherit",
      "duration": 3,
      "tickInterval": 1
    },
    {
      "id": "fx_regen",
      "name": "Régénération (4 PV par seconde × puissance)",
      "description": "",
      "kind": "regeneration",
      "valueSource": "strength",
      "amount": 4,
      "damageType": "inherit",
      "duration": 1.5,
      "tickInterval": 1
    },
    {
      "id": "fx_boost",
      "name": "Soutien +18 %",
      "description": "",
      "kind": "damage_boost",
      "valueSource": "fixed",
      "amount": 0.18,
      "damageType": "inherit",
      "duration": 1.5,
      "tickInterval": 1
    },
    {
      "id": "fx_protect",
      "name": "Protection de 15 %",
      "description": "",
      "kind": "protection",
      "valueSource": "fixed",
      "amount": 0.15,
      "damageType": "inherit",
      "duration": 1.5,
      "tickInterval": 1
    },
    {
      "id": "fx_protect_strong",
      "name": "Protection de 25 %",
      "description": "",
      "kind": "protection",
      "valueSource": "fixed",
      "amount": 0.25,
      "damageType": "inherit",
      "duration": 1.5,
      "tickInterval": 1
    },
    {
      "id": "fx_reward",
      "name": "Recyclage : +12 graines",
      "description": "",
      "kind": "reward_mark",
      "valueSource": "fixed",
      "amount": 12,
      "damageType": "inherit",
      "duration": 8,
      "tickInterval": 1
    },
    {
      "id": "fx_stun",
      "name": "Étourdissement de 2 s",
      "description": "",
      "kind": "stun",
      "valueSource": "fixed",
      "amount": 0,
      "damageType": "inherit",
      "duration": 2,
      "tickInterval": 1
    },
    {
      "id": "fx_ivy_impact",
      "name": "Accrochage de la liane",
      "description": "Dégâts légers à l’accrochage.",
      "kind": "damage",
      "valueSource": "attack",
      "amount": 0.2,
      "damageType": "inherit",
      "duration": 3,
      "tickInterval": 1
    },
    {
      "id": "fx_ivy_bind",
      "name": "Liane enroulée",
      "description": "Ralentit les déplacements et les attaques de 80 %. Inflige 25 % de l’attaque par seconde. Libération entre la moitié et la totalité de la durée. Une autre plante déclenche 100 % de dégâts sur le porteur et 65 % sur ses voisins à 1,25 case.",
      "kind": "slow",
      "valueSource": "fixed",
      "amount": 0.8,
      "damageType": "inherit",
      "duration": 6,
      "tickInterval": 1
    }
  ],
  "projectiles": [
    {
      "id": "proj_seed",
      "name": "Projectile simple",
      "description": "",
      "speed": 4.8,
      "lifetime": 3,
      "maxHits": 1,
      "hitRadius": 0.18,
      "splashRadius": 0,
      "rowRadius": 0,
      "color": "#d4b88a",
      "size": 0.09
    },
    {
      "id": "proj_piercing",
      "name": "Projectile traversant",
      "description": "",
      "speed": 4.8,
      "lifetime": 3,
      "maxHits": 3,
      "hitRadius": 0.18,
      "splashRadius": 0,
      "rowRadius": 0,
      "color": "#a0cd70",
      "size": 0.09
    },
    {
      "id": "proj_splash",
      "name": "Projectile de zone",
      "description": "",
      "speed": 4.8,
      "lifetime": 3,
      "maxHits": 1,
      "hitRadius": 0.18,
      "splashRadius": 0.95,
      "rowRadius": 1,
      "color": "#ebcc74",
      "size": 0.13
    },
    {
      "id": "proj_plaque_slime",
      "name": "Goutte de slime violet",
      "description": "Projectile toxique de la Plaque.",
      "speed": 5.2,
      "lifetime": 2,
      "maxHits": 1,
      "hitRadius": 0.18,
      "splashRadius": 0,
      "rowRadius": 0,
      "color": "#bd39ed",
      "size": 0.13
    },
    {
      "id": "proj_ivy_vine",
      "name": "Liane de lierre",
      "description": "Une tige souple et feuillue s’accroche au premier pollueur.",
      "speed": 4.8,
      "lifetime": 3,
      "maxHits": 1,
      "hitRadius": 0.18,
      "splashRadius": 0,
      "rowRadius": 0,
      "color": "#83b64e",
      "size": 0.12,
      "visualStyle": "vine"
    }
  ]
};
DEFAULT_COMBAT.abilities.push(structuredClone(PLASTIC_BAG_ABILITY));
DEFAULT_COMBAT.effects.push(structuredClone(PLASTIC_BAG_EFFECT));
DEFAULT_COMBAT.abilities.push(structuredClone(CIGARETTE_ABILITY));
DEFAULT_COMBAT.effects.push(structuredClone(CIGARETTE_EFFECT));
const assignments:Record<string,string[]>={
  "cigarette": [
    "ab_cigarette_smoke"
  ],
  "radish": [
    "ab_basic_shot"
  ],
  "rose": [
    "ab_root_shot"
  ],
  "hazel": [
    "ab_personal_regeneration"
  ],
  "dandelion": [
    "ab_dandelion"
  ],
  "ivy": [
    "ab_ivy_binding"
  ],
  "nettle": [
    "ab_nettle"
  ],
  "acacia": [
    "ab_piercing_shot"
  ],
  "baobab": [
    "ab_basic_shot",
    "ab_ally_protection",
    "ab_personal_regeneration"
  ],
  "papyrus": [
    "ab_papyrus"
  ],
  "hibiscus": [
    "ab_hibiscus",
    "ab_hibiscus_aura"
  ],
  "lavender": [
    "ab_lavender"
  ],
  "bamboo": [
    "ab_piercing_shot"
  ],
  "ginger": [
    "ab_ginger"
  ],
  "chrysanthemum": [
    "ab_chrysanthemum"
  ],
  "mangrove": [
    "ab_basic_shot",
    "ab_ally_protection",
    "ab_personal_regeneration"
  ],
  "coconut": [
    "ab_coconut"
  ],
  "pandanus": [
    "ab_pandanus",
    "ab_ally_protection"
  ],
  "eucalyptus": [
    "ab_eucalyptus"
  ],
  "banksia": [
    "ab_banksia"
  ],
  "mushroom": [
    "ab_mushroom"
  ],
  "sequoia": [
    "ab_basic_shot",
    "ab_sequoia_protection",
    "ab_personal_regeneration"
  ],
  "cactus": [
    "ab_cactus"
  ],
  "agave": [
    "ab_agave"
  ],
  "dahlia": [
    "ab_dahlia",
    "ab_dahlia_aura"
  ],
  "passionflower": [
    "ab_passionflower"
  ],
  "litterer": [
    "ab_enemy_contact"
  ],
  "runner": [
    "ab_enemy_contact"
  ],
  "sprayer": [
    "ab_enemy_contact"
  ],
  "truck": [
    "ab_enemy_contact"
  ],
  "jammer": [
    "ab_enemy_contact",
    "ab_jammer_pulse"
  ],
  "tanker": [
    "ab_enemy_contact"
  ],
  "collector": [
    "ab_enemy_contact"
  ],
  "pump": [
    "ab_enemy_contact"
  ],
  "factory": [
    "ab_enemy_contact"
  ],
  "devourer": [
    "ab_enemy_contact"
  ],
  "corrupted_rose": [
    "ab_enemy_contact"
  ],
  "furnace": [
    "ab_enemy_contact"
  ],
  "thorn_knot": [
    "ab_enemy_contact"
  ]
};
export function ensureCombat(p:GameProject):void {
 if(!p.combat){assignments.plastic_bag=[PLASTIC_BAG_ABILITY.id];p.combat=structuredClone(DEFAULT_COMBAT);for(const x of [...p.balance.plants,...p.balance.enemies])x.ability_ids=[...(assignments[x.id]??[])];}
 importCombatMechanics(p.combat);
 if(p.schemaVersion<2)p.schemaVersion=2;
}
import {PLASTIC_BAG_ABILITY,PLASTIC_BAG_EFFECT} from './plasticBag.js';
import { CIGARETTE_ABILITY, CIGARETTE_EFFECT } from './cigarette.js';

importCombatMechanics(DEFAULT_COMBAT);
