import { campaignOf, ensureCampaign } from "./campaign.js";
import { activePlants, newId, type CampaignStep, type GameProject } from "./types.js";
import type { Cinematic } from "../model.js";

export type FilmStep = Extract<CampaignStep, {kind: "cinematic"}>;
export const cardSpecies = ["hazel", "ivy", "lavender"];
export function cardChoices(project: GameProject) {
  return activePlants(project.balance.plants).filter(p => cardSpecies.includes(p.id));
}

export function filmPlacements(project: GameProject, documentId: string) {
  const {steps, cinematics} = campaignOf(project);
  const films = new Set(cinematics.filter(f => f.documentId === documentId).map(f => f.id));
  return steps.filter((s): s is FilmStep => s.kind === "cinematic" && !s.continuationOf && films.has(s.cinematicId));
}

export function segmentOrderError(steps: CampaignStep[]): string {
  const open = new Map<string, string>();
  for (const step of steps) {
    if (step.kind === "end" && open.size) return "Place la fin de campagne en dehors des deux parties de la cinématique.";
    if (step.kind !== "cinematic") continue;
    if (step.continuationOf) {
      if (step.splitAfterShotId || open.get(step.continuationOf) !== step.cinematicId)
        return "La deuxième partie doit suivre la première partie de la même cinématique.";
      open.delete(step.continuationOf);
    } else if (step.splitAfterShotId) open.set(step.id, step.cinematicId);
  }
  return open.size ? "Une cinématique scindée attend sa deuxième partie." : "";
}

// The first step owns the cut. Inserting a shot never changes its identity.
export function segmentRange(steps: CampaignStep[], step: FilmStep, doc: Cinematic): [number, number] {
  const first = step.continuationOf ? steps.find(s => s.id === step.continuationOf) : step;
  const anchor = first?.kind === "cinematic" && first.splitAfterShotId;
  const cut = anchor ? doc.shots.findIndex(s => s.id === anchor) + 1 : 0;
  if (!cut) return [0, doc.shots.length];
  return step.continuationOf ? [cut, doc.shots.length] : [0, cut];
}

export function cutMarkers(project: GameProject, doc: Cinematic) {
  const {steps} = campaignOf(project);
  return filmPlacements(project, doc.id).filter(s => s.splitAfterShotId).map(first => {
    const start = steps.indexOf(first);
    const end = steps.findIndex(s => s.kind === "cinematic" && s.continuationOf === first.id);
    const between = steps.slice(start + 1, end);
    const label = between.flatMap(s => s.kind === "plant_card"
      ? [project.balance.plants.find(p => p.id === s.plantId)?.name ?? s.plantId] : []).join(", ");
    return {first, label: label || (between.length ? "Interlude" : "Coupure")};
  });
}

export type CutEdit = {stepId: string; after: string; plantId?: string};
export function applyCut(project: GameProject, documentId: string, edit: CutEdit) {
  const {steps} = ensureCampaign(project);
  const doc = project.cinematics?.find(d => d.id === documentId);
  const first = filmPlacements(project, documentId).find(s => s.id === edit.stepId);
  if (!first || !doc) throw Error("Cette cinématique doit être placée dans la campagne.");
  if (!edit.after) {
    const index = steps.findIndex(s => s.kind === "cinematic" && s.continuationOf === first.id);
    if (index < 0) throw Error("Coupure introuvable.");
    steps.splice(index, 1);
    delete first.splitAfterShotId;
    return;
  }
  if (!doc.shots.slice(0, -1).some(s => s.id === edit.after))
    throw Error("Choisis un plan avant le dernier.");
  if (!first.splitAfterShotId) {
    if (steps.length + (edit.plantId ? 2 : 1) > 1000) throw Error("Le parcours est limité à 1 000 étapes.");
    if (edit.plantId && !cardChoices(project).some(p => p.id === edit.plantId))
      throw Error("Cette présentation est indisponible.");
    const insert: CampaignStep[] = [];
    if (edit.plantId) insert.push({id: newId("step"), kind: "plant_card", plantId: edit.plantId});
    insert.push({...first, id: newId("step"), continuationOf: first.id});
    steps.splice(steps.indexOf(first) + 1, 0, ...insert);
  }
  first.splitAfterShotId = edit.after;
}
