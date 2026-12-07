import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { decodeJpgDataUrl, IMAGE_LIMIT, imageHash, readImage } from './imageFiles.js';
import { isWithin, resolveAsset } from './files.js';
import { scanLibrary } from './library.js';
import { ImageJobStore, type ImageTaskQueue } from './imageJobs.js';
import { runCodexImage } from './codexImageCorrection.js';
import { runProviderImage } from './aiImageRouter.js';
import { normalizeAiProvider } from '../shared/aiProviders.js';
import { normalizeCodexModel, type ImageSize } from '../shared/backgroundCorrection.js';
import { imageTaskContext, type ImageTask } from '../shared/imageTasks.js';
import { isSafeAssetRef } from '../shared/schema.js';
import { characterMasterReference, poseCanBeRefined, poseGenerationPrompt, poseOutputRef, poseReferenceFiles, type PoseGenerationInput, type PoseGenerationJob, type PoseGenerationRequest } from '../shared/poseGeneration.js';

export interface PoseGenerationTask {
  folder: string;
  inputPath: string[];
  hasSceneReference: boolean;
  request: PoseGenerationInput;
  signal: AbortSignal;
}
export type PoseGenerator = (task: PoseGenerationTask) => Promise<string>;
const masterIndex = (files: string[]) => Math.max(0, files.indexOf('master.png'));
const promptForTask = (task: PoseGenerationTask) =>
  poseGenerationPrompt(task.request, task.hasSceneReference);
export const generatePoseWithCodex: PoseGenerator = task => runCodexImage({
  ...task, codexModel: task.request.codexModel, prompt: promptForTask(task),
});
export function createPoseGenerator(getGeminiApiKey?: () => Promise<string | undefined>): PoseGenerator {
  return task => {
    const prompt = promptForTask(task);
    return runProviderImage({
      provider: task.request.aiProvider,
      model: task.request.codexModel,
      folder: task.folder,
      inputPath: task.inputPath,
      codexPrompt: prompt,
      geminiPrompt: prompt,
      signal: task.signal,
      getGeminiApiKey,
    });
  };
}
interface Dependencies {
  jobsRoot: string;
  generatedRoot: string;
  queue?: ImageTaskQueue;
  generate: PoseGenerator;
  inspect: (bytes: Buffer) => ImageSize;
  png: (bytes: Buffer) => Buffer;
  finalize: (bytes: Buffer, provider?: import('../shared/aiProviders.js').AiImageProvider) => Buffer;
}
interface PoseRecord {
  request: PoseGenerationRequest;
  job: PoseGenerationJob;
  libraryRoot: string;
  folder: string;
  sourceHash: string;
  currentHash: string;
  stagedHashes: string[];
  sceneHash?: string;
  candidateHash?: string;
  abort: AbortController;
}
function normalizeRequest(input: unknown): PoseGenerationRequest {
  if (!input || typeof input !== 'object') throw Error('Demande de pose invalide.');
  const value = input as PoseGenerationRequest;
  if (!isSafeAssetRef(value.ref) || !isSafeAssetRef(value.currentRef) || typeof value.characterName !== 'string' || !value.characterName.trim() || value.characterName.length > 180 || typeof value.instructions !== 'string' || !value.instructions.trim() || value.instructions.length > 5000)
    throw Error('Choisis une référence et décris la pose souhaitée (5 000 caractères maximum).');
  if (value.masterRef !== undefined && !isSafeAssetRef(value.masterRef)) throw Error('Référence du Master invalide.');
  const revision = value.revision;
  if (revision !== undefined && (!revision || typeof revision.parentId !== 'string' || !/^[a-f0-9-]{36}$/.test(revision.parentId) ||
      typeof revision.originalInstructions !== 'string' || !revision.originalInstructions.trim() || revision.originalInstructions.length > 5000))
    throw Error('Origine de correction invalide.');
  const scenePlacement = value.scenePlacement;
  if (scenePlacement !== undefined && (!scenePlacement || typeof scenePlacement.flipX !== 'boolean' ||
      ![scenePlacement.x, scenePlacement.y, scenePlacement.rotation].every(Number.isFinite)))
    throw Error('Placement du personnage dans le plan invalide.');
  return {
    ref: value.ref, currentRef: value.currentRef, masterRef: value.masterRef, characterName: value.characterName.trim(), instructions: value.instructions.trim(),
    aiProvider: normalizeAiProvider(value.aiProvider), codexModel: normalizeCodexModel(value.codexModel), context: imageTaskContext(value.context),
    revision: revision && { parentId: revision.parentId, originalInstructions: revision.originalInstructions },
    scenePlacement: scenePlacement && { x: scenePlacement.x, y: scenePlacement.y, flipX: scenePlacement.flipX, rotation: scenePlacement.rotation },
  };
}
export class PoseGenerations {
  private store: ImageJobStore<PoseRecord>;
  readonly ready: Promise<void>;
  constructor(private readonly deps: Dependencies) {
    this.store = new ImageJobStore(deps.jobsRoot, deps.queue);
    this.ready = this.store.load(async (data, folder) => {
      const request = normalizeRequest(data.request);
      const hashes = [data.sourceHash, data.currentHash, ...data.stagedHashes];
      if (data.sceneHash !== undefined) hashes.push(data.sceneHash);
      if (!hashes.every(value => /^[a-f0-9]{64}$/.test(value)) || !['queued','generating','applying','ready','applied','failed','cancelled','interrupted'].includes(data.job.status)) throw Error('Historique de pose invalide.');
      await this.store.localFile(folder, 'reference.png');
      if (poseReferenceFiles(request).includes('current.png')) await this.store.localFile(folder, 'current.png');
      const record: PoseRecord = { ...data, request, folder, abort: new AbortController(), job: {
        ...data.job, sourceRef: request.ref, aiProvider: request.aiProvider, codexModel: request.codexModel, sourceUrl: this.url(data.job.id, 'source'),
        sceneUrl: data.sceneHash ? this.url(data.job.id, 'scene') : undefined, candidateUrl: undefined, poseRef: undefined,
      } };
      const wasApplying = record.job.status === 'applying', wasApplied = record.job.status === 'applied';
      if (['queued','generating','applying'].includes(record.job.status)) Object.assign(record.job, { status: 'interrupted', message: 'Génération interrompue. Relance cette tâche quand tu le souhaites.' });
      if (['ready','applied','interrupted'].includes(record.job.status)) {
        try {
          const { size } = await this.candidate(record);
          Object.assign(record.job, size, { status: 'ready', candidateUrl: this.url(record.job.id, 'candidate'), message: 'Pose récupérée. Vérifie-la avant de l’utiliser.' });
          if (wasApplying || wasApplied) {
            const target = await resolveAsset(record.libraryRoot, poseOutputRef(request, record.job.id));
            if (imageHash(await readImage(target)) === record.candidateHash) {
              await this.provenance(record, target);
              Object.assign(record.job, { status: 'applied', poseRef: poseOutputRef(request, record.job.id), message: 'Pose déjà ajoutée à la bibliothèque.' });
            }
          }
        } catch {
          if (record.job.status !== 'interrupted') Object.assign(record.job, { status: 'failed', message: 'La proposition ou le média importé est absent ou modifié. Tu peux relancer la tâche.', candidateUrl: undefined });
        }
      }
      return record;
    });
  }
  private url(id: string, kind: string) { return `lunaria-correction://pose/${id}/${kind}`; }
  private record(id: unknown) {
    if (typeof id !== 'string' || !this.store.records.has(id)) throw Error('Génération de pose inconnue.');
    return this.store.records.get(id)!;
  }
  get(id: unknown): PoseGenerationJob { return { ...this.record(id).job }; }
  async list(): Promise<ImageTask[]> {
    await this.ready;
    return [...this.store.records.values()].map(record => ({ kind: 'pose', libraryRoot: record.libraryRoot, request: { ...record.request }, context: record.request.context, job: this.get(record.job.id) }));
  }
  private size(bytes: Buffer) {
    const size = this.deps.inspect(bytes);
    if (!Number.isInteger(size.width) || !Number.isInteger(size.height) || size.width < 1 || size.height < 1 || size.width * size.height > 64 * 1024 * 1024) throw Error('Image de pose illisible ou trop grande.');
    return size;
  }
  private async source(root: string, ref: string) {
    const file = await resolveAsset(root, ref);
    if (!['.png','.jpg','.jpeg','.webp'].includes(path.extname(file).toLowerCase())) throw Error('Choisis une image PNG, JPG ou WebP.');
    const bytes = await readImage(file);
    this.size(bytes);
    return bytes;
  }
  private async masterSource(root: string, ref: string) {
    try { return await this.source(root, ref); }
    catch { throw Error('L’image Master est introuvable ou illisible. Vérifie le Master dans la bibliothèque.'); }
  }
  private async withMaster(root: string, request: PoseGenerationRequest): Promise<PoseGenerationInput> {
    if (request.masterRef) return { ...request, masterRef: request.masterRef };
    const { assets } = await scanLibrary(root);
    const master = characterMasterReference({ asset: request.currentRef }, assets);
    if (!master.ref) throw Error(`${master.message} Ouvre le formulaire de génération de pose pour le sélectionner.`);
    return { ...request, masterRef: master.ref };
  }
  async start(libraryRoot: string, input: unknown, scenePreview?: unknown) {
    await this.ready;
    const request = normalizeRequest(input), root = await fs.realpath(libraryRoot);
    if (request.revision) throw Error('Sélectionne la proposition à corriger.');
    if (!request.masterRef) throw Error('Choisis l’image Master du personnage pour générer la pose.');
    const scene = scenePreview === undefined ? undefined : decodeJpgDataUrl(scenePreview);
    if (scene) this.size(scene);
    return this.startFromReferences(root, { ...request, masterRef: request.masterRef }, scene);
  }
  private async startFromReferences(root: string, request: PoseGenerationInput, scene?: Buffer) {
    const master = await this.masterSource(root, request.masterRef);
    const source = request.ref === request.masterRef ? master : await this.source(root, request.ref);
    const current = poseReferenceFiles(request).includes('current.png') ? await this.source(root, request.currentRef) : undefined;
    return this.enqueue(root, request, source, { master, current, scene });
  }
  async revise(libraryRoot: string, id: unknown, instructions: unknown) {
    await this.ready;
    const root = await fs.realpath(libraryRoot), parent = this.record(id);
    if (root !== parent.libraryRoot) throw Error('Reconnecte la bibliothèque de cette pose.');
    if (!poseCanBeRefined(parent.job)) throw Error('La proposition à corriger n’est pas disponible.');
    const request = await this.withMaster(root, normalizeRequest({
      ...parent.request,
      instructions,
      revision: {
        parentId: parent.job.id,
        originalInstructions: parent.request.revision?.originalInstructions ?? parent.request.instructions,
      },
    }));
    if (request.context) request.context.title = `${request.characterName} · ${request.instructions.slice(0, 90)}`;
    const { bytes } = await this.candidate(parent);
    const scene = await this.scene(parent);
    const master = await this.masterForRevision(parent, request.masterRef);
    return this.enqueue(root, request, bytes, { master, scene: scene?.bytes });
  }
  private async enqueue(root: string, request: PoseGenerationInput, source: Buffer, { master, current, scene }: {
    master: Buffer;
    current?: Buffer;
    scene?: Buffer;
  }) {
    const files = poseReferenceFiles(request);
    const staged = [request.revision ? source : this.deps.png(source)];
    if (files.includes('master.png')) staged.push(request.revision ? master : this.deps.png(master));
    if (current) staged.push(this.deps.png(current));
    if (staged.some(bytes => !bytes.length || bytes.length > IMAGE_LIMIT)) throw Error('Référence convertie invalide ou supérieure à 40 Mo.');
    const id = randomUUID(), folder = path.join(this.deps.jobsRoot, id);
    await fs.mkdir(folder, { recursive: true });
    for (const [index, file] of files.entries()) await fs.writeFile(path.join(folder, file), staged[index], { flag: 'wx' });
    if (scene) await fs.writeFile(path.join(folder, 'scene.jpg'), scene, { flag: 'wx' });
    const currentSource = !request.revision && request.currentRef === request.masterRef ? master : current ?? source;
    const record: PoseRecord = { request, libraryRoot: root, folder, sourceHash: imageHash(source), currentHash: imageHash(currentSource), stagedHashes: staged.map(imageHash), sceneHash: scene && imageHash(scene), abort: new AbortController(), job: {
      id, sourceRef: request.ref, aiProvider: request.aiProvider, codexModel: request.codexModel, status: 'queued', message: 'Préparation de la pose…',
      sourceUrl: this.url(id, 'source'), sceneUrl: scene ? this.url(id, 'scene') : undefined,
    } };
    await this.store.register(record, () => this.run(record));
    return this.get(id);
  }
  private async stagedMaster(record: PoseRecord) {
    const files = poseReferenceFiles(record.request), index = masterIndex(files);
    try {
      const file = await this.store.localFile(record.folder, files[index]);
      const bytes = await readImage(file);
      if (imageHash(bytes) === record.stagedHashes[index]) return bytes;
    } catch { /* Missing and changed snapshots both prevent a faithful revision. */ }
    throw Error('L’image Master de cette tâche a changé ou n’est plus disponible. Génère une autre proposition.');
  }
  private async masterForRevision(record: PoseRecord, masterRef: string) {
    return record.request.masterRef ? this.stagedMaster(record) : this.deps.png(await this.masterSource(record.libraryRoot, masterRef));
  }
  private async scene(record: PoseRecord) {
    if (!record.sceneHash) return undefined;
    try {
      const file = await this.store.localFile(record.folder, 'scene.jpg');
      const bytes = await readImage(file);
      if (imageHash(bytes) === record.sceneHash) return { file, bytes };
    } catch { /* Missing and changed previews both prevent a faithful replay. */ }
    throw Error('L’aperçu du plan a changé ou n’est plus disponible.');
  }
  private async revisionSource(record: PoseRecord) {
    const file = await this.store.localFile(record.folder, 'reference.png'), bytes = await readImage(file);
    if (imageHash(bytes) !== record.sourceHash) throw Error('La pose de référence a changé sur disque.');
    return bytes;
  }
  private async candidate(record: PoseRecord) {
    const file = await this.store.localFile(record.folder, 'pose.png'), bytes = await readImage(file);
    if (!record.candidateHash || imageHash(bytes) !== record.candidateHash) throw Error('La proposition a changé sur disque.');
    this.deps.finalize(bytes);
    return { bytes, size: this.size(bytes) };
  }
  private async run(record: PoseRecord) {
    const { request } = record;
    if (!request.masterRef) throw Error('L’image Master est obligatoire pour générer la pose.');
    await this.stagedMaster(record);
    const inputPath = poseReferenceFiles(request).map(file => path.join(record.folder, file));
    const scene = await this.scene(record);
    if (record.abort.signal.aborted) return;
    if (scene) inputPath.push(scene.file);
    const output = await this.deps.generate({
      folder: record.folder, inputPath, hasSceneReference: !!scene, request: { ...request, masterRef: request.masterRef }, signal: record.abort.signal,
    });
    if (record.abort.signal.aborted) return;
    if (!path.isAbsolute(output)) throw Error('Codex n’a pas renvoyé un chemin absolu.');
    const real = await fs.realpath(output), folder = await fs.realpath(record.folder), generated = await fs.realpath(this.deps.generatedRoot).catch(() => '');
    if (!isWithin(folder, real) && (!generated || !isWithin(generated, real))) throw Error('Le résultat est hors des dossiers de génération autorisés.');
    const bytes = await readImage(real);
    this.size(bytes);
    const png = this.deps.finalize(bytes, record.request.aiProvider), size = this.size(png), fingerprint = imageHash(png);
    if (!png.length || png.length > IMAGE_LIMIT) throw Error('La pose dépasse 40 Mo.');
    if (record.stagedHashes.includes(fingerprint)) throw Error('Codex a recopié une référence au lieu de générer une pose.');
    if (record.abort.signal.aborted) return;
    // Save fingerprint before the complete file: interrupted writes cannot be recovered as ready.
    record.candidateHash = fingerprint;
    await this.store.save(record);
    await fs.writeFile(path.join(record.folder, 'pose.png'), png);
    if (record.abort.signal.aborted) return;
    Object.assign(record.job, size, { status: 'ready', candidateUrl: this.url(record.job.id, 'candidate'), message: 'Pose prête. Vérifie sa fidélité et son expression avant de l’utiliser.' });
  }
  cancel(id: unknown) {
    const record = this.record(id);
    if (['applying','applied'].includes(record.job.status)) throw Error('Cette pose est déjà importée.');
    record.abort.abort();
    Object.assign(record.job, { status: 'cancelled', message: 'Génération annulée.' });
    void this.store.save(record);
    return this.get(id);
  }
  async image(id: unknown, kind: string) {
    const record = this.record(id);
    if (kind === 'scene') {
      const scene = await this.scene(record);
      if (!scene) throw Error('Aperçu du plan indisponible.');
      return { bytes: scene.bytes, mime: 'image/jpeg' };
    }
    if (kind !== 'source' && (kind !== 'candidate' || !['ready','applying','applied'].includes(record.job.status))) throw Error('Image de pose indisponible.');
    const file = await this.store.localFile(record.folder, kind === 'source' ? 'reference.png' : 'pose.png');
    return { bytes: await readImage(file), mime: 'image/png' };
  }
  private async provenance(record: PoseRecord, target: string) {
    const scene = record.sceneHash ? { shotId: record.request.context?.shotId, hash: record.sceneHash, placement: record.request.scenePlacement } : undefined;
    const masterHash = record.request.masterRef ? record.stagedHashes[masterIndex(poseReferenceFiles(record.request))] : undefined;
    const data = JSON.stringify({ version: 1, taskId: record.job.id, createdAt: record.job.createdAt, characterName: record.request.characterName, reference: record.request.ref, currentRef: record.request.currentRef, masterRef: record.request.masterRef, masterHash, instructions: record.request.instructions, codexModel: record.request.codexModel ?? 'automatic', referenceHash: record.sourceHash, imageHash: record.candidateHash, revision: record.request.revision, scene }, null, 2);
    try { await fs.writeFile(`${target}.json`, data, { flag: 'wx' }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !isWithin(record.libraryRoot, await fs.realpath(`${target}.json`)) || await fs.readFile(`${target}.json`, 'utf8') !== data) throw error; }
  }
  async apply(libraryRoot: string, id: unknown) {
    const record = this.record(id), root = await fs.realpath(libraryRoot);
    if (root !== record.libraryRoot) throw Error('Reconnecte la bibliothèque de cette pose.');
    if (this.record(id) !== record) throw Error('La tâche a été retirée.');
    if (record.job.status === 'applied') {
      const target = await resolveAsset(root, poseOutputRef(record.request, record.job.id));
      if (imageHash(await readImage(target)) !== record.candidateHash) throw Error('La pose importée a changé sur disque.');
      return this.get(id);
    }
    if (record.job.status !== 'ready') throw Error('La pose n’est pas prête.');
    record.job.status = 'applying';
    try {
      await this.store.save(record);
      const { bytes } = await this.candidate(record);
      if (record.request.revision) await this.revisionSource(record);
      else if (imageHash(await this.source(root, record.request.ref)) !== record.sourceHash || imageHash(await this.source(root, record.request.currentRef)) !== record.currentHash) throw Error('Une référence a changé depuis la génération. Relance une proposition.');
      const ref = poseOutputRef(record.request, record.job.id), relative = ref.slice('library://'.length);
      let directory = root;
      for (const part of relative.split('/').slice(0, -1)) {
        directory = path.join(directory, part);
        await fs.mkdir(directory, { recursive: true });
        if (!isWithin(root, await fs.realpath(directory))) throw Error('Le dossier des poses sort de la bibliothèque.');
      }
      const target = path.join(root, relative);
      try { await fs.writeFile(target, bytes, { flag: 'wx' }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !isWithin(root, await fs.realpath(target)) || imageHash(await readImage(target)) !== record.candidateHash) throw error; }
      await this.provenance(record, target);
      Object.assign(record.job, { status: 'applied', poseRef: ref, message: 'Pose ajoutée à la bibliothèque. Tu peux l’affecter à un personnage.' });
      await this.store.save(record);
      return this.get(id);
    } catch (error) {
      if (!record.job.poseRef) record.job.status = 'ready';
      await this.store.save(record);
      throw error;
    }
  }
  async retry(root: string, id: string) {
    await this.ready;
    const record = this.record(id);
    const realRoot = await fs.realpath(root);
    if (realRoot !== record.libraryRoot) throw Error('Reconnecte la bibliothèque de cette pose.');
    if (!['failed','cancelled','interrupted'].includes(record.job.status)) throw Error('Cette tâche ne peut pas être relancée.');
    const scene = await this.scene(record);
    const request = await this.withMaster(realRoot, record.request);
    if (request.revision) {
      const master = await this.masterForRevision(record, request.masterRef);
      return this.enqueue(realRoot, request, await this.revisionSource(record), { master, scene: scene?.bytes });
    }
    return this.startFromReferences(realRoot, request, scene?.bytes);
  }
  async remove(id: string) { await this.ready; return this.store.remove(id); }
  flush() { return this.store.flush(); }
  close() { return this.store.close(); }
}
