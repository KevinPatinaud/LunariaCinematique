import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { compilePublishedCampaign } from "../shared/game/publishCompiler.js";
import { combatRevision } from "../shared/game/combatRevision.js";
import {
  CalibrationHistory,
  profilesFor,
  simulationKey,
  validateTrials,
} from "./calibrationHistory.js";
import type { GameProject } from "../shared/game/types.js";
import {
  type RunOptions,
  type Trial,
} from "../shared/game/calibration.js";

export function runOptions(raw: unknown): RunOptions {
  const x = raw as RunOptions;
  if (
    !x ||
    typeof x.id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,80}$/.test(x.id) ||
    ![1, 3, 12].includes(x.trials) ||
    typeof x.quick !== "boolean" ||
    typeof x.automatic !== "boolean" ||
    (x.tactical !== undefined &&
      (!["include", "only"].includes(x.tactical) || x.quick || x.automatic)) ||
    typeof x.focus !== "string" ||
    !/^[a-zA-Z0-9_-]{0,100}$/.test(x.focus)
  )
    throw Error("Paramètres d’analyse invalides.");
  return x;
}

type Progress = (step: { id: string; count: number; total: number }) => void;
export class CalibrationRunner {
  private active?: { id: string; controller: AbortController };

  stop(id?: string) {
    if (this.active && (!id || id === this.active.id))
      this.active.controller.abort();
  }

  async run(
    preview: GameProject,
    levelId: string,
    opts: RunOptions,
    resolve: () => Promise<{ root: string; executable: string } | null>,
    folder: string,
    progress: Progress,
  ) {
    this.stop();
    const controller = new AbortController();
    const job = { id: opts.id, controller };
    this.active = job;
    const signal = controller.signal;
    let dir: string | undefined;
    try {
      const game = compilePublishedCampaign(preview).project;
      const index = game.levels.findIndex((l) => l.id === levelId);
      if (index < 0)
        throw Error("Ce niveau ne figure pas dans le brouillon de test.");
      if (opts.focus && !game.levels[index].allowedPlants.includes(opts.focus))
        throw Error("La plante à découvrir doit être autorisée.");
      const config = await resolve();
      if (!config || signal.aborted) return null;
      const { root, executable } = config;
      const script = "tools/level_calibration.gd";
      const sample = { ...opts, focus: opts.quick ? "" : opts.focus };
      const profiles = profilesFor(sample);
      const source = JSON.stringify(game);
      if (Buffer.byteLength(source) > 5 * 1024 * 1024)
        throw Error("Le catalogue de test dépasse la limite de 5 Mo de Godot.");
      let version: string;
      try {
        version = await simulationKey(root, executable, combatRevision(game, game.levels[index]), index);
      } catch {
        throw Error(
          "Godot ou l’outil de calibrage est illisible. Vérifie la configuration du jeu.",
        );
      }
      if (signal.aborted) return null;
      const history = new CalibrationHistory(folder, version, game.levels[index], game.id);
      const saved = await history.find(opts);
      if (signal.aborted) return null;
      if (saved) return saved;
      await fs.mkdir(folder, { recursive: true });
      dir = await fs.mkdtemp(path.join(folder, "trial-"));
      const file = path.join(dir, "draft.json");
      await fs.writeFile(file, source);
      if (signal.aborted) return null;
      const total = profiles.length * opts.trials;
      const args = [
        "--headless",
        "--audio-driver",
        "Dummy",
        "--path",
        root,
        "--log-file",
        path.join(dir, "simulation.log"),
        "--script",
        "res://" + script,
        "--",
        "--studio-calibration",
        ...(opts.tactical ? ["--tactical"] : []),
        "--studio-content=" + file,
        "--index=" + index,
        "--profiles=" + profiles.join(","),
        "--focus=" + sample.focus,
        "--trials=" + opts.trials,
      ];
      const result = await new Promise<Trial[] | null>((ok, fail) => {
        const child = spawn(executable, args, {
          cwd: root,
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
          env: {
            ...process.env,
            APPDATA: dir,
            LOCALAPPDATA: dir,
            XDG_DATA_HOME: dir,
            XDG_CONFIG_HOME: dir,
            XDG_CACHE_HOME: dir,
          },
        });
        let stdout = "",
          stderr = "",
          expired = false,
          count = 0;
        const stop = () => {
          child.kill();
        };
        const timer = setTimeout(
          () => {
            expired = true;
            stop();
          },
          opts.tactical ? 540000 : 300000,
        );
        signal.addEventListener("abort", stop, { once: true });
        child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
          stdout += chunk;
          const n = stdout.match(/^CALIBRATION .+\r?\n/gm)?.length ?? 0;
          if (n > count && !signal.aborted) {
            count = n;
            // Slow combat batches should not expire while Godot is making progress.
            timer.refresh();
            progress({ id: opts.id, count, total });
          }
          if (stdout.length > 2000000) stop();
        });
        child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
          stderr = (stderr + chunk).slice(-1800);
        });
        child.once("error", () => {
          clearTimeout(timer);
          fail(Error("Impossible de démarrer Godot."));
        });
        child.once("close", (code) => {
          clearTimeout(timer);
          signal.removeEventListener("abort", stop);
          if (signal.aborted) return ok(null);
          if (expired)
            return fail(
              Error(
                "Le calcul prend trop de temps. Réduis le nombre d’essais.",
              ),
            );
          if (code !== 0 || /SCRIPT ERROR|Parse Error/.test(stderr))
            return fail(
              Error(
                "Godot a refusé le brouillon. " + stderr.trim().slice(0, 440),
              ),
            );
          try {
            const rows = stdout
              .split(/\r?\n/)
              .filter((s) => s.startsWith("CALIBRATION "))
              .map((s) => JSON.parse(s.slice(12)) as Trial);
            ok(validateTrials(rows, sample, game.levels[index]));
          } catch (e) {
            fail(e);
          }
        });
      });
      if (result && !signal.aborted) await history.save(sample, result);
      return signal.aborted ? null : result;
    } finally {
      if (job === this.active) this.active = undefined;
      if (dir)
        await fs.rm(dir, {
          recursive: true,
          force: true,
          maxRetries: 4,
          retryDelay: 150,
        });
    }
  }
}
