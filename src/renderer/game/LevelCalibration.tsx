import React, { useState } from "react";
import { producedEnemies } from "../../shared/game/enemyRules.js";
import {
  levelPosition,
  patchProjectLevel,
} from "../../shared/game/levelManagement.js";
import {
  intentions,
  tiers,
  policies,
  scripted,
  patchFor,
  roster,
  type Intent,
  type Trial,
} from "../../shared/game/calibration.js";
import {
  plantChoices,
  OBJECTIVE_LABELS,
  DEFAULT_WAVE_SEED_REWARD,
  totalEnemies,
  type GameProject,
  type LevelDefinition,
} from "../../shared/game/types.js";
import { useCalibration } from "./useCalibration.js";
import { TacticalReport } from "./TacticalReport.js";
import "./levelCalibration.css";

interface Props {
  project: GameProject;
  level: LevelDefinition;
  open: boolean;
  active: boolean;
  valid: boolean;
  show: () => void;
  update: (patch: Partial<LevelDefinition>) => void;
  apply: (edit: (p: GameProject) => void, label: string) => boolean;
}
const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
const tierLabel = (n: number | null) => (n ? tiers[n - 1] : "À vérifier");
const hints: Record<Intent, string> = {
  free: "Compare plusieurs rythmes en privilégiant la cible.",
  anticipation: "Favorise une préparation qui tient sans renfort tardif.",
  discovery: "Compare la plante choisie avec une stratégie qui s’en prive.",
  reaction: "Favorise les décisions prises après les premières plantations.",
  respite:
    "Privilégie une victoire avec peu de pertes malgré une réponse tardive.",
};

function Results({ rows, levelSize }: { rows: Trial[]; levelSize: number }) {
  const wins = rows.filter((r) => r.outcome === "won");
  return (
    <div className="lc-results">
      <div className="lc-row">
        <strong>Stratégies simulées</strong>
        <small>Victoires · sans perte · durée moyenne</small>
      </div>
      {Object.entries(policies).map(([id, label]) => {
        const group = rows.filter((r) => r.profile === id);
        if (!group.length) return null;
        const done = group.filter((r) => r.outcome !== "timeout");
        const victories = done.filter((r) => r.outcome === "won");
        return (
          <div key={id} className="lc-trial">
            <span>{label}</span>
            <progress
              value={victories.length}
              max={Math.max(1, done.length)}
              aria-label={label}
            />
            <strong>
              {done.length ? victories.length + "/" + done.length : "—"}
            </strong>
            <span>{victories.filter((r) => !r.lost).length} sans perte</span>
            <span>
              {done.length
                ? Math.round(
                    done.reduce((s, x) => s + x.seconds, 0) / done.length,
                  ) + " s"
                : "Limite"}
            </span>
          </div>
        );
      })}
      <small>
        Victoires sans Pluie · {wins.filter((r) => !r.rain).length}/
        {rows.length}. Victoires avec toutes les plantes ·{" "}
        {wins.filter((r) => r.used.length === levelSize).length}/{rows.length}.
        Hors tutoriel et durée des films.
      </small>
      <details>
        <summary>Détail des combats</summary>
        {rows.map((r) => (
          <div className="lc-detail" key={r.profile + r.seed}>
            <strong>
              {policies[r.profile]} · tirage {r.seed}
            </strong>
            <span>
              {r.outcome === "won"
                ? "Victoire"
                : r.outcome === "timeout"
                  ? "Limite atteinte"
                  : r.cause === "target"
                    ? "Cible perdue"
                    : r.cause === "breach"
                      ? "Refuge atteint"
                      : "Défaite"}{" "}
              · {r.seconds} s · vague {r.wave}
            </span>
            <span>
              Plantations · {r.planted}　Pertes · {r.lost}　Dernière action à{" "}
              {r.lastAction} s. Ennemis observés · {r.seen}　Éliminations ·{" "}
              {r.kills}
            </span>
            {r.captures.some((t) => t >= 0) && (
              <span>
                Captures par allée (s) ·{" "}
                {r.captures.map((t) => (t < 0 ? "—" : t)).join(" / ")}
              </span>
            )}
          </div>
        ))}
      </details>
    </div>
  );
}

export function LevelCalibration({
  project,
  level,
  open,
  active,
  valid,
  show,
  update,
  apply,
}: Props) {
  const c = useCalibration(project, level, open, active, valid);
  const { pref, preview, report, change } = c;
  const [unprotect, setUnprotect] = useState(false);
  const tutorial =
    levelPosition(project, level.id).number === 1 &&
    level.objective.type === "defend";
  const guard = tutorial && !unprotect;
  const busy = !!c.status;
  const locked = scripted(level);
  const kind = level.objective.type;
  const tier = report?.tier ?? null;
  const label = !report
    ? "Difficulté"
    : report.stability === "limited"
      ? "Simulation provisoire"
      : report.stability === "variable"
        ? "Simulation variable"
        : "Simulation";
  const opening = preview.early +
    (preview.early === 1 ? " arrivée prévue" : " arrivées prévues") +
    " en 20 s au début de la première vague";
  const enemies = project.balance.enemies.filter(
    (e) =>
      (!e.archived || roster(level).includes(e.id)) &&
      (!e.rules?.pushing || kind === "repel_boss") &&
      e.id !== level.invasiveFoci?.focusEnemyId,
  );
  const indirect = producedEnemies(project.balance.enemies, [
    ...pref.enemies,
    ...(level.invasiveFoci
      ? [
          level.invasiveFoci.reinforcementEnemyId,
          level.invasiveFoci.focusEnemyId ?? "plaque",
        ]
      : []),
  ])
    .filter((id) => !pref.enemies.includes(id))
    .map((id) => project.balance.enemies.find((e) => e.id === id)?.name);
  const notices = [...(report?.notices ?? []), ...preview.notices];
  const warnings = notices.filter((n) => n.tone === "warning");
  const metric = report ? tierLabel(tier) : c.stale ? "À réévaluer" : "À mesurer";
  const count = report?.bySeed.length ?? 0;
  const confidence = !report
    ? "Pression initiale · " + opening
    : count === 1
      ? "1 tirage · à confirmer sur 3 ou 12 tirages"
      : count + " tirages" + (report.stability === "stable"
        ? " · même palier à chaque tirage"
        : report.stability === "variable" ? " · palier variable" : "");
  const delta =
    tier === null
      ? ""
      : tier === pref.target
        ? "Au palier visé"
        : tier > pref.target
          ? "Au-dessus de la cible"
          : "Sous la cible";
  if (!open)
    return (
      <aside className="lc-compact" aria-label="Résumé du calibrage">
        <button onClick={show}>
          Cible · {tierLabel(pref.target)}　◆ {label} · {metric}
        </button>
        <span>
          {busy
            ? c.status + " " + c.progress
            : !valid
              ? "Configuration à corriger"
              : (warnings[0]?.text ??
                (report ? confidence : opening))}
        </span>
        {busy && <button onClick={c.stop}>Arrêter</button>}
      </aside>
    );
  return (
    <section className="lc" aria-label="Calibrage du niveau">
      <div className="lc-row">
        <div>
          <div className="gd-kicker">{OBJECTIVE_LABELS[kind]}</div>
          <h2>Calibrage du combat</h2>
        </div>
        <small>
          {level.waves.length} {level.waves.length > 1 ? "vagues" : "vague"} ·{" "}
          {totalEnemies(level)} ennemis prévus · {level.startingEnergy} graines
        </small>
      </div>
      <div className="lc-layout">
        <div className="lc-controls">
          <div className="lc-row">
            <label htmlFor="lc-target">
              ● Cible · <strong>{tierLabel(pref.target)}</strong>
            </label>
            <span className="lc-estimate">
              ◆ {label} · <strong>{metric}</strong>
            </span>
          </div>
          <div className="lc-axis">
            <input
              id="lc-target"
              type="range"
              min="1"
              max="5"
              step="1"
              aria-label="Difficulté cible"
              aria-valuetext={tierLabel(pref.target)}
              value={pref.target}
              onChange={(e) => change({ target: Number(e.target.value) })}
            />
            {tier !== null && (
              <div aria-hidden="true">
                <i style={{ left: (tier - 1) * 25 + "%" }} />
              </div>
            )}
          </div>
          <div className="lc-row lc-labels">
            <span>Découverte</span>
            <span>Standard</span>
            <span>Expert</span>
          </div>
          <small className="lc-gap">
            {delta && delta + " · "}{confidence}
          </small>
          <div className="lc-grid">
            <label>
              Intention de gameplay
              <select
                value={pref.intent}
                onChange={(e) => change({ intent: e.target.value as Intent })}
              >
                {Object.entries(intentions).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Durée visée
              <select
                value={pref.duration}
                onChange={(e) => change({ duration: Number(e.target.value) })}
              >
                <option value="0">Automatique</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} min
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>{hints[pref.intent]}</small>
          <div className="lc-grid">
            <label>
              Richesse tactique cible
              <select
                value={pref.richness}
                onChange={(e) => change({ richness: Number(e.target.value) })}
              >
                <option value="0">Libre</option>
                <option value="1">1 · Ouverture suffisante</option>
                <option value="2">2 · Renfort occasionnel</option>
                <option value="3">3 · Choix réguliers</option>
                <option value="4">4 · Réponses variées</option>
                <option value="5">5 · Adaptation constante</option>
              </select>
            </label>
            <label>
              Retard toléré
              <select
                value={pref.tolerance}
                onChange={(e) => change({ tolerance: Number(e.target.value) })}
              >
                <option value="0">Libre</option>
                {[3, 6, 9].map((n) => (
                  <option key={n} value={n}>
                    Au moins {n} secondes
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>
            Le palier de difficulté reste prioritaire. Les choix et le temps de
            réaction départagent les meilleures variantes.
          </small>
          {(pref.richness > 0 || pref.tolerance > 0) && (
            <label className="lc-tutorial">
              <input
                type="checkbox"
                checked={pref.tuneRewards}
                onChange={(e) => change({ tuneRewards: e.target.checked })}
              />
              Ajuster aussi les graines entre les vagues libres
            </label>
          )}
          {pref.intent === "discovery" && (
            <label className="lc-field">
              Plante à découvrir
              <select
                value={pref.focus}
                onChange={(e) => change({ focus: e.target.value })}
              >
                {project.balance.plants
                  .filter((p) => level.allowedPlants.includes(p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <details>
            <summary>
              Plantes autorisées · {level.allowedPlants.length}
              <span className="lc-team">
                {" — "}
                {project.balance.plants
                  .filter((p) => level.allowedPlants.includes(p.id))
                  .map((p) => p.name)
                  .join(" · ")}
              </span>
            </summary>
            <small>Ce choix modifie directement la liste du niveau.</small>
            <div className="lc-checks">
              {plantChoices(project.balance.plants, level.allowedPlants).map((p) => (
                <label key={p.id}>
                  <input
                    type="checkbox"
                    checked={level.allowedPlants.includes(p.id)}
                    disabled={
                      level.allowedPlants.length === 1 &&
                      level.allowedPlants.includes(p.id)
                    }
                    onChange={() =>
                      update({
                        allowedPlants: toggle(level.allowedPlants, p.id),
                      })
                    }
                  />
                  {p.name}{p.archived && " (archivée)"} · {p.cost}
                </label>
              ))}
            </div>
          </details>
          <details open>
            <summary>Ennemis à programmer · {pref.enemies.length}</summary>
            <div className="lc-checks">
              {enemies.map((e) => (
                <label key={e.id}>
                  <input
                    type="checkbox"
                    checked={pref.enemies.includes(e.id)}
                    disabled={!!e.rules?.pushing && pref.enemies.includes(e.id)}
                    onChange={() =>
                      change({ enemies: toggle(pref.enemies, e.id) })
                    }
                  />
                  {e.name}
                </label>
              ))}
            </div>
            {!!indirect.length && (
              <small>
                Liés aux objectifs ou aux renforts · {indirect.join(", ")}
              </small>
            )}
          </details>
          <details>
            <summary>
              Portée et verrous · {new Set([...locked, ...pref.locked]).size}{" "}
              sur {level.waves.length}
            </summary>
            <small>
              Les vagues retouchées sont verrouillées automatiquement. Les
              événements conservent leurs vagues.
            </small>
            <div className="lc-checks">
              <label>
                <input
                  type="checkbox"
                  checked={pref.lockBudget || !!pref.scope}
                  disabled={!!pref.scope}
                  onChange={() => change({ lockBudget: !pref.lockBudget })}
                />
                Graines initiales
              </label>
              {level.waves.map((w, i) => (
                <label key={w.id}>
                  <input
                    type="checkbox"
                    checked={
                      locked.includes(w.id) || pref.locked.includes(w.id)
                    }
                    disabled={locked.includes(w.id)}
                    onChange={() =>
                      change({
                        locked: toggle(pref.locked, w.id),
                        scope: pref.scope === w.id ? "" : pref.scope,
                      })
                    }
                  />
                  Vague {i + 1}
                  {locked.includes(w.id) ? " · événement" : ""}
                </label>
              ))}
            </div>
            <label className="lc-field">
              Recalibrer
              <select
                value={pref.scope}
                onChange={(e) => change({ scope: e.target.value })}
              >
                <option value="">Toutes les vagues libres</option>
                {level.waves.map((w, i) => (
                  <option
                    value={w.id}
                    key={w.id}
                    disabled={
                      locked.includes(w.id) || pref.locked.includes(w.id)
                    }
                  >
                    Vague {i + 1} uniquement
                  </option>
                ))}
              </select>
            </label>
          </details>
          {!valid && (
            <div role="alert">
              Corrige les erreurs du projet avant de simuler.
            </div>
          )}
          {c.error && <div role="alert">{c.error}</div>}
          <div className="lc-actions">
            <label>
              Essais par stratégie
              <select
                value={c.trials}
                disabled={busy && !c.automatic}
                onChange={(e) => c.setTrials(Number(e.target.value))}
              >
                <option value={1}>1 · rapide</option>
                <option value={3}>3 · comparaison</option>
                <option value={12}>12 · approfondi</option>
              </select>
            </label>
            <button
              disabled={!valid || (busy && !c.automatic) || c.playing}
              onClick={() => void c.run(false)}
            >
              Analyser
            </button>
            <button
              className="lc-primary"
              disabled={
                !valid ||
                (busy && !c.automatic) ||
                c.playing ||
                guard ||
                !pref.enemies.length
              }
              onClick={() => void c.run(true)}
            >
              Calibrer automatiquement
            </button>
          </div>
          <div className="lc-row" role="status">
            {busy ? (
              <>
                <span>
                  {c.status} · {c.progress || "Préparation"}
                </span>
                <button onClick={c.stop}>Arrêter</button>
              </>
            ) : (
              <small>
                {guard
                  ? "Tutoriel protégé. L’analyse concerne le combat seul."
                  : "Les simulations utilisent une copie du brouillon. Aucune publication."}
              </small>
            )}
          </div>
          {tutorial && (
            <label className="lc-tutorial">
              <input
                type="checkbox"
                checked={unprotect}
                onChange={() => setUnprotect(!unprotect)}
              />
              Autoriser le calibrage du premier niveau, hors tutoriel
            </label>
          )}
        </div>
        <div className="lc-diagnostic">
          <div className="lc-row">
            <strong>Diagnostic du niveau actuel</strong>
            <small>
              {report ? c.rows.length + " combats" : "Pression prévue"}
            </small>
          </div>
          {report ? (
            <>
              <p>
                Victoires des stratégies principales ·{" "}
                {report.total
                  ? report.wins + "/" + report.total
                  : "aucun combat terminé"}
                {report.wins ? " · " + report.seconds + " s par victoire" : ""}
              </p>
              <small>
                {count > 1 && report.bySeed.map(({ seed, tier }) => (
                  <span key={seed}>Tirage {seed} · {tierLabel(tier)}　</span>
                ))}
                Ces stratégies automatisées ne mesurent pas la difficulté
                ressentie par les joueurs.
              </small>
              <div className="lc-metrics">
                {report.metrics.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </div>
              <TacticalReport
                result={report.tactics}
                pref={pref}
                project={project}
              />
              <Results levelSize={level.allowedPlants.length} rows={c.rows} />
            </>
          ) : (
            <p>
              {c.stale && "Le combat a changé. La mesure précédente est périmée. "}
              {opening}.
              {preview.peak > 0 && " Pic imposé sur une même allée au début d’une vague · " +
                preview.peak + " en 20 s (vague " + preview.peakWave +
                ", allée " + preview.peakLane + ")."}
              {" "}Le palier dépend des combats simulés dans Godot.
            </p>
          )}
          {notices.length > 0 && (
            <div className="lc-notices">
              {[...notices]
                .sort(
                  (a, b) =>
                    Number(b.tone === "warning") - Number(a.tone === "warning"),
                )
                .map((n, i) => (
                  <div className={n.tone} key={i}>
                    <strong>
                      {n.tone === "warning" ? "Attention" : "Info"}
                    </strong>{" "}
                    · {n.text}
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
      {c.ranked.length > 0 && (
        <div className="lc-comparison">
          <h2>Propositions testées</h2>
          {pref.intent === "discovery" &&
            !busy &&
            !c.ranked.some((x) => x.report.discoveryBenefit) && (
              <div role="status" className="lc-caution">
                L’intérêt de la plante choisie reste à démontrer. Même au palier
                visé, vérifie son rôle en jouant une proposition.
              </div>
            )}
          <p>
            Le Studio compare les choix tactiques des deux meilleures variantes
            jouables. « Appliquer » modifie le brouillon en une opération
            annulable.
          </p>
          {!busy &&
            pref.richness > 0 &&
            !c.ranked.some(
              (x) =>
                x.report.tier === pref.target &&
                x.report.tactics?.rating === pref.richness,
            ) && (
              <p>
                Aucune proposition ne confirme à la fois la difficulté et la
                richesse visées.
              </p>
            )}
          {!busy && !c.ranked.some((x) => x.report.tier === pref.target) && (
            <p>
              Aucune variante testée n’atteint exactement la cible. Compare les
              écarts ou libère un réglage.
            </p>
          )}
          <div className="lc-candidates">
            {c.ranked.map(({ report: r, ...x }, i) => (
              <article key={x.name}>
                <div className="gd-kicker">
                  {r.tier === pref.target
                    ? "Palier visé"
                    : r.tier
                      ? "Écart à examiner"
                      : "Résultat incomplet"}{" "}
                  · {tierLabel(r.tier)}
                </div>
                <h3>{x.name}</h3>
                {r.stability === "limited" && <small>1 tirage · à confirmer</small>}
                {r.stability === "variable" && <small>Palier variable selon les tirages</small>}
                <div>
                  {r.total
                    ? "Victoires · " + r.wins + "/" + r.total
                    : "Aucun combat terminé"}{" "}
                  {r.wins ? "· " + r.seconds + " s" : ""}
                </div>
                <small>
                  {level.startingEnergy} → {x.level.startingEnergy} graines ·{" "}
                  {totalEnemies(level)} → {totalEnemies(x.level)} ennemis
                </small>
                {x.level.invasiveFoci && (
                  <small>
                    Renforts toutes les {x.level.invasiveFoci.interval} s
                  </small>
                )}
                {r.metrics.slice(0, 2).map((m) => (
                  <small key={m}>{m}</small>
                ))}
                {x.level.waves.map(
                  (w, j) =>
                    w.seedReward !== level.waves[j]?.seedReward &&
                    level.waves[j] && (
                      <small key={w.id}>
                        Après la vague {j + 1} ·{" "}
                        {level.waves[j].seedReward ?? DEFAULT_WAVE_SEED_REWARD}{" "}
                        → {w.seedReward} graines
                      </small>
                    ),
                )}
                <TacticalReport
                  compact
                  result={r.tactics}
                  pref={pref}
                  project={project}
                />
                {[...r.notices]
                  .sort(
                    (a, b) =>
                      Number(b.tone === "warning") -
                      Number(a.tone === "warning"),
                  )
                  .slice(0, 2)
                  .map((n, j) => (
                    <p key={j}>{n.text}</p>
                  ))}
                <details>
                  <summary>Vagues et stratégies</summary>
                  {x.level.waves.map((w, j) => (
                    <div key={w.id} className="lc-detail">
                      <b>Vague {j + 1}</b>
                      {w.groups.map((g) => (
                        <span key={g.id}>
                          {g.count} ×{" "}
                          {
                            project.balance.enemies.find(
                              (e) => e.id === g.enemyId,
                            )?.name
                          }{" "}
                          ·{" "}
                          {g.lane < 0
                            ? (g.placement ? "zone de placement" : "aléatoire équilibré")
                            : "allée " + (g.lane + 1)}{" "}
                          ·{" "}
                          {kind === "occupied_board"
                            ? "colonne " + ((g.placement?.colMin ?? 0) + 1)
                            : g.start +
                              " s" +
                              (g.count > 1
                                ? " puis toutes les " + g.interval + " s"
                                : "")}
                        </span>
                      ))}
                    </div>
                  ))}
                  <Results
                    levelSize={level.allowedPlants.length}
                    rows={x.results}
                  />
                </details>
                <div className="lc-actions">
                  <button disabled={c.playing} onClick={() => void c.play(x)}>
                    Jouer
                  </button>
                  <button
                    className={
                      i === 0 && r.tier === pref.target ? "lc-primary" : ""
                    }
                    disabled={guard || busy || c.playing || !r.tier || !valid}
                    onClick={() =>
                      c.accept(x, (l) =>
                        apply(
                          (p) => patchProjectLevel(p, level.id, patchFor(l)),
                          "Calibrer le niveau · " + x.name,
                        ),
                      )
                    }
                  >
                    Appliquer
                  </button>
                </div>
              </article>
            ))}
          </div>
          <button disabled={busy} onClick={() => change({})}>
            Écarter les propositions
          </button>
        </div>
      )}
    </section>
  );
}
