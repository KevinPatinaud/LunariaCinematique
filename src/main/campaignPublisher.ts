import { constants as fsConstants, promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { isGif } from '../shared/assets.js';
import { MAX_GIF_BYTES, readGifTiming } from '../shared/gif.js';
import {
  collectProjectAssetUsages,
  formatAssetUsageSummary,
  type ProjectAssetUsage,
} from '../shared/game/assetValidation.js';
import { compilePublishedCampaign } from '../shared/game/publishCompiler.js';
import type { Rule } from '../shared/game/schema.js';
import type {
  CampaignCheck,
  CampaignPublishDiff,
  CampaignPublishProgress,
  CampaignPublishResult,
  GameProject,
} from '../shared/game/types.js';
import { walkRule, type GameIssue } from '../shared/game/validation.js';
import { hashFileCached, hashFileFresh, invalidateHashCache, sha256Text } from './fileHashCache.js';
import { atomicJson, isWithin, readJson, replaceWithRetry, resolveAsset } from './files.js';
import { validatePresentationRegions } from './presentationAssets.js';

const MAX_ASSET = 100 * 1024 * 1024;
const ALLOWED_MEDIA = /\.(png|jpe?g|webp|wav|ogg|mp3)$/i;
const MAX_CHANGED_PATHS = 16;
const GAME_MARKERS = [
  'project.godot',
  'app/controllers/campaign_flow.gd',
  'domain/logic/event_runtime.gd',
  'domain/presentation/animation_registry.gd',
];

export type PlannedFileAction = 'add' | 'update' | 'unchanged';

export interface PlannedFile {
  kind: 'asset' | 'film';
  relative: string;
  hash: string;
  action: PlannedFileAction;
  previousHash?: string | null;
  source?: string;
  text?: string;
}

export interface PlannedOrphan {
  relative: string;
  kind: 'film' | 'versioned_asset';
  previousHash?: string | null;
}

export interface CampaignPlan {
  project: GameProject;
  files: PlannedFile[];
  orphans: PlannedOrphan[];
  check: CampaignCheck;
  diff: CampaignPublishDiff;
  upToDate: boolean;
  contentText: string;
  contentHash: string;
  previousContentHash?: string | null;
  libraryRoot: string;
  gameRoot?: string;
  createdAt: number;
}

export interface PublishCampaignOptions {
  reviewed?: boolean;
  pruneOrphans?: boolean;
  onProgress?: (progress: CampaignPublishProgress) => void;
}

const serializeJson = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

async function countRecoverableInGame(
  refs: readonly string[],
  libraryRoot: string,
  gameRoot?: string,
): Promise<number> {
  if (!gameRoot || !refs.length) return 0;
  const gameLibrary = await fs.realpath(path.join(gameRoot, 'LunariaArtLibrary')).catch(() => null);
  if (!gameLibrary) return 0;
  const sourceLibrary = libraryRoot ? await fs.realpath(libraryRoot).catch(() => null) : null;
  if (sourceLibrary && sourceLibrary === gameLibrary) return 0;
  let count = 0;
  for (const ref of refs) {
    const found = await resolveAsset(gameLibrary, ref).catch(() => null);
    if (!found || (!ALLOWED_MEDIA.test(found) && !isGif(found))) continue;
    const stat = await fs.stat(found).catch(() => null);
    if (stat && stat.isFile() && stat.size > 0 && stat.size <= MAX_ASSET) count++;
  }
  return count;
}

function formatMissingAssetError(
  missing: readonly string[],
  usagesByRef: Map<string, ProjectAssetUsage[]>,
  recoverableCount: number,
): string {
  const describe = (ref: string) => {
    const usages = usagesByRef.get(ref);
    return usages?.length ? `${ref} (${formatAssetUsageSummary(usages)})` : ref;
  };
  const first = describe(missing[0]);
  const lines: string[] = [
    missing.length === 1
      ? `Ressource introuvable ou hors bibliothèque : ${first}`
      : `Ressource introuvable ou hors bibliothèque : ${first} (et ${missing.length - 1} autre(s) ressource(s) absente(s))`,
  ];
  if (missing.length > 1) {
    for (const ref of missing.slice(1, 6)) lines.push(`• ${describe(ref)}`);
    if (missing.length > 6) lines.push(`• … et ${missing.length - 6} autre(s) ressource(s).`);
  }
  if (recoverableCount > 0) {
    lines.push(
      `${recoverableCount} ressource(s) absente(s) existent encore dans la copie du jeu et peuvent être restaurées depuis « Vérifier le projet ».`,
    );
  }
  return lines.join('\n');
}

/** Refuse symlinked destinations (including intermediate segments) and non-regular files. */
async function target(root: string, relative: string, create = false): Promise<string> {
  let current = root;
  const parts = relative.split('/');
  if (parts.some((part) => part === '..' || part === '.' || !part)) {
    throw Error('Destination invalide.');
  }
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    let stat = await fs.lstat(current).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (!stat && create && i < parts.length - 1) {
      await fs.mkdir(current).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error;
      });
      stat = await fs.lstat(current);
    }
    if (
      stat &&
      (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile()))
    ) {
      throw Error('Destination non régulière : ' + relative);
    }
  }
  return current;
}

async function existingFileHash(root: string, relative: string): Promise<string | null> {
  const dest = await target(root, relative);
  try {
    return (await hashFileCached(dest)).sha256;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function listRegularFiles(base: string, relativeDir: string): Promise<string[]> {
  const dir = path.join(base, ...relativeDir.split('/'));
  const dirStat = await fs.lstat(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!dirStat || dirStat.isSymbolicLink() || !dirStat.isDirectory()) return [];
  const results: string[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const childRelative = `${relativeDir}/${entry.name}`;
    const full = path.join(dir, entry.name);
    const stat = await fs.lstat(full).catch(() => null);
    if (!stat || stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) {
      results.push(...(await listRegularFiles(base, childRelative)));
    } else if (stat.isFile()) {
      results.push(childRelative);
    }
  }
  return results;
}

async function collectOrphans(
  gameRoot: string,
  activeFilesLower: ReadonlySet<string>,
): Promise<PlannedOrphan[]> {
  const orphans: PlannedOrphan[] = [];

  const studioMovies = await listRegularFiles(gameRoot, 'content/cinematics/studio');
  for (const relative of studioMovies) {
    if (!/\.cinematic\.json$/i.test(relative)) continue;
    if (!activeFilesLower.has(relative.toLowerCase())) {
      orphans.push({ relative, kind: 'film' });
    }
  }

  const versionedAssets = await listRegularFiles(gameRoot, 'LunariaArtLibrary/studio_versions');
  for (const relative of versionedAssets) {
    if (/\.import$/i.test(relative) || /\.tmp$/i.test(relative)) continue;
    if (!activeFilesLower.has(relative.toLowerCase())) {
      orphans.push({ relative, kind: 'versioned_asset' });
    }
  }

  for (const orphan of orphans) orphan.previousHash = await existingFileHash(gameRoot, orphan.relative);
  return orphans.sort((a, b) => a.relative.localeCompare(b.relative));
}

async function validateTargetSchema(gameRoot: string, project: GameProject): Promise<void> {
  const schemaPath = await target(gameRoot, 'content/design/game-project.schema.json');
  const rawSchema = await fs.readFile(schemaPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (rawSchema === null) return;
  let targetSchema: Rule;
  try {
    targetSchema = JSON.parse(rawSchema) as Rule;
  } catch {
    throw Error('Le schéma du jeu cible est invalide : content/design/game-project.schema.json.');
  }
  const targetIssues: GameIssue[] = [];
  walkRule(targetSchema, project, 'projet', targetIssues);
  if (targetIssues.length) {
    throw Error(
      `Le jeu cible utilise un contrat obsolète (${targetIssues[0].path} : ${targetIssues[0].message}). Synchronise le contrat Studio → Godot avant de publier.`,
    );
  }
}

async function inspectExistingContent(
  gameRoot: string,
  nextProject: GameProject,
  nextContentText: string,
): Promise<{ contentChanged: boolean; startupScreenChanged: boolean; previousContentHash: string | null }> {
  const contentPath = await target(gameRoot, 'content/design/game_content.json');
  const existingText = await fs.readFile(contentPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (existingText === null) {
    return { contentChanged: true, startupScreenChanged: Boolean(nextProject.startupScreen), previousContentHash: null };
  }
  const contentChanged = existingText !== nextContentText;
  let startupScreenChanged = false;
  try {
    const existing = JSON.parse(existingText) as { startupScreen?: unknown };
    startupScreenChanged =
      JSON.stringify(existing.startupScreen ?? null) !==
      JSON.stringify(nextProject.startupScreen ?? null);
  } catch {
    startupScreenChanged = Boolean(nextProject.startupScreen);
  }
  return { contentChanged, startupScreenChanged, previousContentHash: sha256Text(existingText) };
}

/** Preflight performs no writes. Computes the compiled project, exact media/film diff and orphan list. */
export async function planCampaign(
  value: unknown,
  libraryRoot: string,
  gameRoot?: string,
): Promise<CampaignPlan> {
  const compiled = compilePublishedCampaign(value);
  const resolvedGameRoot = gameRoot ? await fs.realpath(gameRoot) : undefined;

  if (resolvedGameRoot && compiled.hasGifBackgrounds) {
    const reader = await target(resolvedGameRoot, 'addons/lunaria_cinematics/CinematicGif.gd');
    const stat = await fs.stat(reader).catch(() => null);
    if (!stat?.isFile()) {
      throw Error(
        `La cinématique « ${compiled.gifMovieTitle} » utilise un décor GIF. Mets à jour le lecteur de cinématiques du jeu avant de publier.`,
      );
    }
  }

  const usagesByRef = new Map<string, ProjectAssetUsage[]>();
  for (const usage of collectProjectAssetUsages(compiled.original)) {
    let bucket = usagesByRef.get(usage.ref);
    if (!bucket) {
      bucket = [];
      usagesByRef.set(usage.ref, bucket);
    }
    bucket.push(usage);
  }

  const files: PlannedFile[] = [];
  const plannedByDest = new Map<string, PlannedFile>();
  const missingRefs: string[] = [];
  const missingSet = new Set<string>();

  for (const asset of compiled.assets) {
    if (missingSet.has(asset.ref)) continue;
    if (!libraryRoot) {
      throw Error('Choisis la bibliothèque commune dans le mode Cinématiques avant de publier.');
    }
    const source = await resolveAsset(libraryRoot, asset.ref).catch(() => null);
    if (!source) {
      missingSet.add(asset.ref);
      missingRefs.push(asset.ref);
      continue;
    }
    const stat = await fs.stat(source);
    if (stat.size === 0 || stat.size > MAX_ASSET) {
      throw Error('Ressource vide ou supérieure à 100 Mo : ' + asset.ref);
    }
    if (asset.gifBackground) {
      if (stat.size > MAX_GIF_BYTES) {
        throw Error('Décor GIF supérieur à 40 Mio : ' + asset.ref);
      }
      try {
        readGifTiming(await fs.readFile(source));
      } catch {
        throw Error('Décor GIF illisible ou trop grand : ' + asset.ref);
      }
    } else if (!ALLOWED_MEDIA.test(source)) {
      throw Error('Format de ressource refusé : ' + asset.ref);
    }

    const { sha256: digest } = await hashFileCached(source);
    const destination = 'LunariaArtLibrary/' + asset.publishedRelative;
    const prior = plannedByDest.get(destination);
    if (prior) {
      if (prior.hash !== digest) {
        throw Error('Deux ressources ciblent des contenus différents : ' + destination);
      }
      continue;
    }

    const existing = resolvedGameRoot ? await existingFileHash(resolvedGameRoot, destination) : null;
    const action = existing === null ? 'add' : existing === digest ? 'unchanged' : 'update';
    const planned: PlannedFile = {
      kind: 'asset',
      previousHash: existing,
      relative: destination,
      hash: digest,
      action,
      source,
    };
    plannedByDest.set(destination, planned);
    files.push(planned);
  }

  if (missingRefs.length) {
    const recoverable = await countRecoverableInGame(missingRefs, libraryRoot, resolvedGameRoot);
    throw Error(formatMissingAssetError(missingRefs, usagesByRef, recoverable));
  }

  if (compiled.project.presentation) {
    await validatePresentationRegions(compiled.project, libraryRoot);
  }

  const filmChanges: NonNullable<CampaignPublishDiff['filmChanges']> = [];
  for (const movie of compiled.movies) {
    const digest = sha256Text(movie.text);
    const existing = resolvedGameRoot ? await existingFileHash(resolvedGameRoot, movie.relative) : null;
    const action = existing === null ? 'add' : existing === digest ? 'unchanged' : 'update';
    if (action !== 'unchanged') {
      const current = movie.doc.shots.map(s => s.id);
      let prior: string[] | null = existing === null ? [] : null;
      if (existing !== null && resolvedGameRoot) {
        const old = await readJson(await target(resolvedGameRoot, movie.relative), 32 * 1024 * 1024)
          .catch(() => null) as {shots?: {id:string}[]} | null;
        if (Array.isArray(old?.shots) && old.shots.every(s => typeof s?.id === 'string'))
          prior = old.shots.map(s => s.id);
      }
      const positions = (ids: string[], other: string[]) =>
        ids.flatMap((id, i) => other.includes(id) ? [] : [i + 1]);
      filmChanges.push({
        title: movie.doc.title, before: prior?.length ?? null, after: current.length,
        added: prior?.length ? positions(current, prior) : [],
        removed: prior ? positions(prior, current) : [],
      });
    }
    const planned: PlannedFile = {
      kind: 'film',
      previousHash: existing,
      relative: movie.relative,
      hash: digest,
      action,
      text: movie.text,
    };
    plannedByDest.set(movie.relative, planned);
    files.push(planned);
  }

  if (resolvedGameRoot) {
    await validateTargetSchema(resolvedGameRoot, compiled.project);
  }

  const contentText = serializeJson(compiled.project);
  const contentHash = sha256Text(contentText);

  const activeLower = new Set(files.map((file) => file.relative.toLowerCase()));
  const orphans = resolvedGameRoot ? await collectOrphans(resolvedGameRoot, activeLower) : [];
  const { contentChanged, startupScreenChanged, previousContentHash } = resolvedGameRoot
    ? await inspectExistingContent(resolvedGameRoot, compiled.project, contentText)
    : { contentChanged: true, startupScreenChanged: Boolean(compiled.project.startupScreen), previousContentHash: null };

  let assetsAdded = 0;
  let assetsUpdated = 0;
  let assetsUnchanged = 0;
  let filmsAdded = 0;
  let filmsUpdated = 0;
  let filmsUnchanged = 0;
  const changedPaths: string[] = [];

  for (const file of files) {
    if (file.kind === 'asset') {
      if (file.action === 'add') assetsAdded++;
      else if (file.action === 'update') assetsUpdated++;
      else assetsUnchanged++;
    } else {
      if (file.action === 'add') filmsAdded++;
      else if (file.action === 'update') filmsUpdated++;
      else filmsUnchanged++;
    }
    if (file.action !== 'unchanged' && changedPaths.length < MAX_CHANGED_PATHS) {
      changedPaths.push(file.relative);
    }
  }
  if (contentChanged && changedPaths.length < MAX_CHANGED_PATHS) {
    changedPaths.push('content/design/game_content.json');
  }

  const orphanFilms = orphans.filter((item) => item.kind === 'film').length;
  const orphanVersionedAssets = orphans.filter((item) => item.kind === 'versioned_asset').length;

  const diff: CampaignPublishDiff = {
    filmChanges,
    assetsAdded,
    assetsUpdated,
    assetsUnchanged,
    filmsAdded,
    filmsUpdated,
    filmsUnchanged,
    orphanFilms,
    orphanVersionedAssets,
    contentChanged,
    startupScreenChanged,
    changedPaths,
  };

  const upToDate =
    !contentChanged &&
    assetsAdded === 0 &&
    assetsUpdated === 0 &&
    filmsAdded === 0 &&
    filmsUpdated === 0 &&
    orphanFilms === 0 &&
    orphanVersionedAssets === 0;

  const check: CampaignCheck = {
    films: compiled.project.campaign!.cinematics.length,
    assets: compiled.assets.length,
    steps: compiled.project.campaign!.steps.length,
    levels: compiled.project.levels.length,
    warnings: compiled.warnings,
  };

  return {
    project: compiled.project,
    files,
    orphans,
    check,
    diff,
    upToDate,
    contentText,
    contentHash,
    previousContentHash,
    libraryRoot,
    gameRoot: resolvedGameRoot,
    createdAt: Date.now(),
  };
}

async function verifyGameMarkers(root: string): Promise<void> {
  for (const marker of GAME_MARKERS) {
    const real = await fs.realpath(path.join(root, ...marker.split('/'))).catch(() => {
      throw Error('Choisis le projet Godot fourni avec Lunaria Studio V1.10.');
    });
    if (!isWithin(root, real)) throw Error('Projet de destination invalide.');
  }
}

async function removeEmptyDirectories(dir: string, stopAt: string): Promise<void> {
  const stat = await fs.lstat(dir).catch(() => null);
  if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) return;
  const entries = await fs.readdir(dir).catch(() => []);
  for (const name of entries) {
    const child = path.join(dir, name);
    const childStat = await fs.lstat(child).catch(() => null);
    if (childStat && !childStat.isSymbolicLink() && childStat.isDirectory()) {
      await removeEmptyDirectories(child, stopAt);
    }
  }
  if (dir === stopAt) return;
  const remaining = await fs.readdir(dir).catch(() => ['keep']);
  if (remaining.length === 0) {
    await fs.rmdir(dir).catch(() => undefined);
  }
}

async function pruneStudioOrphans(root: string, orphans: readonly PlannedOrphan[]): Promise<number> {
  let removed = 0;
  for (const orphan of orphans) {
    const dest = await target(root, orphan.relative).catch(() => null);
    if (!dest) continue;
    try {
      await fs.unlink(dest);
      invalidateHashCache(dest);
      removed++;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') continue;
    }
    const importRelative = `${orphan.relative}.import`;
    const importDest = await target(root, importRelative).catch(() => null);
    if (importDest) {
      await fs.unlink(importDest).catch(() => undefined);
      invalidateHashCache(importDest);
    }
  }
  const versionedRoot = path.join(root, 'LunariaArtLibrary', 'studio_versions');
  await removeEmptyDirectories(versionedRoot, path.join(root, 'LunariaArtLibrary'));
  return removed;
}

/**
 * Transactional writer: stages new/updated assets and films, commits game_content.json last
 * (with .bak), rolls back both created and overwritten files on failure, and prunes Studio
 * orphans only after the new content is active.
 */
export async function applyCampaignPlan(
  plan: CampaignPlan,
  gameRoot: string,
  options: PublishCampaignOptions = {},
): Promise<CampaignPublishResult> {
  const root = await fs.realpath(gameRoot);
  await verifyGameMarkers(root);
  if (plan.gameRoot && plan.gameRoot !== root) {
    throw Error('Le dossier Godot cible a changé depuis la préparation. Relance la publication.');
  }

  const verifyReview = async () => {
    const changed = () => Error('Les fichiers ont changé depuis l’aperçu. Relance la vérification avant de continuer.');
    const content = await inspectExistingContent(root, plan.project, plan.contentText);
    if (content.previousContentHash !== plan.previousContentHash) throw changed();
    const active = new Set(plan.files.map(file => file.relative.toLowerCase()));
    if (JSON.stringify(await collectOrphans(root, active)) !== JSON.stringify(plan.orphans)) throw changed();
    for (const file of plan.files) {
      if (await existingFileHash(root, file.relative) !== file.previousHash) throw changed();
      if (file.source && (await hashFileCached(file.source)).sha256 !== file.hash) throw changed();
    }
  };
  if (options.reviewed && plan.upToDate) {
    await validateTargetSchema(root, plan.project);
    await verifyReview();
    return { ...plan.check, path: await target(root, 'content/design/game_content.json'),
      gameRoot: root, diff: plan.diff, cleanedOrphans: 0, importedGodot: false };
  }

  const lock = path.join(root, '.lunaria-campaign-publish.lock');
  const handle = await fs.open(lock, 'wx').catch(() => {
    throw Error(
      'Une publication est déjà en cours (ou un verrou subsiste après un arrêt forcé).',
    );
  });

  const runId = randomUUID();
  const created: { dest: string; hash: string }[] = [];
  const updated: { dest: string; backup: string }[] = [];
  const temporary: string[] = [];
  const rollbackBackups: string[] = [];
  let committed = false;

  try {
    await validateTargetSchema(root, plan.project);
    const content = await target(root, 'content/design/game_content.json');
    if (options.reviewed) await verifyReview();

    // Re-check destinations under lock using the stat cache so stale plans cannot skip writes.
    const pending: { file: PlannedFile; mode: 'add' | 'update' }[] = [];
    for (const file of plan.files) {
      const existing = await existingFileHash(root, file.relative);
      if (existing === file.hash) continue;
      pending.push({ file, mode: existing === null ? 'add' : 'update' });
    }

    const totalPending = pending.length;
    if (totalPending > 0) {
      options.onProgress?.({
        phase: 'assets',
        message: `Synchronisation de ${totalPending} fichier(s)…`,
        completed: 0,
        total: totalPending,
      });
    }

    for (let index = 0; index < pending.length; index++) {
      const { file, mode } = pending[index];
      const dest = await target(root, file.relative, true);
      const tmp = `${dest}.${runId}.${index}.tmp`;
      temporary.push(tmp);

      if (file.source) {
        await fs.copyFile(file.source, tmp, fsConstants.COPYFILE_EXCL);
      } else {
        await fs.writeFile(tmp, file.text!, { flag: 'wx' });
      }

      if ((await hashFileFresh(tmp)) !== file.hash) {
        throw Error('Une ressource a changé pendant la publication : ' + file.relative);
      }

      if (mode === 'update') {
        const backup = `${dest}.${runId}.${index}.rollback.tmp`;
        rollbackBackups.push(backup);
        await fs.copyFile(dest, backup, fsConstants.COPYFILE_EXCL);
        await replaceWithRetry(tmp, dest);
        invalidateHashCache(dest);
        updated.push({ dest, backup });
      } else {
        try {
          await fs.link(tmp, dest);
          invalidateHashCache(dest);
          created.push({ dest, hash: file.hash });
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
          if ((await hashFileFresh(dest)) !== file.hash) {
            throw Error('Une destination a changé pendant la publication : ' + file.relative);
          }
        }
        await fs.unlink(tmp).catch(() => undefined);
      }

      options.onProgress?.({
        phase: 'assets',
        message: `Synchronisation des fichiers (${index + 1}/${totalPending})…`,
        completed: index + 1,
        total: totalPending,
      });
    }

    options.onProgress?.({
      phase: 'commit',
      message: 'Mise à jour atomique de game_content.json…',
    });
    await target(root, 'content/design/game_content.json');
    if (!options.reviewed || plan.diff.contentChanged) {
      await atomicJson(content, plan.project, true);
      invalidateHashCache(content);
    }
    committed = true;

    let cleanedOrphans = 0;
    if (options.pruneOrphans !== false && plan.orphans.length > 0) {
      options.onProgress?.({
        phase: 'cleanup',
        message: `Nettoyage de ${plan.orphans.length} ancien(s) fichier(s) orphelin(s)…`,
      });
      cleanedOrphans = await pruneStudioOrphans(root, plan.orphans);
    }

    return {
      ...plan.check,
      path: content,
      gameRoot: root,
      diff: plan.diff,
      cleanedOrphans,
      importedGodot: false,
    };
  } finally {
    for (const tmp of temporary) await fs.unlink(tmp).catch(() => undefined);
    if (!committed) {
      for (const entry of updated.reverse()) {
        await replaceWithRetry(entry.backup, entry.dest).catch(() => undefined);
        invalidateHashCache(entry.dest);
      }
      for (const entry of created.reverse()) {
        try {
          if ((await hashFileFresh(entry.dest)) === entry.hash) {
            await fs.unlink(entry.dest);
            invalidateHashCache(entry.dest);
          }
        } catch {
          // Preserve independently modified files.
        }
      }
    }
    for (const backup of rollbackBackups) await fs.unlink(backup).catch(() => undefined);
    await handle.close();
    await fs.unlink(lock).catch(() => undefined);
  }
}

/** Plan and apply a campaign publication in one call (used by builds, previews and tests). */
export async function publishCampaign(
  value: unknown,
  gameRoot: string,
  libraryRoot: string,
  options: PublishCampaignOptions = {},
): Promise<CampaignPublishResult> {
  const root = await fs.realpath(gameRoot);
  await verifyGameMarkers(root);
  options.onProgress?.({
    phase: 'plan',
    message: 'Vérification du projet et des ressources…',
  });
  const plan = await planCampaign(value, libraryRoot, root);
  return applyCampaignPlan(plan, root, options);
}
