import type {EnemyDefinition, GameProject} from "./types.js";
import {IDENTITY, type AnimationDefinition, type AnimationProfile, type SpriteSource} from "../presentation/types.js";

function frame(sheet: string, index: number): SpriteSource {
  const size = sheet === "flight" ? 192 : 256;
  const columns = sheet === "roll" || sheet === "empty" ? 5 : 8;
  return {
    asset: `library://03_enemies/chariot/animations/${sheet}.png`,
    region: {x:index % columns * size,y:Math.floor(index / columns) * size,width:size,height:size},
    anchor: {x:.5, y:sheet === "flight" ? .5 : .93},
  };
}

export const CART: EnemyDefinition = {
  id:"infernal_cart", name:"Le Chariot infernal", hp:460, speed:.43, attack:64, reward:22, reach:.8,
  damage_type:"physical", armor:0, resistances:{physical:0,piercing:0,toxic:0}, special_damage:0,
  ability_ids:["ab_enemy_contact"], behaviorId:"ai_ground", animationProfileId:"profile_infernal_cart",
  rules:{spawn:{mode:"arrival",x:8.45},blocksEnemies:false,blocksPlanting:false,contact:"solid",boss:false,
    ram:{passengerId:"runner",warning:1,emptyWarning:.55,emptySpeedFactor:1.55,emptyDamageFactor:.5}},
  visual:{sprite:frame("roll",0),width:166,height:166,baseline:34,mirror:false,tint:"#ffffff",
    note:"Au premier choc, une Canette franchit le défenseur et l’autre retombe devant lui. Le Chariot vide repart plus vite et frappe plus souvent, avec moins de force."}
};

function clip(slot:string, name:string, sheet:string, offset:number, count:number, duration:number, loop=false):AnimationDefinition {
  return {
    id:"cart_"+slot, name:"Chariot — "+name, ownerSpeciesId:CART.id, kind:"frames",
    frames:Array.from({length:count},(_,i)=>({...frame(sheet,offset+i),duration:duration/count})),
    duration,loop,anchor:{x:.5,y:.93},transform:{...IDENTITY},
    motion:{preset:"none",amplitude:0,period:1},
    attachments:[{id:"center",x:.5,y:.5},{id:"feet",x:.5,y:.93},{id:"head",x:.5,y:.2},{id:"launch",x:.2,y:.64}],
    markers:slot==="attack"?[{id:"cart_contact",at:duration-.01,type:"release",ref:"",attach:"center"}]:[]
  };
}
export const CART_ANIMATIONS: AnimationDefinition[] = [
  clip("idle","à l’arrêt","roll",0,1,.6,true),
  clip("move","en route","roll",0,20,1.2,true),
  clip("empty","à vide","empty",0,20,.96,true),
  clip("attack","première charge","charge",0,20,1.4),
  clip("ram","charge à vide","charge",20,20,.9),
  clip("rebound","double détente","rebound",0,32,2.15),
  clip("leap","la téméraire","flight",0,16,1.54),
  clip("hop","la passagère inquiète","flight",16,16,1.22),
  clip("spawn","entrée","roll",0,5,.3),
  {...clip("hit","impact","roll",0,1,.14),kind:"procedural",frames:[],motion:{preset:"recoil",amplitude:.35,period:.14}},
  {...clip("death","recyclage","empty",0,5,.31),kind:"combined",motion:{preset:"fade_out",amplitude:1,period:.31}},
];
export const CART_PROFILE: AnimationProfile = {
  id:"profile_infernal_cart",name:"Profil du Chariot infernal",events:[],
  slots:CART_ANIMATIONS.map(a=>({slot:a.id.slice(5),animationId:a.id}))
};
export function installCart(project: GameProject): void {
  if(!project.balance.enemies.some(e=>e.id===CART.id))project.balance.enemies.push(structuredClone(CART));
  if(!project.presentation)return;
  for(const a of CART_ANIMATIONS){
    if(!project.presentation.animations.some(c=>c.id===a.id))project.presentation.animations.push(structuredClone(a));
  }
  if(!project.presentation.profiles.some(p=>p.id===CART_PROFILE.id))project.presentation.profiles.push(structuredClone(CART_PROFILE));
}
