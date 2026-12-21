import { groupForEnemy, usesPlacement } from "./enemyRules.js";
import { patchProjectLevel } from "./levelManagement.js";
import {
  delayStep,
  type Probe,
  type TacticalResult,
} from "./tacticalAnalysis.js";
import {
  isConquest,
  DEFAULT_WAVE_SEED_REWARD,
  type GameProject,
  type LevelDefinition,
  type SpawnGroup,
} from "./types.js";

export const intentions = {
  free: "Libre",
  discovery: "Découverte",
  anticipation: "Anticipation",
  reaction: "Réaction",
  respite: "Répit",
};
export const tiers = [
  "Découverte",
  "Accessible",
  "Standard",
  "Exigeant",
  "Expert",
];
export const policies = {
  fixed: "Ouverture simple",
  prepared: "Anticipation",
  rookie: "Débutant",
  reactive: "Réaction",
  expert: "Expérimenté avec Pluie",
  specialist: "Plante privilégiée",
  without: "Sans cette plante",
};
export type Intent = keyof typeof intentions;
export type Profile = keyof typeof policies;
export const coreProfiles: readonly Profile[] = [
  "fixed", "prepared", "rookie", "reactive", "expert",
];
export type Trial = {
  probes?: Probe[];
  profile: Profile;
  seed: number;
  outcome: "won" | "lost" | "timeout";
  seconds: number;
  lastAction: number;
  planted: number;
  lost: number;
  rain: number;
  seen: number;
  kills: number;
  used: string[];
  kinds: string[];
  captures: number[];
  targetHealth: number;
  exposure: number;
  peak: number;
  peakWave: number;
  peakLane: number;
  stops: number;
  progress: number;
  wave: number;
  cause: string;
  breachLane: number;
  firstFocus: number;
};
export interface RunOptions {
  tactical?: "include" | "only";
  id: string;
  trials: number;
  focus: string;
  quick: boolean;
  automatic: boolean;
}
export type CombatMeasurement =
  | { state: "stale" | "unavailable" }
  | { state: "valid"; measuredAt: number; trials: number; wins: number; total: number;
      losses: { wave: number; count: number; lanes: number[] }[] };
export type CombatMeasurements = Record<string, CombatMeasurement>;
export interface Preferences {
  richness: number;
  tolerance: number;
  tuneRewards: boolean;
  target: number;
  intent: Intent;
  focus: string;
  duration: number;
  lockBudget: boolean;
  locked: string[];
  scope: string;
  enemies: string[];
}
export interface Candidate {
  name: string;
  level: LevelDefinition;
}
export const roster = (l: LevelDefinition) => [
  ...new Set(l.waves.flatMap((w) => w.groups.map((g) => g.enemyId))),
];
export const scripted = (l: LevelDefinition) =>
  l.waves
    .filter((_, i) =>
      l.events?.some(
        (e) =>
          ["wave_start", "wave_end"].includes(e.trigger.kind) &&
          e.trigger.value === i + 1,
      ),
    )
    .map((w) => w.id);
export const defaults = (l: LevelDefinition): Preferences => ({
  richness: 0,
  tolerance: 0,
  tuneRewards: false,
  target: 3,
  intent: "free",
  focus: l.allowedPlants[0] ?? "",
  duration: 0,
  lockBudget: false,
  locked: [],
  scope: "",
  enemies: roster(l),
});
export const patchFor = (level: LevelDefinition) => ({
  waves: level.waves,
  startingEnergy: level.startingEnergy,
  ...(level.invasiveFoci ? { invasiveFoci: level.invasiveFoci } : {}),
});
export function withLevel(p: GameProject, l: LevelDefinition): GameProject {
  const copy = {
    ...p,
    levels: p.levels.map((x) => (x.id === l.id ? { ...x } : x)),
  };
  patchProjectLevel(copy, l.id, patchFor(l));
  return copy;
}
const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
const tenth = (x: number) => Math.round(x * 10) / 10;
const countOf = (groups: SpawnGroup[]) =>
  groups.reduce((s, g) => s + g.count, 0);

// Preserve stable IDs for existing slots. New groups are unique even across levels.
function nextId(p: GameProject, l: LevelDefinition) {
  const used = new Set(
    p.levels.flatMap((x) => [
      x.id,
      ...x.waves.flatMap((w) => [w.id, ...w.groups.map((g) => g.id)]),
      ...(x.events ?? []).map((e) => e.id),
    ]),
  );
  let i = 0;
  return () => {
    let id: string;
    do {
      id = "cal_" + l.id.slice(0, 70) + "_" + ++i;
    } while (used.has(id));
    used.add(id);
    return id;
  };
}

export function propose(
  p: GameProject,
  source: LevelDefinition,
  pref: Preferences,
  refinement = 1,
  feedback?: TacticalResult | null,
): Candidate[] {
  const kind = source.objective.type;
  const conquer = isConquest(kind),
    board = kind === "occupied_board";
  const enemies = p.balance.enemies;
  const enemiesById = new Map(enemies.map((e) => [e.id, e]));
  const pool = [...new Set(pref.enemies)]
    .map((id) => enemiesById.get(id))
    .filter((e) => !!e);
  if (!pool.length) throw Error("Choisis au moins un ennemi pour les vagues.");
  if (!source.allowedPlants.length) throw Error("Choisis au moins une plante.");
  const boss = pool.filter((e) => e.rules?.pushing);
  if (boss.length !== (kind === "repel_boss" ? 1 : 0))
    throw Error(
      "Le repli nécessite exactement un boss à poussées, réservé à cette mission.",
    );
  if (pool.some((e) => e.id === source.invasiveFoci?.focusEnemyId))
    throw Error("Les foyers sont déjà placés par l’objectif.");
  const fixed = new Set([...pref.locked, ...scripted(source)]);
  const editable = (id: string) =>
    !fixed.has(id) && (!pref.scope || id === pref.scope);
  const immutable = source.waves.filter((w) => !editable(w.id));
  if (
    immutable.some((w) =>
      w.groups.some((g) => !pref.enemies.includes(g.enemyId)),
    )
  )
    throw Error(
      "Une espèce retirée appartient à une vague protégée ou hors sélection.",
    );
  const mutable = source.waves.filter((w) => editable(w.id));
  if (!mutable.length)
    throw Error(
      "Toutes les vagues concernées sont protégées. Libère une vague ou change la sélection.",
    );
  const changes =
    source.waves.length === 1 &&
    !pref.scope &&
    !source.events?.length &&
    !board &&
    !conquer &&
    kind !== "repel_boss" &&
    kind !== "invasive_foci" &&
    countOf(source.waves[0].groups) <= 5;
  const cards = p.balance.plants.filter((c) =>
    source.allowedPlants.includes(c.id),
  );
  const cheapest = Math.min(...cards.map((c) => c.cost));
  const basic = Math.min(
    ...(cards.some((c) => c.damage > 0)
      ? cards.filter((c) => c.damage > 0)
      : cards
    ).map((c) => c.cost),
  );
  const discovery = cards.find((c) => c.id === pref.focus)?.cost ?? basic;
  const target = clamp(pref.target, 1, 5);
  const tactical = pref.richness > 0 || pref.tolerance > 0;
  const varied = pref.richness >= 3;
  const adjust = new Set<number>();
  const ease = new Set<number>();
  for (const w of feedback?.waves ?? []) {
    if (!w.count || !editable(source.waves[w.wave - 1].id)) continue;
    const late =
      pref.tolerance &&
      feedback?.samples.some(
        (p) =>
          p.wave === w.wave &&
          p.delays.slice(0, pref.tolerance / delayStep).includes("lost"),
      );
    if (
      late ||
      (tactical && !w.passive && !w.decisions) ||
      (pref.richness && pref.richness < 3 && w.decisions > w.count / 2)
    ) {
      ease.add(w.wave);
    } else if (varied && (w.passive >= w.count / 2 || feedback?.dominant)) {
      adjust.add(w.wave);
    }
  }
  const relaxing = pref.intent === "respite";
  const active = pref.intent === "reaction";
  const planning = pref.intent === "anticipation";
  const learn = pref.intent === "discovery";
  const needed = basic * 5 + (learn ? discovery : 0);
  const variants = [
    {
      name:
        !board && (adjust.size || ease.size)
          ? "Vagues rééquilibrées"
          : "Pression progressive",
      power: 1,
      burst: false,
    },
    {
      name:
        varied && !board && !conquer
          ? "Menaces alternées"
          : conquer
            ? "Allées sous tension"
            : board
              ? "Flancs renforcés"
              : "Assaut localisé",
      power: 1.26,
      burst: true,
    },
    {
      name: tactical ? "Renforts espacés" : "Temps de respiration",
      power: 0.74,
      burst: false,
    },
  ];
  const output: Candidate[] = [];
  for (const [v, variant] of variants.entries()) {
    const next = nextId(p, source);
    const l = structuredClone(source);
    if (changes && !relaxing && pref.duration !== 1 && target >= 2)
      l.waves.push({ id: next(), seedReward: 0, groups: [] });
    const tuning = v === 2 ? refinement : 1;
    const pressure =
      variant.power * tuning * (relaxing ? 0.76 : learn ? 0.9 : 1);
    const scale = [0.55, 0.78, 1, 1.28, 1.65][target - 1] * pressure;
    if (!pref.lockBudget && !pref.scope) {
      const current = source.startingEnergy;
      const base = current > 0 ? current : needed;
      l.startingEnergy = clamp(
        Math.round(
          Math.max(
            cheapest,
            (base *
              (1.24 - 0.08 * target) *
              (v === 2 ? 1.12 : v === 1 ? 0.9 : 1)) /
              Math.sqrt(tuning) +
              (planning ? basic : 0),
            learn ? needed : 0,
          ),
        ),
        0,
        100000,
      );
    }
    if (l.invasiveFoci && !pref.scope)
      l.invasiveFoci.interval = clamp(
        tenth(l.invasiveFoci.interval / scale),
        5,
        60,
      );

    // Keep an affordable opening, then force a choice between reinforcements.
    // Only the middle candidate changes this budget. Respect the author's locks.
    if (variant.burst && varied && !pref.lockBudget && !pref.scope) {
      const reserve = Math.max(
        learn ? discovery : basic,
        Math.round(basic * (6 - pref.richness)),
      );
      l.startingEnergy = clamp(
        Math.min(l.startingEnergy, 5 * basic + reserve),
        cheapest,
        100000,
      );
    }

    const editableWaves = l.waves.filter((w) => editable(w.id));
    const regular = pool.filter((e) => !e.rules?.pushing);
    const selected = new Set(pool.map((e) => e.id));
    const spare = () => regular[0] ?? boss[0];
    for (const w of editableWaves) {
      w.groups = w.groups.filter((g) => selected.has(g.enemyId));
      if (!w.groups.length) {
        const e = spare();
        w.groups = [
          {
            id: next(),
            enemyId: e.id,
            start: 1,
            interval: 3,
            lane: -1,
            count: 5,
          },
        ];
      }
    }
    for (const e of pool) {
      if (roster(l).includes(e.id)) continue;
      const w = editableWaves.reduce((a, b) =>
        a.groups.length <= b.groups.length ? a : b,
      );
      w.groups.push({
        id: next(),
        enemyId: e.id,
        count: 1,
        start: 1,
        interval: 3,
        lane: -1,
      });
    }
    for (const [j, w] of l.waves.entries()) {
      if (!editable(w.id)) continue;
      if (pref.tuneRewards && tactical && j < l.waves.length - 1 && v !== 0) {
        const ratio = variant.burst
          ? 1 - pref.richness * 0.1
          : 1 + pref.tolerance / 30;
        w.seedReward = clamp(
          Math.round((w.seedReward ?? DEFAULT_WAVE_SEED_REWARD) * ratio),
          0,
          10000,
        );
      }
      const total = w.groups.length;
      const reinforce = v === 0 && adjust.has(j + 1);
      const soften = v === 0 && ease.has(j + 1);
      const remainingTime = pref.duration
        ? clamp((pref.duration * 60) / l.waves.length - 26, 6, 320)
        : 0;
      const limit = Math.max(1, Math.floor(256 / total));
      const row = source.protectedCell?.row ?? (j * 2 + 2) % 5;
      const crest =
        (active || variant.burst || tuning > 1) && !relaxing && tuning >= 1;
      const groups: SpawnGroup[] = [];
      for (const [k, old] of w.groups.entries()) {
        const enemy = enemiesById.get(old.enemyId)!;
        const g = groupForEnemy(old, enemy);
        if (enemy.rules?.pushing) {
          groups.push({
            ...g,
            count: 1,
            lane: g.lane < 0 ? 2 : g.lane,
            start: 0,
            interval: 1,
          });
          continue;
        }
        const lane = (row + 2 * k + v) % 5;
        if (board) {
          if (total > 20)
            throw Error(
              "Le plateau occupé accepte 20 cases distinctes. Réduis le nombre de groupes libres.",
            );
          const n = clamp(
            Math.round(Math.max(old.count, 5 / total) * scale),
            1,
            Math.min(20 - groups.length - (total - k - 1), limit),
          );
          for (let index = 0; index < n; index++) {
            const slot = (groups.length + (variant.burst ? 0 : row)) % 20;
            const r = variant.burst ? Math.floor(slot / 4) : slot % 5;
            const c = variant.burst
              ? 4 + (slot % 4)
              : 4 + ((Math.floor(slot / 5) + (target <= 2 ? 3 : 0)) % 4);
            groups.push({
              id: index === 0 ? old.id : next(),
              enemyId: g.enemyId,
              count: 1,
              lane: r,
              start: 0,
              interval: 0,
              placement: { rowMin: r, rowMax: r, colMin: c, colMax: c },
            });
          }
          continue;
        }
        if (usesPlacement(enemy)) {
          g.count = clamp(Math.round(old.count * scale), 1, Math.min(5, limit));
          g.start = tenth(clamp(old.start / scale, 0, 120));
          g.interval = tenth(clamp(old.interval / scale, 1, 30));
          if (variant.burst && g.placement) {
            g.lane = lane;
            g.placement = { ...g.placement, rowMin: lane, rowMax: lane };
          }
          groups.push(g);
          continue;
        }
        const pace =
          (conquer ? 1.65 : kind === "invasive_foci" ? 3.8 : 2.45) *
          (soften
            ? 1.25 + pref.tolerance / 30
            : v === 2
              ? 1 + pref.tolerance / 30
              : 1);
        g.start = tenth(
          clamp(
            (planning ? 0.3 : learn ? 4 : 2.5) / scale +
              k * 1.7 +
              (v === 2 ? 3 : 0),
            0,
            100,
          ),
        );
        g.interval = tenth(
          clamp(
            (pace * Math.max(1, total * 0.85)) / (scale * (1 + 0.12 * j)),
            0.4,
            20,
          ),
        );
        const count = conquer
          ? Math.ceil((remainingTime || 95) / g.interval)
          : remainingTime
            ? Math.ceil(remainingTime / g.interval)
            : Math.round(((9 + 4 * j) * scale) / total);
        g.count = clamp(
          count,
          1,
          Math.min(limit, 1 + Math.floor((3600 - g.start) / g.interval)),
        );
        g.lane = planning && total > 1 ? lane : -1;
        if (
          varied &&
          (variant.burst || reinforce) &&
          k === 0 &&
          g.count >= 6 &&
          total < 200 &&
          !conquer &&
          kind !== "protect_cell"
        ) {
          // Alternate concentrated threats and two simultaneous flanks. Conserve the count.
          const lanes = (j + (reinforce ? 1 : 0)) % 2 === 0 ? [2] : [1, 3];
          const size = Math.floor(
            Math.min(g.count - 1, 3 + pref.richness) / lanes.length,
          );
          g.count -= size * lanes.length;
          for (const lane of lanes)
            groups.push({
              ...g,
              id: next(),
              lane,
              count: size,
              start: tenth(g.start + 4 + pref.tolerance / 2),
              interval: tenth(1.3 - pref.richness * 0.1 + pref.tolerance / 15),
            });
        } else if (
          !soften &&
          (crest || reinforce) &&
          k === 0 &&
          g.count >= 4 &&
          total < 200
        ) {
          const n = Math.min(
            g.count - 1,
            Math.max(2, Math.round((target + 1) * variant.power * tuning)),
          );
          g.count -= n;
          groups.push({
            ...g,
            id: next(),
            lane: variant.burst ? row : lane,
            count: n,
            start: tenth(g.start + (active ? 10 : 5)),
            interval: planning ? 0.5 : 0.9,
          });
        }
        groups.push(g);
      }
      w.groups = groups;
    }
    if (
      l.waves.some(
        (w) =>
          !w.groups.length ||
          countOf(w.groups) > 256 ||
          (board && editable(w.id) && countOf(w.groups) > 20),
      )
    )
      continue;
    if (
      roster(l).some((id) => !pref.enemies.includes(id)) ||
      pool.some((e) => !roster(l).includes(e.id))
    )
      continue;
    const signature = JSON.stringify(patchFor(l));
    if (
      signature === JSON.stringify(patchFor(source)) ||
      output.some((c) => JSON.stringify(patchFor(c.level)) === signature)
    )
      continue;
    output.push({ name: variant.name, level: l });
  }
  if (!output.length)
    throw Error("Aucune variante valide avec cette sélection et ces verrous.");
  return output;
}
