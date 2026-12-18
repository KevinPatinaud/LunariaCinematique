import { useEffect, useMemo, useRef, useState } from "react";
import {
  defaults,
  intentions,
  propose,
  roster,
  withLevel,
  type Candidate,
  type Preferences,
  type Trial,
} from "../../shared/game/calibration.js";
import {
  assess,
  previewDifficulty,
} from "../../shared/game/calibrationAssessment.js";
import type { GameProject, LevelDefinition } from "../../shared/game/types.js";
import { gameAPI } from "./bridge.js";

export type Tested = Candidate & { results: Trial[] };
function rank(options: Tested[], pref: Preferences) {
  return options
    .map((x) => ({ ...x, report: assess(x.level, x.results, pref) }))
    .sort(
      (a, b) =>
        a.report.difficultyGap - b.report.difficultyGap ||
        Number(a.report.stability === "variable") -
          Number(b.report.stability === "variable") ||
        a.report.penalty - b.report.penalty,
    );
}
const storageKey = (p: GameProject, l: LevelDefinition) =>
  "lunaria.calibration.1." + p.id + "." + l.id;
function restore(p: GameProject, l: LevelDefinition): Preferences {
  const d = defaults(l);
  try {
    const x = JSON.parse(localStorage.getItem(storageKey(p, l)) ?? "null");
    if (
      !x ||
      !Object.hasOwn(intentions, x.intent) ||
      ![1, 2, 3, 4, 5].includes(x.target) ||
      !Array.isArray(x.locked)
    )
      return d;
    return {
      ...d,
      target: x.target,
      richness: [1, 2, 3, 4, 5].includes(x.richness) ? x.richness : 0,
      tolerance: [3, 6, 9].includes(x.tolerance) ? x.tolerance : 0,
      tuneRewards: x.tuneRewards === true,
      intent: x.intent,
      lockBudget: x.lockBudget === true,
      duration: [1, 2, 3, 4, 5].includes(x.duration) ? x.duration : 0,
      focus: l.allowedPlants.includes(x.focus) ? x.focus : d.focus,
      locked: l.waves.map((w) => w.id).filter((id) => x.locked.includes(id)),
    };
  } catch {
    return d;
  }
}
export function useCalibration(
  project: GameProject,
  level: LevelDefinition,
  open: boolean,
  active: boolean,
  valid: boolean,
) {
  const [pref, setPref] = useState(() => restore(project, level));
  const [trials, setTrials] = useState(1);
  const [measured, setMeasured] = useState<{
    key: string;
    focus: string;
    rows: Trial[];
  } | null>(null);
  const [options, setOptions] = useState<Tested[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [playing, setPlaying] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [progress, setProgress] = useState("");
  const previous = useRef(level);
  const accepted = useRef("");
  const appliedPair = useRef<string[]>([]);
  const job = useRef("");
  const enabled = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const revision = useMemo(
    () =>
      JSON.stringify([
        level,
        project.balance,
        project.logic,
        project.combat,
        project.presentation,
        project.campaign?.steps,
      ]),
    [project, level],
  );
  const preview = useMemo(() => previewDifficulty(project, level), [revision]);
  const focus = pref.intent === "discovery" ? pref.focus : "";
  const rows =
    measured?.key === revision
      ? measured.rows.filter(
          (r) =>
            !["specialist", "without"].includes(r.profile) ||
            measured.focus === focus,
        )
      : [];
  const report = rows.length ? assess(level, rows, pref) : null;
  const ranked = rank(options, pref);

  function cancel() {
    clearTimeout(timer.current);
    const old = job.current;
    job.current = "";
    if (old) void gameAPI.stopCalibration(old).catch(() => {});
  }
  function stop() {
    cancel();
    setStatus("");
    setProgress("");
  }
  function change(patch: Partial<Preferences>) {
    stop();
    setError("");
    setOptions([]);
    setPref((old) => ({ ...old, ...patch }));
  }
  useEffect(() => {
    try {
      const { scope, enemies, ...stored } = pref;
      localStorage.setItem(storageKey(project, level), JSON.stringify(stored));
    } catch {
      /* Preferences remain usable when local storage is unavailable. */
    }
  }, [pref]);
  useEffect(
    () =>
      gameAPI.onCalibrationProgress((event) => {
        if (event.id === job.current)
          setProgress(event.count + " / " + event.total + " combats");
      }),
    [],
  );
  useEffect(() => {
    const before = previous.current;
    previous.current = level;
    if (before === level) return;
    const waveChanges = level.waves.filter((w) => {
      const old = before.waves.find((x) => x.id === w.id);
      return !old || JSON.stringify(old) !== JSON.stringify(w);
    });
    const previousWave = JSON.stringify([before.waves, before.startingEnergy]);
    const currentWave = JSON.stringify([level.waves, level.startingEnergy]);
    const applied =
      accepted.current === JSON.stringify(level.waves) ||
      (appliedPair.current.includes(previousWave) &&
        appliedPair.current.includes(currentWave));
    accepted.current = "";
    const sameMode = before.objective.type === level.objective.type;
    const locked = level.waves
      .filter(
        (w) =>
          pref.locked.includes(w.id) ||
          (!applied && sameMode && waveChanges.includes(w)),
      )
      .map((w) => w.id);
    setPref((current) => ({
      ...current,
      locked,
      scope: level.waves.some(
        (w) => w.id === current.scope && !locked.includes(w.id),
      )
        ? current.scope
        : "",
      lockBudget:
        current.lockBudget ||
        (!applied && before.startingEnergy !== level.startingEnergy),
      focus: level.allowedPlants.includes(current.focus)
        ? current.focus
        : (level.allowedPlants[0] ?? ""),
      enemies:
        JSON.stringify(roster(before)) === JSON.stringify(roster(level))
          ? current.enemies
          : roster(level),
    }));
  }, [revision]);

  useEffect(() => {
    stop();
    setError("");
    setOptions([]);
    return cancel;
  }, [revision, active]);
  useEffect(() => {
    if (open) enabled.current = true;
    if (
      !active ||
      !valid ||
      !enabled.current ||
      measured?.key === revision ||
      job.current
    )
      return;
    timer.current = setTimeout(() => void run(false, true), 1100);
    return () => clearTimeout(timer.current);
  }, [revision, open, active, valid, focus]);
  // The run token owns every asynchronous update, including candidate validation.
  async function run(generate: boolean, automatic = false) {
    cancel();
    const id = crypto.randomUUID();
    job.current = id;
    setAutomatic(automatic);
    setError("");
    setProgress("");
    if (generate) setOptions([]);
    try {
      const variants = generate ? propose(project, level, pref) : [];
      const batch: Candidate[] = [
        { level, name: "Niveau actuel" },
        ...variants,
      ];
      const observed: (number | null)[] = [];
      const tested: Tested[] = [];
      for (const [i, c] of batch.entries()) {
        if (job.current !== id) return;
        setStatus(
          automatic
            ? "Simulation en cours"
            : c.name + (generate ? " · " + (i + 1) + " / " + batch.length : ""),
        );
        setProgress("");
        const result = await gameAPI.calibrate(
          i === 0 ? project : withLevel(project, c.level),
          level.id,
          {
            id,
            automatic,
            quick: automatic,
            tactical: !automatic && i === 0 ? "include" : undefined,
            trials: automatic ? 1 : trials,
            focus,
          },
        );
        if (job.current !== id) return;
        if (!result) {
          setError(
            automatic
              ? "Lance « Analyser » pour configurer Godot."
              : "Analyse interrompue.",
          );
          return;
        }
        if (i === 0) {
          setMeasured({ key: revision, focus, rows: result });
          if (generate && (pref.richness || pref.tolerance)) {
            const feedback = assess(level, result, pref).tactics;
            // Use observed passive wins and late failures before simulating the shortlist.
            const adjusted = propose(project, level, pref, 1, feedback);
            batch.splice(1, variants.length, ...adjusted);
          }
        } else {
          tested.push({ ...c, results: result });
          setOptions([...tested]);
          observed.push(assess(c.level, result, pref).tier);
          // Use the last search slot to correct consistent misses on the first two trials.
          if (
            i === 2 &&
            batch.length === 4 &&
            !observed.includes(pref.target)
          ) {
            const factor = observed.every((x) => x !== null && x > pref.target)
              ? 0.67
              : observed.every((x) => x !== null && x < pref.target)
                ? 2.15
                : 1;
            if (factor !== 1) {
              const replacement = propose(project, level, pref, factor).at(-1);
              if (replacement)
                batch[3] = {
                  ...replacement,
                  name:
                    factor > 1 ? "Pression renforcée" : "Progression adoucie",
                };
            }
          }
        }
      }
      // Only finalists get the extra snapshot replays. Preserve every original
      // result, including the fixed opening's actual loss after a successful rescue.
      const finalists = rank(tested, pref)
        .filter((x) => x.report.tier !== null)
        .slice(0, 2);
      for (const [i, c] of finalists.entries()) {
        if (job.current !== id) return;
        setStatus(
          "Choix tactiques · " +
            c.name +
            " · " +
            (i + 1) +
            " / " +
            finalists.length,
        );
        setProgress("");
        const detail = await gameAPI.calibrate(
          withLevel(project, c.level),
          level.id,
          {
            id,
            automatic: false,
            quick: false,
            trials,
            focus: "",
            tactical: "only",
          },
        );
        if (job.current !== id) return;
        if (!detail) throw Error("Comparaison tactique interrompue.");
        const index = tested.findIndex((x) => x.level === c.level);
        const results = c.results.map((row) => {
          if (row.profile !== "fixed") return row;
          const replay = detail.find((x) => x.seed === row.seed);
          if (
            !replay?.probes ||
            replay.outcome !== row.outcome ||
            replay.seconds !== row.seconds
          )
            throw Error(
              "Le combat de référence a changé. Relance le calibrage.",
            );
          return { ...row, probes: replay.probes };
        });
        tested[index] = { ...tested[index], results };
        setOptions([...tested]);
      }
    } catch (e) {
      if (job.current === id)
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (job.current === id) {
        job.current = "";
        setStatus("");
        setProgress("");
      }
    }
  }
  async function play(c: Candidate) {
    setPlaying(true);
    setError("");
    try {
      await gameAPI.playLevel(withLevel(project, c.level), level.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPlaying(false);
    }
  }
  function accept(c: Tested, apply: (l: LevelDefinition) => boolean) {
    stop();
    if (!apply(c.level)) return;
    appliedPair.current = [level, c.level].map((l) =>
      JSON.stringify([l.waves, l.startingEnergy]),
    );
    accepted.current = JSON.stringify(c.level.waves);
    setMeasured({
      focus,
      key: JSON.stringify([
        c.level,
        project.balance,
        project.logic,
        project.combat,
        project.presentation,
        project.campaign?.steps,
      ]),
      rows: c.results,
    });
    setOptions([]);
  }
  return {
    pref,
    change,
    trials,
    setTrials: (n: number) => {
      stop();
      setOptions([]);
      setTrials(n);
    },
    rows,
    report,
    preview,
    ranked,
    error,
    status,
    progress,
    run,
    stop,
    accept,
    play,
    playing,
    automatic,
    stale: !!measured && !rows.length,
  };
}
