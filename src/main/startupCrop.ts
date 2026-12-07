import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { isImage } from '../shared/assets.js';
import { isSafeAssetRef } from '../shared/schema.js';
import { MAX_CROP_STRAIGHTEN, startupCropFits, startupCropLayout, type StartupCropRequest } from '../shared/startupCrop.js';
import { isWithin, replaceWithRetry, resolveAsset } from './files.js';
import { imageHash, readImage, startupVariantRef } from './imageFiles.js';

export async function createStartupCrop(root: string, input: unknown) {
  const request = input as Partial<StartupCropRequest> | undefined;
  if (!request || request.libraryRoot !== root) throw new Error('La bibliothèque a changé.');
  const { ref, modified, source, rect, turns, straighten } = request;
  if (!isSafeAssetRef(ref) || !isImage(ref) || !Number.isFinite(modified)
    || !source || !rect || typeof turns !== 'number' || !Number.isInteger(turns)
    || turns < 0 || turns > 3 || typeof straighten !== 'number' || !Number.isFinite(straighten)
    || Math.abs(straighten) > MAX_CROP_STRAIGHTEN) {
    throw new Error('Les réglages du recadrage sont invalides.');
  }
  const file = await resolveAsset(root, ref);
  const assertCurrent = async () => {
    if ((await fs.stat(file)).mtimeMs !== modified) {
      throw new Error('L’image source a changé. Choisis-la de nouveau pour la recadrer.');
    }
  };
  await assertCurrent();
  const bytes = await readImage(file);
  const image = sharp(bytes, { limitInputPixels: 64 * 1024 * 1024 });
  const metadata = await image.metadata();
  const size = metadata.autoOrient;
  if (!size || size.width !== source.width || size.height !== source.height) {
    throw new Error('Les dimensions de l’image source ont changé.');
  }
  const layout = startupCropLayout(size, { turns, straighten });
  if (!startupCropFits(layout, rect)) throw new Error('Le cadre 20:9 doit rester dans l’image source.');

  const pipeline = image.autoOrient().rotate(layout.angle, { background: '#0000' });
  const png = await pipeline.extract({ left: rect.x, top: rect.y, width: rect.width, height: rect.height }).png().toBuffer();
  await assertCurrent();
  const digest = imageHash(png);
  const variant = startupVariantRef(`crop-${digest}`);
  const segments = variant.slice('library://'.length).split('/');
  const name = segments.pop()!;
  let folder = root;
  for (const segment of segments) {
    const next = path.join(folder, segment);
    await fs.mkdir(next).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    });
    folder = await fs.realpath(next);
    if (!isWithin(root, folder)) throw new Error('Le dossier des variantes sort de la bibliothèque.');
  }
  const destination = path.join(folder, name);
  const existing = await fs.lstat(destination).catch(error => {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  });
  if (existing) {
    if (!existing.isFile() || imageHash(await fs.readFile(destination)) !== digest) {
      throw new Error('Un fichier différent occupe déjà le chemin du recadrage.');
    }
    return variant;
  }
  const temporary = path.join(folder, `.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporary, png, { flag: 'wx' });
    await replaceWithRetry(temporary, destination);
  } finally {
    await fs.unlink(temporary).catch(() => undefined);
  }
  return variant;
}
