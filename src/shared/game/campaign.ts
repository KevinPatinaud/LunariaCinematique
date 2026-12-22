import { logicFilmIds } from './logic.js';
import {objectiveText} from './levelObjectives.js';
import type { CampaignSequence, CampaignStep, GameProject, ProgressionMilestoneKind } from './types.js';
export const isProgressionMilestone=(step:CampaignStep):step is Extract<CampaignStep,{kind:ProgressionMilestoneKind}>=>step.kind==='unlock_travel_book'||step.kind==='unlock_herbarium';
/** Authoring projects may contain unused levels; publishing never changes that document. */
export function campaignOf(project:GameProject):CampaignSequence {
 const campaign = project.campaign ?? {
  steps: project.levels.map((level) => ({ id: 'step_' + level.id, kind: 'level' as const, levelId: level.id })),
  cinematics: [],
 };
 const archives = project.contentArchives;
 if (!archives || (!archives.levels.length && !archives.cinematics.length)) return campaign;
 const levelIds = new Set(archives.levels);
 const documentIds = new Set(archives.cinematics);
 const filmIds = new Set(campaign.cinematics
  .filter((film) => documentIds.has(film.documentId))
  .map((film) => film.id));
 const steps = campaign.steps.filter((step) => {
  if (step.kind === 'level') return !levelIds.has(step.levelId);
  if (step.kind === 'cinematic') return !filmIds.has(step.cinematicId);
  return true;
 });
 return steps.length === campaign.steps.length ? campaign : { ...campaign, steps };
}
export function ensureCampaign(project:GameProject):CampaignSequence {
 return project.campaign = campaignOf(project);
}
/** The end card, passive progression milestones, and everything after end are outside playable steps. */
export function playableCampaignSteps(project:GameProject):CampaignStep[] {
 const steps=campaignOf(project).steps,end=steps.findIndex(s=>s.kind==='end');
 return (end<0?steps:steps.slice(0,end)).filter(s=>!isProgressionMilestone(s));
}
/** Playable cursor index from which a passive progression milestone unlocks (-1 = locked past end, 0 = unlocked from start). */
export function milestoneUnlockCursor(steps:CampaignStep[],target:ProgressionMilestoneKind):number {
 let playable=0,sawEnd=false;
 for(const step of steps){
  if(step.kind===target)return sawEnd?-1:playable;
  if(step.kind==='end'){sawEnd=true;continue;}
  if(isProgressionMilestone(step))continue;
  if(!sawEnd)playable++;
 }
 return 0;
}
export function isMilestoneUnlocked(steps:CampaignStep[],target:ProgressionMilestoneKind,cursor:number):boolean {
 const threshold=milestoneUnlockCursor(steps,target);
 return threshold>=0&&cursor>=threshold;
}
export function travelBookUnlockCursor(steps:CampaignStep[]):number {
 return milestoneUnlockCursor(steps,'unlock_travel_book');
}
export function isTravelBookUnlocked(steps:CampaignStep[],cursor:number):boolean {
 return isMilestoneUnlocked(steps,'unlock_travel_book',cursor);
}
export function herbariumUnlockCursor(steps:CampaignStep[]):number {
 return milestoneUnlockCursor(steps,'unlock_herbarium');
}
export function isHerbariumUnlocked(steps:CampaignStep[],cursor:number):boolean {
 return isMilestoneUnlocked(steps,'unlock_herbarium',cursor);
}
export function moveCampaignStep(steps:CampaignStep[],id:string,beforeId:string|null):CampaignStep[] {
 if(id===beforeId)return steps;
 const moving=steps.find(s=>s.id===id);
 if(!moving||beforeId!==null&&!steps.some(s=>s.id===beforeId))return steps;
 const next=steps.filter(s=>s.id!==id),at=beforeId===null?next.length:next.findIndex(s=>s.id===beforeId);
 next.splice(at,0,moving);return next;
}
/** Portable, relative JSON reference. Root selection is a separate desktop permission. */
export function safeMoviePath(file:unknown):file is string {
 return typeof file==='string'&&file.length>0&&file.length<=1024&&/\.json$/i.test(file)&&
 !/[<>:"\\|?*#\x00-\x1f]/.test(file)&&file.split('/').every(x=>x!==''&&x!=='.'&&x!=='..'&&!/[ .]$/.test(x)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x));
}
/** Clear catalog visibility flags on an isolated game snapshot. */
export function stripSpeciesArchives(project:GameProject):void {
 for(const species of [...project.balance.plants,...project.balance.enemies])delete species.archived;
}
/** Copy only the levels and films reachable from the linear campaign, in playback order. */
export function compileCampaign(project:GameProject):GameProject {
 const result=structuredClone(project),campaign=ensureCampaign(result);
 delete result.contentArchives;
 delete result.cinematicSelections;
 const end=campaign.steps.findIndex(s=>s.kind==='end');
 if(end>=0){
  const deferredMilestones=campaign.steps.slice(end+1).filter(isProgressionMilestone);
  campaign.steps=campaign.steps.slice(0,end+1);
  campaign.steps.push(...deferredMilestones);
 }
 const levelIds=campaign.steps.filter((s):s is Extract<CampaignStep,{kind:'level'}>=>s.kind==='level').map(s=>s.levelId);
 result.levels=levelIds.map(id=>{const level=result.levels.find(l=>l.id===id);if(!level)throw Error('Niveau absent : '+id);return level;});
 for(const level of result.levels)level.objectiveText=objectiveText(level);
 const filmIds=new Set(campaign.steps.filter((s):s is Extract<CampaignStep,{kind:'cinematic'}>=>s.kind==='cinematic').map(s=>s.cinematicId));
 for(const id of logicFilmIds(result))filmIds.add(id);
 campaign.cinematics=campaign.cinematics.filter(f=>filmIds.has(f.id));
 // Archiving is a Studio catalog preference. Keep every species and its references playable.
 stripSpeciesArchives(result);
 return result;
}
/** Pure progress model mirrored by campaign_sequence.gd. Replay never advances a frontier. */
export function advanceCampaign(steps:CampaignStep[],cursor:number,stepId:string,event:'victory'|'finished'|'skip'|'defeat'|'abort'|'error',preview=false):number {
 const runtimeSteps=steps.filter(s=>!isProgressionMilestone(s));
 const step=runtimeSteps[cursor];if(preview||!step||step.id!==stepId)return cursor;
 const end=runtimeSteps.findIndex(s=>s.kind==='end');
 if(end>=0&&cursor>=end)return cursor;
 if(step.kind==='plant_card')return event==='finished'?cursor+1:cursor;
 if(step.kind==='level')return event==='victory'?cursor+1:cursor;
 return step.kind==='cinematic'&&(event==='finished'||event==='skip'&&step.skippable)?cursor+1:cursor;
}
