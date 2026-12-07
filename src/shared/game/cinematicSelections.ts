import { musicRange } from '../cinematicAudio.js';
import { filterLibraryAssets } from '../libraryBrowser.js';
import type { Asset, AssetRef, Cinematic } from '../model.js';
import { isSafeAssetRef } from '../schema.js';
import type { CinematicAssetSelection, GameProject } from './types.js';

export const MAX_CINEMATIC_SELECTION_REFS = 500;

export interface CinematicLibraryEntry {
  asset: Asset;
  /** Number of shots referencing this asset (or 1 when used only in a music track with no matched range). */
  usedShots: number;
  /** True when the asset is explicitly pinned by the author for this cinematic. */
  pinned: boolean;
}

/** Count distinct shots referencing each asset, preserving first-appearance order across the film. */
export function cinematicUsedAssetCounts(doc: Cinematic): Map<AssetRef, number> {
  const counts = new Map<AssetRef, number>();
  const shotRefsByIndex: Set<AssetRef>[] = doc.shots.map((shot) => {
    const refs = new Set<AssetRef>();
    if (shot.background.asset) refs.add(shot.background.asset);
    for (const actor of shot.actors) refs.add(actor.asset);
    for (const bubble of shot.bubbles) {
      if (bubble.frameAsset) refs.add(bubble.frameAsset);
    }
    if (shot.audio) refs.add(shot.audio.asset);
    for (const cue of shot.sounds ?? []) refs.add(cue.asset);
    return refs;
  });

  const musicOnlyRefs: AssetRef[] = [];
  for (const track of doc.musicTracks ?? []) {
    const [start, end] = musicRange(doc, track.startShotId, track.endShotId);
    if (start >= 0 && end >= start) {
      for (let i = start; i <= end; i++) shotRefsByIndex[i]?.add(track.asset);
    } else {
      musicOnlyRefs.push(track.asset);
    }
  }

  for (const refs of shotRefsByIndex) {
    for (const ref of refs) {
      counts.set(ref, (counts.get(ref) ?? 0) + 1);
    }
  }
  for (const ref of musicOnlyRefs) {
    if (!counts.has(ref)) counts.set(ref, 1);
  }
  return counts;
}

export function getCinematicSelection(
  project: Pick<GameProject, 'cinematicSelections'>,
  cinematicId: string,
): { pinned: AssetRef[]; hidden: AssetRef[] } {
  const entry = project.cinematicSelections?.find((item) => item.id === cinematicId);
  if (!entry) return { pinned: [], hidden: [] };
  return {
    pinned: [...entry.pinned],
    hidden: [...(entry.hidden ?? [])],
  };
}

function pruneSelection(project: GameProject, entry: CinematicAssetSelection): void {
  if (entry.hidden && !entry.hidden.length) delete entry.hidden;
  if (!entry.pinned.length && !(entry.hidden?.length)) {
    project.cinematicSelections = project.cinematicSelections?.filter((item) => item.id !== entry.id);
    if (project.cinematicSelections && !project.cinematicSelections.length) {
      delete project.cinematicSelections;
    }
  }
}

/**
 * Toggle whether an asset appears in the cinematic's curated selection.
 * - If currently visible (pinned or used-and-not-hidden), removes it from pinned and hides it if used in the film.
 * - Otherwise, removes it from hidden and adds it to pinned.
 */
export function toggleCinematicSelectionAsset(
  project: GameProject,
  cinematicId: string,
  ref: AssetRef,
  usedInCinematic: boolean,
): 'added' | 'removed' {
  if (!cinematicId || !isSafeAssetRef(ref)) return 'removed';
  const list = (project.cinematicSelections ??= []);
  let entry = list.find((item) => item.id === cinematicId);
  if (!entry) {
    entry = { id: cinematicId, pinned: [] };
    list.push(entry);
  }
  const isPinned = entry.pinned.includes(ref);
  const isHidden = entry.hidden?.includes(ref) ?? false;
  const isVisible = isPinned || (usedInCinematic && !isHidden);

  if (isVisible) {
    entry.pinned = entry.pinned.filter((item) => item !== ref);
    if (usedInCinematic) {
      const hidden = (entry.hidden ??= []);
      if (!hidden.includes(ref) && hidden.length < MAX_CINEMATIC_SELECTION_REFS) {
        hidden.push(ref);
      }
    } else if (entry.hidden) {
      entry.hidden = entry.hidden.filter((item) => item !== ref);
    }
    pruneSelection(project, entry);
    return 'removed';
  }

  if (entry.hidden) {
    entry.hidden = entry.hidden.filter((item) => item !== ref);
  }
  if (!entry.pinned.includes(ref)) {
    if (entry.pinned.length >= MAX_CINEMATIC_SELECTION_REFS) {
      entry.pinned = entry.pinned.slice(0, MAX_CINEMATIC_SELECTION_REFS - 1);
    }
    entry.pinned.push(ref);
  }
  pruneSelection(project, entry);
  return 'added';
}

export function removeCinematicSelection(project: GameProject, cinematicId: string): void {
  if (!project.cinematicSelections) return;
  project.cinematicSelections = project.cinematicSelections.filter((item) => item.id !== cinematicId);
  if (!project.cinematicSelections.length) delete project.cinematicSelections;
}

export function renameCinematicSelection(
  project: GameProject,
  previousId: string,
  nextId: string,
): void {
  if (previousId === nextId || !project.cinematicSelections) return;
  const entry = project.cinematicSelections.find((item) => item.id === previousId);
  if (entry) entry.id = nextId;
}

export function duplicateCinematicSelection(
  project: GameProject,
  sourceId: string,
  targetId: string,
): void {
  if (sourceId === targetId) return;
  const source = project.cinematicSelections?.find((item) => item.id === sourceId);
  if (!source) return;
  const list = (project.cinematicSelections ??= []);
  const existingIndex = list.findIndex((item) => item.id === targetId);
  const cloned: CinematicAssetSelection = {
    id: targetId,
    pinned: [...source.pinned],
    ...(source.hidden?.length ? { hidden: [...source.hidden] } : {}),
  };
  if (existingIndex >= 0) list[existingIndex] = cloned;
  else list.push(cloned);
}

/**
 * Resolve the ordered list of assets belonging to the active cinematic for the current tab:
 * 1) Assets already used in the cinematic's shots/music (in first-appearance order, unless hidden),
 * 2) Manually pinned assets not already listed above (in pinned order).
 * Folder filtering is intentionally ignored so selections stay visible across folders;
 * search query still filters the returned items when provided.
 */
export function resolveCinematicLibraryAssets(
  tabAssets: readonly Asset[],
  doc: Cinematic,
  selection: { pinned: readonly AssetRef[]; hidden: readonly AssetRef[] },
  query = '',
): { entries: CinematicLibraryEntry[]; totalCount: number } {
  const byRef = new Map(tabAssets.map((asset) => [asset.ref, asset]));
  const usedCounts = cinematicUsedAssetCounts(doc);
  const pinnedSet = new Set<AssetRef>(selection.pinned);
  const hiddenSet = new Set<AssetRef>(selection.hidden);

  const ordered: CinematicLibraryEntry[] = [];
  const added = new Set<AssetRef>();

  for (const [ref, usedShots] of usedCounts) {
    if (hiddenSet.has(ref) && !pinnedSet.has(ref)) continue;
    const asset = byRef.get(ref);
    if (!asset) continue;
    added.add(ref);
    ordered.push({ asset, usedShots, pinned: pinnedSet.has(ref) });
  }

  for (const ref of selection.pinned) {
    if (added.has(ref)) continue;
    const asset = byRef.get(ref);
    if (!asset) continue;
    added.add(ref);
    ordered.push({ asset, usedShots: usedCounts.get(ref) ?? 0, pinned: true });
  }

  const totalCount = ordered.length;
  if (!query.trim()) return { entries: ordered, totalCount };
  const matched = new Set(
    filterLibraryAssets(
      ordered.map((entry) => entry.asset),
      '',
      query,
    ).map((asset) => asset.ref),
  );
  return {
    entries: ordered.filter((entry) => matched.has(entry.asset.ref)),
    totalCount,
  };
}
