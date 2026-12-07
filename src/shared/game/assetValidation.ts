import type { Asset, AssetRef } from "../model.js";
import { campaignOf } from "./campaign.js";
import type { CampaignStep, GameProject } from "./types.js";
import type { GameIssue } from "./validation.js";

export interface ProjectAssetUsage {
  ref: AssetRef;
  path: string;
  label: string;
  required: boolean;
  levelId?: string;
  filmId?: string;
  shotId?: string;
}

const isLibraryRef = (value: unknown): value is AssetRef =>
  typeof value === "string" && value.startsWith("library://");

function playableScope(project: GameProject): {
  levelIds: Set<string>;
  filmDocumentIds: Set<string>;
} {
  const campaign = campaignOf(project);
  const end = campaign.steps.findIndex((step) => step.kind === "end");
  const activeSteps = end < 0 ? campaign.steps : campaign.steps.slice(0, end + 1);
  const levelIds = new Set(
    activeSteps
      .filter((step): step is Extract<CampaignStep, { kind: "level" }> => step.kind === "level")
      .map((step) => step.levelId),
  );
  const filmIds = new Set(
    activeSteps
      .filter((step): step is Extract<CampaignStep, { kind: "cinematic" }> => step.kind === "cinematic")
      .map((step) => step.cinematicId),
  );
  for (const behavior of project.logic?.behaviors ?? []) {
    for (const phase of behavior.phases) {
      for (const action of phase.onEnter) {
        if (action.type === "cinematic" && action.cinematicId) filmIds.add(action.cinematicId);
      }
    }
  }
  for (const level of project.levels) {
    if (!levelIds.has(level.id)) continue;
    for (const event of level.events ?? []) {
      for (const action of event.actions) {
        if (action.type === "cinematic" && action.cinematicId) filmIds.add(action.cinematicId);
      }
    }
  }
  const filmDocumentIds = new Set(
    campaign.cinematics
      .filter((film) => filmIds.has(film.id))
      .map((film) => film.documentId),
  );
  return { levelIds, filmDocumentIds };
}

/** Collect every library:// asset referenced across levels, species, presentation and cinematics. */
export function collectProjectAssetUsages(project: GameProject): ProjectAssetUsage[] {
  const usages: ProjectAssetUsage[] = [];
  const { levelIds: playableLevelIds, filmDocumentIds: playableFilmDocIds } = playableScope(project);
  const speciesNames = new Map<string, string>();

  const push = (
    ref: unknown,
    usage: Omit<ProjectAssetUsage, "ref">,
  ): void => {
    if (!isLibraryRef(ref)) return;
    usages.push({ ref, ...usage });
  };

  push(project.startupScreen?.image, {
    path: "startupScreen.image", label: "Écran de démarrage · image par défaut", required: true,
  });
  for (const [index, entry] of (project.startupScreen?.weeks ?? []).entries()) {
    push(entry.image, {
      path: `startupScreen.weeks[${index}].image`, label: `Écran de démarrage · semaine ${entry.week}`, required: true,
    });
  }
  for (const [index, period] of (project.startupScreen?.periods ?? []).entries()) {
    push(period.image, {
      path: `startupScreen.periods[${index}].image`, label: `Écran de démarrage · période ${index + 1}`, required: true,
    });
  }

  for (const plant of project.balance.plants) {
    speciesNames.set(plant.id, plant.name);
    push(plant.visual?.sprite.asset, {
      path: `balance.plants.${plant.id}`,
      label: `Plante « ${plant.name} »`,
      required: true,
    });
  }
  for (const enemy of project.balance.enemies) {
    speciesNames.set(enemy.id, enemy.name);
    push(enemy.visual?.sprite.asset, {
      path: `balance.enemies.${enemy.id}`,
      label: `Ennemi « ${enemy.name} »`,
      required: true,
    });
  }

  for (const animation of project.presentation?.animations ?? []) {
    const ownerName = animation.ownerSpeciesId ? speciesNames.get(animation.ownerSpeciesId) : undefined;
    const label = ownerName && !animation.name.toLowerCase().includes(ownerName.toLowerCase())
      ? `${ownerName} — ${animation.name}`
      : `Animation « ${animation.name} »`;
    const seenInAnimation = new Set<string>();
    for (const frame of animation.frames) {
      if (!isLibraryRef(frame.asset) || seenInAnimation.has(frame.asset)) continue;
      seenInAnimation.add(frame.asset);
      usages.push({
        ref: frame.asset,
        path: `presentation.animations.${animation.id}`,
        label,
        required: true,
      });
    }
    if (isLibraryRef(animation.sourceAssetRef) && !seenInAnimation.has(animation.sourceAssetRef)) {
      usages.push({
        ref: animation.sourceAssetRef,
        path: `presentation.animations.${animation.id}`,
        label,
        required: true,
      });
    }
  }
  for (const sound of project.presentation?.audio ?? []) {
    push(sound.asset, {
      path: `presentation.audio.${sound.id}`,
      label: `Son « ${sound.name} »`,
      required: true,
    });
  }
  for (const vfx of project.presentation?.vfx ?? []) {
    push(vfx.asset, {
      path: `presentation.vfx.${vfx.id}`,
      label: `Effet visuel « ${vfx.name} »`,
      required: true,
    });
  }
  for (const projectile of project.combat?.projectiles ?? []) {
    push(projectile.presentation?.asset, {
      path: `combat.projectiles.${projectile.id}`,
      label: `Projectile « ${projectile.name} »`,
      required: true,
    });
  }

  for (const [index, level] of project.levels.entries()) {
    const required = playableLevelIds.has(level.id);
    const path = `levels[${index}]`;
    push(level.terrainImage, {
      path,
      levelId: level.id,
      label: `Terrain du niveau « ${level.title} »`,
      required,
    });
    push(level.restoredTerrainImage, {
      path,
      levelId: level.id,
      label: `Terrain nettoyé de « ${level.title} »`,
      required,
    });
    push(level.protectedCell?.image, {
      path,
      levelId: level.id,
      label: `Cible à protéger de « ${level.title} »`,
      required,
    });
    push(level.escort?.image, {
      path,
      levelId: level.id,
      label: `Escorte de « ${level.title} »`,
      required,
    });
  }

  for (const film of project.cinematics ?? []) {
    const required = playableFilmDocIds.has(film.id);
    const path = `cinematics.${film.id}`;
    for (const track of film.musicTracks ?? []) {
      push(track.asset, {
        path,
        filmId: film.id,
        shotId: track.startShotId || film.shots[0]?.id,
        label: `Musique de « ${film.title} »`,
        required,
      });
    }
    for (const [shotIndex, shot] of film.shots.entries()) {
      const shotTitle = `« ${film.title} » (plan ${shotIndex + 1})`;
      push(shot.background.asset, {
        path,
        filmId: film.id,
        shotId: shot.id,
        label: `Décor de ${shotTitle}`,
        required,
      });
      push(shot.audio?.asset, {
        path,
        filmId: film.id,
        shotId: shot.id,
        label: `Audio de ${shotTitle}`,
        required,
      });
      for (const cue of shot.sounds ?? []) {
        push(cue.asset, {
          path,
          filmId: film.id,
          shotId: shot.id,
          label: `Son de ${shotTitle}`,
          required,
        });
      }
      for (const actor of shot.actors) {
        push(actor.asset, {
          path,
          filmId: film.id,
          shotId: shot.id,
          label: `${actor.name} dans ${shotTitle}`,
          required,
        });
      }
      for (const bubble of shot.bubbles) {
        push(bubble.frameAsset, {
          path,
          filmId: film.id,
          shotId: shot.id,
          label: `Bulle dans ${shotTitle}`,
          required,
        });
      }
    }
  }

  return usages;
}

export function formatAssetUsageSummary(usages: readonly ProjectAssetUsage[]): string {
  const labels = [...new Set(usages.map((usage) => usage.label))];
  if (labels.length <= 2) return labels.join(", ");
  return `${labels.slice(0, 2).join(", ")} et ${labels.length - 2} autre${labels.length - 2 > 1 ? "s" : ""}`;
}

/** Check that every referenced library:// file exists in the connected library. */
export function projectAssetIssues(
  project: GameProject,
  assets: readonly Asset[] | null,
): GameIssue[] {
  if (!assets) return [];
  const available = new Set<string>();
  const folded = new Map<string, AssetRef>();
  for (const asset of assets) {
    available.add(asset.ref);
    const key = asset.ref.slice(10).normalize("NFC").toLowerCase();
    if (!folded.has(key)) folded.set(key, asset.ref);
  }

  const grouped = new Map<AssetRef, ProjectAssetUsage[]>();
  for (const usage of collectProjectAssetUsages(project)) {
    if (available.has(usage.ref)) continue;
    let bucket = grouped.get(usage.ref);
    if (!bucket) {
      bucket = [];
      grouped.set(usage.ref, bucket);
    }
    bucket.push(usage);
  }

  const issues: GameIssue[] = [];
  for (const [ref, usages] of grouped) {
    const primary = usages.find((usage) => usage.required) ?? usages[0];
    const severity: "error" | "warning" = usages.some((usage) => usage.required)
      ? "error"
      : "warning";
    const summary = formatAssetUsageSummary(usages);
    const caseMatch = folded.get(ref.slice(10).normalize("NFC").toLowerCase());
    const caseHint = caseMatch ? ` (fichier présent avec une autre casse : ${caseMatch})` : "";
    issues.push({
      path: primary.path,
      levelId: primary.levelId,
      filmId: primary.filmId,
      shotId: primary.shotId,
      assetRef: ref,
      severity,
      message:
        severity === "error"
          ? `Ressource introuvable dans la bibliothèque : ${ref}${caseHint} (${summary}).`
          : `Ressource introuvable dans la bibliothèque (hors parcours publié) : ${ref}${caseHint} (${summary}).`,
    });
  }
  return issues;
}
