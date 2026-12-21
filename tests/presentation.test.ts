import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {seedProject} from './fixtures/seed40.js';
import {seedProject as mainSeedProject} from '../src/shared/game/seed.js';
import {ensureCampaign} from '../src/shared/game/campaign.js';
import {parseGameProject,parseGameDraft,gameIssues} from '../src/shared/game/validation.js';
import {GAME_SCHEMA} from '../src/shared/game/schema.js';
import {newCinematic,newActor,upgradeCinematicFormat} from '../src/shared/model.js';
import {parseCinematic} from '../src/shared/schema.js';
import {createHistory,historyReducer} from '../src/shared/history.js';
import {resolveAnimation,species,duration,frameAt,sample,attachmentPoint,releasePlan,eventCue,crossedMarkers,presentationAssets} from '../src/shared/presentation/runtime.js';
import {presentationUsages,presentationRemovalIndex} from '../src/shared/presentation/usages.js';
import {newAnimation} from '../src/shared/presentation/factories.js';
import {animationOwnerId,setSpeciesAnimation} from '../src/shared/presentation/ownership.js';
import {presentationIssues,cinematicPresentationIssues} from '../src/shared/presentation/validation.js';
import {sheetGrid,sheetGridFromPixels} from '../src/renderer/presentation/sheetGrid.js';
import {filmCues} from '../src/shared/presentation/cinematic.js';
import {GameDocuments} from '../src/main/gameDocuments.js';
import {imageDimensions,validatePresentationRegions} from '../src/main/presentationAssets.js';
import {planCampaign,publishCampaign} from '../src/main/campaignPublisher.js';
import {fixturePresentation,PIXEL_PNG} from './presentation-fixture.js';
import type {GameProject} from '../src/shared/game/types.js';
import type {AnimationDefinition} from '../src/shared/presentation/types.js';
import type {Asset} from '../src/shared/model.js';
const p=()=>seedProject();
const errors=(x:GameProject)=>gameIssues(x).filter(e=>e.severity==='error');
const clip=(x:GameProject,id='radish',slot='attack')=>resolveAnimation(x,species(x,id),slot)!;
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);
const fixtureAsset:Asset={ref:'library://pixel.png',name:'Personnage',url:'',kind:'character',path:'pixel.png',folder:'',bytes:1,modified:0,thumbnail:''};
test('Rose, Radis and Noisetier articulate two legs from one stable original drawing',()=>{
 const x=mainSeedProject();
 for(const id of ['rose','radish','hazel']){
  const s=species(x,id)!,walk=resolveAnimation(x,s,'move')!;
  assert.equal(walk.ownerSpeciesId,id);assert.equal(walk.kind,'combined');assert.equal(walk.loop,true);assert.equal(walk.frames.length,1);
  assert.equal(walk.motion.preset,'walk');assert.equal(s.visual!.walkRig!.legs.length,2);
  assert.ok(walk.frames.every(frame=>frame.duration>0&&frame.asset.includes('/'+id+'_walk_sheet_v')&&frame.asset.endsWith('.png')));
  assert.equal(walk.markers.length,0);assert.notEqual(walk.id,resolveAnimation(x,s,'attack')!.id);
  assert.deepEqual(frameAt(walk,.0001).frame,frameAt(walk,duration(walk)+.0001).frame);
  assert.ok(presentationAssets(x).includes(walk.frames[0].asset));
 }
 assert.deepEqual(errors(x),[]);
});
test('Scindapsus appears in the Studio and resolves in a cinematic',()=>{const x=mainSeedProject(),s=species(x,'scindapsus');assert.ok(s);assert.equal(x.balance.plants.length,26);assert.equal(s.visual?.sprite.asset,'library://02_characters/scindapsus/stage_01/scindapsus_stage_01_master_v01.png');assert.equal(s.animationProfileId,'profile_scindapsus');assert.ok(resolveAnimation(x,s,'idle'));assert.deepEqual(errors(x),[]);const d=newCinematic(),a=newActor(fixtureAsset,1);a.animation={mode:'species',animationId:'',speciesId:s.id,slot:'idle',speed:1};d.shots[0].actors.push(a);d.presentationCatalog={projectId:x.id,file:'content/design/game_content.json'};assert.deepEqual(cinematicPresentationIssues(d,x),[]);});
function film(x:GameProject){const d=newCinematic();d.presentationCatalog={projectId:x.id,file:'content/design/game_content.json'};const a=newActor(fixtureAsset,1);a.name='Radis';a.animation={mode:'species',animationId:'',speciesId:'radish',slot:'attack',speed:1};d.shots[0].actors.push(a);d.shots[0].duration=5;upgradeCinematicFormat(d);return d;}
async function temp(run:(root:string)=>Promise<void>){const root=await fs.mkdtemp(path.join(os.tmpdir(),'lunaria-presentation-'));try{await run(root);}finally{await fs.rm(root,{recursive:true,force:true});}}
test('presentation v4 has 38 species, explicit profiles and real data defaults',()=>{const x=p();assert.equal(x.schemaVersion,4);assert.equal(x.balance.plants.length+x.balance.enemies.length,38);assert.deepEqual(errors(x),[]);for(const s of [...x.balance.plants,...x.balance.enemies])assert.ok(s.visual?.sprite.asset.startsWith('library://')&&s.animationProfileId);});
for(const slot of ['idle','move','attack','hit','death','spawn'])test('every species resolves '+slot,()=>{const x=p();for(const s of [...x.balance.plants,...x.balance.enemies])assert.ok(resolveAnimation(x,s,slot),s.id);});
test('optional victory may be explicitly absent without a broken reference',()=>{const x=p(),pr=x.presentation!.profiles.find(q=>q.id===species(x,'radish')!.animationProfileId)!;pr.slots=pr.slots.filter(s=>s.slot!=='victory');pr.slots.push({slot:'victory',animationId:''});assert.equal(clip(x,'radish','victory'),undefined);assert.deepEqual(errors(x),[]);});
test('missing custom slot is not silently converted to attack',()=>assert.equal(clip(p(),'radish','missing_slot'),undefined));
test('Radis preserves the original four atlas frames and measured anchor',()=>{const a=clip(p());assert.equal(a.id,'radish_throw');assert.equal(a.frames.length,4);assert.deepEqual(a.frames[0].region,{x:9,y:11,width:629,height:558});near(duration(a),.35);near(a.markers.find(m=>m.type==='release')!.at,.182);assert.ok(a.frames.every(f=>f.anchor&&f.asset===a.frames[0].asset));});
test('sheet grid treats slightly offset crops as the same row and column',()=>{assert.deepEqual(sheetGrid(clip(p()).frames),{columns:2,rows:2});assert.deepEqual(sheetGrid([]),{columns:4,rows:1});});
test('transparent gutters identify a new sheet while an opaque image stays uncertain',()=>{
 const pixels=(columns:number,rows:number)=>{const width=columns*60,height=rows*60,data=new Uint8ClampedArray(width*height*4);for(let row=0;row<rows;row++)for(let column=0;column<columns;column++)for(let y=row*60+6;y<(row+1)*60-6;y++)for(let x=column*60+6;x<(column+1)*60-6;x++)data[(y*width+x)*4+3]=255;return {width,height,data};};
 const square=pixels(2,2),strip=pixels(4,1);
 assert.deepEqual(sheetGridFromPixels(square.width,square.height,square.data),{columns:2,rows:2});
 assert.deepEqual(sheetGridFromPixels(strip.width,strip.height,strip.data),{columns:4,rows:1});
 const opaque=new Uint8ClampedArray(120*120*4);for(let i=3;i<opaque.length;i+=4)opaque[i]=255;
 assert.equal(sheetGridFromPixels(120,120,opaque),null);
});
test('existing character clips are found on their character while shared clips stay common',()=>{const x=p(),animations=x.presentation!.animations;assert.equal(animationOwnerId(x,animations.find(a=>a.id==='radish_throw')!),'radish');assert.equal(animationOwnerId(x,animations.find(a=>a.id==='move_litterer')!),'litterer');assert.equal(animationOwnerId(x,animations.find(a=>a.id==='default_idle')!),undefined);const clip=animations.find(a=>a.id==='radish_throw')!;clip.ownerSpeciesId='';assert.equal(animationOwnerId(x,clip),undefined);clip.ownerSpeciesId='radish';assert.deepEqual(errors(x),[]);assert.equal(parseGameProject(JSON.parse(JSON.stringify(x))).presentation!.animations.find(a=>a.id===clip.id)!.ownerSpeciesId,'radish');});
test('seed catalog marks every personal animation explicitly',()=>{const x=p(),animations=x.presentation!.animations;assert.equal(animations.filter(a=>!!a.ownerSpeciesId).length,42);assert.equal(animationOwnerId(x,animations.find(a=>a.id==='lavender_mist')!),'lavender');assert.equal(animations.filter(a=>!a.ownerSpeciesId).length,8);assert.equal(animationOwnerId(x,animations.find(a=>a.id==='rose_punch_combo')!),'rose');assert.equal(animationOwnerId(x,animations.find(a=>a.id==='hazel_defense')!),'hazel');assert.deepEqual(errors(x),[]);});
test('a character animation cannot be assigned to the shared profile',()=>{const x=p(),a=x.presentation!.animations.find(a=>a.id==='radish_throw')!;a.ownerSpeciesId='radish';x.presentation!.profiles.find(pr=>pr.id===x.presentation!.defaultProfileId)!.slots.find(s=>s.slot==='attack')!.animationId=a.id;assert.ok(errors(x).some(e=>e.path==='presentation.animations.radish_throw'&&e.message.includes('profil commun')));});
test('changing one character action isolates a shared profile',()=>{const x=p(),radish=species(x,'radish')!,other=species(x,'rose')!,original=x.presentation!.defaultProfileId;radish.animationProfileId=original;other.animationProfileId=original;setSpeciesAnimation(x,'radish','attack','radish_throw');assert.notEqual(radish.animationProfileId,original);assert.equal(other.animationProfileId,original);assert.equal(resolveAnimation(x,radish,'attack')?.id,'radish_throw');assert.equal(resolveAnimation(x,other,'attack')?.id,'default_attack');assert.deepEqual(errors(x),[]);});
for(const [t,index] of [[0,0],[.051,0],[.052,1],[.181,1],[.182,2],[.2301,3],[100,3]])test('atlas frame sampling at '+t,()=>assert.equal(frameAt(clip(p()),t).index,index));
test('loop sampling wraps without duplicating gameplay callbacks',()=>{const a=clip(p());a.loop=true;assert.equal(frameAt(a,duration(a)+.01).index,0);assert.equal(frameAt(a,-1).index,0);});
for(const preset of ['none','breath','sway','bounce','shake','recoil','spin','pulse','fade_in','fade_out'] as const)test('pure local transform '+preset+' is finite and non-mutating',()=>{const a=clip(p());a.kind='combined';a.motion.preset=preset;const before=JSON.stringify(a);const value=sample(a,.123);assert.ok(Object.values(value).every(Number.isFinite));assert.equal(JSON.stringify(a),before);assert.deepEqual(sample(a,.123,true),a.transform);});
test('mirror applies to local launch point, not entity coordinates',()=>{const a=clip(p());a.kind='frames';a.transform={x:5,y:3,rotation:0,scaleX:1,scaleY:1,opacity:1};a.attachments=[{id:'launch',x:.9,y:.2}];const l=attachmentPoint(a,0,'launch',{x:100,y:100},false,{x:.5,y:1}),r=attachmentPoint(a,0,'launch',{x:100,y:100},true,{x:.5,y:1});assert.deepEqual(l,{x:45,y:-77});assert.deepEqual(r,{x:-35,y:-77});});
test('one semantic ability resolves two species-specific clips',()=>{const x=p(),ability=x.combat!.abilities.find(a=>a.id==='ab_basic_shot')!;species(x,'rose')!.ability_ids=[ability.id];const r=releasePlan(x,species(x,'radish')!,ability,1.4),b=releasePlan(x,species(x,'rose')!,ability,1.4);assert.equal(r.slot,'attack');assert.equal(b.slot,'attack');assert.notEqual(r.animationId,b.animationId);assert.deepEqual(errors(x),[]);});
test('release marker, fallback and immediate plans are explicit',()=>{const x=p(),a=x.combat!.abilities.find(a=>a.id==='ab_basic_shot')!,s=species(x,'radish')!;near(releasePlan(x,s,a,1.4).delay,.182);clip(x).markers=[];a.presentation!.delay=.07;near(releasePlan(x,s,a,1.4).delay,.07);a.presentation!.release='immediate';near(releasePlan(x,s,a,1.4).delay,0);});
test('short cadence scales both visual duration and release delay',()=>{const x=p(),a=x.combat!.abilities.find(a=>a.id==='ab_basic_shot')!;const plan=releasePlan(x,species(x,'radish')!,a,.175);near(plan.speed,2);near(plan.duration,.175);near(plan.delay,.091);a.presentation!.fitCadence=false;near(releasePlan(x,species(x,'radish')!,a,.175).delay,.182);});
test('forward markers include each boundary once, rewind is presentation-free',()=>{const a=clip(p());a.markers=[{id:'one',type:'release',at:.1,ref:'',attach:'launch'},{id:'two',type:'vfx',at:.2,ref:'fx',attach:'center'}];assert.equal(crossedMarkers(a,0,.1).length,1);assert.equal(crossedMarkers(a,.1,.2).length,1);assert.deepEqual(crossedMarkers(a,.2,.1),[]);assert.equal(crossedMarkers(a,.2,.3).length,0);});
test('film playback collects only sound and VFX, never release',()=>{const x=p(),d=film(x),a=clip(x);a.markers=[{id:'r',type:'release',at:.1,ref:'',attach:'launch'},{id:'s',type:'sound',at:.11,ref:x.presentation!.audio[0].id,attach:'head'},{id:'v',type:'vfx',at:.12,ref:x.presentation!.vfx[0].id,attach:'launch'}];assert.deepEqual(filmCues(x,d.shots[0],0,.3).map(c=>c.type),['sound','vfx']);assert.deepEqual(filmCues(x,d.shots[0],.3,0),[]);assert.deepEqual(filmCues(x,d.shots[0],.3,.3),[]);});
test('film actor delay, speed and exit bound marker playback',()=>{const x=p(),d=film(x),a=clip(x),actor=d.shots[0].actors[0];a.markers=[{id:'v',type:'vfx',at:.2,ref:x.presentation!.vfx[0].id,attach:'head'}];actor.entry.delay=1;actor.animation!.speed=2;assert.equal(filmCues(x,d.shots[0],0,1).length,0);near(filmCues(x,d.shots[0],1,1.2)[0].at,1.1);actor.exit={preset:'fade',start:0,duration:.5};assert.equal(filmCues(x,d.shots[0],1,1.2).length,0);});
test('film references exactly one matching shared catalog',()=>{const x=p(),d=film(x);assert.deepEqual(cinematicPresentationIssues(d,x),[]);d.presentationCatalog!.projectId='foreign';assert.ok(cinematicPresentationIssues(d,x).length);delete d.presentationCatalog;assert.ok(cinematicPresentationIssues(d,x).length);});
test('static film has no implicit presentation dependency',()=>assert.deepEqual(cinematicPresentationIssues(newCinematic(),p()),[]));
for(const [name,mutate] of [
 ['missing animation',(x:GameProject)=>{x.presentation!.profiles[0].slots[0].animationId='absent';}],
 ['empty sequence',(x:GameProject)=>{clip(x).frames=[];}],
 ['negative duration',(x:GameProject)=>{clip(x).frames[0].duration=-1;}],
 ['zero duration',(x:GameProject)=>{clip(x).frames[0].duration=0;}],
 ['marker past end',(x:GameProject)=>{clip(x).markers[0].at=5;}],
 ['duplicate release',(x:GameProject)=>{clip(x).markers.push({...clip(x).markers[0],id:'duplicate'});}],
 ['looping attack',(x:GameProject)=>{clip(x).loop=true;}],
 ['executable marker',(x:GameProject)=>{(clip(x).markers[0] as any).type='execute';(clip(x).markers[0] as any).script='damage()';}],
 ['missing sound',(x:GameProject)=>{clip(x).markers.push({id:'s',type:'sound',at:0,ref:'absent',attach:'center'});}],
 ['missing projectile animation',(x:GameProject)=>{x.combat!.projectiles[0].presentation!.animationId='absent';}],
 ['missing projectile presentation',(x:GameProject)=>{delete x.combat!.projectiles[0].presentation;}],
 ['missing v4 catalog',(x:GameProject)=>{delete x.presentation;}],
 ['unsafe resource',(x:GameProject)=>{clip(x).frames[0].asset='library://../outside.png';}],
] as [string,(x:GameProject)=>void][])test('presentation validation rejects '+name,()=>{const x=p();mutate(x);assert.ok(errors(x).length);assert.throws(()=>parseGameProject(x));});
test('v4 recovery does not silently regenerate a removed catalog',()=>{const x=p();delete x.presentation;assert.throws(()=>parseGameDraft(x));});
test('all optional sounds absent remains valid',()=>{const x=fixturePresentation(p(),'library://pixel.png');assert.deepEqual(errors(x),[]);assert.ok(presentationIssues(x).every(e=>e.severity!=='error'));});
test('one sound and one VFX channel use species then ability then default priorities',()=>{const x=p(),s=species(x,'radish')!,profile=x.presentation!.profiles.find(q=>q.id===s.animationProfileId)!;profile.events=profile.events.filter(e=>e.event!=='release');profile.events.push({event:'release',soundId:'species_sound',vfxId:'',attach:'head'});const value=eventCue(x,s,'release',{soundId:'ability_sound',vfxId:'ability_vfx',attach:'launch'});assert.equal(value.soundId,'species_sound');assert.equal(value.vfxId,'ability_vfx');});
test('shared asset closure contains a repeated atlas once',()=>{const x=p(),refs=presentationAssets(x);assert.equal(refs.length,new Set(refs).size);assert.equal(refs.filter(r=>r===clip(x).frames[0].asset).length,1);assert.ok(presentationUsages(x).references.radish_throw.length>=1);});
test('catalog edits participate in undo and redo without copying external files',()=>{const x=p(),y=structuredClone(x);clip(y).frames[0].duration=.06;let h=historyReducer(createHistory(x),{type:'commit',value:y});h=historyReducer(h,{type:'undo'});assert.deepEqual(h.present,x);h=historyReducer(h,{type:'redo'});assert.deepEqual(h.present,y);});
test('real JSON save, reopen and crash recovery retain profiles and markers',()=>temp(async root=>{const x=p(),docs=new GameDocuments(path.join(root,'profile'));clip(x).markers[0].at=.19;const saved=await docs.save(x,'',path.join(root,'scene.game.json'));assert.deepEqual((await docs.open(saved.path)).project.presentation,x.presentation);await docs.recover(x);assert.deepEqual((await new GameDocuments(path.join(root,'profile')).bootstrap()).recovery!.presentation,x.presentation);}));
test('PNG header and real region preflight reject out-of-bounds atlas',()=>temp(async root=>{assert.deepEqual(imageDimensions(PIXEL_PNG),{width:1,height:1});assert.throws(()=>imageDimensions(Buffer.from('not an image')));await fs.writeFile(path.join(root,'pixel.png'),PIXEL_PNG);const x=fixturePresentation(p(),'library://pixel.png');await validatePresentationRegions(x,root);clip(x).frames[0].region={x:0,y:0,width:2,height:1};await assert.rejects(validatePresentationRegions(x,root),/hors image/);}));
test('linked unopened cinematic protects directly used clip; missing embedded film is reported',()=>{const x=p();ensureCampaign(x);const d=film(x);d.title='Atelier';d.shots[0].actors[0].animation={mode:'animation',animationId:'radish_throw',speciesId:'radish',slot:'attack',speed:1};x.cinematics=[d];x.campaign!.cinematics=[{id:'film',title:'Atelier',file:'film.json',documentId:d.id}];let usages=presentationUsages(x);assert.ok(usages.references.radish_throw.some(ref=>ref.startsWith('Film « Atelier »')));assert.deepEqual(usages.errors,[]);x.cinematics=[];usages=presentationUsages(x);assert.deepEqual(usages.errors,['Atelier : Cinématique absente du projet.']);});

function unusedAnimation(x:GameProject,id='unused_animation') {
 const animation={...newAnimation(),id,ownerSpeciesId:''};x.presentation!.animations.push(animation);return animation;
}
test('one index includes closed films, unplaced films and the continuation after the endpoint exactly once',()=>{
 const x=p(),animation=unusedAnimation(x),before=structuredClone(x);
 x.cinematics=['Film fermé','Suite après la fin','Film hors parcours'].map((title,index)=>{const d=film(x);d.id='usage_film_'+index;d.title=title;d.shots[0].actors[0].animation={mode:'animation',animationId:animation.id,speciesId:'radish',slot:'attack',speed:1};return d;});
 x.campaign={cinematics:x.cinematics.slice(0,2).map((d,index)=>({id:'usage_link_'+index,title:d.title,file:d.id+'.json',documentId:d.id})),steps:[{id:'usage_step',kind:'cinematic',cinematicId:'usage_link_0',skippable:true},{id:'usage_end',kind:'end'},{id:'usage_after_end',kind:'cinematic',cinematicId:'usage_link_1',skippable:true}]};
 const snapshot=structuredClone(x),usages=presentationUsages(x);
 assert.equal(usages.references[animation.id].length,3);assert.equal(new Set(usages.references[animation.id]).size,3);
 for(const d of x.cinematics)assert.ok(usages.references[animation.id].some(ref=>ref.includes(d.title)));
 assert.deepEqual(usages.errors,[]);assert.deepEqual(x,snapshot);assert.equal(presentationUsages(before).references[animation.id],undefined);
});
test('presentation references update immediately when a film binding is changed or undone',()=>{
 const x=p(),animation=unusedAnimation(x),d=film(x);x.cinematics=[d];
 const actor=d.shots[0].actors[0];actor.animation={mode:'animation',animationId:animation.id,speciesId:'radish',slot:'attack',speed:1};
 let history=historyReducer(createHistory(x),{type:'commit',value:{...structuredClone(x),cinematics:[]}});
 assert.equal(presentationUsages(history.present).references[animation.id],undefined);
 history=historyReducer(history,{type:'undo'});assert.equal(presentationUsages(history.present).references[animation.id].length,1);
 history=historyReducer(history,{type:'redo'});assert.equal(presentationUsages(history.present).references[animation.id],undefined);
});
test('removal revalidates newly added references against the current draft',()=>{
 const x=p(),animation=unusedAnimation(x);assert.ok(presentationRemovalIndex(x,'animations',animation.id)>=0);
 const d=film(x);d.shots[0].actors[0].animation={mode:'animation',animationId:animation.id,speciesId:'radish',slot:'attack',speed:1};x.cinematics=[d];
 const before=structuredClone(x);assert.throws(()=>presentationRemovalIndex(x,'animations',animation.id),/encore utilisée/);assert.deepEqual(x,before);
});
test('removal of an already missing definition cannot select the final list item',()=>{
 const x=p(),animation=unusedAnimation(x),last=unusedAnimation(x,'keep_last');
 assert.ok(presentationRemovalIndex(x,'animations',animation.id)>=0);x.presentation!.animations=x.presentation!.animations.filter(a=>a.id!==animation.id);
 const before=structuredClone(x);assert.throws(()=>presentationRemovalIndex(x,'animations',animation.id),/n’existe plus/);assert.equal(x.presentation!.animations.at(-1)!.id,last.id);assert.deepEqual(x,before);
});
test('missing campaign films block deletion even of an otherwise unused definition',()=>{
 const x=p(),animation=unusedAnimation(x);x.campaign={steps:[],cinematics:[{id:'missing_link',title:'Film manquant',file:'missing.json',documentId:'missing_document'}]};
 const before=structuredClone(x);assert.throws(()=>presentationRemovalIndex(x,'animations',animation.id),/Film manquant/);assert.deepEqual(x,before);
});
test('all presentation reference families protect definitions, including marker and projectile cues',()=>{
 const x=p(),profile=x.presentation!.profiles[0],sound=x.presentation!.audio[0],vfx=x.presentation!.vfx[0];
 for(const [section,id] of [['profiles',profile.id],['audio',sound.id],['vfx',vfx.id]] as const)assert.throws(()=>presentationRemovalIndex(x,section,id),/encore utilisée/);
 const usages=presentationUsages(x);assert.ok(usages.references[sound.id].some(ref=>ref.endsWith('.ref')||ref.endsWith('.soundId')));assert.ok(usages.references[vfx.id].some(ref=>ref.endsWith('.vfxId')||ref.endsWith('.trailVfxId')||ref.endsWith('.ref')));
});
test('reference indexing safely handles author IDs that match object prototype names',()=>{
 const x=p(),animation=unusedAnimation(x,'constructor'),d=film(x);d.shots[0].actors[0].animation={mode:'animation',animationId:animation.id,speciesId:'radish',slot:'attack',speed:1};x.cinematics=[d];
 assert.equal(presentationUsages(x).references.constructor.length,1);assert.throws(()=>presentationRemovalIndex(x,'animations',animation.id),/encore utilisée/);
});
test('film serialization preserves the shared animation binding',()=>{const x=p(),d=film(x);assert.deepEqual(parseCinematic(JSON.parse(JSON.stringify(d))).shots[0].actors[0].animation,d.shots[0].actors[0].animation);});
test('publication resolves shared catalog and film closure once with no duplicate image',()=>temp(async root=>{const x=fixturePresentation(p(),'library://pixel.png');ensureCampaign(x);const d=film(x);d.presentationCatalog!.file='authoring/custom.game.json';await fs.writeFile(path.join(root,'pixel.png'),PIXEL_PNG);await fs.writeFile(path.join(root,'film.json'),JSON.stringify(d));x.cinematics=[d];x.campaign!.cinematics=[{id:'film',title:'Atelier',file:'film.json',documentId:d.id}];x.campaign!.steps.unshift({id:'intro_presentation',kind:'cinematic',cinematicId:'film',skippable:true});const plan=await planCampaign(x,root);assert.equal(plan.check.assets,1);const file=plan.files.find(f=>f.relative.endsWith('.cinematic.json'))!;assert.equal(JSON.parse(file.text!).presentationCatalog.file,'content/design/game_content.json');const target=path.join(root,'game');for(const marker of ['project.godot','app/controllers/campaign_flow.gd','domain/logic/event_runtime.gd','domain/presentation/animation_registry.gd']){await fs.mkdir(path.dirname(path.join(target,marker)),{recursive:true});await fs.writeFile(path.join(target,marker),'fixture');}await fs.mkdir(path.join(target,'content/design'),{recursive:true});await publishCampaign(x,target,root);await publishCampaign(x,target,root);assert.deepEqual(await fs.readdir(path.join(target,'LunariaArtLibrary')),['pixel.png']);assert.equal((await fs.readdir(path.join(target,'content/cinematics/studio'))).length,1);assert.equal(d.presentationCatalog!.file,'authoring/custom.game.json');}));
test('publication updates sourceAssetRef at canonical path and rejects stale target game schema',()=>temp(async root=>{
 const x=fixturePresentation(p(),'library://pixel.png');ensureCampaign(x);
 const cineAnim={...newAnimation('walk'),id:'cine_walk_ref',scope:'cinematic' as const,kind:'frames' as const,frames:[{asset:'library://pixel.png' as const,duration:.2}],duration:.2,sourceAssetRef:'library://pose.png' as const};
 x.presentation!.animations.push(cineAnim);
 await fs.writeFile(path.join(root,'pixel.png'),PIXEL_PNG);
 await fs.writeFile(path.join(root,'pose.png'),PIXEL_PNG);
 const target=path.join(root,'game');
 for(const marker of ['project.godot','app/controllers/campaign_flow.gd','domain/logic/event_runtime.gd','domain/presentation/animation_registry.gd']){await fs.mkdir(path.dirname(path.join(target,marker)),{recursive:true});await fs.writeFile(path.join(target,marker),'fixture');}
 await fs.mkdir(path.join(target,'content/design'),{recursive:true});
 await fs.mkdir(path.join(target,'LunariaArtLibrary'),{recursive:true});
 await fs.writeFile(path.join(target,'LunariaArtLibrary/pose.png'),Buffer.from('older-pose-bytes'));
 await fs.writeFile(path.join(target,'content/design/game_content.json'),'{"previous":true}');
 const staleSchema=structuredClone(GAME_SCHEMA);
 delete staleSchema.properties!.presentation.properties!.animations.items!.properties!.sourceAssetRef;
 await fs.writeFile(path.join(target,'content/design/game-project.schema.json'),JSON.stringify(staleSchema));
 await assert.rejects(publishCampaign(x,target,root),/contrat obsolète.*sourceAssetRef/);
 assert.equal(await fs.readFile(path.join(target,'content/design/game_content.json'),'utf8'),'{"previous":true}');
 await fs.writeFile(path.join(target,'content/design/game-project.schema.json'),JSON.stringify(GAME_SCHEMA));
 const published=await publishCampaign(x,target,root);
 const written=JSON.parse(await fs.readFile(published.path,'utf8')) as GameProject;
 const writtenAnim=written.presentation!.animations.find(a=>a.id==='cine_walk_ref')!;
 assert.equal(writtenAnim.sourceAssetRef,'library://pose.png');
 assert.deepEqual(await fs.readFile(path.join(target,'LunariaArtLibrary/pose.png')),PIXEL_PNG);
}));
