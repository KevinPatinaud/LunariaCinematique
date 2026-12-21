import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  CalibrationHistory,
  readCombatMeasurements,
  profilesFor,
  simulationKey,
  validateTrials,
} from "../src/main/calibrationHistory.js";
import { compilePublishedCampaign } from "../src/shared/game/publishCompiler.js";
import { combatRevision } from "../src/shared/game/combatRevision.js";
import { CalibrationRunner } from "../src/main/levelCalibration.js";
import { defaultEnemyRules, defaultPushingRules } from "../src/shared/game/enemyRules.js";
import { seedProject } from "../src/shared/game/seed.js";
import { createProjectLevel } from "../src/shared/game/levelManagement.js";
import {
  coreProfiles,
  defaults,
  intentions,
  propose,
  roster,
  withLevel,
  type Trial,
} from "../src/shared/game/calibration.js";
import {
  assess,
  previewDifficulty,
} from "../src/shared/game/calibrationAssessment.js";
import {
  defaultEscort,
  defaultInvasiveFoci,
  OBJECTIVES,
} from "../src/shared/game/types.js";
import { gameIssues } from "../src/shared/game/validation.js";
import { runOptions } from "../src/main/levelCalibration.js";
import {
  validProbes,
  analyzeTactics,
  goalDistance,
  type Probe,
} from "../src/shared/game/tacticalAnalysis.js";

function fixture() {
  const p = seedProject();
  const id = createProjectLevel(p, { kind: "campaign", beforeId: null });
  const l = p.levels.find((x) => x.id === id)!;
  l.allowedPlants = ["rose", "radish"];
  l.waves[0].groups[0].enemyId = "runner";
  return { p, l };
}
test("Each intention offers deterministic isolated candidates and keeps the selected species", () => {
  const { p, l } = fixture();
  const before = structuredClone(p);
  for (const intent of Object.keys(intentions) as Array<
    keyof typeof intentions
  >) {
    const prefs = {
      ...defaults(l),
      intent,
      enemies: ["runner", "plaque"],
      focus: "radish",
      target: 3,
    };
    const options = propose(p, l, prefs);
    assert.deepEqual(options, propose(p, l, prefs));
    assert.equal(options.length, 3);
    for (const x of options) {
      assert.deepEqual(roster(x.level).sort(), ["plaque", "runner"]);
      assert.deepEqual(
        gameIssues(withLevel(p, x.level)).filter((x) => x.severity === "error"),
        [],
      );
    }
  }
  assert.deepEqual(p, before);
});

test("Locked, selected and event-bound waves and rewards survive recalibration", () => {
  const { p, l } = fixture();
  const w = l.waves[0];
  l.waves.push({
    id: "second",
    groups: [{ ...w.groups[0], id: "second_group" }],
    seedReward: 42,
  });
  l.events = [
    { trigger: { kind: "wave_end", value: 1 } } as NonNullable<
      typeof l.events
    >[number],
  ];
  const options = propose(p, l, { ...defaults(l), scope: "second" });
  for (const x of options) {
    assert.deepEqual(x.level.waves[0], w);
    assert.deepEqual(x.level.events, l.events);
    assert.equal(x.level.waves[1].seedReward, 42);
    assert.equal(x.level.startingEnergy, l.startingEnergy);
  }
  assert.throws(
    () => propose(p, l, { ...defaults(l), locked: ["second"] }),
    /protégées/,
  );
  assert.throws(
    () => propose(p, l, { ...defaults(l), enemies: ["plaque"] }),
    /protégée/,
  );
});

test("All objective configurations preserve their native constraints", () => {
  for (const type of OBJECTIVES) {
    const { p, l } = fixture();
    l.objective.type = type;
    if (type === "escort") l.escort = defaultEscort();
    if (type === "invasive_foci") l.invasiveFoci = defaultInvasiveFoci();
    if (type === "protect_cell")
      l.protectedCell = {
        row: 2,
        col: 3,
        maxHp: 100,
        armor: 0,
        resistances: { physical: 0, toxic: 0, piercing: 0 },
        image: "library://example.png",
      };
    if (type === "repel_boss") {
      const boss = p.balance.enemies.find((e) => e.id === "truck")!;
      boss.rules = {
        boss: true,
        pushing: defaultPushingRules(),
        spawn: { mode: "arrival", x: 7.5 },
        blocksEnemies: false,
        blocksPlanting: false,
        contact: "normal",
      };
      l.waves[0].groups[0].enemyId = boss.id;
    }
    for (const preferences of [
      defaults(l),
      { ...defaults(l), richness: 4, tolerance: 6, tuneRewards: true },
    ]) {
      for (const x of propose(p, l, preferences)) {
        assert.deepEqual(x.level.objective, l.objective);
        assert.equal(x.level.waves[0].id, l.waves[0].id);
        assert.deepEqual(
          gameIssues(withLevel(p, x.level)).filter(
            (e) => e.severity === "error",
          ),
          [],
          type,
        );
        const preview = previewDifficulty(p, x.level);
        assert.ok(preview.early >= 0);
        assert.equal("tier" in preview, false);
      }
    }
  }
});

test("Escorts use early arrivals, captures and target health. Incomplete runs are never wins.", () => {
  const { l, p } = fixture();
  l.objective.type = "escort";
  l.escort = defaultEscort();
  Object.assign(l.waves[0].groups[0], { count: 256, start: 3, interval: 2 });
  const a = previewDifficulty(p, l);
  assert.equal(a.early, 9);
  l.waves[0].groups[0].count = 200;
  assert.deepEqual(previewDifficulty(p, l), a);
  assert.equal("tier" in a, false);
  const win = winningTrial();
  const pref = defaults(l);
  const group = (seed: number) =>
    coreProfiles.map((profile) => ({ ...win, profile, seed }));
  const first = group(41);
  assert.equal(assess(l, [win], pref).tier, null);
  const once = assess(l, first, pref);
  assert.equal(once.tier, 1);
  assert.equal(once.stability, "limited");
  const stable = [...first, ...group(42), ...group(43)];
  assert.equal(assess(l, stable, pref).stability, "stable");
  assert.equal(assess(l, stable, pref).distinct, 1);
  const losses = group(43).map((r) => ({ ...r, outcome: "lost" as const }));
  const variable = assess(l, [...first, ...group(42), ...losses], pref);
  assert.equal(variable.stability, "variable");
  assert.deepEqual(variable.bySeed.map((s) => s.tier), [1, 1, null]);
  assert.equal(assess(l, losses, pref).tier, null);
  assert.equal(assess(l, [...stable, win], pref).tier, null);
  assert.equal(assess(l, stable.slice(1), pref).tier, null);
  assert.equal(
    assess(l, [{ ...win, outcome: "timeout" }, ...stable.slice(1)], pref).tier,
    null,
  );
  const mixed = group(42);
  mixed[4].outcome = "lost";
  const varied = assess(l, [...first, ...mixed, ...group(43)], pref);
  assert.equal(varied.stability, "variable");
  assert.equal(varied.distinct, 2);
  assert.ok(varied.notices.some((n) => n.text.includes("profil expérimenté")));
  assert.deepEqual(varied.bySeed.map((s) => s.tier), [1, 2, 1]);
  assert.equal(
    assess(l, stable.slice().reverse(), { ...pref, target: 5 }).tier,
    once.tier,
  );
  const withTactics = assess(
    l,
    [{ ...win, probes: [point(1, true), point(2, false)] }, ...first.slice(1)],
    { ...pref, richness: 4 },
  );
  assert.equal(withTactics.tier, 1);
  assert.equal(withTactics.total, 5);
  assert.equal(withTactics.tactics?.decisions, 2);
  const discovery = { ...pref, intent: "discovery" as const, focus: "radish" };
  const using: Trial = {
    ...win,
    profile: "specialist",
    used: ["rose", "radish"],
  };
  const without: Trial = { ...win, profile: "without" };
  const tied = assess(l, [...first, using, without], discovery);
  const benefit = assess(l, [...first, using, { ...without, lost: 1 }], discovery);
  const interrupted = assess(
    l,
    [...stable, using, { ...without, outcome: "timeout" }],
    discovery,
  );
  assert.equal(interrupted.stability, "stable");
  assert.equal(interrupted.tier, 1);
  assert.equal(interrupted.total, 15);
  assert.equal(interrupted.discoveryBenefit, false);
  assert.equal(tied.discoveryBenefit, false);
  assert.equal(benefit.discoveryBenefit, true);
  assert.equal(tied.tier, benefit.tier);
  assert.ok(benefit.penalty < tied.penalty);
  assert.ok(
    assess(l, [win], { ...pref, intent: "reaction" }).notices.some(
      (n) => n.tone === "warning" && n.text.includes("5 s"),
    ),
  );
  assert.ok(
    assess(
      l,
      [{ ...win, targetHealth: 0, outcome: "lost", cause: "target" }],
      pref,
    ).notices.some((n) => n.text.includes("pousse")),
  );
  assert.equal(assess(l, [{ ...win, outcome: "timeout" }], pref).tier, null);
});
function winningTrial(): Trial {
  return {
    profile: "fixed",
    seed: 41,
    outcome: "won",
    seconds: 33,
    lastAction: 1.8,
    planted: 5,
    lost: 0,
    rain: 0,
    seen: 14,
    kills: 14,
    used: ["rose"],
    kinds: ["runner"],
    captures: [30, 31, 32, 33, 33],
    targetHealth: 1,
    exposure: 1,
    peak: 2,
    peakLane: 2,
    peakWave: 1,
    stops: 0,
    progress: 5,
    wave: 1,
    cause: "",
    breachLane: 0,
    firstFocus: -1,
  };
}

test("A failed defence reports the earliest breach and never invents victory averages", () => {
  const { l } = fixture();
  l.objective.type = "defend";
  const trials = coreProfiles.map((profile, i) => ({
    ...winningTrial(), profile, outcome: "lost" as const, cause: "breach",
    seconds: i === 3 ? 17 : 48, wave: i === 3 ? 1 : 2,
  }));
  const report = assess(l, trials, defaults(l));
  assert.equal(report.tier, null);
  assert.ok(report.notices.some((n) => n.text.includes("17 s en vague 1")));
  assert.ok(report.metrics.some((m) => m.includes("V1 × 1 · V2 × 4")));
  assert.ok(!report.metrics.some((m) => m.includes("en victoire")));
  const interrupted = trials.map((r) => ({ ...r, outcome: "timeout" as const }));
  assert.deepEqual(assess(l, interrupted, defaults(l)).metrics, []);
});

test("Main and automatic analyses share a complete, validated profile panel", () => {
  const { l } = fixture();
  const base = { trials: 1, focus: "" };
  const rows = coreProfiles.map((profile) => ({ ...winningTrial(), profile }));
  assert.deepEqual(profilesFor(base), coreProfiles);
  assert.deepEqual(profilesFor({ ...base, focus: "rose" }).slice(0, 5), coreProfiles);
  assert.deepEqual(profilesFor({ ...base, tactical: "only" }), ["fixed"]);
  assert.deepEqual(validateTrials(rows, base, l), rows);
  for (const patch of [
    { seconds: NaN }, { seed: 42 }, { targetHealth: 2 },
    { captures: [1, 2, 3, 4, Infinity] }, { used: [3] },
    { profile: "expert" }, { lost: -1 }, { exposure: undefined },
    { probes: [] }, { peakLane: 6 },
  ]) {
    const malformed = [{ ...rows[0], ...patch } as Trial, ...rows.slice(1)];
    assert.throws(() => validateTrials(malformed, base, l));
  }
  assert.throws(() => validateTrials(rows, { ...base, tactical: "include" }, l));
  assert.throws(() => validateTrials(rows.slice(1), base, l));
});

test("combat revision ignores titles and follows indirect reinforcements without looping", () => {
  const { p, l } = fixture();
  const other = createProjectLevel(p, { kind: "campaign", beforeId: null });
  const key = () => combatRevision(p, l);
  const before = key();
  l.title += " édition";
  p.levels.find(x => x.id === other)!.title += " suite";
  const runner = p.balance.enemies.find(e => e.id === "runner")!;
  const reserve = p.balance.enemies.find(e => !l.waves.some(w => w.groups.some(g => g.enemyId === e.id)))!;
  reserve.hp++;
  assert.equal(key(), before);
  runner.hp++;
  assert.notEqual(key(), before);
  runner.rules = { ...defaultEnemyRules(), ...runner.rules, reinforcements: { enemyId: reserve.id, interval: 5 } };
  reserve.rules = { ...defaultEnemyRules(), ...reserve.rules, reinforcements: { enemyId: runner.id, interval: 5 } };
  const linked = key();
  reserve.hp++;
  assert.notEqual(key(), linked);
  const reordered = key();
  l.allowedPlants.reverse();
  assert.notEqual(key(), reordered);
});

test("Restarts restore the strongest compatible sample and reject stale or corrupt data", async () => {
  const { p, l } = fixture();
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "calibration-history-"));
  try {
    const folder = path.join(root, "history");
    for (const sub of ["domain", "content/design", "tools"])
      await fs.mkdir(path.join(root, sub), { recursive: true });
    const executable = path.join(root, "engine");
    const script = path.join(root, "tools/level_calibration.gd");
    await fs.writeFile(executable, "A");
    await fs.writeFile(script, "B");
    const game = compilePublishedCampaign(p).project;
    const index = game.levels.findIndex((level) => level.id === l.id);
    const source = combatRevision(game, game.levels[index]);
    const version = () => simulationKey(root, executable, source, index);
    const fingerprint = await version();
    const cache = new CalibrationHistory(folder, fingerprint, l, p.id);
    const quick = {
      id: "automatic", automatic: true, quick: true, focus: "", trials: 1,
    };
    const manual = {
      ...quick, automatic: false, quick: false, tactical: "include" as const, trials: 3,
    };
    const rows = [41, 42, 43].flatMap((seed) =>
      coreProfiles.map((profile) => ({
        ...winningTrial(), profile, seed,
        ...(profile === "fixed" ? { probes: [point(1, true)] } : {}),
      })),
    );
    const automatic = coreProfiles.map((profile) => ({ ...winningTrial(), profile }));
    await cache.save(manual, rows);
    const [file] = await fs.readdir(folder);
    const saved = path.join(folder, file);
    await cache.save(quick, automatic);
    const read = () => readCombatMeasurements(folder, p, { root, executable }, () => compilePublishedCampaign(p).project);
    assert.equal((await read())[l.id].state, "valid");
    l.title += " texte";
    assert.equal((await read())[l.id].state, "valid");
    l.startingEnergy++;
    assert.equal((await read())[l.id].state, "stale");
    l.startingEnergy--;
    assert.deepEqual(await new CalibrationRunner().run(
      p, l.id, quick, async () => ({ root, executable }), folder, () => {},
    ), rows);
    assert.equal(await cache.find({ ...manual, trials: 1 }), null);
    assert.equal(await cache.find({ ...manual, focus: "rose" }), null);
    await cache.save(manual, rows.map((r) => ({ ...r, outcome: "timeout" })));
    assert.deepEqual(await cache.find(manual), rows);
    const altered = JSON.parse(await fs.readFile(saved, "utf8"));
    altered.rows[0].lost = 99;
    await fs.writeFile(saved, JSON.stringify(altered));
    assert.deepEqual(await cache.find(quick), automatic);
    await fs.writeFile(saved, "{");
    assert.equal(await cache.find(manual), null);
    assert.notEqual(await simulationKey(root, executable, source + " ", index), fingerprint);
    assert.notEqual(await simulationKey(root, executable, source, index + 1), fingerprint);
    await fs.writeFile(script, "C");
    assert.equal((await read())[l.id].state, "stale");
    assert.notEqual(await version(), fingerprint);
    await fs.writeFile(script, "B");
    await fs.writeFile(executable, "new engine");
    assert.notEqual(await version(), fingerprint);
    assert.equal(await new CalibrationHistory(folder, await version(), l).find(quick), null);
  } finally {
    await fs.rm(root, { force: true, recursive: true });
  }
});

test("IPC only accepts bounded sample sizes and a single species identifier", () => {
  const options = {
    id: "test",
    quick: false,
    automatic: false,
    focus: "rose",
    trials: 3,
  };
  assert.deepEqual(runOptions(options), options);
  assert.throws(() => runOptions({ ...options, trials: 500 }));
  assert.throws(() => runOptions({ ...options, focus: "../file" }));
  for (const tactical of ["only", "include"]) {
    assert.equal(runOptions({ ...options, tactical }).tactical, tactical);
    assert.throws(() => runOptions({ ...options, tactical, automatic: true }));
    assert.throws(() => runOptions({ ...options, tactical, quick: true }));
  }
  assert.throws(() => runOptions({ ...options, tactical: "unlimited" }));
});

function point(wave: number, center: boolean): Probe {
  return {
    wave,
    at: 8,
    energy: 156,
    pressure: center ? [0, 0, 4, 0, 0] : [0, 2, 0, 2, 0],
    plans: [
      { cost: 0, moves: [], outcome: "lost" },
      { cost: 100, moves: [["radish", 2]], outcome: center ? "held" : "lost" },
      {
        cost: 100,
        moves: [
          ["rose", 1],
          ["rose", 3],
        ],
        outcome: center ? "lost" : "held",
      },
      {
        cost: 250,
        moves: [
          ["radish", 2],
          ["rose", 1],
          ["rose", 2],
          ["rose", 3],
        ],
        outcome: "unavailable",
      },
    ],
    timed: center ? 1 : 2,
    delays: center ? ["held", "lost"] : ["held", "held", "held"],
  };
}
test("A universal plan caps diversity, while adapting can help at unchanged difficulty", () => {
  const { l } = fixture();
  const pref = { ...defaults(l), richness: 4, tolerance: 6 };
  const read = (...probes: Probe[]) =>
    analyzeTactics(
      [{ profile: "fixed", seed: 41, probes } as Trial],
      l.allowedPlants,
    )!;
  const a = point(1, true),
    b = point(2, false);
  const mixed = read(a, b);
  assert.equal(mixed.rating, 4);
  assert.equal(mixed.free, 0);
  assert.equal(mixed.dominant, undefined);
  assert.equal(mixed.minDelay, 3);
  assert.deepEqual(mixed.delayCounts, [2, 1, 1]);
  assert.equal(mixed.utility.find((u) => u.id === "rose")?.unique, 1);
  for (const p of [a, b]) {
    p.energy = 306;
    p.plans[3].outcome = "held";
  }
  const easy = read(a, b);
  assert.equal(easy.rating, 2);
  assert.equal(easy.dominant?.cost, 250);
  assert.equal(easy.free, 2);
  assert.ok(goalDistance(mixed, pref) < goalDistance(easy, pref));
  assert.ok(goalDistance(mixed, { ...pref, tolerance: 3 }) === 0);
  assert.equal(read(a).dominant, undefined);
  assert.equal(read({ ...a, plans: [] }).rating, null);
  assert.equal(
    read({
      ...a,
      plans: [{ outcome: "held", moves: [], cost: 0 }],
      timed: -1,
      delays: [],
    }).rating,
    1,
  );
  assert.equal(
    read({
      ...a,
      plans: a.plans.map((s) => ({ ...s, outcome: "lost" })),
      timed: -1,
      delays: [],
    }).rating,
    null,
  );
  assert.equal(read({ ...a, delays: ["timeout"] }).minDelay, null);
  assert.equal(read({ ...a, delays: ["unavailable"] }).minDelay, null);
  assert.equal(read({ ...a, delays: ["lost"] }).minDelay, 0);
  assert.equal(
    read({
      ...a,
      plans: [{ outcome: "timeout", moves: [], cost: 0 }],
      timed: -1,
      delays: [],
    }).total,
    0,
  );
});

test("Only bounded, ordered and legal probe payloads cross the bridge", () => {
  const a = point(1, true),
    b = point(2, false);
  const valid = (data: unknown) => validProbes(data, ["rose", "radish"], 2);
  assert.ok(valid([a, b]));
  for (const data of [
    null,
    [a, a],
    [b, a],
    [{ ...a, timed: 9 }],
    [{ ...a, delays: ["lost", "held"] }],
    [{ ...a, pressure: [1, 2] }],
    [{ ...a, wave: 3 }],
    [{ ...a, energy: -1 }],
    [{ ...a, plans: [{}, {}] }],
  ]) {
    assert.equal(valid(data), false);
  }
  assert.equal(validProbes([a], ["rose"], 1), false);
});

test("Alternating threats conserve the roster and respect reward, scope and event locks", () => {
  const { l, p } = fixture();
  l.startingEnergy = 520;
  l.waves[0].seedReward = 100;
  l.waves.push({
    id: "second",
    groups: [{ ...l.waves[0].groups[0], id: "second_group" }],
    seedReward: 100,
  });
  const pref = { ...defaults(l), richness: 4, tolerance: 6 };
  const before = structuredClone(l);
  const base = propose(p, l, pref)[1].level;
  const passive: Probe = {
    ...point(1, true),
    plans: [{ cost: 0, moves: [], outcome: "held" }],
    timed: -1,
    delays: [],
  };
  const report = analyzeTactics(
    [{ profile: "fixed", seed: 41, probes: [passive] } as Trial],
    l.allowedPlants,
  );
  const rebalanced = propose(p, l, pref, 1, report)[0];
  assert.ok(rebalanced.level.waves[0].groups.some((g) => g.lane === 1));
  assert.deepEqual(
    rebalanced.level.waves[1],
    propose(p, l, pref)[0].level.waves[1],
  );
  assert.deepEqual(
    gameIssues(withLevel(p, rebalanced.level)).filter(
      (x) => x.severity === "error",
    ),
    [],
  );
  assert.deepEqual(
    propose(p, l, { ...pref, locked: [l.waves[0].id] }, 1, report)[0].level
      .waves[0],
    l.waves[0],
  );
  assert.equal(base.waves[0].seedReward, 100);
  assert.ok(base.waves[0].groups.some((g) => g.lane === 2));
  assert.ok(
    [1, 3].every((row) => base.waves[1].groups.some((g) => g.lane === row)),
  );
  const adjusted = propose(p, l, {
    ...pref,
    tuneRewards: true,
    lockBudget: true,
  })[1].level;
  assert.equal(adjusted.startingEnergy, 520);
  assert.equal(adjusted.waves[0].seedReward, 60);
  assert.equal(adjusted.waves[1].seedReward, 100);
  for (const scope of [{ scope: "second" }, { locked: [l.waves[0].id] }]) {
    for (const c of propose(p, l, { ...pref, tuneRewards: true, ...scope }))
      assert.deepEqual(c.level.waves[0], l.waves[0]);
  }
  assert.deepEqual(l, before);
});
