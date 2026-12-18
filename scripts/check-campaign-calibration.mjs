// Run after npm run build. All drafts, results and Godot settings use a disposable profile.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { CalibrationRunner, runOptions } from "../dist/main/levelCalibration.js";
import { coreProfiles, defaults, tiers } from "../dist/shared/game/calibration.js";
import { assess, previewDifficulty } from "../dist/shared/game/calibrationAssessment.js";
import { compilePublishedCampaign } from "../dist/shared/game/publishCompiler.js";
import { parseGameProject } from "../dist/shared/game/validation.js";

const { values } = parseArgs({
  options: {
    project: { type: "string" },
    game: { type: "string" },
    godot: { type: "string", default: process.env.GODOT_BIN },
    trials: { type: "string", default: "3" },
    level: { type: "string" },
  },
});
if (!values.project || !values.game || !values.godot)
  throw Error("Indique --project, --game et --godot (ou GODOT_BIN).");
const root = await fs.realpath(values.game);
const executable = await fs.realpath(values.godot);
const source = await fs.readFile(values.project, "utf8");
const project = parseGameProject(JSON.parse(source.replace(/^\uFEFF/, "")));
const campaign = compilePublishedCampaign(project).project.campaign;
const steps = campaign.steps.filter((step) => step.kind === "level");
const selected = values.level === undefined ? null : Number(values.level);
if (!steps.length || (selected !== null &&
    (!Number.isInteger(selected) || selected < 1 || selected > steps.length)))
  throw Error("Parcours vide ou numéro de niveau hors parcours.");
const options = runOptions({
  id: "campaign-check",
  focus: "",
  trials: Number(values.trials),
  quick: false,
  automatic: false,
});
const folder = await fs.mkdtemp(path.join(os.tmpdir(), "lunaria-combat-check-"));
const runner = new CalibrationRunner();
const summary = [];
const stop = () => runner.stop();
process.once("SIGINT", stop);
try {
  for (const [index, step] of steps.entries()) {
    if (selected !== null && selected !== index + 1) continue;
    const level = project.levels.find((l) => l.id === step.levelId);
    assert.ok(level, "Niveau du parcours introuvable.");
    assert.ok(!("tier" in previewDifficulty(project, level)));
    const rows = await runner.run(
      project, level.id, options, async () => ({ root, executable }), folder,
      ({ count, total }) => console.error(level.title, count + "/" + total),
    );
    assert.ok(rows, "Simulation interrompue.");
    assert.equal(rows.length, options.trials * coreProfiles.length);
    const pref = defaults(level);
    const result = assess(level, rows, pref);
    assert.equal(result.bySeed.length, options.trials);
    for (const { seed, tier } of result.bySeed) {
      const group = rows.filter((r) => r.seed === seed);
      assert.equal(assess(level, group, pref).tier, tier);
    }
    for (const target of [1, 2, 3, 4, 5])
      assert.equal(assess(level, [...rows].reverse(), { ...pref, target }).tier, result.tier);
    const cuts = rows.length - result.total;
    assert.equal(result.tier === null, cuts > 0 || !result.wins);
    summary.push({
      Niveau: level.title,
      Victoires: result.wins + "/" + result.total,
      Limites: cuts,
      Palier: result.tier ? tiers[result.tier - 1] : "À vérifier",
      Tirages: result.bySeed.map(({ tier }) => tier ?? "—").join(" "),
      Constat: {
        unknown: "À vérifier", limited: "Provisoire",
        variable: "Variable", stable: "Stable",
      }[result.stability],
    });
  }
  assert.equal(await fs.readFile(values.project, "utf8"), source, "La source a changé.");
  console.table(summary);
} finally {
  process.off("SIGINT", stop);
  await fs.rm(folder, { recursive: true, force: true, maxRetries: 5 });
}
