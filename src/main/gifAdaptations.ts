import { randomUUID } from 'node:crypto';
import { promises as fs, constants } from 'node:fs';
import path from 'node:path';
import type { AssetRef } from '../shared/model.js';
import { isGif } from '../shared/assets.js';
import type { GifAdaptation } from '../shared/gif.js';
import { composeGifPanorama, prepareGifPanorama } from './gifPanorama.js';
import { isWithin, resolveAsset } from './files.js';
import { imageHash, readImage } from './imageFiles.js';
import type { ImageTaskQueue } from './imageJobs.js';
import type { ImageGenerator } from './codexImageCorrection.js';

interface AdaptationRecord {
  job: GifAdaptation;
  libraryRoot: string;
  folder: string;
  ref: AssetRef;
  abort: AbortController;
  running?: Promise<void>;
  applying?: Promise<AssetRef>;
  sourceHash?: string;
}

export class GifAdaptations {
  private records = new Map<string, AdaptationRecord>();

  constructor(private queue: ImageTaskQueue, private workRoot: string, private generatedRoot: string, private generate: ImageGenerator) {}

  async start(libraryRoot: string, ref: AssetRef): Promise<GifAdaptation> {
    if (!isGif(ref)) throw new Error('Sélectionne un GIF de la bibliothèque.');
    const root = await fs.realpath(libraryRoot);
    const file = await resolveAsset(root, ref);
    await fs.mkdir(this.workRoot, { recursive: true });
    const folder = await fs.mkdtemp(path.join(await fs.realpath(this.workRoot), 'plan-'));
    const record: AdaptationRecord = {
      job: { id: randomUUID(), status: 'queued', message: 'En attente du générateur d’images…' },
      libraryRoot: root, folder, ref, abort: new AbortController(),
    };
    this.records.set(record.job.id, record);
    this.queue.enqueue(record.abort.signal, async () => {
      record.running = this.run(record, file);
      await record.running;
    });
    return record.job;
  }

  private async run(record: AdaptationRecord, file: string) {
    const { job, abort, folder } = record;
    try {
      Object.assign(job, { status: 'generating', message: 'Préparation du GIF…' });
      const source = await readImage(file);
      record.sourceHash = imageHash(source);
      const layout = await prepareGifPanorama(source);
      abort.signal.throwIfAborted();
      const canvasPath = path.join(folder, 'canvas.png');
      await fs.writeFile(canvasPath, layout.canvas);
      const generated = await this.generate({
        folder, sourcePath: canvasPath, canvasPath, sourceSize: layout.timing, signal: abort.signal,
        request: { ref: record.ref, instructions: '', mode: 'extend', useOriginal: false, cropPosition: .5, outputWidth: 'native' },
        gifCanvas: layout,
        progress: message => { job.message = message; },
      });
      abort.signal.throwIfAborted();
      const real = await fs.realpath(generated);
      const generatedRoot = await fs.realpath(this.generatedRoot).catch(() => undefined);
      if (real === canvasPath || (!isWithin(folder, real) && (!generatedRoot || !isWithin(generatedRoot, real)))) {
        throw new Error('Le générateur n’a pas fourni d’extension dans un dossier autorisé.');
      }
      job.message = 'Recomposition des images du GIF…';
      const result = await composeGifPanorama(source, await readImage(real), layout, abort.signal);
      abort.signal.throwIfAborted();
      await fs.writeFile(path.join(folder, 'candidate.gif'), result);
      Object.assign(job, {
        status: 'ready', message: 'Compare les deux animations avant de choisir.',
        width: layout.width, height: layout.height,
        candidateUrl: `lunaria-correction://gif/${job.id}/candidate`,
      });
    } catch (error) {
      if (!abort.signal.aborted) Object.assign(job, {
        status: 'failed',
        message: error instanceof Error ? error.message : 'L’adaptation du GIF a échoué.',
      });
    }
  }

  get(id: unknown): GifAdaptation {
    return this.record(id).job;
  }

  private record(id: unknown): AdaptationRecord {
    const record = typeof id === 'string' ? this.records.get(id) : undefined;
    if (!record) throw new Error('Adaptation GIF introuvable.');
    return record;
  }

  async image(id: string): Promise<Buffer> {
    const record = this.record(id);
    if (record.job.status !== 'ready') throw new Error('Proposition GIF indisponible.');
    return readImage(path.join(record.folder, 'candidate.gif'));
  }

  async apply(root: string, id: unknown): Promise<AssetRef> {
    const record = this.record(id);
    if (record.job.status !== 'ready' || await fs.realpath(root) !== record.libraryRoot) {
      throw new Error('La proposition GIF ou sa bibliothèque est indisponible.');
    }
    const save = async (): Promise<AssetRef> => {
      const source = await resolveAsset(root, record.ref);
      if (imageHash(await readImage(source)) !== record.sourceHash) throw new Error('Le GIF original a changé. Relance l’adaptation.');
      const directory = path.dirname(source);
      const stem = path.basename(source, path.extname(source)).slice(0, 100);
      const destination = path.join(directory, `${stem}-20x9-${record.job.id.slice(0, 8)}.gif`);
      await fs.copyFile(path.join(record.folder, 'candidate.gif'), destination, constants.COPYFILE_EXCL);
      return `library://${path.relative(record.libraryRoot, destination).split(path.sep).join('/')}`;
    };
    record.applying ??= save().catch(error => {
      record.applying = undefined;
      throw error;
    });
    return record.applying;
  }

  async discard(id: unknown): Promise<void> {
    if (typeof id !== 'string') return;
    const record = this.records.get(id);
    if (!record) return;
    record.abort.abort();
    await Promise.allSettled([record.running, record.applying]);
    this.records.delete(id);
    await fs.rm(record.folder, { recursive: true, force: true });
  }

  async close() {
    await Promise.allSettled([...this.records.keys()].map(id => this.discard(id)));
  }
}
