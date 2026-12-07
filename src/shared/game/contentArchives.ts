import { campaignOf, ensureCampaign } from './campaign.js';
import { cinematicReferences } from './cinematicManagement.js';
import type { ContentArchives, GameProject } from './types.js';

export interface CampaignArchiveSummary {
  cinematics: number;
  levels: number;
  total: number;
}

export interface CampaignArchiveEntry {
  kind: keyof ContentArchives;
  id: string;
  title: string;
  archived: boolean;
  stepIndices: number[];
  stepIds: string[];
  afterEnd: boolean;
  references: string[];
  externalReferences: string[];
  shotCount?: number;
  category?: string;
  act?: number;
  waveCount?: number;
}

export function isContentArchived(project: GameProject, kind: keyof ContentArchives, id: string): boolean {
  return project.contentArchives?.[kind].includes(id) ?? false;
}

export function setContentArchived(project: GameProject, kind: keyof ContentArchives, id: string, archived: boolean): void {
  if (archived) {
    if (!project[kind]?.some(item => item.id === id)) return;
    const archives = project.contentArchives ??= { cinematics: [], levels: [] };
    if (!archives[kind].includes(id)) archives[kind].push(id);
    ensureCampaign(project);
    return;
  }
  const archives = project.contentArchives;
  if (!archives?.[kind].includes(id)) return;
  // Persist the filtered sequence before clearing the flag on older documents.
  ensureCampaign(project);
  archives[kind] = archives[kind].filter(archivedId => archivedId !== id);
  if (!archives.cinematics.length && !archives.levels.length) delete project.contentArchives;
}

export function countArchivedContent(project: GameProject): CampaignArchiveSummary {
  const archivedFilms = new Set(project.contentArchives?.cinematics ?? []);
  const archivedLevels = new Set(project.contentArchives?.levels ?? []);
  const cinematics = (project.cinematics ?? []).filter(film => archivedFilms.has(film.id)).length;
  const levels = project.levels.filter(level => archivedLevels.has(level.id)).length;
  return { cinematics, levels, total: cinematics + levels };
}

export function listCampaignArchiveEntries(project: GameProject): CampaignArchiveEntry[] {
  const campaign = campaignOf(project);
  const endIndex = campaign.steps.findIndex(step => step.kind === 'end');
  const documentIdByFilmId = new Map(campaign.cinematics.map(film => [film.id, film.documentId]));
  const levelSteps = new Map<string, { indices: number[]; ids: string[] }>();
  const cinematicSteps = new Map<string, { indices: number[]; ids: string[] }>();

  campaign.steps.forEach((step, index) => {
    if (step.kind === 'level') {
      const bucket = levelSteps.get(step.levelId) ?? { indices: [], ids: [] };
      bucket.indices.push(index);
      bucket.ids.push(step.id);
      levelSteps.set(step.levelId, bucket);
    } else if (step.kind === 'cinematic') {
      const documentId = documentIdByFilmId.get(step.cinematicId);
      if (!documentId) return;
      const bucket = cinematicSteps.get(documentId) ?? { indices: [], ids: [] };
      bucket.indices.push(index);
      bucket.ids.push(step.id);
      cinematicSteps.set(documentId, bucket);
    }
  });

  const cinematics: CampaignArchiveEntry[] = (project.cinematics ?? []).map(film => {
    const placement = cinematicSteps.get(film.id);
    const stepIndices = placement?.indices ?? [];
    const stepIds = placement?.ids ?? [];
    const references = cinematicReferences(project, film.id);
    return {
      kind: 'cinematics',
      id: film.id,
      title: film.title,
      archived: isContentArchived(project, 'cinematics', film.id),
      stepIndices,
      stepIds,
      afterEnd: stepIndices.length > 0 && endIndex >= 0 && stepIndices.every(index => index > endIndex),
      references,
      externalReferences: references.filter(reference => reference !== 'parcours de campagne'),
      shotCount: film.shots.length,
      category: film.category,
    };
  });

  const levels: CampaignArchiveEntry[] = project.levels.map(level => {
    const placement = levelSteps.get(level.id);
    const stepIndices = placement?.indices ?? [];
    const stepIds = placement?.ids ?? [];
    return {
      kind: 'levels',
      id: level.id,
      title: level.title,
      archived: isContentArchived(project, 'levels', level.id),
      stepIndices,
      stepIds,
      afterEnd: stepIndices.length > 0 && endIndex >= 0 && stepIndices.every(index => index > endIndex),
      references: stepIndices.length ? ['parcours de campagne'] : [],
      externalReferences: [],
      act: level.act,
      waveCount: level.waves.length,
    };
  });

  const placed: CampaignArchiveEntry[] = [];
  const unplaced: CampaignArchiveEntry[] = [];
  for (const entry of [...cinematics, ...levels]) {
    if (entry.stepIndices.length) placed.push(entry);
    else unplaced.push(entry);
  }
  placed.sort((a, b) => a.stepIndices[0] - b.stepIndices[0]);
  return [...placed, ...unplaced];
}

export function removeContentFromCampaign(project: GameProject, kind: keyof ContentArchives, id: string): number {
  const campaign = ensureCampaign(project);
  const before = campaign.steps.length;
  if (kind === 'levels') {
    campaign.steps = campaign.steps.filter(step => step.kind !== 'level' || step.levelId !== id);
  } else {
    const filmIds = new Set(
      campaign.cinematics.filter(film => film.documentId === id).map(film => film.id),
    );
    if (!filmIds.size) return 0;
    campaign.steps = campaign.steps.filter(
      step => step.kind !== 'cinematic' || !filmIds.has(step.cinematicId),
    );
  }
  return before - campaign.steps.length;
}
