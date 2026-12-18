import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { atomicJson, readJson } from "./files.js";
import {
  coreProfiles,
  type Profile,
  type RunOptions,
  type Trial,
} from "../shared/game/calibration.js";
import type { LevelDefinition } from "../shared/game/types.js";
import { validProbes } from "../shared/game/tacticalAnalysis.js";

type Sample = Pick<RunOptions, "tactical" | "trials" | "focus">;
const limit = 64;
const signature = (key: string, rows: Trial[]) =>
  createHash("sha256").update(key).update(JSON.stringify(rows)).digest("hex");

export function profilesFor(sample: Sample): Profile[] {
  if (sample.tactical === "only") return ["fixed"];
  return sample.focus
    ? [...coreProfiles, "specialist", "without"]
    : [...coreProfiles];
}

// Both fresh and restored rows must describe exactly the requested experiment.
export function validateTrials(
  rows: Trial[],
  sample: Sample,
  level: LevelDefinition,
) {
  const profiles = profilesFor(sample);
  const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const names = (a: string[]) =>
    Array.isArray(a) && a.every((v) => typeof v === "string");
  if (
    !Array.isArray(rows) ||
    rows.length !== profiles.length * sample.trials ||
    rows.some(
      (r, i) =>
        !r ||
        r.profile !== profiles[i % profiles.length] ||
        r.seed !== 41 + Math.floor(i / profiles.length) ||
        !["won", "lost", "timeout"].includes(r.outcome) ||
        typeof r.cause !== "string" ||
        !names(r.kinds) || !names(r.used) ||
        !Array.isArray(r.captures) || r.captures.length !== 5 ||
        !r.captures.every((n) => Number.isFinite(n) && n >= -1) ||
        ![r.seconds, r.lastAction, r.exposure, r.targetHealth, r.progress]
          .every((n) => Number.isFinite(n) && n >= 0) ||
        r.targetHealth > 1 || !Number.isFinite(r.firstFocus) ||
        ![r.planted, r.lost, r.rain, r.seen, r.kills, r.stops, r.peak,
          r.peakLane, r.peakWave, r.breachLane, r.wave].every(count) ||
        r.peakLane > 5 || r.breachLane > 5,
    )
  )
    throw Error("Résultats Godot incomplets. Vérifie la version du jeu.");
  if (
    rows.some((r) =>
      sample.tactical && r.profile === "fixed"
        ? !validProbes(r.probes, level.allowedPlants, level.waves.length)
        : r.probes !== undefined,
    )
  )
    throw Error("Mesures tactiques absentes ou invalides. Vérifie la version de l’outil Godot.");
  return rows;
}

export async function simulationKey(
  root: string,
  executable: string,
  source: string,
  index: number,
) {
  const engine = await fs.stat(executable);
  const hash = createHash("sha256")
    .update(JSON.stringify(["calibration-v1", root, executable, engine.size,
      engine.mtimeMs, index, coreProfiles]))
    .update(source);
  for (const sub of ["domain", "content/design", "tools"]) {
    const files = (await fs.readdir(path.join(root, sub), { recursive: true }))
      .filter((f) => f.endsWith(".gd") || f.endsWith(".schema.json"))
      .sort();
    for (const file of files)
      hash.update(sub).update(file).update(await fs.readFile(path.join(root, sub, file)));
  }
  await fs.access(path.join(root, "tools/level_calibration.gd"));
  return hash.digest("hex");
}

export class CalibrationHistory {
  constructor(
    private readonly folder: string,
    private readonly version: string,
    private readonly level: LevelDefinition,
  ) {}

  private file(sample: Sample) {
    const key = createHash("sha256")
      .update(this.version)
      .update(JSON.stringify([sample.tactical, sample.trials, sample.focus]))
      .digest("hex");
    return { key, file: path.join(this.folder, "sample-" + key + ".json") };
  }

  private async read(sample: Sample) {
    const { key, file } = this.file(sample);
    try {
      const item = await readJson(file) as { rows: Trial[]; checksum: string };
      if (item.checksum === signature(key, item.rows))
        return validateTrials(item.rows, sample, this.level);
    } catch {
      // A missing, truncated or incompatible entry is a cache miss.
    }
    return null;
  }

  async find(opts: RunOptions) {
    // Only the automatic preview may reuse a more comprehensive analysis.
    if (opts.automatic && opts.quick) {
      for (const trials of [12, 3, 1]) {
        for (const focus of new Set([opts.focus, ""])) {
          const saved = await this.read({ trials, focus, tactical: "include" })
            ?? await this.read({ trials, focus });
          if (saved) return saved;
        }
      }
    }
    return this.read({ ...opts, focus: opts.quick ? "" : opts.focus });
  }

  async save(sample: Sample, rows: Trial[]) {
    if (rows.some((r) => r.outcome === "timeout")) return;
    const { key, file } = this.file(sample);
    try {
      await atomicJson(file, { rows, checksum: signature(key, rows) });
      const names = (await fs.readdir(this.folder))
        .filter((name) => /^sample-[a-f0-9]{64}\.json$/.test(name));
      if (names.length <= limit) return;
      const files = await Promise.all(names.map(async (name) => {
        const pathName = path.join(this.folder, name);
        return { pathName, time: (await fs.stat(pathName)).mtimeMs };
      }));
      for (const old of files.sort((a, b) => b.time - a.time).slice(limit))
        await fs.unlink(old.pathName);
    } catch {
      // Cache failures must never discard completed simulations.
    }
  }
}
