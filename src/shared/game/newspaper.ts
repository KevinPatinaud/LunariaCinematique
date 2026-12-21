import type {EnemyDefinition, GameProject} from "./types.js";
import {IDENTITY, type AnimationDefinition, type AnimationFrame, type AnimationProfile, type SpriteSource} from "../presentation/types.js";

function image(file: string, x: number, y: number, width: number, height: number, ax=.5, ay=.87): SpriteSource {
  return {asset: `library://03_enemies/newspaper/${file}.png`, region:{x,y,width,height}, anchor:{x:ax,y:ay}};
}
const open = image("open",0,0,1254,1254,.44,.84);
const lift = image("flight",8,20,583,532,.44,.95);
const flat = image("flight",596,229,655,314,.42,.71);
const wave = image("flight",621,686,621,508,.42,.82);
const down = image("flight",6,770,582,430,.43,.62);
const curl = image("folds",2,2,623,623,.45,.82);
const funnel = image("folds",629,2,623,623);
const crease = image("folds",2,629,623,623,.42,.85);
const dart = image("folds",629,629,623,623);
const plane = image("plane",0,0,1254,1254);
const vortex = image("vortex",0,0,1254,1254);
const side = image("spin",2,2,623,623);
const back = image("spin",629,2,623,623);
const far = image("spin",2,629,623,623);
const dripping = image("rain",2,2,623,623);
const drooping = image("rain",629,2,623,623);
const collapsing = image("rain",2,629,623,623);
const wet = image("rain",629,629,623,623,.464,.496);
const ball = image("ball",0,0,1254,1254,.45,.528);

export const NEWSPAPER: EnemyDefinition = {
  id:"newspaper", name:"Le Journal", hp:230, speed:.43, attack:16, reward:14, reach:.71,
  damage_type:"physical", armor:0, resistances:{physical:0,piercing:0,toxic:0}, special_damage:0,
  ability_ids:["ab_enemy_contact"], behaviorId:"ai_ground", animationProfileId:"profile_newspaper",
  rules:{spawn:{mode:"arrival",x:8.45},blocksEnemies:false,blocksPlanting:false,contact:"solid",boss:false,
    paperFlight:{wetSpeedFactor:.3,drySeconds:3,gustMin:4,gustMax:7}},
  visual:{sprite:open,width:122,height:122,baseline:29,mirror:false,tint:"#ffffff",
    note:"Change d’allée au gré du vent et pique sur sa cible. Mouillé, il roule tout droit et donne de petits coups de tête jusqu’au séchage."}
};

type Key = [SpriteSource, number];
function clip(slot:string, name:string, keys:Key[], loop=false, release=false):AnimationDefinition {
  const frames:AnimationFrame[]=keys.map(([source,duration])=>({...structuredClone(source),duration}));
  return {
    id:"newspaper_"+slot, name:"Journal — "+name, ownerSpeciesId:"newspaper", kind:"frames", frames,
    duration:frames.reduce((sum,f)=>sum+f.duration,0),loop,anchor:{x:.5,y:.87},transform:{...IDENTITY},
    motion:{preset:"none",amplitude:0,period:1},
    attachments:[{id:"center",x:.5,y:.5},{id:"feet",x:.5,y:1},{id:"head",x:.5,y:.15},{id:"launch",x:.2,y:.5}],
    markers:release?[{id:"newspaper_"+slot+"_release",at:.36,type:"release",ref:"",attach:"center"}]:[]
  };
}
const turn:Key[]=[[vortex,.09],[side,.07],[back,.08],[far,.07]];
export const NEWSPAPER_ANIMATIONS:AnimationDefinition[]=[
  clip("idle","flottement",[[open,.36],[lift,.13],[open,.26],[flat,.13]],true),
  clip("move","vol libre",[[open,.22],[lift,.10],[open,.10],[flat,.09],[wave,.09],[down,.10],[wave,.09],[flat,.09]],true),
  clip("gust","changement d’allée",[[curl,.08],[funnel,.08],...turn,...turn,[vortex,.09],[funnel,.07],[curl,.06]]),
  clip("attack","pliage et piqué",[[lift,.08],[crease,.08],[dart,.07],[plane,.19],[dart,.08],[crease,.07],[open,.12]],false,true),
  clip("soak","sous la pluie",[[dripping,.16],[drooping,.16],[collapsing,.16]]),
  clip("roll","roulement au sol",[[wet,.4]],true),
  clip("headbutt","coup de tête",[[wet,.69]],false,true),
  clip("dry","séchage et envol",[[ball,.14],[collapsing,.08],[drooping,.08],[open,.12],[lift,.12],[open,.06]]),
  {...clip("hit","impact",[[open,.14]]),kind:"procedural",frames:[],motion:{preset:"recoil",amplitude:.35,period:.14}},
  clip("spawn","déploiement",[[crease,.08],[lift,.10],[open,.14]]),
  {...clip("death","papier froissé",[[collapsing,.09],[ball,.25]]),kind:"combined",motion:{preset:"fade_out",amplitude:1,period:.34}}
];
export const NEWSPAPER_PROFILE:AnimationProfile={
  id:"profile_newspaper",name:"Profil du Journal",events:[],
  slots:NEWSPAPER_ANIMATIONS.map(a=>({slot:a.id.slice("newspaper_".length),animationId:a.id}))
};

export function installNewspaper(project:GameProject):void {
  if(!project.balance.enemies.some(e=>e.id===NEWSPAPER.id))project.balance.enemies.push(structuredClone(NEWSPAPER));
  if(!project.presentation)return;
  for(const a of NEWSPAPER_ANIMATIONS){
    if(!project.presentation.animations.some(c=>c.id===a.id))project.presentation.animations.push(structuredClone(a));
  }
  if(!project.presentation.profiles.some(p=>p.id===NEWSPAPER_PROFILE.id))project.presentation.profiles.push(structuredClone(NEWSPAPER_PROFILE));
}
