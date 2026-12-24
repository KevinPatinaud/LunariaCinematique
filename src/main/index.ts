import { readCombatMeasurements } from './calibrationHistory.js';
import { compilePublishedCampaign } from '../shared/game/publishCompiler.js';
import { PlayAccountStore } from './playAccount.js';
import { PlayPublisher } from './playPublisher.js';
import { PLAY_PRODUCTION_PACKAGE } from '../shared/game/types.js';
import {CalibrationRunner,runOptions} from './levelCalibration.js';
import {prepareCapabilityWorkshop,launchCapabilityWorkshop} from './capabilityWorkshop.js';
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, net, session, nativeImage, safeStorage, shell, type IpcMainInvokeEvent } from 'electron';
import { promises as fs, constants as fsConstants, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { atomicJson, readJson, readJsonSource, resolveAsset, isWithin } from './files.js';
import { scanLibrary, libraryKey, IMAGE_EXTENSIONS, AUDIO_EXTENSIONS } from './library.js';
import { BACKGROUND_EXTENSIONS } from '../shared/assets.js';
import { MAX_GIF_BYTES, readGifTiming } from '../shared/gif.js';
import { GameDocuments } from './gameDocuments.js';
import { createCampaignBackup, campaignBackupLibrary } from './campaignBackup.js';
import { applyCampaignPlan, planCampaign, type CampaignPlan } from './campaignPublisher.js';
import { inspectRecoverableAssets, restoreAssetsFromGame } from './libraryRecovery.js';
import { discoverGodot, installedGodotExecutables, launchGodotLevel, LevelPreviewCache, importPreview, loadGamePreviewSettings, saveGamePreviewSettings, validGameRoot, resolveSelectedGameRoot, validGodotExecutable, type GamePreviewSettings } from './gamePreview.js';
import { runGameBuild, simulateGameBuild, type GameBuildTarget } from './gameBuild.js';
import {
  playConsoleLink,
  playStorePaths,
  preparePlayStoreReleaseState,
  readAndroidPresetVersion,
  resolveSafePlayStoreArtifact,
  runPlayStoreBuild,
  simulatePlayStoreBuild,
  validatePlayStoreVersionCode,
  validatePlayStoreVersionName,
} from './playStoreRelease.js';
import { runAndroidDeployment, type AdbCommand } from './androidDeployment.js';
import { parseGameProject, parseGameDraft } from '../shared/game/validation.js';
import { setContentArchived } from '../shared/game/contentArchives.js';
import { ensureCampaign, moveCampaignStep } from '../shared/game/campaign.js';
import { type GameFile } from '../shared/game/types.js';
import { type LibrarySnapshot } from '../shared/model.js';
import { isSafeAssetRef } from '../shared/schema.js';
import { JpgExports } from './jpgExport.js';
import { BackgroundCorrections } from './backgroundCorrections.js';
import { createStartupCrop } from './startupCrop.js';
import { GifAdaptations } from './gifAdaptations.js';
import { ImageTaskQueue } from './imageJobs.js';
import { imageTaskFinished } from '../shared/imageTasks.js';
import { TerrainGenerations, createTerrainGenerator } from './terrainGenerations.js';
import { PoseGenerations, createPoseGenerator } from './poseGenerations.js';
import { AnimationGenerations, createAnimationGenerator } from './animationGenerations.js';
import { ensureTransparentBackground, stabilizeSpritesheet } from './animationSheets.js';
import { validatePosePixels } from './poseImages.js';
import { codexImagesRoot, createBackgroundGenerator, type ImageGenerator } from './codexImageCorrection.js';
import { listCodexModels } from './codexModels.js';
import { findCodexExecutable } from './codexExecutable.js';
import { findAgyExecutable } from './agyExecutable.js';
import { listAgyModels } from './agyImageGeneration.js';
import { AiSettingsStore } from './aiSettings.js';
import { listGeminiImageModels } from './geminiImageGeneration.js';
import { normalizeAiProvider } from '../shared/aiProviders.js';
import { cropPanoramaCore, panoramaCanvas, finalizePanorama } from './panoramaImages.js';
import { parseDevOrigin } from './devOrigin.js';

// The opt-in E2E runner uses an isolated profile, never the author's real workspace.
// Ignored entirely in a packaged application; it does not relax renderer/IPC security.
const e2e = !app.isPackaged && process.env.LUNARIA_E2E === '1';
if (e2e) {
  const testProfile = process.env.LUNARIA_TEST_USER_DATA;
  if (!testProfile || !path.isAbsolute(testProfile)) throw new Error('Profil E2E absolu requis.');
  app.setPath('userData', testProfile);
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'lunaria-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'lunaria-correction', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }
]);
const devUrl = parseDevOrigin(process.env.LUNARIA_DEV_URL, app.isPackaged);
let window: BrowserWindow | null = null;
let root = '', snapshot: LibrarySnapshot | null = null, dirty = false;
let watcher: FSWatcher | null = null, changeTimer: NodeJS.Timeout | undefined;
let generation = 0, scanRevision = 0, allowClose = false, activeOperations = 0, rendererAlive = true;
let deliveryRunning=false;
async function withDeliveryOperation<T>(operation:()=>Promise<T>):Promise<T>{
 if(deliveryRunning)throw Error('Une publication, compilation ou déploiement est déjà en cours.');
 deliveryRunning=true;try{return await operation();}finally{deliveryRunning=false;}
}
interface PendingPublishPlan {
 plan:CampaignPlan;
 projectJson:string;
 libraryRoot:string;
 gameRoot:string;
 createdAt:number;
 applied?:boolean;
 appliedResult?:import('../shared/game/types.js').CampaignPublishResult;
}
const MAX_PENDING_PUBLISH_PLANS=8;
const pendingPublishPlans=new Map<string,PendingPublishPlan>();
function storePendingPublishPlan(entry:PendingPublishPlan):string{
 const id=globalThis.crypto.randomUUID();
 if(pendingPublishPlans.size>=MAX_PENDING_PUBLISH_PLANS){
  const oldest=pendingPublishPlans.keys().next().value;
  if(oldest!==undefined)pendingPublishPlans.delete(oldest);
 }
 pendingPublishPlans.set(id,entry);
 return id;
}
function reviewedPlan(id: unknown, project: ReturnType<typeof parseGameProject>, keepForRetry=false) {
 const entry = typeof id === 'string' ? pendingPublishPlans.get(id) : undefined;
 if(!entry || entry.libraryRoot !== root || entry.projectJson !== JSON.stringify(project))
   throw Error('Cet aperçu ne correspond plus au projet. Relance la vérification.');
 if(!keepForRetry) pendingPublishPlans.delete(id as string);
 return entry;
}
let gameDocuments: GameDocuments;
const thumbnailCache = new Map<string, Buffer>();
const jpgExports = new JpgExports();
const appRoot = () => app.getAppPath();
const rendererRoot = () => path.join(appRoot(), 'dist', 'renderer');
const dataFile = (name: string) => path.join(app.getPath('userData'), name);
const playAccount = new PlayAccountStore(dataFile('play-publisher.encrypted.json'), safeStorage);
const calibration = new CalibrationRunner();
const levelPreviews = new LevelPreviewCache(dataFile('level-previews'), e2e ? async () => {} : importPreview);
const imageTaskQueue = new ImageTaskQueue();
const aiSettings = new AiSettingsStore(
  dataFile('ai-settings.json'),
  {
    available: () => safeStorage.isEncryptionAvailable(),
    encrypt: plain => safeStorage.encryptString(plain).toString('base64'),
    decrypt: encoded => safeStorage.decryptString(Buffer.from(encoded, 'base64')),
  },
  process.env,
  async () => {
    try { await findCodexExecutable(); return true; } catch { return false; }
  },
  async () => {
    try { await findAgyExecutable(); return true; } catch { return false; }
  },
);
const getGeminiApiKey = () => aiSettings.getGeminiApiKey();
const generateBackground = createBackgroundGenerator(getGeminiApiKey);
const generateTerrain = createTerrainGenerator(getGeminiApiKey);
const generatePose = createPoseGenerator(getGeminiApiKey);
const generateAnimation = createAnimationGenerator(
  ({ pixels, width, height }) => nativeImage.createFromBitmap(pixels, { width, height }).toPNG(),
  getGeminiApiKey,
);
const generateBackgroundWithFixture: ImageGenerator = async task => {
    // An opt-in fixture can only read inside the isolated E2E profile.
    const fixture = e2e ? process.env.LUNARIA_E2E_IMAGE_RESULT : undefined;
    if (!fixture) return generateBackground(task);
    const real = await fs.realpath(fixture), profile = await fs.realpath(app.getPath('userData'));
    if (!isWithin(profile, real)) throw new Error('Fixture de correction hors du profil isolé.');
    if (process.env.LUNARIA_E2E_IMAGE_MANUAL === '1') {
      const deadline = Date.now() + 60000;
      while (!task.signal.aborted && !(await fs.stat(path.join(task.folder, 'fixture-release')).catch(() => undefined))) {
        if (Date.now() > deadline) throw new Error('Fixture de correction non libérée.');
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    await new Promise(resolve => setTimeout(resolve, 300));
    if (task.signal.aborted) throw new Error('Correction annulée.');
    const result = path.join(task.folder, 'fixture-result.png');
    await fs.copyFile(real, result); return result;
};
const gifAdaptations = new GifAdaptations(imageTaskQueue, dataFile('gif-adaptations'), codexImagesRoot(), generateBackgroundWithFixture);
const backgroundCorrections = new BackgroundCorrections({
  queue: imageTaskQueue,
  jobsRoot: dataFile('background-corrections'), generatedRoot: codexImagesRoot(),
  generate: generateBackgroundWithFixture,
  inspect: bytes => nativeImage.createFromBuffer(bytes).getSize(),
  crop: cropPanoramaCore, canvas: panoramaCanvas, finalize: finalizePanorama,
  encode: (bytes, extension) => {
    const image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw new Error('Image de correction illisible.');
    return extension === '.jpg' || extension === '.jpeg' ? image.toJPEG(95) : bytes;
  },
});
const terrainGenerations = new TerrainGenerations({
  compositionPath: path.join(appRoot(), 'resources', 'terrain-composition.png'),
  queue: imageTaskQueue,
  jobsRoot: dataFile('terrain-generations'), generatedRoot: codexImagesRoot(),
  generate: async task => {
    const fixture = e2e ? (task.state === 'restored' ? process.env.LUNARIA_E2E_TERRAIN_RESTORED_RESULT : process.env.LUNARIA_E2E_TERRAIN_RESULT) : undefined;
    if (e2e && process.env.LUNARIA_E2E_TERRAIN_RESULT && !fixture) throw Error('Fixture du terrain nettoyé manquante.');
    if (!fixture) return generateTerrain(task);
    const real = await fs.realpath(fixture), profile = await fs.realpath(app.getPath('userData'));
    if (!isWithin(profile, real)) throw new Error('Fixture de terrain hors du profil isolé.');
    await fs.writeFile(path.join(path.dirname(task.folder), 'fixture-request.json'), JSON.stringify(task.request));
    await new Promise(resolve => setTimeout(resolve, 300));
    if (task.signal.aborted) throw new Error('Génération annulée.');
    const result = path.join(task.folder, 'fixture-result.png');
    await fs.copyFile(real, result); return result;
  },
  inspect: bytes => nativeImage.createFromBuffer(bytes).getSize(),
  png: bytes => nativeImage.createFromBuffer(bytes).toPNG(),
  finalize: (bytes, targetSize) => {
    let image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw new Error('Terrain généré illisible.');
    const pixels = image.toBitmap();
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) throw new Error('Le terrain généré contient des zones transparentes. Relance une proposition.');
    if (targetSize) image=image.resize({...targetSize,quality:'best'});
    return image.toPNG();
  },
});
const poseGenerations = new PoseGenerations({
  queue: imageTaskQueue,
  jobsRoot: dataFile('pose-generations'), generatedRoot: codexImagesRoot(),
  generate: async task => {
    const fixture = e2e ? process.env.LUNARIA_E2E_POSE_RESULT : undefined;
    if (!fixture) return generatePose(task);
    const real = await fs.realpath(fixture), profile = await fs.realpath(app.getPath('userData'));
    if (!isWithin(profile, real)) throw Error('Fixture de pose hors du profil isolé.');
    await fs.writeFile(path.join(task.folder, 'fixture-request.json'), JSON.stringify(task.request));
    if (process.env.LUNARIA_E2E_POSE_MANUAL === '1') {
      const deadline = Date.now() + 60000;
      while (!task.signal.aborted && !(await fs.stat(path.join(task.folder, 'fixture-release')).catch(() => undefined))) {
        if (Date.now() > deadline) throw Error('Fixture de pose non libérée.');
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    if (task.signal.aborted) throw Error('Génération annulée.');
    const output = path.join(task.folder, 'fixture-result.png');
    await fs.copyFile(real, output); return output;
  },
  inspect: bytes => nativeImage.createFromBuffer(bytes).getSize(),
  png: bytes => nativeImage.createFromBuffer(bytes).toPNG(),
  finalize: (bytes, provider) => {
    let image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw Error('Pose générée illisible.');
    if (provider === 'gemini') {
      const size = image.getSize();
      const cleaned = ensureTransparentBackground(image.toBitmap(), size.width, size.height);
      image = nativeImage.createFromBitmap(cleaned, size);
    }
    validatePosePixels(image.toBitmap(), image.getSize());
    return image.toPNG();
  },
});
const animationGenerations = new AnimationGenerations({
  queue: imageTaskQueue,
  jobsRoot: dataFile('animation-generations'), generatedRoot: codexImagesRoot(),
  generate: async task => {
    const fixture = e2e ? process.env.LUNARIA_E2E_ANIMATION_RESULT : undefined;
    if (!fixture) return generateAnimation(task);
    const real = await fs.realpath(fixture), profile = await fs.realpath(app.getPath('userData'));
    if (!isWithin(profile, real)) throw Error('Fixture d’animation hors du profil isolé.');
    await fs.writeFile(path.join(task.folder, 'fixture-request.json'), JSON.stringify(task.request));
    if (task.signal.aborted) throw Error('Génération annulée.');
    const output = path.join(task.folder, 'fixture-result.png');
    await fs.copyFile(real, output); return output;
  },
  inspect: bytes => nativeImage.createFromBuffer(bytes).getSize(),
  png: bytes => nativeImage.createFromBuffer(bytes).toPNG(),
  stabilize: (bytes, columns, rows, requireNativeAlpha) => {
    const image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw Error('Planche d’animation générée illisible.');
    const size = image.getSize();
    const result = stabilizeSpritesheet(image.toBitmap(), size.width, size.height, columns, rows, requireNativeAlpha);
    const png = nativeImage.createFromBitmap(result.pixels, { width: result.width, height: result.height }).toPNG();
    return {
      png,
      width: result.width,
      height: result.height,
      cellWidth: result.cellWidth,
      cellHeight: result.cellHeight,
      frameCount: result.frameCount,
      recommendedStridePx: result.recommendedStridePx,
    };
  },
});
const validateSender = (event: IpcMainInvokeEvent | Electron.IpcMainEvent) => {
  if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || !event.senderFrame) throw new Error('IPC non autorisé.');
  const url = new URL(event.senderFrame.url);
  if (devUrl ? url.origin !== devUrl : url.protocol !== 'app:' || url.hostname !== 'studio') throw new Error('Origine IPC non autorisée.');
};
function handle(channel: string, callback: (...args: unknown[]) => unknown) {
  ipcMain.handle(channel, async (event, ...args: unknown[]) => {
    validateSender(event); activeOperations++;
    try { return await callback(...args); } finally { activeOperations--; }
  });
}
async function refresh(emit = false): Promise<LibrarySnapshot | null> {
  if (!root) return null;
  const revision = ++scanRevision, selected = generation, scanned = await scanLibrary(root);
  if (generation !== selected || revision !== scanRevision) return snapshot;
  snapshot = scanned;
  if (emit) window?.webContents.send('library:changed', snapshot);
  return snapshot;
}
async function selectRoot(next: string): Promise<LibrarySnapshot> {
  const canonical = await fs.realpath(next), request = ++generation;
  // Read first: a refused/missing directory must not destroy the working library.
  const result = await scanLibrary(canonical);
  if (request !== generation) throw new Error('Sélection de bibliothèque remplacée par une autre.');
  await atomicJson(dataFile('settings.json'), { libraryRoot: canonical });
  if (request !== generation) throw new Error('Sélection de bibliothèque remplacée par une autre.');
  watcher?.close(); watcher = null; clearTimeout(changeTimer); scanRevision++;
  root = canonical; snapshot = result; thumbnailCache.clear(); pendingPublishPlans.clear();
  try {
    watcher = watch(root, { recursive: true }, () => {
      clearTimeout(changeTimer);
      changeTimer = setTimeout(() => { void refresh(true).catch(error => {
        if (snapshot) { snapshot = { ...snapshot, warnings: [...snapshot.warnings.slice(-20), String(error)] }; window?.webContents.send('library:changed', snapshot); }
      }); }, 650);
    });
    watcher.on('error', error => {
      if (snapshot) { snapshot = { ...snapshot, warnings: [...snapshot.warnings.slice(-20), 'Surveillance interrompue : ' + String(error)] }; window?.webContents.send('library:changed', snapshot); }
    });
  } catch { result.warnings.push('Surveillance indisponible. Utiliser le bouton Actualiser.'); }
  return result;
}
async function previewSettings():Promise<GamePreviewSettings>{return loadGamePreviewSettings(dataFile('game-preview.json'));}
async function rememberPreview(patch:GamePreviewSettings):Promise<GamePreviewSettings>{const value={...await previewSettings(),...patch};await saveGamePreviewSettings(dataFile('game-preview.json'),value);return value;}
async function resolveConfiguredGameRoot():Promise<string|null>{
 const settings=await previewSettings();
 const configured=await validGameRoot(settings.gameRoot);if(configured)return configured;
 if(!e2e&&!app.isPackaged)return validGameRoot(path.resolve(appRoot(),'..','Lunaria','game'));
 return null;
}
async function choosePreviewGameRoot(settings:GamePreviewSettings):Promise<string|null>{
 const configured=await validGameRoot(settings.gameRoot);if(configured)return configured;
 if(!e2e&&!app.isPackaged){const sibling=await validGameRoot(path.resolve(appRoot(),'..','Lunaria','game'));if(sibling){await rememberPreview({gameRoot:sibling});return sibling;}}
 const result=await dialog.showOpenDialog(window!,{title:'Choisir le dossier game de Lunaria (contenant project.godot)',properties:['openDirectory']});
 if(result.canceled||!result.filePaths[0])return null;
 const selected=await resolveSelectedGameRoot(result.filePaths[0]);if(!selected)throw Error('Choisis le dossier game de Lunaria contenant project.godot (ou le dossier Lunaria parent).');
 await rememberPreview({gameRoot:selected});return selected;
}
async function detectGodotExecutable(settings:GamePreviewSettings):Promise<string|null>{
 const programFiles=process.env.ProgramFiles??'C:\\Program Files';
 const installed=process.platform==='win32'?await installedGodotExecutables(path.join(programFiles,'Godot')):[];
 return discoverGodot([settings.godotPath,process.env.GODOT_BIN,...installed]);
}
async function chooseGodot(settings:GamePreviewSettings):Promise<string|null>{
 const automatic=await detectGodotExecutable(settings);
 if(automatic){if(automatic!==settings.godotPath)await rememberPreview({godotPath:automatic});return automatic;}
 const result=await dialog.showOpenDialog(window!,{title:'Choisir Godot pour lancer ou construire le jeu',properties:['openFile'],filters:process.platform==='win32'?[{name:'Godot',extensions:['exe']}]:undefined});
 if(result.canceled||!result.filePaths[0])return null;
 const selected=await validGodotExecutable(result.filePaths[0]);if(!selected)throw Error('Choisis un exécutable Godot valide.');
 await rememberPreview({godotPath:selected});return selected;
}
function previewProject(value:unknown,levelId:string){
 const project=parseGameProject(value),level=project.levels.find(item=>item.id===levelId);if(!level)throw Error('Le niveau sélectionné n’existe plus.');
 const preview=structuredClone(project);
 setContentArchived(preview,'levels',levelId,false);
 const campaign=ensureCampaign(preview);
 // Only the selected draft level crosses the boundary in this disposable preview.
 const end=campaign.steps.findIndex(step=>step.kind==='end'),index=campaign.steps.findIndex(step=>step.kind==='level'&&step.levelId===levelId);
 if(index<0)campaign.steps.splice(end<0?campaign.steps.length:end,0,{id:'studio_preview_'+globalThis.crypto.randomUUID().replaceAll('-','').slice(0,12),kind:'level',levelId});
 else if(end>=0&&index>end)campaign.steps=moveCampaignStep(campaign.steps,campaign.steps[index].id,campaign.steps[end].id);
 return{preview,level};
}
async function openAuthoringProject(file:string,recent=false):Promise<GameFile>{
  const project=parseGameProject((await readJsonSource(file,32*1024*1024)).value);
  for(const film of project.campaign?.cinematics??[])if(!project.cinematics?.some(doc=>doc.id===film.documentId))throw Error('Cinématique absente du projet : '+film.title+'. Ouvre le fichier de travail du Studio.');
  const backupLibrary=await campaignBackupLibrary(file);
  if(backupLibrary){const linked=await selectRoot(backupLibrary);window?.webContents.send('library:changed',linked);}
  const opened=recent?await gameDocuments.openRecent(file):await gameDocuments.open(file);
  if(backupLibrary){opened.token='';opened.backup=true;}
  return opened;
}

function setupIpc() {
  handle('game:bootstrap', () => gameDocuments.bootstrap());
  handle('game:open', async () => {
    const result = await dialog.showOpenDialog(window!, {title:'Ouvrir un projet Lunaria',properties:['openFile'],filters:[{name:'Projet Lunaria',extensions:['json']}]});
    return result.canceled||!result.filePaths[0]?null:openAuthoringProject(result.filePaths[0]);
  });
  handle('game:recent', file => {if(typeof file!=='string')throw Error('Projet récent invalide.');return openAuthoringProject(file,true);});
  handle('game:save', async (value, token, saveAs) => {
    parseGameProject(value);
    if(typeof token!=='string'||typeof saveAs!=='boolean')throw new Error('Requête invalide.');
    let target:string|undefined;
    if(saveAs||!gameDocuments.currentPath(token)){
      const result=await dialog.showSaveDialog(window!,{title:'Enregistrer le projet Lunaria',defaultPath:gameDocuments.currentPath(token)||'lunaria.game.json',filters:[{name:'Projet Lunaria',extensions:['json']}]});
      if(result.canceled||!result.filePath)return null;target=result.filePath;
    }
    if(target&&await campaignBackupLibrary(target))throw Error('Ce fichier appartient à une sauvegarde. Choisis un autre dossier pour enregistrer ton fichier de travail.');
    return gameDocuments.save(value,token,target);
  });
  handle('game:recover',(value,context)=>gameDocuments.recover(value,context));
  handle('game:conflict',token=>gameDocuments.inspectConflict(token));
  handle('game:reconcile',(value,token,revision,draft)=>gameDocuments.reconcile(value,token,revision,draft));
  handle('game:backup',async value=>{
    parseGameProject(value);
    const result=await dialog.showOpenDialog(window!,{title:'Choisir où conserver la sauvegarde complète de la campagne',properties:['openDirectory','createDirectory']});
    if(result.canceled||!result.filePaths[0])return null;
    return createCampaignBackup(value,root,result.filePaths[0]);
  });
  handle('game:clear-recovery',()=>gameDocuments.clearRecovery());
  handle('campaign:check',async value=>(await planCampaign(value,root)).check);
  handle('game:inspect-missing-assets',async refs=>{
    if(!root||isWithin(appRoot(),root)||!Array.isArray(refs))return {recoverable:[]};
    const gameRoot=await resolveConfiguredGameRoot();
    return inspectRecoverableAssets(refs,root,gameRoot);
  });
  handle('game:restore-missing-assets',async refs=>{
    if(!root||isWithin(appRoot(),root))throw Error('Choisis une bibliothèque de production avant de restaurer des ressources.');
    if(!Array.isArray(refs))throw Error('Liste de ressources invalide.');
    const gameRoot=await resolveConfiguredGameRoot();
    if(!gameRoot)throw Error('Aucun projet Godot Lunaria configuré pour restaurer les ressources.');
    const result=await restoreAssetsFromGame(refs,root,gameRoot);
    const updated=result.restored.length?await refresh(true):snapshot;
    return {...result,library:updated};
  });
  handle('game:publish-choose-root',async()=>{
    const settings=await previewSettings();
    const current=await resolveConfiguredGameRoot();
    const result=await dialog.showOpenDialog(window!,{
      title:'Choisir le dossier game de Lunaria (contenant project.godot)',
      defaultPath:current??settings.gameRoot??undefined,
      properties:['openDirectory'],
    });
    if(result.canceled||!result.filePaths[0])return null;
    const selected=await resolveSelectedGameRoot(result.filePaths[0]);
    if(!selected)throw Error('Choisis le dossier game de Lunaria contenant project.godot (ou le dossier Lunaria parent).');
    await rememberPreview({gameRoot:selected});
    return selected;
  });
  handle('game:publish-prepare',async(value,requestedGameRoot)=>{
    const project=parseGameProject(value),libraryRoot=root;
    const settings=await previewSettings();
    let gameRoot:string|null=null;
    if(typeof requestedGameRoot==='string'&&requestedGameRoot.trim()){
      gameRoot=await resolveSelectedGameRoot(requestedGameRoot);
      if(!gameRoot)throw Error('Choisis le dossier game de Lunaria contenant project.godot (ou le dossier Lunaria parent).');
      await rememberPreview({gameRoot});
    }else{
      gameRoot=await choosePreviewGameRoot(settings);
      if(!gameRoot)return null;
    }
    const plan=await planCampaign(project,libraryRoot,gameRoot);
    const godotAvailable=Boolean(await detectGodotExecutable(settings));
    const planId=storePendingPublishPlan({
      plan,
      projectJson:JSON.stringify(project),
      libraryRoot,
      gameRoot,
      createdAt:Date.now(),
    });
    return {
      planId,
      gameRoot,
      ...plan.check,
      diff:plan.diff,
      upToDate:plan.upToDate,
      godotAvailable,
    };
  });
  handle('game:publish-execute',(value,rawOptions)=>withDeliveryOperation(async()=>{
    if(!rawOptions||typeof rawOptions!=='object')throw Error('Options de publication invalides.');
    const options=rawOptions as {planId?:unknown;requestId?:unknown;pruneOrphans?:unknown;importGodot?:unknown};
    if(typeof options.planId!=='string'||!options.planId)throw Error('Plan de publication invalide.');
    if(typeof options.requestId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(options.requestId))throw Error('Requête de publication invalide.');
    const requestId=options.requestId;
    const pruneOrphans=options.pruneOrphans!==false;
    const importGodot=options.importGodot===true;
    const project=parseGameProject(value);
    const emit=(event:import('../shared/game/types.js').CampaignPublishProgress)=>window?.webContents.send('game:publish-progress',{...event,requestId});

    const {plan,gameRoot}=reviewedPlan(options.planId,project);
    const published=await applyCampaignPlan(plan,gameRoot,{reviewed:true,pruneOrphans,onProgress:emit});
    await rememberPreview({gameRoot});
    if(importGodot){
      emit({phase:'import',message:'Import des médias dans Godot…'});
      if(e2e){
        published.importedGodot=true;
      }else{
        const executable=await chooseGodot(await previewSettings());
        if(executable){
          await importPreview(executable,gameRoot);
          published.importedGodot=true;
        }
      }
    }
    return published;
  }));
  handle('game:publish',value=>withDeliveryOperation(async()=>{
    const project=parseGameProject(value),libraryRoot=root;
    const gameRoot=await choosePreviewGameRoot(await previewSettings());
    if(!gameRoot)return null;
    const plan=await planCampaign(project,libraryRoot,gameRoot);
    if(!plan.upToDate)throw Error('Vérifie les changements dans « Publier la campagne » avant de synchroniser le jeu.');
    const published=await applyCampaignPlan(plan,gameRoot,{reviewed:true});
    await rememberPreview({gameRoot});
    return published;
  }));
  handle('game:combat-measurements',async value=>{
    const project=parseGameProject(value);
    const gameRoot=await resolveConfiguredGameRoot();
    const executable=gameRoot && await detectGodotExecutable(await previewSettings());
    return readCombatMeasurements(dataFile('calibration'),project,
      gameRoot && executable ? {root:gameRoot,executable} : null,
      id=>compilePublishedCampaign(previewProject(project,id).preview).project);
  });
  handle('game:stop-calibration',id=>{
    if(typeof id==='string' && id) calibration.stop(id);
  });
  handle('game:calibrate',async(value,levelId,rawOptions)=>{
    if(typeof levelId!=='string')throw Error('Niveau à analyser invalide.');
    const options=runOptions(rawOptions);
    const {preview}=previewProject(value,levelId);
    return calibration.run(preview,levelId,options,async()=>{
      const settings=await previewSettings();
      const root=options.automatic?await resolveConfiguredGameRoot():await choosePreviewGameRoot(settings);
      if(!root)return null;
      const executable=options.automatic?await detectGodotExecutable(settings):await chooseGodot(await previewSettings());
      return executable?{root,executable}:null;
    },dataFile('calibration'),progress=>{
      if(window&&!window.isDestroyed())window.webContents.send('game:calibration-progress',progress);
    });
  });
  handle('game:test-ability',async(value,sourceId,abilityId,targetId)=>{
    if(typeof sourceId!=='string'||typeof abilityId!=='string'||typeof targetId!=='string'||[sourceId,abilityId,targetId].some(id=>!id||id.length>100))throw Error('Choix de capacité invalide.');
    const gameRoot=await choosePreviewGameRoot(await previewSettings());if(!gameRoot)return null;
    const executable=await chooseGodot(await previewSettings());if(!executable)return null;
    const file=await prepareCapabilityWorkshop(value,sourceId,abilityId,targetId,dataFile('capability-workshops'));
    if(!e2e)await launchCapabilityWorkshop(executable,gameRoot,file,sourceId,abilityId,targetId);
    return {path:file};
  });
  handle('game:play-level',async(value,rawLevelId)=>{
    if(typeof rawLevelId!=='string')throw Error('Identifiant de niveau invalide.');
    const {preview,level}=previewProject(value,rawLevelId),settings=await previewSettings();
    const gameRoot=await choosePreviewGameRoot(settings);if(!gameRoot)return null;
    const executable=await chooseGodot(await previewSettings());if(!executable)return null;
    const staged=await levelPreviews.prepare(preview,gameRoot,root,executable);
    try{
      if(!e2e){
        await launchGodotLevel(executable, staged.gameRoot, level.id, undefined, code => {
          void (code === 0 ? staged.release() : staged.dispose()).catch(() => undefined);
        });
      }
      return{path:staged.path,levelId:level.id,title:level.title,gameRoot:staged.gameRoot,executable,simulated:e2e};
    }catch(error){await staged.dispose();throw error;}
  });
  handle('game:build',async(value,rawTarget,planId,prune)=>withDeliveryOperation(async()=>{
    if(rawTarget!=='windows'&&rawTarget!=='android')throw Error('Cible de build invalide.');
    const target:GameBuildTarget=rawTarget,project=parseGameProject(value),settings=await previewSettings();
    const {plan,gameRoot}=reviewedPlan(planId,project);
    const executable=await chooseGodot(settings);if(!executable)return null;
    await applyCampaignPlan(plan,gameRoot,{reviewed:true,pruneOrphans:prune===true});
    return e2e?simulateGameBuild(gameRoot,target):runGameBuild(gameRoot,executable,target);
  }));
  handle('game:play-store-account',()=>withDeliveryOperation(async()=>{
    if(e2e)return 'studio@simulation.iam.gserviceaccount.com';
    if(process.platform!=='win32')throw Error('La publication Google Play nécessite Windows.');
    const selection=await dialog.showOpenDialog(window!,{
      title:'Importer la clé du compte de service Google Play',
      properties:['openFile'],filters:[{name:'Clé JSON Google Cloud',extensions:['json']}],
    });
    if(selection.canceled||!selection.filePaths[0])return null;
    return playAccount.importFile(selection.filePaths[0]);
  }));
  handle('game:play-store-prepare',async value=>{
    const project=parseGameProject(value),libraryRoot=root,settings=await previewSettings();
    const gameRoot=await choosePreviewGameRoot(settings);if(!gameRoot)return null;
    const executable=await detectGodotExecutable(settings);
    const {plan,preparation}=await preparePlayStoreReleaseState(project,gameRoot,libraryRoot,executable,{simulated:e2e});
    const planId=storePendingPublishPlan({
      plan,
      projectJson:JSON.stringify(project),
      libraryRoot,
      gameRoot:preparation.gameRoot,
      createdAt:Date.now(),
    });
    const publisherEmail=e2e?undefined:await playAccount.load().then(account=>account.client_email,()=>undefined);
    return {planId,...preparation,publisherEmail};
  });
  handle('game:play-store-build',(value,rawRequest)=>withDeliveryOperation(async()=>{
    if(!rawRequest||typeof rawRequest!=='object')throw Error('Requête Google Play invalide.');
    const req=rawRequest as {
      planId?:unknown;requestId?:unknown;versionCode?:unknown;versionName?:unknown;
      releaseNotes?:unknown;updatePresetVersion?:unknown;pruneOrphans?:unknown;publishToProduction?:unknown;
    };
    if(typeof req.planId!=='string'||!req.planId)throw Error('Plan de publication invalide.');
    if(typeof req.requestId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(req.requestId))throw Error('Identifiant de requête invalide.');
    if(req.publishToProduction!==undefined&&typeof req.publishToProduction!=='boolean')throw Error('Option de publication invalide.');
    const production=req.publishToProduction===true;
    const versionCode=validatePlayStoreVersionCode(req.versionCode);
    const versionName=validatePlayStoreVersionName(req.versionName);
    const releaseNotes=typeof req.releaseNotes==='string'?req.releaseNotes.slice(0,500):'';
    const updatePresetVersion=req.updatePresetVersion!==false;
    const pruneOrphans=req.pruneOrphans!==false;
    const requestId=req.requestId;
    const project=parseGameProject(value);
    const emit=(event:import('../shared/game/types.js').PlayStoreReleaseProgress)=>window?.webContents.send('game:play-store-progress',{...event,requestId});

    // A failed Play access check or build can be retried against the same reviewed plan.
    const entry=reviewedPlan(req.planId,project,true);
    const {plan,gameRoot}=entry;
    const executable=e2e?'simulated-godot':await chooseGodot(await previewSettings());
    if(!executable)throw Error('Exécutable Godot introuvable.');

    const {packageName}=await readAndroidPresetVersion(playStorePaths(gameRoot).presetsPath);
    const expected={packageName,versionCode,versionName};
    let publisher:PlayPublisher|undefined;
    if(production){
      if(packageName!==PLAY_PRODUCTION_PACKAGE)throw Error('Seul le jeu '+PLAY_PRODUCTION_PACKAGE+' peut être publié.');
      emit({phase:'play-access',message:'Vérification de l’accès et des versions Google Play…'});
      if(!e2e){
        if(process.platform!=='win32')throw Error('La publication Google Play nécessite Windows.');
        publisher=new PlayPublisher(await playAccount.load());
        await publisher.checkAccess(expected);
      }
    }
    let published=entry.appliedResult;
    if(entry.applied&&published){
      emit({phase:'publish',message:'Vérification de la campagne déjà synchronisée…'});
      const freshPlan=await planCampaign(project,root,gameRoot);
      if(!freshPlan.upToDate){
        throw Error('Les fichiers du jeu ont changé depuis la dernière synchronisation. Ferme et rouvre la fenêtre Google Play pour vérifier les changements.');
      }
    }else{
      emit({phase:'publish',message:'Synchronisation de la campagne et des médias dans le jeu…'});
      published=await applyCampaignPlan(plan,gameRoot,{reviewed:true,pruneOrphans});
      entry.applied=true;
      entry.appliedResult=published;
      await rememberPreview({gameRoot});
    }

    const build=await (e2e
      ? simulatePlayStoreBuild({
          gameRoot,versionCode,versionName,packageName,releaseNotes,
          levels:published.levels,films:published.films,steps:published.steps,
          updatePresetVersion,onProgress:emit,
        })
      : runPlayStoreBuild({
          gameRoot,godotExecutable:executable,versionCode,versionName,packageName,
          releaseNotes,updatePresetVersion,onProgress:emit,
        }));
    pendingPublishPlans.delete(req.planId);
    if(publisher){
      build.publication=await publisher.publish(build,expected,emit);
    }else if(production&&e2e){
      build.publication={status:'simulated',message:'Simulation de publication en production. Aucun envoi à Google.'};
    }
    return build;
  }));
  handle('game:play-store-reveal',async filePath=>{
    const gameRoot=await resolveConfiguredGameRoot();
    if(!gameRoot)throw Error('Aucun projet Godot Lunaria configuré.');
    const safeFile=await resolveSafePlayStoreArtifact(gameRoot,filePath);
    if(!e2e)shell.showItemInFolder(safeFile);
  });
  handle('game:play-store-console',async()=>{
    if(e2e)return;
    const account=await readJson(dataFile('play-console-account.json'),1024).catch(()=>undefined);
    await shell.openExternal(playConsoleLink(account));
  });
  handle('game:deploy-android',async(value,requestId,planId,prune)=>withDeliveryOperation(async()=>{
    if(typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(requestId))throw Error('Requête de déploiement invalide.');
    const project=parseGameProject(value),{plan,gameRoot}=reviewedPlan(planId,project);
    const executable=await chooseGodot(await previewSettings());if(!executable)return null;
    const progress=(event:import('../shared/game/types.js').AndroidDeploymentProgress)=>window?.webContents.send('game:android-deployment-progress',{...event,requestId});
    // Simulation is restricted to the isolated, unpackaged E2E profile.
    const simulatedCommand:AdbCommand=async(_adb,args)=>{
      if(args[0]==='devices')return process.env.LUNARIA_E2E_ANDROID_DEVICES??'e2e-phone device model:Téléphone_test';
      if(args.includes('getprop'))return 'arm64-v8a,armeabi-v7a';
      if(args.includes('install')){await new Promise(resolve=>setTimeout(resolve,150));return 'Success';}
      if(args.includes('resolve-activity'))return `${args.at(-1)}/org.godotengine.godot.GodotApp`;
      if(args.includes('start'))return 'Status: ok';
      return '';
    };
    return runAndroidDeployment(gameRoot,async()=>{
      progress({phase:'publish',message:'Synchronisation de la campagne et de ses ressources…'});
      await applyCampaignPlan(plan,gameRoot,{reviewed:true,pruneOrphans:prune===true});
      progress({phase:'build',message:'Compilation de l’APK Android… Cette étape peut prendre plusieurs minutes.'});
      return e2e?simulateGameBuild(gameRoot,'android'):runGameBuild(gameRoot,executable,'android',undefined,message=>progress({phase:'build',message}));
    },{
      progress,...(e2e?{adb:'adb-e2e',command:simulatedCommand}:{}),
      chooseDevice:async devices=>{
        const choice=await dialog.showMessageBox(window!,{type:'question',title:'Téléphone Android',message:'Choisir le téléphone pour installer et lancer Lunaria',buttons:[...devices.map(device=>`${device.name} (${device.serial})`),'Annuler'],defaultId:0,cancelId:devices.length,noLink:true});
        return devices[choice.response]??null;
      }
    });
  }));
  handle('studio:bootstrap', () => ({ library: snapshot, desktop: true }));
  handle('studio:confirm-unsaved', async reason => {
    if (typeof reason !== 'string' || reason.length > 300) throw new Error('Requête invalide.');
    const result = await dialog.showMessageBox(window!, { type: 'question', title: 'Modifications non enregistrées', message: reason,
      detail: 'Enregistrer conserve tes changements. Annuler te ramène dans le studio.',
      buttons: ['Enregistrer', 'Continuer sans enregistrer', 'Annuler'], defaultId: 0, cancelId: 2 });
    return (['save', 'discard', 'cancel'] as const)[result.response] ?? 'cancel';
  });
  handle('studio:confirm-delete', async name => {
    if (typeof name !== 'string' || name.length > 180) throw new Error('Requête invalide.');
    const result = await dialog.showMessageBox(window!, { type: 'question', title: 'Supprimer l’élément', message: `Supprimer « ${name} » ?`,
      detail: 'Cette opération pourra être annulée avec Ctrl+Z.', buttons: ['Annuler', 'Supprimer'], defaultId: 0, cancelId: 0 });
    return result.response === 1;
  });
  handle('studio:close', async () => { await gameDocuments.flush(); allowClose = true; window?.close(); });
  handle('library:choose', async () => {
    const result = await dialog.showOpenDialog(window!, { title: 'Choisir la racine de la bibliothèque commune', properties: ['openDirectory'] });
    return result.canceled || !result.filePaths[0] ? null : selectRoot(result.filePaths[0]);
  });
  handle('library:example', () => selectRoot(devUrl ? path.join(appRoot(), 'example-library') : rendererRoot()));
  handle('library:refresh', () => refresh());
  handle('library:reveal-asset', async (ref, libraryRoot) => {
    const activeRoot = root;
    if (!activeRoot || activeRoot !== libraryRoot) throw new Error('La bibliothèque a changé.');
    const asset = snapshot?.assets.find(asset => asset.ref === ref && asset.kind !== 'audio');
    if (!asset) throw new Error('Cette image ne figure plus dans la bibliothèque.');
    const file = await resolveAsset(activeRoot, asset.ref);
    if (root !== activeRoot) throw new Error('La bibliothèque a changé.');
    shell.showItemInFolder(file);
  });
  handle('background-correction:prepare', ref => { if (!root) throw new Error('Connecte une bibliothèque avant d’adapter un décor.'); return backgroundCorrections.prepare(root, ref); });
  const imageProcessor = (kind: unknown) => {
    if (kind === 'animation') return animationGenerations;
    if (kind === 'pose') return poseGenerations;
    if (kind === 'terrain') return terrainGenerations;
    if (kind === 'background') return backgroundCorrections;
    throw Error('Type de tâche inconnu.');
  };
  handle('image-tasks:list', async () => (await Promise.all([backgroundCorrections.list(), terrainGenerations.list(), poseGenerations.list(), animationGenerations.list()])).flat().sort((a,b) => (b.job.createdAt ?? '').localeCompare(a.job.createdAt ?? '')));
  handle('image-tasks:remove', async (kind, id) => { if (typeof id !== 'string') throw Error('Tâche invalide.'); return imageProcessor(kind).remove(id); });
  handle('image-tasks:clear', async () => {
    let count = 0;
    for (const task of (await Promise.all([backgroundCorrections.list(), terrainGenerations.list(), poseGenerations.list(), animationGenerations.list()])).flat()) if (imageTaskFinished(task.job.status)) { await imageProcessor(task.kind).remove(task.job.id); count++; }
    return count;
  });
  handle('image-tasks:retry', async (kind, id) => { if (!root) throw Error('Connecte la bibliothèque de cette tâche.'); if (typeof id !== 'string') throw Error('Tâche invalide.'); return imageProcessor(kind).retry(root, id); });
  handle('terrain-generation:start', request => {
    if (!root || isWithin(appRoot(), root)) throw new Error('Choisis une bibliothèque de production avant de générer un terrain.');
    return terrainGenerations.start(root, request);
  });
  handle('terrain-generation:get', id => terrainGenerations.get(id));
  handle('pose-generation:start', (request, scenePreview) => {
    if (!root || isWithin(appRoot(), root)) throw Error('Choisis une bibliothèque de production avant de générer une pose.');
    return poseGenerations.start(root, request, scenePreview);
  });
  handle('pose-generation:revise', (id, instructions) => {
    if (!root || isWithin(appRoot(), root)) throw Error('Choisis une bibliothèque de production avant de corriger une pose.');
    return poseGenerations.revise(root, id, instructions);
  });
  handle('pose-generation:get', id => poseGenerations.get(id));
  handle('pose-generation:cancel', async id => { const job = poseGenerations.cancel(id); await poseGenerations.flush(); return job; });
  handle('pose-generation:apply', async id => {
    if (!root) throw Error('La bibliothèque est déconnectée.');
    const job = await poseGenerations.apply(root, id);
    return { job, library: await refresh(true) };
  });
  handle('animation-generation:start', request => {
    if (!root || isWithin(appRoot(), root)) throw Error('Choisis une bibliothèque de production avant de générer une animation.');
    return animationGenerations.start(root, request);
  });
  handle('animation-generation:get', id => animationGenerations.get(id));
  handle('animation-generation:cancel', async id => { const job = animationGenerations.cancel(id); await animationGenerations.flush(); return job; });
  handle('animation-generation:apply', async id => {
    if (!root) throw Error('La bibliothèque est déconnectée.');
    const job = await animationGenerations.apply(root, id);
    return { job, library: await refresh(true) };
  });
  handle('terrain-generation:cancel', async id => { const job = terrainGenerations.cancel(id); await terrainGenerations.flush(); return job; });
  handle('terrain-generation:apply', async id => {
    if (!root) throw new Error('La bibliothèque est déconnectée.');
    const job = await terrainGenerations.apply(root, id);
    return { job, library: await refresh(true) };
  });
  const listOpenAiModels = async () => {
    if (e2e && process.env.LUNARIA_E2E_CODEX_MODELS_LIVE !== '1') {
      const fixture = path.join(app.getPath('userData'), 'codex-models.json');
      try {
        const real = await fs.realpath(fixture), profile = await fs.realpath(app.getPath('userData'));
        if (!isWithin(profile, real)) throw new Error('Fixture de modèles hors du profil isolé.');
        const data = JSON.parse(await fs.readFile(real, 'utf8'));
        if (!Array.isArray(data)) throw new Error('Détection des modèles indisponible pour ce test.');
        return data;
      } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
    }
    return listCodexModels();
  };
  handle('background-correction:models', () => listOpenAiModels());
  handle('ai:status', () => aiSettings.status());
  handle('ai:set-gemini-key', key => aiSettings.setGeminiApiKey(key));
  handle('ai:models', async rawProvider => {
    const provider = normalizeAiProvider(rawProvider);
    if (provider === 'gemini') {
      if (e2e) {
        const fixture = path.join(app.getPath('userData'), 'gemini-models.json');
        try {
          const real = await fs.realpath(fixture), profile = await fs.realpath(app.getPath('userData'));
          if (!isWithin(profile, real)) throw new Error('Fixture de modèles Gemini hors du profil isolé.');
          const data = JSON.parse(await fs.readFile(real, 'utf8'));
          if (Array.isArray(data)) return data;
        } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      }
      const agy = await findAgyExecutable().catch(() => undefined);
      if (agy) return listAgyModels();
      return listGeminiImageModels(await aiSettings.getGeminiApiKey());
    }
    return (await listOpenAiModels()).map(item => ({ ...item, provider: 'openai' as const }));
  });
  handle('background-correction:start', request => { if (!root) throw new Error('Connecte une bibliothèque avant de corriger un décor.'); return backgroundCorrections.start(root, request); });
  handle('background-correction:get', id => backgroundCorrections.get(id));
  handle('background-correction:cancel', async id => { const job = backgroundCorrections.cancel(id); await backgroundCorrections.flush(); return job; });
  handle('background-correction:apply', async id => {
    if (!root) throw new Error('La bibliothèque est déconnectée.');
    const job = await backgroundCorrections.apply(root, id); thumbnailCache.clear();
    return { job, library: await refresh(true) };
  });
  handle('startup-crop:create', async request => {
    const activeRoot = root;
    if (!activeRoot) throw new Error('La bibliothèque est déconnectée.');
    const variant = await createStartupCrop(activeRoot, request);
    if (root !== activeRoot) throw new Error('La bibliothèque a changé.');
    await refresh(true);
    return variant;
  });
  handle('background-correction:reveal-backup', id => {
    const job = backgroundCorrections.get(id);
    if (job.status !== 'applied' || !job.backupPath) throw new Error('Aucune sauvegarde disponible.');
    shell.showItemInFolder(job.backupPath);
  });
  handle('gif-adaptation:start', (ref, libraryRoot) => {
    if (!root || libraryRoot !== root || isWithin(appRoot(), root)) throw new Error('Choisis la bibliothèque de production de ce GIF.');
    if (typeof ref !== 'string' || !isSafeAssetRef(ref)) throw new Error('Référence GIF invalide.');
    return gifAdaptations.start(root, ref);
  });
  handle('gif-adaptation:get', id => gifAdaptations.get(id));
  handle('gif-adaptation:discard', id => gifAdaptations.discard(id));
  handle('gif-adaptation:apply', async id => {
    if (!root || isWithin(appRoot(), root)) throw new Error('La bibliothèque est indisponible.');
    const rootAtStart = root;
    const ref = await gifAdaptations.apply(rootAtStart, id);
    if (root !== rootAtStart) throw new Error('La bibliothèque a changé pendant l’adaptation.');
    const library = await refresh(true);
    const asset = library?.assets.find(item => item.ref === ref);
    if (!asset) throw new Error('La version adaptée est introuvable dans la bibliothèque.');
    return asset;
  });
  handle('library:import-images', async includeGif => {
    if (!root || isWithin(appRoot(), root)) throw Error('Choisis une bibliothèque de production avant d’importer des images.');
    const rootAtOpen = root;
    const gifOnly = includeGif === 'gif';
    const extensions = gifOnly ? new Set(['.gif']) : includeGif === true ? BACKGROUND_EXTENSIONS : IMAGE_EXTENSIONS;
    const result = await dialog.showOpenDialog(window!, {
      title: gifOnly ? 'Choisir un GIF pour le plan' : 'Importer des images dans la bibliothèque Lunaria',
      properties: gifOnly ? ['openFile'] : ['openFile', 'multiSelections'],
      filters: [{ name: gifOnly ? 'GIF' : 'Images', extensions: [...extensions].map(ext => ext.slice(1)) }],
    });
    if (result.canceled || !result.filePaths.length) return null;
    if (root !== rootAtOpen) throw Error('La bibliothèque a changé pendant l’import.');
    if (result.filePaths.length > 512) throw Error('Sélectionne au maximum 512 images à la fois.');
    const base = await fs.realpath(root), folder = path.join(base, 'studio_imports');
    await fs.mkdir(folder, { recursive: true });
    if (!isWithin(base, await fs.realpath(folder))) throw Error('Le dossier d’import sort de la bibliothèque.');
    const imported: string[] = [];
    for (const selected of result.filePaths) {
      const source = await fs.realpath(selected), stat = await fs.stat(source), ext = path.extname(source).toLowerCase();
      if (!stat.isFile() || stat.size < 1 || stat.size > MAX_GIF_BYTES || !extensions.has(ext)) throw Error('Image invalide ou supérieure à 40 Mo : ' + path.basename(selected));
      if (ext === '.gif') {
        try { readGifTiming(await fs.readFile(source)); }
        catch { throw Error('GIF illisible ou trop grand : ' + path.basename(selected)); }
      }
        const existingRef = 'library://' + path.relative(base, source).split(path.sep).join('/');
        if (isWithin(base, source) && isSafeAssetRef(existingRef)) { imported.push(existingRef); continue; }
      const stem = path.basename(source, ext).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 90) || 'image';
      let destination = '';
      for (let index = 1; index <= 1000; index++) {
        const candidate = path.join(folder, `${stem}${index === 1 ? '' : '_' + index}${ext}`);
        try { await fs.copyFile(source, candidate, fsConstants.COPYFILE_EXCL); destination = candidate; break; }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
      }
      if (!destination) throw Error('Trop de fichiers portent le même nom : ' + stem);
      imported.push('library://' + path.relative(base, destination).split(path.sep).join('/'));
    }
    const updated = await refresh(true);
      const resolved = imported.map(ref => updated?.assets.find(asset => asset.ref === ref));
      if (resolved.some(asset => !asset)) throw Error('Certaines images importées ne sont pas visibles dans la bibliothèque.');
      return resolved.filter((asset): asset is NonNullable<typeof asset> => !!asset);
  });
  handle('cinematic-jpg:begin', async (title, count) => {
    if (typeof title !== 'string' || typeof count !== 'number') throw new Error('Demande d’export JPG invalide.');
    const result = await dialog.showOpenDialog(window!, { title: 'Choisir où exporter les JPG de la cinématique', properties: ['openDirectory', 'createDirectory'] });
    return result.canceled || !result.filePaths[0] ? null : jpgExports.begin(result.filePaths[0], title, count);
  });
  handle('cinematic-jpg:write', (id, index, dataUrl) => {
    if (typeof id !== 'string' || typeof index !== 'number' || typeof dataUrl !== 'string') throw new Error('Image JPG invalide.');
    return jpgExports.write(id, index, dataUrl);
  });
  handle('cinematic-jpg:image', async ref => {
    if (typeof ref !== 'string' || !root) throw new Error('Image de bibliothèque introuvable.');
    const file = await resolveAsset(root, ref);
    const extension = path.extname(file).toLowerCase();
    const mime = extension === '.gif' ? 'image/gif' : extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : extension === '.jpg' || extension === '.jpeg' ? 'image/jpeg' : '';
    if (!mime) throw new Error('Format d’image non pris en charge.');
    const stat = await fs.stat(file);
    if (stat.size > 80 * 1024 * 1024) throw new Error('Image trop volumineuse pour l’export.');
    return `data:${mime};base64,${(await fs.readFile(file)).toString('base64')}`;
  });
  handle('cinematic-jpg:finish', id => {
    if (typeof id !== 'string') throw new Error('Session JPG invalide.');
    return jpgExports.finish(id);
  });
  handle('cinematic-jpg:cancel', id => {
    if (typeof id !== 'string') throw new Error('Session JPG invalide.');
    return jpgExports.cancel(id);
  });
  ipcMain.on('studio:dirty', (event, value: unknown) => {
    try { validateSender(event); if (typeof value === 'boolean') { dirty = value; window?.setDocumentEdited(dirty); } }
    catch (error) { console.warn('Skipped IPC message:', error); }
  });
}
function setupProtocols() {
  protocol.handle('app', async request => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'studio') return new Response('Interdit', { status: 403 });
      const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const target = path.resolve(rendererRoot(), `.${relative}`);
      if (!isWithin(rendererRoot(), target)) return new Response('Interdit', { status: 403 });
      return await net.fetch(pathToFileURL(target).toString());
    } catch { return new Response('Introuvable', { status: 404 }); }
  });
  protocol.handle('lunaria-correction', async request => {
    try {
      const url = new URL(request.url), parts = url.pathname.split('/').filter(Boolean);
      if (!['image', 'terrain', 'pose', 'animation', 'gif'].includes(url.hostname) || parts.length !== 2) return new Response('Introuvable', { status: 404 });
      if (url.hostname === 'gif') {
        if (parts[1] !== 'candidate') return new Response('Introuvable', { status: 404 });
        return new Response(new Uint8Array(await gifAdaptations.image(parts[0])), { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store' } });
      }
      const result = await (url.hostname === 'animation' ? animationGenerations : url.hostname === 'pose' ? poseGenerations : url.hostname === 'terrain' ? terrainGenerations : backgroundCorrections).image(parts[0], parts[1]);
      return new Response(new Uint8Array(result.bytes), { headers: { 'Content-Type': result.mime, 'Cache-Control': 'no-store' } });
    } catch { return new Response('Introuvable', { status: 404 }); }
  });
  protocol.handle('lunaria-asset', async request => {
    try {
      const url = new URL(request.url), activeRoot = root;
      if (url.hostname !== 'library' || !activeRoot) return new Response('Bibliothèque absente', { status: 404 });
      if (url.searchParams.has('root') && url.searchParams.get('root') !== libraryKey(activeRoot)) return new Response('Ancienne bibliothèque', { status: 410 });
      const ref = 'library://' + url.pathname.slice(1).split('/').map(decodeURIComponent).join('/');
      const target = await resolveAsset(activeRoot, ref), extension = path.extname(target).toLowerCase();
      if (!BACKGROUND_EXTENSIONS.has(extension) && !AUDIO_EXTENSIONS.has(extension)) return new Response('Type interdit', { status: 403 });
      if (extension === '.gif' && (await fs.stat(target)).size > MAX_GIF_BYTES) return new Response('GIF trop volumineux', { status: 413 });
      if (url.searchParams.get('thumb') === '1' && BACKGROUND_EXTENSIONS.has(extension)) {
        const stat = await fs.stat(target), key = `${target}:${stat.mtimeMs}:${stat.size}`;
        if (stat.size > 80 * 1024 * 1024) return new Response('Image trop volumineuse', { status: 413 });
        let buffer = thumbnailCache.get(key);
        if (!buffer) {
          // Native thumbnail decoding yields back to the UI instead of decoding every PNG synchronously.
          if (process.platform !== 'win32' && process.platform !== 'darwin') return net.fetch(pathToFileURL(target).toString());
          const image = await nativeImage.createThumbnailFromPath(target, { width: 360, height: 240 }).catch(error => {
            if (extension !== '.gif') throw error;
            return null;
          });
          if (image && !image.isEmpty()) {
            buffer = image.toPNG();
            if (thumbnailCache.size >= 200) thumbnailCache.delete(thumbnailCache.keys().next().value!);
            thumbnailCache.set(key, buffer);
          }
        }
        if (buffer) return new Response(new Uint8Array(buffer), { headers: { 'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' } });
        if (extension !== '.gif') return new Response('Image illisible', { status: 415 });
      }
      const response = await net.fetch(pathToFileURL(target).toString(), { headers: request.headers });
      const headers = new Headers(response.headers); headers.set('Access-Control-Allow-Origin', '*'); headers.set('Cache-Control', 'no-cache');
      if (extension === '.gif') headers.set('Content-Type', 'image/gif');
      return new Response(response.body, { status: response.status, headers });
    } catch { return new Response('Asset introuvable ou illisible', { status: 404 }); }
  });
}
function setupSpellingMenu(win: BrowserWindow) {
  const { webContents } = win;
  webContents.on('context-menu', (_event, params) => {
    if (!params.isEditable || !params.misspelledWord) return;
    const suggestions = params.dictionarySuggestions.map(word => ({
      label: word,
      click: () => webContents.replaceMisspelling(word),
    }));
    const menu = Menu.buildFromTemplate(suggestions.length ? suggestions : [{ label: 'Aucune suggestion', enabled: false }]);
    menu.popup({ window: win, x: params.x, y: params.y, sourceType: params.menuSourceType });
  });
}

function createWindow() {
  allowClose = false; rendererAlive = true;
  window = new BrowserWindow({ width: 1540, height: 980, minWidth: 1000, minHeight: 680,
    title: 'Lunaria Studio', backgroundColor: '#171c1b', autoHideMenuBar: true,
    webPreferences: { preload: path.join(appRoot(), 'dist', 'preload', 'index.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true } });
  setupSpellingMenu(window);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.on('render-process-gone', () => { calibration.stop(); rendererAlive = false; });
  window.on('closed',()=>calibration.stop());
  window.on('close', event => {
    if (allowClose || !rendererAlive) return;
    // Always give the renderer a chance to flush an edit/debounced recovery, even in the same frame.
    if (!window?.webContents.isLoadingMainFrame()) { event.preventDefault(); window?.webContents.send('studio:close-requested'); }
    else if (dirty || activeOperations > 0) event.preventDefault();
  });
  window.on('closed', () => { window = null; });
  void window.loadURL(devUrl || 'app://studio/index.html').catch(error => {
    rendererAlive = false;
    void dialog.showMessageBox({ type: 'error', message: 'Impossible de démarrer le studio.', detail: String(error) });
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.show(); window?.focus(); });
  app.whenReady().then(async () => {
    gameDocuments = new GameDocuments(app.getPath('userData'));
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    setupProtocols(); setupIpc();
    try { const settings = await readJson(dataFile('settings.json')) as { libraryRoot?: string }; if (typeof settings.libraryRoot === 'string') await selectRoot(settings.libraryRoot); }
    catch { /* Reconnect explicitly if the saved location is unavailable. */ }
    await Promise.all([backgroundCorrections.ready, terrainGenerations.ready, poseGenerations.ready, animationGenerations.ready]);
    createWindow();
  }).catch(error => { console.error(error); app.quit(); });
}
app.on('window-all-closed', () => { watcher?.close(); clearTimeout(changeTimer); void Promise.all([levelPreviews.close().catch(() => undefined), backgroundCorrections.close(), terrainGenerations.close(), poseGenerations.close(), animationGenerations.close(), gifAdaptations.close()]).finally(() => app.quit()); });
