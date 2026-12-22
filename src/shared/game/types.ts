import type { PresentationCatalog, SpeciesVisual } from '../presentation/types.js';
import type { LogicCatalog, LevelEvent } from './logic.js';
import type { CombatCatalog } from './combat.js';
import type { Cinematic, AssetRef, LibrarySnapshot } from '../model.js';
import type { HomeScreen } from './homeScreen.js';
import type { StartupScreen } from './startupScreen.js';
import type { EnemyRules } from './enemyRules.js';
import type { LevelLunaRewards, LunaEconomyConfig } from './lunas.js';
/** Game authoring contract. Level records contain references, never combat-stat overrides. */
export const DAMAGE_TYPES = ['physical','piercing','toxic','pure'] as const;
export type DamageType = typeof DAMAGE_TYPES[number];
export const DAMAGE_LABELS: Record<DamageType,string> = {physical:'Physique',piercing:'Perforant',toxic:'Toxique',pure:'Pur (ignore les protections)'};
export const CONTINENTS = ['Europe','Afrique','Asie','Océanie','Amériques'] as const;
export const BEHAVIORS = ['projectile','guard','pierce','splash','sniper','spores','thorns','healer','repair','buffer','water','slow','snare','weaken','recycler'] as const;
export type Behavior = typeof BEHAVIORS[number];
export type Resistances = {physical:number;piercing:number;toxic:number};
export interface PlantDefinition {
 archived?:boolean;
 animationProfileId?:string;visual?:SpeciesVisual;behaviorId?:string;ability_ids?:string[];id:string;name:string;role:string;description:string;ability:string;personality:string;
 cost:number;cooldown:number;max_hp:number;rate:number;damage:number;range:number;behavior:Behavior;
 effect_radius:number;effect_strength:number;color:string;chapter:number;unlock:number;
 damage_type:DamageType;armor:number;resistances:Resistances;
}
export interface EnemyDefinition {rules?:EnemyRules;archived?:boolean;animationProfileId?:string;visual?:SpeciesVisual;behaviorId?:string;ability_ids?:string[];id:string;name:string;hp:number;speed:number;attack:number;reward:number;reach:number;damage_type:DamageType;armor:number;resistances:Resistances;special_damage:number}
/** Archived species remain available for existing references. */
export const activePlants=(plants:PlantDefinition[])=>plants.filter(plant=>!plant.archived);
export const plantChoices=(plants:PlantDefinition[],selected:string | readonly string[]='')=>
 plants.filter(plant=>!plant.archived||(typeof selected==='string'?plant.id===selected:selected.includes(plant.id)));
export const speciesChoices=(balance:GameProject['balance'],selectedId='')=>[
 ...plantChoices(balance.plants,selectedId), ...enemyChoices(balance.enemies,selectedId),
];
export const activeEnemies=(enemies:EnemyDefinition[])=>enemies.filter(enemy=>!enemy.archived);
export const enemyChoices=(enemies:EnemyDefinition[],selectedId='')=>enemies.filter(enemy=>!enemy.archived||enemy.id===selectedId);
export const OBJECTIVES = ['defend','occupied_board','advance','escort','invasive_foci','protect_cell','repel_boss'] as const;
export const OBJECTIVE_LABELS:Record<typeof OBJECTIVES[number],string>={defend:'Repousser les vagues',occupied_board:'Plateau occupé',advance:'Conquérir les allées',escort:'Escorter les jeunes pousses',invasive_foci:'Foyers invasifs',protect_cell:'Protéger une case',repel_boss:'Contraindre un boss au repli'};
export interface ProtectedCell {row:number;col:number;image:`library://${string}`;maxHp:number;armor:number;resistances:Resistances}
export interface EscortSettings {laneCounts:number[];speed:number;maxHp:number;departureInterval:number;image:`library://${string}`}
export const defaultEscort=():EscortSettings=>({laneCounts:[0,0,1,0,0],speed:0.12,maxHp:120,departureInterval:8,image:'library://02_characters/pousses/individuals/Sprite végétal Lunaria en marche.png'});
export const isConquest=(type:LevelDefinition['objective']['type'])=>type==='advance'||type==='escort';
export interface InvasiveFoci {focusEnemyId?:string;positions:{row:number;col:number}[];reinforcementEnemyId:string;interval:number}
export const defaultInvasiveFoci=():InvasiveFoci=>({focusEnemyId:'plaque',positions:[{row:1,col:5},{row:3,col:5}],reinforcementEnemyId:'runner',interval:30});
/** Inclusive board rectangle. A single cell has equal minimum and maximum coordinates. */
export interface SpawnArea {rowMin:number;rowMax:number;colMin:number;colMax:number}
export interface SpawnGroup {id:string;enemyId:string;count:number;lane:number;start:number;interval:number;placement?:SpawnArea}
export const DEFAULT_WAVE_SEED_REWARD=50;
export interface WaveDefinition {id:string;groups:SpawnGroup[];seedReward?:number}
export interface LevelDefinition {
 events?:LevelEvent[];id:string;title:string;subtitle:string;act:number;location:string;terrainImage?:`library://${string}`;restoredTerrainImage?:`library://${string}`;startingEnergy:number;allowedPlants:string[];
 objective:{type:typeof OBJECTIVES[number];target:number};laneCaptureSeedReward?:number;lunaRewards?:LevelLunaRewards;escort?:EscortSettings;protectedCell?:ProtectedCell;invasiveFoci?:InvasiveFoci;objectiveText:string;objectiveTextMode?:'automatic'|'custom';tip:string;waves:WaveDefinition[];
}
export interface CampaignFilm {id:string;title:string;file:string;documentId:string}
export type ProgressionMilestoneKind = 'unlock_travel_book' | 'unlock_herbarium';
export type CampaignStep = {id:string;kind:'level';levelId:string} | {id:string;kind:'cinematic';cinematicId:string;skippable:boolean;splitAfterShotId?:string;continuationOf?:string} | {id:string;kind:'plant_card';plantId:string} | {id:string;kind:'unlock_herbarium'} | {id:string;kind:'unlock_travel_book'} | {id:string;kind:'end'};
export interface CampaignSequence {steps:CampaignStep[];cinematics:CampaignFilm[]}
export interface CampaignCheck {films:number;assets:number;steps:number;levels:number;warnings:string[]}
export interface CampaignPublishDiff {
 filmChanges?:{title:string;before:number|null;after:number;added:number[];removed:number[]}[];
 assetsAdded:number;
 assetsUpdated:number;
 assetsUnchanged:number;
 filmsAdded:number;
 filmsUpdated:number;
 filmsUnchanged:number;
 orphanFilms:number;
 orphanVersionedAssets:number;
 contentChanged:boolean;
 startupScreenChanged:boolean;
 changedPaths:string[];
}
export interface CampaignPublishPreview extends CampaignCheck {
 planId:string;
 gameRoot:string;
 diff:CampaignPublishDiff;
 upToDate:boolean;
 godotAvailable:boolean;
}
export type CampaignPublishPhase = 'save'|'plan'|'assets'|'commit'|'cleanup'|'import';
export interface CampaignPublishProgress {
 phase:CampaignPublishPhase;
 message:string;
 completed?:number;
 total?:number;
}
export interface CampaignPublishProgressEvent extends CampaignPublishProgress {requestId:string}
export interface CampaignPublishExecuteOptions {
 planId:string;
 requestId:string;
 pruneOrphans?:boolean;
 importGodot?:boolean;
}
export interface CampaignPublishResult extends CampaignCheck {
 path:string;
 gameRoot:string;
 diff:CampaignPublishDiff;
 cleanedOrphans:number;
 importedGodot:boolean;
}
export interface ContentArchives {cinematics:string[];levels:string[]}
export interface CinematicAssetSelection {id:string;pinned:`library://${string}`[];hidden?:`library://${string}`[]}
export interface GameProject {schemaVersion:1|2|3|4;homeScreen?:HomeScreen;startupScreen?:StartupScreen;lunas?:LunaEconomyConfig;presentation?:PresentationCatalog;logic?:LogicCatalog;combat?:CombatCatalog;kind:'lunaria-game-project';id:string;title:string;balance:{plants:PlantDefinition[];enemies:EnemyDefinition[]};levels:LevelDefinition[];cinematics?:Cinematic[];campaign?:CampaignSequence;contentArchives?:ContentArchives;cinematicSelections?:CinematicAssetSelection[]}
export interface GameFile {project:GameProject;path:string;token:string;migrated?:boolean;backup?:boolean;preserved?:string}
export interface ProjectDiskConflict {path:string;revision:string;base:GameProject;remote:GameProject|null;error?:string}
export interface GameRecent {path:string;title:string;updatedAt:string}
export interface ProjectRecoveryContext {base:GameProject;path:string}
export interface GameBootstrap {recovery:GameProject|null;recent:GameRecent[];recoveryContext?:ProjectRecoveryContext;recoveryWarning?:string}
export interface GamePreviewResult {path:string;levelId:string;title:string;gameRoot:string;executable:string;simulated:boolean}
export type GameBuildTarget='windows'|'android';
export interface GameBuildResult {target:GameBuildTarget;artifact:string;logPath:string;sha256:string;bytes:number;durationMs:number;simulated:boolean}
export interface AndroidDevice {serial:string;state:string;name:string}
export interface AndroidDeploymentProgress {phase:'device'|'publish'|'build'|'install'|'launch';message:string}
export interface AndroidDeploymentEvent extends AndroidDeploymentProgress {requestId:string}
export interface AndroidDeploymentResult extends GameBuildResult {device:AndroidDevice;packageId:string;deploymentLogPath:string}
export interface CampaignBackupResult {folder:string;path:string;assets:number;bytes:number}
export interface PlayStoreExistingRelease {
 versionCode:number;
 versionName?:string;
 fileName:string;
 path:string;
 bytes:number;
 modifiedAt:string;
 signed:boolean;
}
export const PLAY_PRODUCTION_PACKAGE = 'com.savelunaria.game';
export interface PlayStoreReleasePreparation {
 publisherEmail?:string;
 planId:string;
 gameRoot:string;
 repositoryRoot:string;
 outputDir:string;
 packageName:string;
 currentVersionName:string;
 presetVersionCode:number;
 latestVersionCode:number;
 suggestedVersionCode:number;
 suggestedVersionName:string;
 usedVersionCodes:number[];
 existingReleases:PlayStoreExistingRelease[];
 signingKeyPresent:boolean;
 signingKeyPath:string;
 signingAlias:string;
 preflightPassed:boolean;
 blockers:string[];
 playConsoleUrl:string;
 campaignSteps:number;
 campaignLevels:number;
 campaignFilms:number;
 campaignAssets:number;
 campaignWarnings:string[];
 campaignDiff:CampaignPublishDiff;
 defaultReleaseNotes:string;
}
export type PlayStoreReleasePhase =
 |'save'
 |'publish'
 |'version'
 |'key'
 |'copy'
 |'clean'
 |'fonts'
 |'import'
 |'compress'
 |'reimport'
 |'verify-assets'
 |'export'
 |'sign'
 |'verify-bundle'
 |'play-access'
 |'play-upload'
 |'play-submit'
 |'play-status';
export interface PlayStoreReleaseProgress {
 phase:PlayStoreReleasePhase;
 message:string;
}
export interface PlayStoreReleaseProgressEvent extends PlayStoreReleaseProgress {requestId:string}
export interface PlayStoreReleaseRequest {
 publishToProduction?:boolean;
 planId:string;
 requestId:string;
 versionCode:number;
 versionName:string;
 releaseNotes:string;
 updatePresetVersion?:boolean;
 pruneOrphans?:boolean;
}
export interface PlayPublication {
 status:'submitted'|'review'|'published'|'action'|'failed'|'unknown'|'simulated';
 message:string;
}
export interface PlayStoreReleaseResult {
 publication?:PlayPublication;
 artifact:string;
 reportPath:string;
 logPath:string;
 packageName:string;
 versionCode:number;
 versionName:string;
 sha256:string;
 bytes:number;
 durationMs:number;
 signatureVerified:boolean;
 targetSdk:number;
 minSdk:number;
 pageAlignment:string;
 permissions:string[];
 levels:number;
 films:number;
 steps:number;
 playConsoleUrl:string;
 releaseNotes:string;
 simulated:boolean;
}
export interface MissingAssetRecoveryInspection {recoverable:AssetRef[];gameRoot?:string}
export interface MissingAssetRecoveryResult {restored:AssetRef[];skipped:AssetRef[];missing:AssetRef[];library:LibrarySnapshot|null}
export interface GameAPI {
 calibrate(project:GameProject,levelId:string,options:import('./calibration.js').RunOptions):Promise<import('./calibration.js').Trial[]|null>;
 combatMeasurements(project:GameProject):Promise<import('./calibration.js').CombatMeasurements>;
 stopCalibration(id:string):Promise<void>;
 onCalibrationProgress(handler:(p:{id:string;count:number;total:number})=>void):()=>void;
 inspectConflict(token:string):Promise<ProjectDiskConflict|null>;
 reconcile(project:GameProject,token:string,revision:string,draft:GameProject):Promise<GameFile>;
 bootstrap():Promise<GameBootstrap>;
 open():Promise<GameFile|null>;openRecent(path:string):Promise<GameFile>;save(project:GameProject,token:string,saveAs:boolean):Promise<GameFile|null>;
 backup(project:GameProject):Promise<CampaignBackupResult|null>;
 recover(project:GameProject,context?:ProjectRecoveryContext):Promise<void>;clearRecovery():Promise<void>;
 publish(project:GameProject):Promise<CampaignPublishResult|null>;
 preparePublish(project:GameProject,gameRoot?:string):Promise<CampaignPublishPreview|null>;
 executePublish(project:GameProject,options:CampaignPublishExecuteOptions):Promise<CampaignPublishResult>;
 choosePublishGameRoot():Promise<string|null>;
 onPublishProgress(callback:(progress:CampaignPublishProgressEvent)=>void):()=>void;
 testAbility(project:GameProject,sourceId:string,abilityId:string,targetId:string):Promise<{path:string}|null>;
 playLevel(project:GameProject,levelId:string):Promise<GamePreviewResult|null>;
 build(project:GameProject,target:GameBuildTarget,planId:string,pruneOrphans:boolean):Promise<GameBuildResult|null>;
 importPlayAccount():Promise<string|null>;
 preparePlayStoreRelease(project:GameProject):Promise<PlayStoreReleasePreparation|null>;
 buildPlayStoreRelease(project:GameProject,request:PlayStoreReleaseRequest):Promise<PlayStoreReleaseResult>;
 onPlayStoreReleaseProgress(callback:(progress:PlayStoreReleaseProgressEvent)=>void):()=>void;
 revealPlayStoreArtifact(filePath:string):Promise<void>;
 openPlayConsole():Promise<void>;
 deployAndroid(project:GameProject,requestId:string,planId:string,pruneOrphans:boolean):Promise<AndroidDeploymentResult|null>;
 onAndroidDeploymentProgress(callback:(progress:AndroidDeploymentEvent)=>void):()=>void;
 checkCampaign(project:GameProject):Promise<CampaignCheck>;
 inspectMissingAssets(refs:AssetRef[]):Promise<MissingAssetRecoveryInspection>;
 restoreMissingAssets(refs:AssetRef[]):Promise<MissingAssetRecoveryResult>;
}
export const newId = (prefix:string) => `${prefix}_${globalThis.crypto.randomUUID().replaceAll('-','').slice(0,12)}`;
export function newLevel(plants:string[], enemyId:string):LevelDefinition {
 return {events:[],id:newId('level'),title:'Nouveau niveau',subtitle:'',act:0,location:'',startingEnergy:520,allowedPlants:plants.slice(0,2),
 objective:{type:'defend',target:0},objectiveText:'Repousser les vagues.',objectiveTextMode:'automatic',tip:'',waves:[{id:newId('wave'),seedReward:DEFAULT_WAVE_SEED_REWARD,groups:[{id:newId('group'),enemyId,count:5,lane:-1,start:.25,interval:3.5}]}],
};
}
export function cloneLevel(level:LevelDefinition):LevelDefinition {
 const copy=structuredClone(level);copy.id=newId('level');copy.title=(copy.title+' — copie').slice(0,160);
 for(const event of copy.events??[])event.id=newId('event');
 for(const wave of copy.waves){wave.id=newId('wave');for(const group of wave.groups)group.id=newId('group');}return copy;
}
export const totalEnemies = (level:LevelDefinition) => level.waves.reduce((sum,w)=>sum+w.groups.reduce((n,g)=>n+g.count,0),0);
export function waveSchedule(wave:WaveDefinition):{at:number;enemyId:string;lane:number;groupId:string;placement?:SpawnArea}[]{
 return wave.groups.flatMap(g=>Array.from({length:g.count},(_,i)=>({at:g.start+i*g.interval,enemyId:g.enemyId,lane:g.lane,groupId:g.id,placement:g.placement}))).sort((a,b)=>a.at-b.at);
}
/** Shared calibration formula. Status effects are applied separately by the combat engine. */
export function damageAfterProtection(amount:number,type:DamageType,target:{armor:number;resistances:Resistances},armorBroken=false):number{
 const base=Math.max(0,amount);
 if(type==='pure')return base;
 return base*(1-target.resistances[type])*(type==='physical'&&!armorBroken?1-target.armor:1);
}

/** Preserve event wave targets through insertion/deletion. */
export function replaceWaves(level:LevelDefinition,waves:WaveDefinition[]):Pick<LevelDefinition,'waves'|'events'> {
 return {waves,...(level.events?{events:level.events.map(event=>{if(!['wave_start','wave_end'].includes(event.trigger.kind)||event.trigger.value===0)return event;const id=level.waves[event.trigger.value-1]?.id,index=waves.findIndex(w=>w.id===id);return {...event,enabled:index<0?false:event.enabled,trigger:{...event.trigger,value:index<0?0:index+1}};})}:{})};
}
