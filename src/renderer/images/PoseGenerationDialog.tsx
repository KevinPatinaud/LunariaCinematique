import React, { useContext, useEffect, useRef, useState } from 'react';
import type { Actor, AssetRef, LibrarySnapshot } from '../../shared/model.js';
import { actorPoseSignature, poseCanBeRefined, poseReference, type PoseGenerationInput } from '../../shared/poseGeneration.js';
import type { AiImageProvider } from '../../shared/aiProviders.js';
import { providerLabel } from '../../shared/aiProviders.js';
import { cleanIpcErrorMessage } from '../../shared/errorMessage.js';
import { api } from '../browserBridge.js';
import { Icon } from '../components/Icon.js';
import { StudioDialog } from '../components/StudioDialog.js';
import { LibraryPickerContext } from '../components/LibraryPickerContext.js';
import { ImagePicker } from '../presentation/ImagePicker.js';
import { useImageTasks } from './ImageTasksContext.js';
import { PoseRevisionForm } from './PoseRevisionForm.js';
import { PoseTaskActions } from './PoseTaskActions.js';
import { AiModelSelector, rememberAiProvider, saveAiProvider } from './AiModelSelector.js';
import { useAiModels } from './useAiModels.js';
import './poseGeneration.css';

export interface PoseSelection {
  actor: Actor;
  documentId: string;
  shotId: string;
  projectId: string;
  projectPath: string;
  renderPlanPreview: () => Promise<string>;
}
type PlanPreview = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'failed'; message: string };
const preference = 'lunaria.poseGeneration.model';
const providerPreference = 'lunaria.poseGeneration.provider';
function rememberedModel() { try { return localStorage.getItem(preference) ?? ''; } catch { return ''; } }
export function PoseGenerationDialog({ target, visible, restoreDisabled, onRestore, onMinimize, onClose, getLibraryRoot, updateLibrary, onViewPlan, notify }: {
  target: PoseSelection;
  visible: boolean;
  restoreDisabled: boolean;
  onRestore: () => void;
  onMinimize: () => void;
  onClose: () => void;
  getLibraryRoot: () => string | undefined;
  updateLibrary: (library: LibrarySnapshot) => void;
  onViewPlan: (filmId: string, shotId: string) => void;
  notify: (message: string) => void;
}) {
  const services = useContext(LibraryPickerContext), { tasks, refresh } = useImageTasks();
  const library = services?.library ?? null, assets = library?.assets ?? [];
  const [suggestion] = useState(() => poseReference(target.actor, assets));
  const [ref, setRef] = useState<AssetRef | undefined>(suggestion.ref), [instructions, setInstructions] = useState('');
  const [pickedMasterRef, setPickedMasterRef] = useState<AssetRef>();
  const automaticMaster = assets.find(asset => asset.ref === suggestion.masterRef);
  const master = automaticMaster ?? assets.find(asset => asset.ref === pickedMasterRef);
  const [aiProvider, setAiProvider] = useState<AiImageProvider>(() => rememberAiProvider(providerPreference));
  const [model, setModel] = useState(rememberedModel);
  const { models, loadingModels, modelError, refreshModels } = useAiModels(aiProvider);
  const [jobId, setJobId] = useState(''), [pending, setPending] = useState(false), [error, setError] = useState('');
  const [planPreview, setPlanPreview] = useState<PlanPreview>();
  const restoreButton = useRef<HTMLButtonElement>(null);
  const previewVersion = useRef(0);
  const locked = useRef(false), live = useRef(true), root = useRef(library?.rootPath);
  const jobTask = tasks.find(task => task.kind === 'pose' && task.job.id === jobId);
  const task = jobTask?.kind === 'pose' ? jobTask : undefined;
  const active = task && ['queued','generating','applying'].includes(task.job.status);
  const changedLibrary = root.current !== library?.rootPath;
  const unavailable = !!model && !models.some(item => item.id === model);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (!visible) restoreButton.current?.focus(); }, [visible]);
  useEffect(() => {
    if (jobId || locked.current) return;
    const existing = tasks.find(item => item.kind === 'pose' && item.libraryRoot === library?.rootPath && item.context?.projectId === target.projectId && item.context.projectPath === target.projectPath && item.context.documentId === target.documentId && item.context.shotId === target.shotId && item.context.actorId === target.actor.id && item.context.actorSignature === actorPoseSignature(target.actor) && ['queued','generating','ready'].includes(item.job.status));
    if (existing?.kind === 'pose') {
      setJobId(existing.job.id);
      setRef(existing.request.ref);
      setPickedMasterRef(existing.request.masterRef);
      setInstructions(existing.request.revision?.originalInstructions ?? existing.request.instructions);
      setAiProvider(existing.request.aiProvider ?? 'openai');
      setModel(existing.request.codexModel ?? '');
    }
  }, [tasks, jobId, target, library?.rootPath]);
  async function perform(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true; setPending(true); setError('');
    try { await action(); await refresh(); }
    catch (reason) { if (live.current) setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { locked.current = false; if (live.current) setPending(false); }
  }
  async function renderPlanPreview() {
    const version = ++previewVersion.current;
    setPlanPreview({ status: 'loading' });
    try {
      const url = await target.renderPlanPreview();
      if (live.current && version === previewVersion.current) setPlanPreview({ status: 'ready', url });
    } catch (reason) {
      if (live.current && version === previewVersion.current)
        setPlanPreview({ status: 'failed', message: cleanIpcErrorMessage(reason) });
    }
  }
  function changePlanContext(checked: boolean) {
    if (checked) void renderPlanPreview();
    else {
      previewVersion.current++;
      setPlanPreview(undefined);
    }
  }
  async function generate() {
    if (!ref || !library || changedLibrary || unavailable) throw Error('Choisis une référence et un modèle disponible dans la bibliothèque connectée.');
    if (!master) throw Error('Choisis l’image Master du personnage pour générer la pose.');
    if (planPreview && planPreview.status !== 'ready') throw Error('Prépare l’aperçu du plan avant de générer la pose.');
    const { actor } = target;
    const request: PoseGenerationInput = {
      ref, currentRef: suggestion.ref ?? actor.asset, masterRef: master.ref, characterName: actor.name, instructions, aiProvider, codexModel: model,
      context: {
        projectId: target.projectId, projectPath: target.projectPath, documentId: target.documentId, shotId: target.shotId,
        actorId: actor.id, actorRef: actor.asset, actorSignature: actorPoseSignature(actor), title: `${actor.name} · ${instructions.slice(0, 90)}`,
      },
      scenePlacement: planPreview && {
        x: actor.x + actor.width / 2, y: actor.y + actor.height / 2, flipX: !!actor.flipX, rotation: actor.rotation ?? 0,
      },
    };
    const next = await api.startPoseGeneration(request, planPreview?.url);
    if (live.current) setJobId(next.id);
  }
  const source = assets.find(asset => asset.ref === ref);
  const canRestoreSelected = !!suggestion.ref && ref !== suggestion.ref;
  const canSwitchToMaster = !!master && ref !== master.ref;
  const referenceHelp = !ref
    ? suggestion.message
    : ref === suggestion.ref
      ? suggestion.message
      : ref === master?.ref
        ? 'Le Master sert aussi de référence de pose. L’image actuelle du plan est jointe en complément.'
        : 'Référence choisie par l’auteur. L’image actuelle du plan sera également transmise si elle est différente.';
  function close() {
    if (!locked.current) onClose();
  }
  return <>
  {!visible && <div className="pose-window-tab">
    <button ref={restoreButton} type="button" className="button subtle pose-window-restore" disabled={restoreDisabled}
      aria-label={`Rouvrir la fenêtre de pose de ${target.actor.name}`} onClick={onRestore}>
      <Icon name="wand" size={16} />
      <span>Pose · {target.actor.name}</span>
    </button>
    <button type="button" className="icon-button" aria-label={`Fermer la fenêtre de pose de ${target.actor.name}`}
      title="Fermer la fenêtre" disabled={pending} onClick={close}><Icon name="close" size={14} /></button>
  </div>}
  <StudioDialog title={aiProvider === 'gemini' ? 'Générer une pose avec Gemini' : 'Générer une pose avec Codex'} visible={visible} onClose={close} onMinimize={onMinimize} disabled={pending} wide>
    <div className="pose-generation">
      <p>Nouvelle pose pour <strong>{target.actor.name}</strong>. Décris sa posture, son expression et la direction de son regard.</p>
      <fieldset disabled={pending || !!active || changedLibrary}>
        <ImagePicker label="Image de référence" buttonLabel="Choisir une autre référence" assets={assets} category="character" value={ref ? [ref] : []} change={refs => setRef(refs[0] as AssetRef | undefined)} />
        <p className="pose-help">{referenceHelp}</p>
        {(canRestoreSelected || canSwitchToMaster) && <div className="pose-ref-switch">
          {canRestoreSelected && <button type="button" className="link-button" onClick={() => setRef(suggestion.ref)}>Revenir à l’image sélectionnée</button>}
          {canSwitchToMaster && <button type="button" className="link-button" onClick={() => setRef(master.ref)}>Prendre le Master comme référence de pose</button>}
        </div>}
        {automaticMaster
          ? <p className="pose-help pose-master-reference"><strong>Master joint automatiquement</strong> · {automaticMaster.path}</p>
          : <ImagePicker label="Master du personnage (obligatoire)" buttonLabel="Choisir le Master" assets={assets} category="character" value={master ? [master.ref] : []} change={refs => setPickedMasterRef(refs[0] as AssetRef | undefined)} />}
        <label>Décris la pose souhaitée<textarea aria-label="Décris la pose souhaitée" maxLength={5000} rows={3} value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="Ex. Radis pleure, la tête baissée et les mains devant le visage." /></label>
        <div className="pose-plan-context">
          <label className="pose-plan-option">
            <input type="checkbox" checked={!!planPreview} onChange={event => changePlanContext(event.target.checked)} />
            Tenir compte du plan actuel
          </label>
          {planPreview?.status === 'loading' && <p className="pose-help" role="status">Préparation de l’aperçu du plan…</p>}
          {planPreview?.status === 'failed' && <div>
            <p className="pose-help" role="alert">Aperçu indisponible. {planPreview.message}</p>
            <button type="button" className="link-button" onClick={() => void renderPlanPreview()}>Réessayer l’aperçu</button>
          </div>}
          {planPreview?.status === 'ready' && <img className="pose-plan-preview" src={planPreview.url} alt="Aperçu du plan actuel" />}
        </div>
        <AiModelSelector
          provider={aiProvider}
          onProviderChange={nextProvider => {
            setAiProvider(nextProvider);
            setModel('');
            saveAiProvider(providerPreference, nextProvider);
            try { localStorage.setItem(preference, ''); } catch { /* Local preference optional. */ }
          }}
          model={model}
          onModelChange={nextModel => {
            setModel(nextModel);
            try { localStorage.setItem(preference, nextModel); } catch { /* Local preference optional. */ }
          }}
          models={models}
          loading={loadingModels}
          error={modelError}
          onRefresh={refreshModels}
          disabled={pending || !!active || changedLibrary}
          selectAriaLabel={aiProvider === 'gemini' ? 'Modèle Gemini' : 'Modèle Codex'}
        />
        <p className="pose-help">Le choix du fournisseur et du modèle est mémorisé pour les prochaines poses.</p>
      </fieldset>
      <div className="pose-comparison">
        <figure><figcaption>{task?.request.revision ? 'Pose avant correction' : 'Image de référence'}</figcaption><div className="pose-preview">{(task?.job.sourceUrl || source) ? <img src={task?.job.sourceUrl ?? source?.url} alt="Référence du personnage" /> : <span>Choisis une image de référence.</span>}</div></figure>
        <figure><figcaption>Pose proposée{task?.job.width ? ` · ${task.job.width} × ${task.job.height}` : ''}</figcaption><div className="pose-preview">{task?.job.candidateUrl ? <img src={task.job.candidateUrl} alt="Pose proposée" /> : <span role="status">{task?.job.message ?? 'La proposition apparaîtra ici.'}</span>}</div></figure>
      </div>
      {task && <p role="status">{task.job.message} Fournisseur : {providerLabel(task.job.aiProvider)} · Modèle demandé : {task.job.codexModel ?? 'Automatique'}.</p>}
      {task?.job.sceneUrl && planPreview?.status !== 'ready' && <figure className="pose-plan-result">
        <figcaption>Plan utilisé pour cette proposition</figcaption>
        <img className="pose-plan-preview" src={task.job.sceneUrl} alt="Plan utilisé pour cette proposition" />
      </figure>}
      {task && poseCanBeRefined(task.job) && <PoseRevisionForm key={`revision-${task.job.id}`} disabled={pending || changedLibrary}
        onRevise={correction => void perform(async () => {
          const next = await api.revisePoseGeneration(task.job.id, correction);
          if (live.current) setJobId(next.id);
        })} />}
      {task && <details><summary>{task.request.revision ? 'Correction de cette proposition' : 'Consigne de cette proposition'}</summary><p>{task.request.instructions}</p>
        {task.request.revision && <p className="pose-help">Demande initiale : {task.request.revision.originalInstructions}</p>}
      </details>}
      {(error || changedLibrary) && <p role="alert" className="image-task-error">{error || 'La bibliothèque a changé. Rouvre ce formulaire dans la bibliothèque voulue.'}</p>}
      <div className="image-task-actions">
        <button className={task && poseCanBeRefined(task.job) ? 'button subtle' : 'button primary'} disabled={pending || !!active || !ref || !master || !instructions.trim() || unavailable || changedLibrary || (!!model && loadingModels) || (!!planPreview && planPreview.status !== 'ready')} onClick={() => void perform(generate)}>{task ? 'Générer une autre proposition' : 'Générer la pose'}</button>
        {task && ['queued','generating'].includes(task.job.status) && <button className="button subtle" disabled={pending} onClick={() => void perform(async () => { await api.cancelPoseGeneration(task.job.id); })}>Annuler la génération</button>}
      </div>
      {task && <PoseTaskActions key={`actions-${task.job.id}`} task={task} library={library}
        getLibraryRoot={getLibraryRoot} updateLibrary={updateLibrary} notify={notify}
        onViewPlan={(filmId, shotId) => { onClose(); onViewPlan(filmId, shotId); }} />}
      <p className="pose-help">Les propositions restent dans « Tâches et résultats ». Vérifie la fidélité au personnage avant de valider.</p>
    </div>
  </StudioDialog>
  </>;
}
