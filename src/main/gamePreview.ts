import { promises as fs } from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';
import { atomicJson, isWithin, readJson } from './files.js';
import { copyPreviewRuntime, includePreviewFile, inspectPreviewTree, invalidatePreviewIndex } from './previewRuntime.js';
import { publishCampaign } from './campaignPublisher.js';
import type { GameProject } from '../shared/game/types.js';

const GAME_MARKERS=['project.godot','app/controllers/campaign_flow.gd','domain/logic/event_runtime.gd','domain/presentation/animation_registry.gd'];
export const PREVIEW_PROFILE='user://lunaria-studio-preview.json';
export interface GamePreviewSettings {gameRoot?:string;godotPath?:string}
export interface GamePreviewResult {path:string;levelId:string;title:string;gameRoot:string;executable:string;simulated:boolean}

export async function validGameRoot(candidate:unknown):Promise<string|null>{
 if(typeof candidate!=='string'||!path.isAbsolute(candidate))return null;
 try{
  const root=await fs.realpath(candidate);if(!(await fs.stat(root)).isDirectory())return null;
  for(const marker of GAME_MARKERS){const found=await fs.realpath(path.join(root,...marker.split('/')));if(!isWithin(root,found)||(await fs.stat(found)).isDirectory())return null;}
  return root;
 }catch{return null;}
}
/** Accept either the Godot game directory itself or the parent Lunaria repository directory. */
export async function resolveSelectedGameRoot(candidate:unknown):Promise<string|null>{
 if(typeof candidate!=='string'||!path.isAbsolute(candidate))return null;
 return (await validGameRoot(candidate)) ?? (await validGameRoot(path.join(candidate,'game')));
}
export async function validGodotExecutable(candidate:unknown):Promise<string|null>{
 if(typeof candidate!=='string'||!path.isAbsolute(candidate))return null;
 try{const real=await fs.realpath(candidate),stat=await fs.stat(real);if(!stat.isFile()||process.platform==='win32'&&path.extname(real).toLowerCase()!=='.exe')return null;return real;}catch{return null;}
}
export async function loadGamePreviewSettings(file:string):Promise<GamePreviewSettings>{
 try{const value=await readJson(file);if(!value||typeof value!=='object'||Array.isArray(value))return{};const v=value as Record<string,unknown>;return{gameRoot:typeof v.gameRoot==='string'?v.gameRoot:undefined,godotPath:typeof v.godotPath==='string'?v.godotPath:undefined};}catch{return{};}
}
export async function saveGamePreviewSettings(file:string,value:GamePreviewSettings):Promise<void>{await atomicJson(file,{gameRoot:value.gameRoot??'',godotPath:value.godotPath??''});}
export async function installedGodotExecutables(directory:string):Promise<string[]>{
 if(!path.isAbsolute(directory))return[];
 try{
  const entries=await fs.readdir(directory,{withFileTypes:true});
  return entries.filter(entry=>entry.isFile()&&/^Godot.*\.exe$/i.test(entry.name))
   .sort((a,b)=>Number(/_console\.exe$/i.test(a.name))-Number(/_console\.exe$/i.test(b.name))||b.name.localeCompare(a.name))
   .map(entry=>path.join(directory,entry.name));
 }catch{return[];}
}
export async function discoverGodot(candidates:(string|undefined)[]):Promise<string|null>{for(const candidate of candidates){const valid=await validGodotExecutable(candidate);if(valid)return valid;}return null;}
export function levelLaunchArguments(gameRoot:string,levelId:string):string[]{
 if(!path.isAbsolute(gameRoot)||typeof levelId!=='string'||!levelId.trim()||levelId.length>200||/[\x00-\x1f]/.test(levelId))throw Error('Niveau de test invalide.');
 return['--path',gameRoot,'--',`--studio-level=${levelId}`,`--profile=${PREVIEW_PROFILE}`];
}
type SpawnLike=(command:string,args:string[],options:SpawnOptions)=>ChildProcess;
export async function launchGodotLevel(executable:string,gameRoot:string,levelId:string,start:SpawnLike=spawn,onExit?:(code:number|null)=>void):Promise<void>{
 const command=await validGodotExecutable(executable);if(!command)throw Error('Exécutable Godot introuvable.');
 const root=await validGameRoot(gameRoot);if(!root)throw Error('Projet Godot Lunaria introuvable.');
 const args=levelLaunchArguments(root,levelId);
 await new Promise<void>((resolve,reject)=>{
  const child=start(command,args,{cwd:root,detached:true,stdio:'ignore',windowsHide:false});
  if(onExit)child.once('exit',onExit);
  const failed=(error:Error)=>reject(new Error('Godot n’a pas pu démarrer : '+error.message));
  child.once('error',failed);child.once('spawn',()=>{child.removeListener('error',failed);child.on('error',()=>undefined);child.unref();resolve();});
 });
}

async function resolvePreviewDirectory(directory: string): Promise<string> {
  try {
    return await fs.realpath(directory);
  } catch (error) {
    const parent = path.dirname(directory);
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || parent === directory) throw error;
    return path.join(await resolvePreviewDirectory(parent), path.basename(directory));
  }
}

async function publishPreview(project: GameProject, snapshot: string, libraryRoot: string) {
  const { path, diff, cleanedOrphans } = await publishCampaign(project, snapshot, libraryRoot);
  const mediaChanged = Boolean(diff.assetsAdded || diff.assetsUpdated || cleanedOrphans);
  if (mediaChanged) await invalidatePreviewIndex(snapshot);
  return { path, mediaChanged };
}

/** Copy the runtime into an owned, disposable directory. No link can write back
 * into the author's checkout. Cached imports are copies, just like media. */
export async function prepareLevelPreview(project:GameProject,gameRoot:string,libraryRoot:string,previewsRoot:string,copyImports=true){
 const source=await validGameRoot(gameRoot);if(!source)throw Error('Projet Godot Lunaria introuvable.');
 const base=await resolvePreviewDirectory(path.resolve(previewsRoot));
 if(isWithin(source,base))throw Error('La copie temporaire doit être située hors du projet Godot.');
 await fs.mkdir(base,{recursive:true});
 const snapshot=await fs.mkdtemp(path.join(base,'level-'));
 const dispose=()=>fs.rm(snapshot,{recursive:true,force:true,maxRetries:5,retryDelay:200});
 try{
  let sourceStamp: string | undefined;
  if (copyImports) {
    sourceStamp = await copyPreviewRuntime(source, snapshot);
  } else {
    // The Web export still gets a fresh copy without any local Godot imports.
    const options = { recursive: true, force: false, errorOnExist: true, filter: async (file: string) => {
      if (!includePreviewFile(path.relative(source, file), false)) return false;
      if ((await fs.lstat(file)).isSymbolicLink()) throw Error('Lien interdit dans la copie temporaire : ' + file);
      return true;
    }};
    for (const entry of await fs.readdir(source)) await fs.cp(path.join(source, entry), path.join(snapshot, entry), options);
  }
  const result = copyImports
    ? await publishPreview(project, snapshot, libraryRoot)
    : await publishCampaign(project, snapshot, libraryRoot);
  return {path:result.path,gameRoot:snapshot,dispose,sourceStamp};
 }catch(error){await dispose();throw error;}
}

/** New media must be imported in the isolated runtime before its first launch. */
export async function importPreview(executable:string,gameRoot:string):Promise<void>{
 await new Promise<void>((resolve,reject)=>{
  const child=spawn(executable,['--headless','--path',gameRoot,'--editor','--import','--quit'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  let output='';
  for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{output=(output+chunk.toString()).slice(-32000);});
  const timer=setTimeout(()=>{child.kill();reject(Error('La préparation du jeu de test a dépassé trois minutes.'));},180000);
  child.once('error',error=>{clearTimeout(timer);reject(error);});
  child.once('close',code=>{clearTimeout(timer);if(code===0&&!/SCRIPT ERROR:/.test(output))resolve();else reject(Error('La préparation du jeu de test a échoué.\n'+output));});
 });
}

type Preview = Awaited<ReturnType<typeof prepareLevelPreview>>;
interface IdlePreview {
  preview: Preview;
  key: string;
  stamp: string;
}

/** One idle runtime per Studio session. A running game owns its directory exclusively. */
export class LevelPreviewCache {
  private idle?: IdlePreview;
  private closed = false;

  constructor(
    private readonly folder: string,
    private readonly importGame = importPreview,
  ) {}

  async prepare(project: GameProject, gameRoot: string, libraryRoot: string, executable: string) {
    const source = await validGameRoot(gameRoot);
    if (!source) throw Error('Projet Godot Lunaria introuvable.');
    const engine = await fs.realpath(executable);
    const stat = await fs.stat(engine, { bigint: true });
    const key = JSON.stringify([source, libraryRoot, engine, String(stat.mtimeNs), String(stat.ctimeNs), String(stat.size)]);
    const idle = this.idle;
    this.idle = undefined;
    let preview = idle?.preview;
    let needsImport = true;
    try {
      if (preview && idle) {
        const reusable = idle.key === key &&
          await fs.realpath(preview.gameRoot).catch(() => null) === preview.gameRoot &&
          (await inspectPreviewTree(source)).stamp === preview.sourceStamp &&
          await inspectPreviewTree(preview.gameRoot, true).then(tree => tree.stamp === idle.stamp, () => false);
        if (!reusable) {
          await preview.dispose();
          preview = undefined;
        }
      }
      if (!preview) {
        preview = await prepareLevelPreview(project, source, libraryRoot, this.folder);
      } else {
        // Always publish the current draft. JSON-only edits need no Godot editor pass.
        needsImport = (await publishPreview(project, preview.gameRoot, libraryRoot)).mediaChanged;
      }
      if (needsImport) await this.importGame(engine, preview.gameRoot);
      const stamp = (await inspectPreviewTree(preview.gameRoot, true)).stamp;
      const ready = preview;
      let released = false;
      return {
        ...ready,
        release: async () => {
          if (released) return;
          released = true;
          if (this.closed || this.idle) await ready.dispose();
          else this.idle = { preview: ready, key, stamp };
        },
      };
    } catch (error) {
      await preview?.dispose();
      throw error;
    }
  }

  async close() {
    this.closed = true;
    const idle = this.idle;
    this.idle = undefined;
    await idle?.preview.dispose();
  }
}
