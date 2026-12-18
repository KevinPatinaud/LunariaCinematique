import { isGif } from '../assets.js';
import { referencedAssets, type Cinematic } from '../model.js';
import { presentationAssets } from '../presentation/runtime.js';
import { cinematicPresentationIssues } from '../presentation/validation.js';
import { composeShot } from '../geometry.js';
import { parseCinematic } from '../schema.js';
import { compileCampaign, isProgressionMilestone, safeMoviePath } from './campaign.js';
import { defaultHomeScreen } from './homeScreen.js';
import { allActions } from './logic.js';
import type { CampaignFilm, GameProject } from './types.js';
import { parseGameProject } from './validation.js';

const RESERVED_WINDOWS_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MEDIA_FIELDS = new Set([
  'asset',
  'frameAsset',
  'image',
  'sourceAssetRef',
  'terrainImage',
  'restoredTerrainImage',
]);

export interface CompiledAssetRequirement {
  ref: string;
  publishedRelative: string;
  publishedRef: string;
  gifBackground: boolean;
}

export interface CompiledMovie {
  film: CampaignFilm;
  doc: Cinematic;
  relative: string;
  text: string;
}

export interface CompiledCampaign {
  original: GameProject;
  project: GameProject;
  movies: CompiledMovie[];
  assets: CompiledAssetRequirement[];
  assetRemap: Map<string, string>;
  hasGifBackgrounds: boolean;
  gifMovieTitle: string;
  warnings: string[];
}

/** Rewrite media fields only: a title or dialogue can also contain a library:// URL. */
export function remapMediaRefs(value: unknown, refs: ReadonlyMap<string, string>): void {
  if (!value || typeof value !== 'object' || refs.size === 0) return;
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' && MEDIA_FIELDS.has(key) && refs.has(item)) {
      (value as Record<string, unknown>)[key] = refs.get(item)!;
    } else if (item && typeof item === 'object') {
      remapMediaRefs(item, refs);
    }
  }
}

/** Build a readable, portable, collision-free path under content/cinematics/studio/. */
export function publishedMoviePath(filmId: string, usedLower: Set<string>): string {
  const cleaned = filmId
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 80);
  const base = !cleaned || RESERVED_WINDOWS_NAME.test(cleaned) ? 'film' : cleaned;
  for (let suffix = 1; ; suffix++) {
    const stem = suffix === 1 ? base : `${base}_${suffix}`;
    const relative = `content/cinematics/studio/${stem}.cinematic.json`;
    const key = relative.toLowerCase();
    if (!usedLower.has(key) && safeMoviePath(relative)) {
      usedLower.add(key);
      return relative;
    }
  }
}

function normalizedAssetRelative(ref: string, gifBackground: boolean): string {
  const relative = ref.slice(10);
  if (!safeMoviePath(relative + '.json')) {
    throw Error('Nom de ressource non portable : ' + ref);
  }
  return gifBackground ? relative.slice(0, -4) + '.gif' : relative;
}

/** Pure, zero-I/O compiler: produces the exact playable project, films and media closure. */
export function compilePublishedCampaign(value: unknown): CompiledCampaign {
  const original = parseGameProject(value);
  if (
    original.campaign &&
    original.levels.length &&
    !original.campaign.steps.some((step) => step.kind === 'level')
  ) {
    throw Error('Ajoute au moins un niveau à la campagne avant de la publier.');
  }

  const project = compileCampaign(original);
  // The living greenhouse uses the labels. Keep the existing schema with a media-free layout.
  if (project.homeScreen) {
    project.homeScreen = {
      background: defaultHomeScreen().background,
      continueLabels: project.homeScreen.continueLabels,
      elements: [],
    };
  }

  const folded = new Map<string, string>();
  const assetOrder: CompiledAssetRequirement[] = [];
  const assetByRef = new Map<string, CompiledAssetRequirement>();
  const assetRemap = new Map<string, string>();

  const registerAsset = (ref: string, gifBackground = false): void => {
    const relative = ref.slice(10);
    const publishedRelative = normalizedAssetRelative(ref, gifBackground);
    const normalized = relative.normalize('NFC').toLowerCase();
    const prior = folded.get(normalized);
    if (prior && prior !== relative) {
      throw Error(
        `Deux ressources ne diffèrent que par leur casse/normalisation : ${prior} / ${relative}`,
      );
    }
    folded.set(normalized, relative);
    const existing = assetByRef.get(ref);
    if (existing) {
      if (gifBackground && !existing.gifBackground) {
        existing.gifBackground = true;
        existing.publishedRelative = publishedRelative;
        existing.publishedRef = 'library://' + publishedRelative;
        if (existing.publishedRef !== ref) assetRemap.set(ref, existing.publishedRef);
      }
      return;
    }
    const publishedRef = 'library://' + publishedRelative;
    const entry: CompiledAssetRequirement = {
      ref,
      publishedRelative,
      publishedRef,
      gifBackground,
    };
    assetByRef.set(ref, entry);
    assetOrder.push(entry);
    if (publishedRef !== ref) assetRemap.set(ref, publishedRef);
  };

  for (const ref of presentationAssets(project)) registerAsset(ref);
  if (project.startupScreen?.image) registerAsset(project.startupScreen.image);
  for (const entry of project.startupScreen?.weeks ?? []) registerAsset(entry.image);
  for (const period of project.startupScreen?.periods ?? []) registerAsset(period.image);

  const embedded = new Map((original.cinematics ?? []).map((doc) => [doc.id, doc]));
  const movies = project.campaign!.cinematics;
  const parsedMovies: { film: CampaignFilm; doc: Cinematic }[] = [];
  let gifMovieTitle = '';

  for (const film of movies) {
    const authored = embedded.get(film.documentId);
    if (!authored) throw Error('Cinématique absente du projet : ' + film.title);
    const doc = parseCinematic(authored);
    doc.shots.forEach(composeShot);
    if (doc.id !== film.documentId) {
      throw Error('Le fichier ne correspond plus à la cinématique liée : ' + film.file);
    }
    const gifBackgrounds = new Set(
      doc.shots
        .map((shot) => shot.background.asset)
        .filter((ref): ref is `library://${string}` => ref !== null && isGif(ref)),
    );
    if (gifBackgrounds.size && !gifMovieTitle) gifMovieTitle = doc.title.trim();
    const presentationErrors = cinematicPresentationIssues(doc, project);
    if (presentationErrors.length) throw Error(presentationErrors.join('\n'));
    delete doc.category; // Studio organization must not change the playable film or its content.
    if (doc.presentationCatalog) {
      doc.presentationCatalog.file = 'content/design/game_content.json';
    }
    for (const ref of referencedAssets(doc)) {
      registerAsset(ref, gifBackgrounds.has(ref));
    }
    parsedMovies.push({ film, doc });
  }

  // Deduplicate identical films and assign deterministic, readable paths.
  const canonicalByText = new Map<string, { id: string; relative: string }>();
  const aliases = new Map<string, string>();
  const usedPathsLower = new Set<string>();
  const compiledMovies: CompiledMovie[] = [];

  for (const { film, doc } of parsedMovies) {
    remapMediaRefs(doc, assetRemap);
    const text = JSON.stringify(doc, null, 2) + '\n';
    const existing = canonicalByText.get(text);
    if (existing) {
      aliases.set(film.id, existing.id);
      film.file = existing.relative;
      film.title = doc.title;
    } else {
      const relative = publishedMoviePath(film.id, usedPathsLower);
      canonicalByText.set(text, { id: film.id, relative });
      film.file = relative;
      film.title = doc.title;
      compiledMovies.push({ film, doc, relative, text });
    }
  }

  delete project.cinematics;
  if (aliases.size) {
    project.campaign!.cinematics = movies.filter((film) => !aliases.has(film.id));
    for (const step of project.campaign!.steps) {
      if (step.kind === 'cinematic') {
        step.cinematicId = aliases.get(step.cinematicId) ?? step.cinematicId;
      }
    }
    for (const action of allActions(project)) {
      if (action.type === 'cinematic') {
        action.cinematicId = aliases.get(action.cinematicId!) ?? action.cinematicId;
      }
    }
  }

  remapMediaRefs(project, assetRemap);
  parseGameProject(project);

  const skipped = original.levels.length - project.levels.length;
  const originalEnd = original.campaign?.steps.findIndex((step) => step.kind === 'end') ?? -1;
  const afterEnd = originalEnd < 0 ? [] : original.campaign!.steps.slice(originalEnd + 1);
  const deferred = afterEnd.filter((step) => !isProgressionMilestone(step)).length;
  const unlockAfterEnd = afterEnd.some((step) => step.kind === 'unlock_travel_book');
  const herbariumAfterEnd = afterEnd.some((step) => step.kind === 'unlock_herbarium');
  const warnings = skipped
    ? [`${skipped} niveau(x) hors de la partie jouable conservé(s) dans le projet du Studio, non publié(s).`]
    : [];
  if (deferred > 0) {
    warnings.push(`${deferred} étape(s) après la fin actuelle conservée(s) dans le Studio, non publiée(s).`);
  }
  if (unlockAfterEnd) {
    warnings.push(
      'Le déblocage du carnet de voyage est placé après la fin actuelle : il restera verrouillé dans la version publiée.',
    );
  }
  if (herbariumAfterEnd) {
    warnings.push(
      'Le déblocage de L’herbier est placé après la fin actuelle : il restera verrouillé dans la version publiée.',
    );
  }

  return {
    original,
    project,
    movies: compiledMovies,
    assets: assetOrder,
    assetRemap,
    hasGifBackgrounds: gifMovieTitle.length > 0,
    gifMovieTitle,
    warnings,
  };
}
