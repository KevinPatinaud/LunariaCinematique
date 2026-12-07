import { createHash, randomUUID } from 'node:crypto';
import { constants as fsConstants, createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { safeMoviePath } from '../shared/game/campaign.js';
import type { MissingAssetRecoveryInspection } from '../shared/game/types.js';
import type { AssetRef } from '../shared/model.js';
import { isSafeAssetRef } from '../shared/schema.js';
import { isWithin, resolveAsset } from './files.js';

const MAX_ASSET = 100 * 1024 * 1024;
const MAX_REFS = 2000;
const ALLOWED_MEDIA = /\.(png|jpe?g|webp|gif|wav|ogg|mp3)$/i;

async function sha256(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

function validMediaRefs(raw: readonly unknown[]): AssetRef[] {
  const out: AssetRef[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_REFS) break;
    if (typeof item !== 'string' || seen.has(item) || !isSafeAssetRef(item)) continue;
    const relative = item.slice(10);
    if (!safeMoviePath(relative + '.json') || !ALLOWED_MEDIA.test(relative)) continue;
    seen.add(item);
    out.push(item as AssetRef);
  }
  return out;
}

async function resolveDistinctLibraries(
  libraryRoot: string,
  gameRoot: string | null,
): Promise<{ libraryRoot: string; gameRoot: string; gameLibrary: string } | null> {
  if (!libraryRoot || !gameRoot) return null;
  try {
    const realLibrary = await fs.realpath(libraryRoot);
    const realGame = await fs.realpath(gameRoot);
    const gameLibrary = await fs.realpath(path.join(realGame, 'LunariaArtLibrary'));
    if (!isWithin(realGame, gameLibrary)) return null;
    if (!(await fs.stat(realLibrary)).isDirectory() || !(await fs.stat(gameLibrary)).isDirectory()) return null;
    if (realLibrary === gameLibrary) return null;
    return { libraryRoot: realLibrary, gameRoot: realGame, gameLibrary };
  } catch {
    return null;
  }
}

/** Refuse symlinked intermediate segments or pre-existing destinations inside the source library. */
async function inspectDestination(
  libraryRoot: string,
  relative: string,
  createDirs: boolean,
): Promise<{ path: string; exists: boolean }> {
  const parts = relative.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) {
    throw Error('Destination de restauration invalide.');
  }
  let current = libraryRoot;
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    let stat = await fs.lstat(current).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    const isFinal = i === parts.length - 1;
    if (!stat && createDirs && !isFinal) {
      await fs.mkdir(current).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error;
      });
      stat = await fs.lstat(current);
    }
    if (stat) {
      if (stat.isSymbolicLink()) throw Error('Lien symbolique refusé dans la bibliothèque : ' + relative);
      if (!isFinal && !stat.isDirectory()) throw Error('Segment de dossier invalide dans la bibliothèque : ' + relative);
      if (isFinal) return { path: current, exists: true };
    } else if (!createDirs) {
      return { path: path.join(libraryRoot, ...parts), exists: false };
    }
  }
  if (!isWithin(libraryRoot, current)) throw Error('Destination hors de la bibliothèque.');
  return { path: current, exists: false };
}

async function resolveGameCopy(gameLibrary: string, ref: AssetRef): Promise<string | null> {
  const found = await resolveAsset(gameLibrary, ref).catch(() => null);
  if (!found || !ALLOWED_MEDIA.test(found)) return null;
  const stat = await fs.stat(found).catch(() => null);
  if (!stat || !stat.isFile() || stat.size < 1 || stat.size > MAX_ASSET) return null;
  return found;
}

/** Read-only check: list missing library:// files that still have a valid regular copy in game/LunariaArtLibrary. */
export async function inspectRecoverableAssets(
  rawRefs: readonly unknown[],
  libraryRoot: string,
  gameRoot: string | null,
): Promise<MissingAssetRecoveryInspection> {
  const refs = validMediaRefs(rawRefs);
  if (!refs.length) return { recoverable: [] };
  const roots = await resolveDistinctLibraries(libraryRoot, gameRoot);
  if (!roots) return { recoverable: [] };
  const recoverable: AssetRef[] = [];
  for (const ref of refs) {
    const relative = ref.slice(10);
    const dest = await inspectDestination(roots.libraryRoot, relative, false).catch(() => null);
    if (!dest || dest.exists) continue;
    if (await resolveGameCopy(roots.gameLibrary, ref)) recoverable.push(ref);
  }
  return { recoverable, gameRoot: roots.gameRoot };
}

/** Copy missing media back from game/LunariaArtLibrary into libraryRoot without ever overwriting existing files. */
export async function restoreAssetsFromGame(
  rawRefs: readonly unknown[],
  libraryRoot: string,
  gameRoot: string,
): Promise<{ restored: AssetRef[]; skipped: AssetRef[]; missing: AssetRef[] }> {
  const refs = validMediaRefs(rawRefs);
  const roots = await resolveDistinctLibraries(libraryRoot, gameRoot);
  if (!roots) throw Error('La bibliothèque du jeu est introuvable ou identique à la bibliothèque source.');
  const restored: AssetRef[] = [];
  const skipped: AssetRef[] = [];
  const missing: AssetRef[] = [];
  for (const ref of refs) {
    const relative = ref.slice(10);
    const probe = await inspectDestination(roots.libraryRoot, relative, false);
    if (probe.exists) {
      skipped.push(ref);
      continue;
    }
    const source = await resolveGameCopy(roots.gameLibrary, ref);
    if (!source) {
      missing.push(ref);
      continue;
    }
    const expectedHash = await sha256(source);
    const target = await inspectDestination(roots.libraryRoot, relative, true);
    if (target.exists) {
      skipped.push(ref);
      continue;
    }
    const temporary = `${target.path}.${randomUUID()}.tmp`;
    try {
      await fs.copyFile(source, temporary, fsConstants.COPYFILE_EXCL);
      if ((await sha256(temporary)) !== expectedHash) {
        throw Error('La copie source a changé pendant la restauration : ' + ref);
      }
      try {
        await fs.link(temporary, target.path);
        restored.push(ref);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') skipped.push(ref);
        else throw error;
      }
    } finally {
      await fs.unlink(temporary).catch(() => undefined);
    }
  }
  return { restored, skipped, missing };
}
