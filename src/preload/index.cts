import { contextBridge, ipcRenderer } from 'electron';
import type { StudioAPI, LibrarySnapshot } from '../shared/model.js';
import type { AndroidDeploymentEvent, CampaignPublishExecuteOptions, CampaignPublishProgressEvent, PlayStoreReleaseProgressEvent, PlayStoreReleaseRequest } from '../shared/game/types.js';
const api: StudioAPI = {
  bootstrap: () => ipcRenderer.invoke('studio:bootstrap'),
  chooseLibrary: () => ipcRenderer.invoke('library:choose'),
  exampleLibrary: () => ipcRenderer.invoke('library:example'),
  refreshLibrary: () => ipcRenderer.invoke('library:refresh'),
  revealLibraryAsset: (ref, libraryRoot) => ipcRenderer.invoke('library:reveal-asset', ref, libraryRoot),
  prepareBackgroundCorrection: ref => ipcRenderer.invoke('background-correction:prepare', ref),
  listImageTasks: () => ipcRenderer.invoke('image-tasks:list'),
  removeImageTask: (kind, id) => ipcRenderer.invoke('image-tasks:remove', kind, id),
  clearImageTaskHistory: () => ipcRenderer.invoke('image-tasks:clear'),
  retryImageTask: (kind, id) => ipcRenderer.invoke('image-tasks:retry', kind, id),
  listBackgroundModels: () => ipcRenderer.invoke('background-correction:models'),
  listAiModels: provider => ipcRenderer.invoke('ai:models', provider),
  getAiProviderStatus: () => ipcRenderer.invoke('ai:status'),
  setGeminiApiKey: key => ipcRenderer.invoke('ai:set-gemini-key', key),
  startBackgroundCorrection: request => ipcRenderer.invoke('background-correction:start', request),
  getBackgroundCorrection: id => ipcRenderer.invoke('background-correction:get', id),
  cancelBackgroundCorrection: id => ipcRenderer.invoke('background-correction:cancel', id),
  applyBackgroundCorrection: id => ipcRenderer.invoke('background-correction:apply', id),
  createStartupCrop: request => ipcRenderer.invoke('startup-crop:create', request),
  revealBackgroundBackup: id => ipcRenderer.invoke('background-correction:reveal-backup', id),
  startTerrainGeneration: request => ipcRenderer.invoke('terrain-generation:start', request),
  startPoseGeneration: (request, scenePreview) => ipcRenderer.invoke('pose-generation:start', request, scenePreview),
  revisePoseGeneration: (id, instructions) => ipcRenderer.invoke('pose-generation:revise', id, instructions),
  getPoseGeneration: id => ipcRenderer.invoke('pose-generation:get', id),
  cancelPoseGeneration: id => ipcRenderer.invoke('pose-generation:cancel', id),
  applyPoseGeneration: id => ipcRenderer.invoke('pose-generation:apply', id),
  startAnimationGeneration: request => ipcRenderer.invoke('animation-generation:start', request),
  getAnimationGeneration: id => ipcRenderer.invoke('animation-generation:get', id),
  cancelAnimationGeneration: id => ipcRenderer.invoke('animation-generation:cancel', id),
  applyAnimationGeneration: id => ipcRenderer.invoke('animation-generation:apply', id),
  getTerrainGeneration: id => ipcRenderer.invoke('terrain-generation:get', id),
  cancelTerrainGeneration: id => ipcRenderer.invoke('terrain-generation:cancel', id),
  applyTerrainGeneration: id => ipcRenderer.invoke('terrain-generation:apply', id),
  importImages: includeGif => ipcRenderer.invoke('library:import-images', includeGif),
  startGifAdaptation: (ref, libraryRoot) => ipcRenderer.invoke('gif-adaptation:start', ref, libraryRoot),
  getGifAdaptation: id => ipcRenderer.invoke('gif-adaptation:get', id),
  discardGifAdaptation: id => ipcRenderer.invoke('gif-adaptation:discard', id),
  applyGifAdaptation: id => ipcRenderer.invoke('gif-adaptation:apply', id),
  beginJpgExport: (title, count) => ipcRenderer.invoke('cinematic-jpg:begin', title, count),
  writeJpgFrame: (id, index, dataUrl) => ipcRenderer.invoke('cinematic-jpg:write', id, index, dataUrl),
  imageDataForJpg: ref => ipcRenderer.invoke('cinematic-jpg:image', ref),
  finishJpgExport: id => ipcRenderer.invoke('cinematic-jpg:finish', id),
  cancelJpgExport: id => ipcRenderer.invoke('cinematic-jpg:cancel', id),
  confirmUnsaved: reason => ipcRenderer.invoke('studio:confirm-unsaved', reason),
  confirmDelete: name => ipcRenderer.invoke('studio:confirm-delete', name),
  closeWindow: () => ipcRenderer.invoke('studio:close'),
  onCloseRequested: callback => {
    const listener = () => callback();
    ipcRenderer.on('studio:close-requested', listener);
    return () => ipcRenderer.removeListener('studio:close-requested', listener);
  },
  setDirty: dirty => ipcRenderer.send('studio:dirty', dirty),
  onLibraryChanged: callback => {
    const listener = (_event: unknown, snapshot: LibrarySnapshot) => callback(snapshot);
    ipcRenderer.on('library:changed', listener);
    return () => ipcRenderer.removeListener('library:changed', listener);
  }
};
contextBridge.exposeInMainWorld('lunaria', api);

// Separate, explicitly enumerated capability: no raw IPC or arbitrary filesystem API.
contextBridge.exposeInMainWorld('lunariaGame', {
  bootstrap:()=>ipcRenderer.invoke('game:bootstrap'),open:()=>ipcRenderer.invoke('game:open'),
  openRecent:(path:string)=>ipcRenderer.invoke('game:recent',path),
  save:(project:unknown,token:string,saveAs:boolean)=>ipcRenderer.invoke('game:save',project,token,saveAs),
  inspectConflict:(token:string)=>ipcRenderer.invoke('game:conflict',token),
  reconcile:(project:unknown,token:string,revision:string,draft:unknown)=>ipcRenderer.invoke('game:reconcile',project,token,revision,draft),
  backup:(project:unknown)=>ipcRenderer.invoke('game:backup',project),
  recover:(project:unknown,context:unknown)=>ipcRenderer.invoke('game:recover',project,context),clearRecovery:()=>ipcRenderer.invoke('game:clear-recovery'),
  testAbility:(project:unknown,sourceId:string,abilityId:string,targetId:string)=>ipcRenderer.invoke('game:test-ability',project,sourceId,abilityId,targetId),
  calibrate:(project:unknown,levelId:string,options:unknown)=>ipcRenderer.invoke('game:calibrate',project,levelId,options),
  combatMeasurements:(project:unknown)=>ipcRenderer.invoke('game:combat-measurements',project),
  stopCalibration:(id:string)=>ipcRenderer.invoke('game:stop-calibration',id),
  onCalibrationProgress:(notify:(p:unknown)=>void)=>{
    const listener=(_event:Electron.IpcRendererEvent,p:unknown)=>notify(p);
    ipcRenderer.on('game:calibration-progress',listener);
    return ()=>{ipcRenderer.removeListener('game:calibration-progress',listener);};
  },
  playLevel:(project:unknown,levelId:string)=>ipcRenderer.invoke('game:play-level',project,levelId),
  build:(project:unknown,target:'windows'|'android',planId:string,prune:boolean)=>ipcRenderer.invoke('game:build',project,target,planId,prune),
  importPlayAccount:()=>ipcRenderer.invoke('game:play-store-account'),
  preparePlayStoreRelease:(project:unknown)=>ipcRenderer.invoke('game:play-store-prepare',project),
  buildPlayStoreRelease:(project:unknown,request:PlayStoreReleaseRequest)=>ipcRenderer.invoke('game:play-store-build',project,request),
  onPlayStoreReleaseProgress:(callback:(progress:PlayStoreReleaseProgressEvent)=>void)=>{
    const listener=(_event:unknown,progress:PlayStoreReleaseProgressEvent)=>callback(progress);
    ipcRenderer.on('game:play-store-progress',listener);
    return()=>ipcRenderer.removeListener('game:play-store-progress',listener);
  },
  revealPlayStoreArtifact:(filePath:string)=>ipcRenderer.invoke('game:play-store-reveal',filePath),
  openPlayConsole:()=>ipcRenderer.invoke('game:play-store-console'),
  deployAndroid:(project:unknown,requestId:string,planId:string,prune:boolean)=>ipcRenderer.invoke('game:deploy-android',project,requestId,planId,prune),
  onAndroidDeploymentProgress:(callback:(progress:AndroidDeploymentEvent)=>void)=>{
    const listener=(_event:unknown,progress:AndroidDeploymentEvent)=>callback(progress);
    ipcRenderer.on('game:android-deployment-progress',listener);
    return()=>ipcRenderer.removeListener('game:android-deployment-progress',listener);
  },
  publish:(project:unknown)=>ipcRenderer.invoke('game:publish',project),
  preparePublish:(project:unknown,gameRoot?:string)=>ipcRenderer.invoke('game:publish-prepare',project,gameRoot),
  executePublish:(project:unknown,options:CampaignPublishExecuteOptions)=>ipcRenderer.invoke('game:publish-execute',project,options),
  choosePublishGameRoot:()=>ipcRenderer.invoke('game:publish-choose-root'),
  onPublishProgress:(callback:(progress:CampaignPublishProgressEvent)=>void)=>{
    const listener=(_event:unknown,progress:CampaignPublishProgressEvent)=>callback(progress);
    ipcRenderer.on('game:publish-progress',listener);
    return()=>ipcRenderer.removeListener('game:publish-progress',listener);
  },
  checkCampaign:(project:unknown)=>ipcRenderer.invoke('campaign:check',project),
  inspectMissingAssets:(refs:unknown)=>ipcRenderer.invoke('game:inspect-missing-assets',refs),
  restoreMissingAssets:(refs:unknown)=>ipcRenderer.invoke('game:restore-missing-assets',refs)
});
