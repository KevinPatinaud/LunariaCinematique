import type { Preferences, Trial } from "./calibration.js";

export type Move = [string, number];
type Outcome = "held" | "lost" | "unavailable" | "timeout";
export interface Strategy {
  moves: Move[];
  outcome: Outcome;
  cost: number;
}
export interface Probe {
  wave: number;
  at: number;
  energy: number;
  pressure: number[];
  plans: Strategy[];
  timed: number;
  delays: Outcome[];
}
export const delayStep = 3;
const completed = (o: Outcome) => o === "held" || o === "lost";
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const outcome = (o: Outcome) =>
  completed(o) || o === "unavailable" || o === "timeout";
export function validProbes(
  data: unknown,
  plants: string[],
  waves: number,
): data is Probe[] {
  return (
    Array.isArray(data) &&
    data.length <= 4 &&
    data.every(
      (p: Probe, i) =>
        !!p &&
        count(p.wave) &&
        p.wave > (i ? data[i - 1].wave : 0) &&
        p.wave <= waves &&
        Number.isFinite(p.at) &&
        p.at >= 0 &&
        count(p.energy) &&
        Array.isArray(p.pressure) &&
        p.pressure.length === 5 &&
        p.pressure.every(count) &&
        Array.isArray(p.plans) &&
        p.plans.length <= 12 &&
        p.plans.every(
          (s, j) =>
            !!s &&
            outcome(s.outcome) &&
            count(s.cost) &&
            Array.isArray(s.moves) &&
            s.moves.length <= 4 &&
            (s.moves.length === 0) === (j === 0) &&
            s.moves.every(
              (m) =>
                Array.isArray(m) &&
                m.length === 2 &&
                plants.includes(m[0]) &&
                count(m[1]) &&
                m[1] < 5,
            ),
        ) &&
        Array.isArray(p.delays) &&
        p.delays.length <= 3 &&
        p.delays.every(outcome) &&
        (p.timed === -1
          ? !p.delays.length
          : count(p.timed) &&
            p.timed > 0 &&
            p.plans[p.timed]?.outcome === "held" &&
            p.plans[0].outcome === "lost" &&
            p.delays.length > 0 &&
            p.delays.slice(0, -1).every((o) => o === "held")),
    )
  );
}

function solutions(p: Probe) {
  return p.plans.filter((s) => s.outcome === "held" && s.moves.length);
}
function common(samples: Probe[]) {
  // A plan must be affordable and successful in every sampled situation.
  const first = samples[0];
  if (!first) return [];
  return first.plans.filter(
    (s) =>
      s.outcome === "held" &&
      samples.every((p) =>
        p.plans.some(
          (other) =>
            other.outcome === "held" &&
            JSON.stringify(other.moves) === JSON.stringify(s.moves),
        ),
      ),
  );
}
function margin(p: Probe) {
  if (p.timed < 0 || !p.delays.length || !p.delays.every(completed))
    return null;
  return p.delays.filter((o) => o === "held").length * delayStep;
}
export function analyzeTactics(rows: Trial[], plants: string[]) {
  const measured = rows.filter(
    (r) => r.profile === "fixed" && r.probes !== undefined,
  );
  if (!measured.length) return null;
  const samples = measured.flatMap((r) =>
    r.probes!.map((p) => ({ ...p, seed: r.seed })),
  );
  const valid = samples.filter(
    (p) =>
      p.plans.length &&
      (p.plans[0].outcome === "held" ||
        (p.plans[0].outcome === "lost" &&
          p.plans.slice(1).some((s) => completed(s.outcome)))),
  );
  const playable = valid.filter((p) =>
    p.plans.some((s) => s.outcome === "held"),
  );
  const decisive = playable.filter((p) => p.plans[0].outcome === "lost");
  const mixed = decisive.filter((p) =>
    p.plans.slice(1).some((s) => s.outcome === "lost"),
  );
  const free = decisive.filter((p) => solutions(p).length >= 2);
  const delays = decisive.map(margin).filter((x) => x !== null);
  const minDelay = delays.length ? Math.min(...delays) : null;
  const compared = decisive.length ? decisive : playable;
  const contexts = new Set(compared.map((p) => p.pressure.join(","))).size;
  const dominant =
    contexts >= 2 && playable.length === valid.length
      ? common(compared).sort((a, b) => a.cost - b.cost)[0]
      : undefined;
  // Different sampled plans alone do not prove that the player had to adapt.
  const failsElsewhere = (plan: Strategy, sample: Probe) =>
    sample.plans.some(
      (other) =>
        other.outcome === "lost" &&
        JSON.stringify(other.moves) === JSON.stringify(plan.moves),
    );
  const changes =
    contexts > 1 &&
    !common(decisive).length &&
    decisive.some((a) =>
      decisive.some(
        (b) =>
          a.pressure.join(",") !== b.pressure.join(",") &&
          solutions(a).some((s) => failsElsewhere(s, b)) &&
          solutions(b).some((s) => failsElsewhere(s, a)),
      ),
    );
  // Do not reward unwinnable samples or missing comparisons. A universal
  // response caps the rating even when cheaper situational alternatives exist.
  const rating = !playable.length
    ? null
    : Math.min(
        dominant ? 2 : 5,
        1 +
          Math.round(
            (decisive.length +
              mixed.length +
              free.length +
              (changes ? decisive.length : 0)) /
              valid.length,
          ),
      );
  const utility = plants.map((id) => {
    const uses = (s: Strategy) => s.moves.some((m) => m[0] === id);
    const tested = valid.filter((p) =>
      p.plans.some((s) => uses(s) && completed(s.outcome)),
    );
    const effective = decisive.filter((p) => solutions(p).some(uses));
    return {
      id,
      tested: tested.length,
      effective: effective.length,
      unique: effective.filter((p) => solutions(p).every(uses)).length,
    };
  });
  const waves = Array.from(new Set(samples.map((p) => p.wave)))
    .sort((a, b) => a - b)
    .map((wave) => {
      const attempts = valid.filter((p) => p.wave === wave);
      const decisions = decisive.filter((p) => p.wave === wave);
      const passive = attempts.filter(
        (p) => p.plans[0].outcome === "held",
      ).length;
      return {
        wave,
        count: attempts.length,
        passive,
        decisions: decisions.length,
      };
    });
  return {
    samples,
    waves,
    rating,
    minDelay,
    utility,
    dominant,
    contexts,
    total: valid.length,
    decisions: decisive.length,
    free: free.length,
    ignored: samples.length - valid.length,
    unsolved: valid.length - playable.length,
    timed: delays.length,
    seeds: measured.length,
    limited: samples.some(
      (p) =>
        p.plans.some((s) => s.outcome === "timeout") ||
        p.delays.includes("timeout"),
    ),
    delayCounts: [0, 1, 2].map(
      (i) => decisive.filter((p) => p.delays[i] === "held").length,
    ),
  };
}
export type TacticalResult = NonNullable<ReturnType<typeof analyzeTactics>>;

export function goalDistance(t: TacticalResult | null, pref: Preferences) {
  const richness = pref.richness
    ? t?.rating
      ? Math.abs(t.rating - pref.richness)
      : 5
    : 0;
  const delay = pref.tolerance
    ? t?.decisions
      ? 1 - t.delayCounts[pref.tolerance / delayStep - 1] / t.decisions
      : 1
    : 0;
  return richness + delay * 2;
}
