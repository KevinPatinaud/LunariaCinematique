import {bindingSchema,mechanicsSchema} from './combatMechanicsSchema.js';
export type Rule = {type?:string|string[];const?:unknown;enum?:unknown[];minimum?:number;maximum?:number;multipleOf?:number;minLength?:number;maxLength?:number;pattern?:string;minItems?:number;maxItems?:number;items?:Rule;properties?:Record<string,Rule>;required?:string[];additionalProperties?:boolean;[key:string]:unknown};
import { cinematicSchema } from '../schema.js';
export const GAME_SCHEMA: Rule = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://lunaria.local/game-project.schema.json",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "schemaVersion",
    "kind",
    "id",
    "title",
    "balance",
    "levels"
  ],
  "properties": {
    "schemaVersion": {
      "const": 1
    },
    "kind": {
      "const": "lunaria-game-project"
    },
    "id": {
      "type": "string",
      "maxLength": 100,
      "minLength": 1,
      "pattern": "^[a-zA-Z0-9_-]+$"
    },
    "title": {
      "type": "string",
      "maxLength": 160,
      "minLength": 1
    },
    "balance": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "plants",
        "enemies"
      ],
      "properties": {
        "plants": {
          "type": "array",
          "minItems": 25,
          "maxItems": 26,
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "id",
              "name",
              "role",
              "description",
              "ability",
              "personality",
              "cost",
              "cooldown",
              "max_hp",
              "rate",
              "damage",
              "range",
              "behavior",
              "effect_radius",
              "effect_strength",
              "color",
              "chapter",
              "unlock",
              "damage_type",
              "armor",
              "resistances"
            ],
            "properties": {
              "id": {
                "type": "string",
                "enum": [
                  "radish",
                  "rose",
                  "hazel",
                  "dandelion",
                  "ivy",
                  "scindapsus",
                  "nettle",
                  "acacia",
                  "baobab",
                  "papyrus",
                  "hibiscus",
                  "lavender",
                  "bamboo",
                  "ginger",
                  "chrysanthemum",
                  "mangrove",
                  "coconut",
                  "pandanus",
                  "eucalyptus",
                  "banksia",
                  "mushroom",
                  "sequoia",
                  "cactus",
                  "agave",
                  "dahlia",
                  "passionflower"
                ]
              },
              "name": {
                "type": "string",
                "maxLength": 80,
                "minLength": 1
              },
              "role": {
                "type": "string",
                "maxLength": 160,
                "minLength": 0
              },
              "description": {
                "type": "string",
                "maxLength": 1000,
                "minLength": 0
              },
              "ability": {
                "type": "string",
                "maxLength": 160,
                "minLength": 0
              },
              "personality": {
                "type": "string",
                "maxLength": 1000,
                "minLength": 0
              },
              "cost": {
                "type": "number",
                "minimum": 0,
                "maximum": 10000,
                "multipleOf": 1
              },
              "cooldown": {
                "type": "number",
                "minimum": 0,
                "maximum": 120
              },
              "max_hp": {
                "type": "number",
                "minimum": 1,
                "maximum": 6000,
                "multipleOf": 1
              },
              "rate": {
                "type": "number",
                "minimum": 0.1,
                "maximum": 15
              },
              "damage": {
                "type": "number",
                "minimum": 0,
                "maximum": 600,
                "multipleOf": 1
              },
              "range": {
                "type": "number",
                "minimum": 0,
                "maximum": 12
              },
              "behavior": {
                "type": "string",
                "enum": [
                  "projectile",
                  "guard",
                  "pierce",
                  "splash",
                  "sniper",
                  "spores",
                  "thorns",
                  "healer",
                  "repair",
                  "buffer",
                  "water",
                  "slow",
                  "snare",
                  "weaken",
                  "recycler"
                ]
              },
              "effect_radius": {
                "type": "number",
                "minimum": 0,
                "maximum": 4
              },
              "effect_strength": {
                "type": "number",
                "minimum": 0,
                "maximum": 5
              },
              "color": {
                "type": "string",
                "maxLength": 7,
                "minLength": 7,
                "pattern": "^#[0-9a-fA-F]{6}$"
              },
              "chapter": {
                "type": "number",
                "minimum": 0,
                "maximum": 4,
                "multipleOf": 1
              },
              "unlock": {
                "type": "number",
                "minimum": 0,
                "maximum": 199,
                "multipleOf": 1
              },
              "damage_type": {
                "type": "string",
                "enum": [
                  "physical",
                  "piercing",
                  "toxic",
                  "pure"
                ]
              },
              "armor": {
                "type": "number",
                "minimum": 0,
                "maximum": 0.95
              },
              "resistances": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "physical",
                  "piercing",
                  "toxic"
                ],
                "properties": {
                  "physical": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  },
                  "piercing": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  },
                  "toxic": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  }
                }
              }
            }
          }
        },
        "enemies": {
          "type": "array",
          "minItems": 13,
          "maxItems": 17,
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "id",
              "name",
              "hp",
              "speed",
              "attack",
              "reward",
              "reach",
              "damage_type",
              "armor",
              "resistances",
              "special_damage"
            ],
            "properties": {
              "id": {
                "type": "string",
                "enum": [
                  "litterer",
                  "runner",
                  "sprayer",
                  "truck",
                  "jammer",
                  "tanker",
                  "collector",
                  "pump",
                  "factory",
                  "devourer",
                  "corrupted_rose",
                  "furnace",
                  "thorn_knot",
                  "plaque",
                  "poubelle",
                  "cigarette"
                ]
              },
              "name": {
                "type": "string",
                "maxLength": 80,
                "minLength": 1
              },
              "hp": {
                "type": "number",
                "minimum": 1,
                "maximum": 20000,
                "multipleOf": 1
              },
              "speed": {
                "type": "number",
                "minimum": 0,
                "maximum": 2
              },
              "attack": {
                "type": "number",
                "minimum": 0,
                "maximum": 200,
                "multipleOf": 1
              },
              "reward": {
                "type": "number",
                "minimum": 0,
                "maximum": 400,
                "multipleOf": 1
              },
              "reach": {
                "type": "number",
                "minimum": 0,
                "maximum": 9
              },
              "damage_type": {
                "type": "string",
                "enum": [
                  "physical",
                  "piercing",
                  "toxic",
                  "pure"
                ]
              },
              "armor": {
                "type": "number",
                "minimum": 0,
                "maximum": 0.95
              },
              "resistances": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "physical",
                  "piercing",
                  "toxic"
                ],
                "properties": {
                  "physical": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  },
                  "piercing": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  },
                  "toxic": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  }
                }
              },
              "special_damage": {
                "type": "number",
                "minimum": 0,
                "maximum": 600,
                "multipleOf": 1
              }
            }
          }
        }
      }
    },
    "levels": {
      "type": "array",
      "minItems": 0,
      "maxItems": 200,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "title",
          "subtitle",
          "act",
          "location",
          "startingEnergy",
          "allowedPlants",
          "objective",
          "objectiveText",
          "tip",
          "waves"
        ],
        "properties": {
          "id": {
            "type": "string",
            "maxLength": 100,
            "minLength": 1,
            "pattern": "^[a-zA-Z0-9_-]+$"
          },
          "title": {
            "type": "string",
            "maxLength": 160,
            "minLength": 1
          },
          "subtitle": {
            "type": "string",
            "maxLength": 300,
            "minLength": 0
          },
          "act": {
            "type": "number",
            "minimum": 0,
            "maximum": 4,
            "multipleOf": 1
          },
          "location": {
            "type": "string",
            "maxLength": 200,
            "minLength": 0
          },
          "terrainImage": {
            "type": "string",
            "minLength": 11,
            "maxLength": 500,
            "pattern": "^library://.+[.]([Pp][Nn][Gg]|[Jj][Pp][Ee]?[Gg]|[Ww][Ee][Bb][Pp])$"
          },
          "restoredTerrainImage": {
            "type": "string",
            "minLength": 11,
            "maxLength": 500,
            "pattern": "^library://.+[.]([Pp][Nn][Gg]|[Jj][Pp][Ee]?[Gg]|[Ww][Ee][Bb][Pp])$"
          },
          "startingEnergy": {
            "type": "number",
            "minimum": 0,
            "maximum": 100000,
            "multipleOf": 1
          },
          "allowedPlants": {
            "type": "array",
            "minItems": 1,
            "maxItems": 26,
            "items": {
              "type": "string",
              "maxLength": 100,
              "minLength": 1
            }
          },
          "objective": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "type",
              "target"
            ],
            "properties": {
              "type": {
                "type": "string",
                "enum": [
                  "defend",
                  "occupied_board",
                  "advance",
                  "escort",
                  "invasive_foci",
                  "protect_cell",
                  "repel_boss"
                ]
              },
              "target": {
                "type": "number",
                "minimum": 0,
                "maximum": 3600,
                "multipleOf": 1
              }
            }
          },
          "protectedCell": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "row",
              "col",
              "image",
              "maxHp",
              "armor",
              "resistances"
            ],
            "properties": {
              "row": {
                "type": "number",
                "minimum": 0,
                "maximum": 4,
                "multipleOf": 1
              },
              "col": {
                "type": "number",
                "minimum": 0,
                "maximum": 7,
                "multipleOf": 1
              },
              "image": {
                "type": "string",
                "minLength": 11,
                "maxLength": 500,
                "pattern": "^library://.+[.]([Pp][Nn][Gg]|[Ww][Ee][Bb][Pp])$"
              },
              "maxHp": {
                "type": "number",
                "minimum": 1,
                "maximum": 6000,
                "multipleOf": 1
              },
              "armor": {
                "type": "number",
                "minimum": 0,
                "maximum": 0.95
              },
              "resistances": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "physical",
                  "piercing",
                  "toxic"
                ],
                "properties": {
                  "physical": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  },
                  "piercing": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  },
                  "toxic": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 0.95
                  }
                }
              }
            }
          },
          "objectiveTextMode": {
            "type": "string",
            "enum": [
              "automatic",
              "custom"
            ]
          },
          "objectiveText": {
            "type": "string",
            "maxLength": 1000,
            "minLength": 0
          },
          "tip": {
            "type": "string",
            "maxLength": 1000,
            "minLength": 0
          },
          "waves": {
            "type": "array",
            "minItems": 1,
            "maxItems": 50,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "groups"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "maxLength": 100,
                  "minLength": 1,
                  "pattern": "^[a-zA-Z0-9_-]+$"
                },
                "seedReward": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 10000,
                  "multipleOf": 1
                },
                "groups": {
                  "type": "array",
                  "minItems": 1,
                  "maxItems": 256,
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "id",
                      "enemyId",
                      "count",
                      "lane",
                      "start",
                      "interval"
                    ],
                    "properties": {
                      "id": {
                        "type": "string",
                        "maxLength": 100,
                        "minLength": 1,
                        "pattern": "^[a-zA-Z0-9_-]+$"
                      },
                      "enemyId": {
                        "type": "string",
                        "maxLength": 100,
                        "minLength": 1
                      },
                      "count": {
                        "type": "number",
                        "minimum": 1,
                        "maximum": 256,
                        "multipleOf": 1
                      },
                      "lane": {
                        "type": "number",
                        "minimum": -1,
                        "maximum": 4,
                        "multipleOf": 1
                      },
                      "start": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 600
                      },
                      "interval": {
                        "type": "number",
                        "minimum": 0.1,
                        "maximum": 120
                      },
                      "placement": {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "rowMin",
                          "rowMax",
                          "colMin",
                          "colMax"
                        ],
                        "properties": {
                          "rowMin": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 4,
                            "multipleOf": 1
                          },
                          "rowMax": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 4,
                            "multipleOf": 1
                          },
                          "colMin": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 7,
                            "multipleOf": 1
                          },
                          "colMax": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 7,
                            "multipleOf": 1
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "campaign": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "steps",
        "cinematics"
      ],
      "properties": {
        "steps": {
          "type": "array",
          "minItems": 0,
          "maxItems": 1000,
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "id",
              "kind"
            ],
            "properties": {
              "id": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "pattern": "^[a-zA-Z0-9_-]+$"
              },
              "kind": {
                "enum": [
                  "level",
                  "cinematic",
                  "plant_card",
                  "unlock_herbarium",
                  "unlock_travel_book",
                  "end"
                ]
              },
              "levelId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "pattern": "^[a-zA-Z0-9_-]+$"
              },
              "cinematicId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "pattern": "^[a-zA-Z0-9_-]+$"
              },
              "plantId": { "type": "string", "minLength": 1, "maxLength": 120 },
              "splitAfterShotId": { "type": "string", "minLength": 1, "maxLength": 120 },
              "continuationOf": { "type": "string", "minLength": 1, "maxLength": 120 },
              "skippable": {
                "type": "boolean"
              }
            }
          }
        },
        "cinematics": {
          "type": "array",
          "minItems": 0,
          "maxItems": 500,
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "id",
              "title",
              "file",
              "documentId"
            ],
            "properties": {
              "id": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "pattern": "^[a-zA-Z0-9_-]+$"
              },
              "title": {
                "type": "string",
                "maxLength": 200,
                "minLength": 1
              },
              "file": {
                "type": "string",
                "maxLength": 1024,
                "minLength": 1
              },
              "documentId": {
                "type": "string",
                "maxLength": 160,
                "minLength": 1
              }
            }
          }
        }
      }
    }
  }
};

// V1.8: global reusable combat catalog. No scripts, URLs or executable expressions.
GAME_SCHEMA.properties!.levels.items!.properties!.waves.items!.properties!.groups.minItems=0;
GAME_SCHEMA.properties!.levels.items!.properties!.waves.items!.properties!.groups.items!.properties!.interval.minimum=0;
const obj=(properties:Record<string,Rule>):Rule=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
const num=(minimum:number,maximum:number,integer=false):Rule=>({type:'number',minimum,maximum,...(integer?{multipleOf:1}:{})});
const str=(maxLength=200,minLength=0):Rule=>({type:'string',minLength,maxLength});
const idRule:Rule={...str(100,1),pattern:'^[a-zA-Z0-9_-]+$'};
const enumeration=(...values:string[]):Rule=>({type:'string',enum:values});
const ids:Rule={type:'array',minItems:0,maxItems:8,items:idRule};
const base={id:idRule,name:str(120,1),description:str(1000)};
const effect=obj({...base,kind:enumeration('damage','heal','poison','regeneration','slow','root','stun','weaken','armor_break','damage_boost','attack_speed_boost','protection','cleanse','counter_cooldown','reward_mark'),valueSource:enumeration('fixed','attack','strength'),amount:num(0,10000),damageType:enumeration('inherit','physical','piercing','toxic','pure'),duration:num(.05,120),tickInterval:num(.05,30)});
const projectile=obj({...base,speed:num(0,20),lifetime:num(.1,30),maxHits:num(1,16,true),hitRadius:num(.01,.5),splashRadius:num(0,4),rowRadius:num(0,4,true),color:{...str(7,7),pattern:'^#[0-9a-fA-F]{6}$'},size:num(.02,.3)});
const ability=obj({...base,delivery:enumeration('instant','projectile'),projectileId:{...str(100),pattern:'^[a-zA-Z0-9_-]*$'},target:enumeration('opponent','ally','self'),selection:enumeration('one','all'),priority:enumeration('nearest','nearest_right','rightmost','strongest','wounded','random'),rangeSource:enumeration('species','fixed'),range:num(0,12),rowRadius:num(0,4,true),cooldownSource:enumeration('species','fixed'),cooldown:num(.1,120),initialDelay:num(0,120),effects:{...ids,minItems:1}});
effect.properties!.binding=bindingSchema;
projectile.properties!.visualStyle=enumeration('auto','nut','radish','aigrette','lance','bud','sprout','vine','slime');
effect.properties!.counterStacking={type:'boolean'};
ability.properties!.mechanics=mechanicsSchema;
ability.properties!.allowBehind={type:'boolean'};
ability.properties!.attachToTarget={type:'boolean'};
ability.properties!.blocksTargetAttack={type:'boolean'};
GAME_SCHEMA.properties!.balance.properties!.enemies.maxItems=17;
GAME_SCHEMA.properties!.balance.properties!.enemies.items!.properties!.id.enum!.push('plastic_bag');
ability.properties!.forwardCells=num(1,8,true);
ability.properties!.excludeSelf={type:'boolean'};
ability.properties!.requiresActiveAttack={type:'boolean'};
const array=(items:Rule,maxItems:number):Rule=>({type:'array',minItems:1,maxItems,items});
GAME_SCHEMA.properties!.schemaVersion={type:'number',enum:[1,2],multipleOf:1};
GAME_SCHEMA.properties!.combat=obj({abilities:array(ability,256),effects:array(effect,256),projectiles:array(projectile,128)});
for(const role of ['plants','enemies'])GAME_SCHEMA.properties!.balance.properties![role].items!.properties!.ability_ids=ids;
GAME_SCHEMA.properties!.balance.properties!.enemies.items!.properties!.archived={type:'boolean'};
GAME_SCHEMA.properties!.levels.items!.properties!.invasiveFoci=obj({
 positions:{type:'array',minItems:2,maxItems:3,items:obj({row:num(0,4,true),col:num(2,7,true)})},
 reinforcementEnemyId:idRule,
 interval:num(5,60),
});

GAME_SCHEMA.properties!.levels.items!.properties!.escort=obj({
 laneCounts:{type:'array',minItems:5,maxItems:5,items:num(0,20,true)},
 speed:num(0.03,0.23),maxHp:num(1,6000,true),departureInterval:num(1,60),
 image:{...str(1000,1),pattern:'^library://.+\\.(png|webp)$'},
});

// V1.9: bounded behaviors, phases, variables and level events.
import { extendLogicSchema } from './logicSchema.js';
extendLogicSchema(GAME_SCHEMA);

import { extendPresentationSchema } from '../presentation/schema.js';
extendPresentationSchema(GAME_SCHEMA);
// Authoring films live inside the same JSON as the levels. Publication removes
// this field and writes the runtime film snapshots addressed by content hash.
GAME_SCHEMA.properties!.cinematics={type:'array',minItems:0,maxItems:500,items:cinematicSchema as Rule};
GAME_SCHEMA.properties!.levels.items!.properties!.laneCaptureSeedReward=num(0,10000,true);
import { HOME_SCREEN_SCHEMA } from './homeScreenSchema.js';
GAME_SCHEMA.properties!.homeScreen=HOME_SCREEN_SCHEMA;
import { STARTUP_SCREEN_SCHEMA } from './startupScreen.js';
GAME_SCHEMA.properties!.startupScreen = STARTUP_SCREEN_SCHEMA;
import {ENEMY_RULES_SCHEMA} from './enemyRulesSchema.js';
const enemySchema=GAME_SCHEMA.properties!.balance.properties!.enemies;
enemySchema.maxItems=128;
enemySchema.items!.properties!.id=idRule;
enemySchema.items!.properties!.rules=ENEMY_RULES_SCHEMA;
enemySchema.items!.required!.push('rules');
GAME_SCHEMA.properties!.levels.items!.properties!.invasiveFoci.properties!.focusEnemyId=idRule;
GAME_SCHEMA.properties!.levels.items!.properties!.invasiveFoci.required!.push('focusEnemyId');
import { LEVEL_LUNA_REWARDS_SCHEMA, LUNA_ECONOMY_SCHEMA } from './lunasSchema.js';
GAME_SCHEMA.properties!.lunas = LUNA_ECONOMY_SCHEMA;
GAME_SCHEMA.properties!.levels.items!.properties!.lunaRewards = LEVEL_LUNA_REWARDS_SCHEMA;

const selectionAssetRef: Rule = {
  type: 'string',
  minLength: 11,
  maxLength: 1024,
  pattern: '^library://[^\\\\\\u0000-\\u001f:?#]+$',
};
const selectionAssetList: Rule = {
  type: 'array',
  minItems: 0,
  maxItems: 500,
  items: selectionAssetRef,
};

// Plant archives belong only to the authoring document.
const authoringBalance = structuredClone(GAME_SCHEMA.properties!.balance);
authoringBalance.properties!.plants.items!.properties!.archived = { type: 'boolean' };

export const AUTHORING_GAME_SCHEMA: Rule = {
  ...GAME_SCHEMA,
  $id: 'https://lunaria.local/game-authoring.schema.json',
  properties: {
    ...GAME_SCHEMA.properties,
    balance: authoringBalance,
    contentArchives: obj({
      cinematics: {...array((cinematicSchema as Rule).properties!.id, 500), minItems: 0},
      levels: {...array(GAME_SCHEMA.properties!.levels.items!.properties!.id, 200), minItems: 0},
    }),
    cinematicSelections: {
      type: 'array',
      minItems: 0,
      maxItems: 500,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'pinned'],
        properties: {
          id: (cinematicSchema as Rule).properties!.id,
          pinned: selectionAssetList,
          hidden: selectionAssetList,
        },
      },
    },
  },
};
