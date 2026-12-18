import React from "react";
import type { Preferences } from "../../shared/game/calibration.js";
import type { GameProject } from "../../shared/game/types.js";
import {
  delayStep,
  type Strategy,
  type TacticalResult,
} from "../../shared/game/tacticalAnalysis.js";

const outcomes = {
  held: "Défense réussie",
  lost: "Échec",
  unavailable: "Indisponible",
  timeout: "Limite atteinte",
};
const point = (n: number) =>
  n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
export function TacticalReport({
  result: t,
  pref,
  project,
  compact = false,
}: {
  result: TacticalResult | null;
  pref: Preferences;
  project: GameProject;
  compact?: boolean;
}) {
  if (!t)
    return (
      <small>
        {compact
          ? "Tactique non évaluée"
          : "Lance « Analyser » pour comparer les choix tactiques."}
      </small>
    );
  const plant = (id: string) =>
    project.balance.plants.find((p) => p.id === id)?.name ?? id;
  const describe = (s: Strategy) =>
    s.moves.length
      ? s.moves
          .map(([id, row]) => plant(id) + " en allée " + (row + 1))
          .join(" + ")
      : "Aucun renfort";
  const urgent = t.waves.find(
    (w) => w.count && w.decisions === 0 && w.passive === 0,
  );
  const easy = t.waves.find((w) => w.count && w.passive === w.count);
  const tight = t.samples.find(
    (p) =>
      pref.tolerance &&
      p.timed >= 0 &&
      p.delays.slice(0, pref.tolerance / delayStep).includes("lost"),
  );
  const advice = urgent
    ? "Vague " +
      urgent.wave +
      " · Aucun renfort testé ne sauve cette vague. Espace les arrivées ou augmente la réserve."
    : tight
      ? "Vague " +
        tight.wave +
        " · Le renfort le moins cher arrive trop tard. Décale le groupe suivant."
      : t.dominant?.moves.length
        ? "Le même renfort suffit face aux différentes menaces testées. Varie les allées ou réduis la réserve."
        : easy && pref.richness > 1
          ? "Vague " +
            easy.wave +
            " · L’ouverture suffit. Essaie une attaque groupée sur une autre allée."
          : t.decisions && !t.free
            ? "Une seule réponse a tenu dans chaque situation décisive. Essaie une réserve légèrement supérieure."
            : "";
  return (
    <section className="lc-tactics" aria-label="Bilan tactique">
      <div className="lc-row">
        <strong>Richesse tactique</strong>
        <span className="lc-score">
          {t.rating ? t.rating + "/5" : "À vérifier"}
          {pref.richness > 0 && " · cible " + pref.richness + "/5"}
        </span>
      </div>
      {t.total > 0 ? (
        <>
          <div className="lc-tactic-stats">
            <span>
              Choix décisifs{" "}
              <b>
                {t.decisions}/{t.total}
              </b>
            </span>
            <span>
              Plusieurs solutions{" "}
              <b>{t.decisions ? t.free + "/" + t.decisions : "—"}</b>
            </span>
            <span>
              Retard toléré{" "}
              <b>
                {t.minDelay === null
                  ? "Non mesuré"
                  : t.minDelay === 0
                    ? "< 3 s"
                    : "≥ " + t.minDelay + " s"}
              </b>
            </span>
          </div>
          {!!pref.tolerance && !!t.decisions && (
            <small>
              Objectif de {pref.tolerance} s confirmé dans{" "}
              {t.delayCounts[pref.tolerance / delayStep - 1]}/{t.decisions}{" "}
              situations décisives.
            </small>
          )}
          {t.dominant && (
            <div className="lc-highlight">
              Stratégie dominante observée · {describe(t.dominant)} sur{" "}
              {t.contexts} configurations de menace.
            </div>
          )}
        </>
      ) : (
        <small>
          Aucune situation comparable. Vérifie le temps disponible, les cases
          libres et les graines.
        </small>
      )}
      {advice && <div className="lc-hint">{advice}</div>}
      {!!t.unsolved && (
        <small>
          Sans solution trouvée · {t.unsolved}/{t.total}
        </small>
      )}
      {(!!t.ignored || t.limited) && (
        <small>
          Mesures partielles · {t.ignored} situation(s) écartée(s).
          {t.limited && " Certains essais ont atteint la limite de temps."}
        </small>
      )}
      <details>
        <summary>Décisions par vague et rôle des plantes</summary>
        <small>
          Jusqu’à quatre vagues par tirage. Après l’ouverture simple, on attend.
          Si la vague échoue, les renforts repartent du même état. Le moins cher
          qui tient sert à poursuivre l’essai et à tester le retard par pas de 3
          s.
        </small>
        <div className="lc-detail">
          {t.waves.map((w) => (
            <span key={w.wave}>
              Vague {w.wave} ·{" "}
              {w.count
                ? w.passive +
                  "/" +
                  w.count +
                  " sans renfort · " +
                  w.decisions +
                  "/" +
                  w.count +
                  " avec choix décisif"
                : "Mesure indisponible"}
            </span>
          ))}
        </div>
        <div className="lc-detail">
          <strong>Rôle dans les renforts</strong>
          {t.utility.map((u) => (
            <span key={u.id}>
              {plant(u.id)} ·{" "}
              {u.tested
                ? u.effective +
                  "/" +
                  u.tested +
                  " situations sauvées avec cette plante" +
                  (u.unique
                    ? " · indispensable dans " +
                      u.unique +
                      " cas parmi les plans testés"
                    : "")
                : "Aucun renfort comparable"}
            </span>
          ))}
          <small>
            Ces observations incluent les associations de plantes. Utilise «
            Découverte » pour isoler l’effet d’une espèce.
          </small>
        </div>
        {t.samples.map((p) => (
          <details key={p.seed + "-" + p.wave}>
            <summary>
              Vague {p.wave} · tirage {p.seed} · {point(p.at)} s · {p.energy}{" "}
              graines
            </summary>
            <small>Ennemis visibles par allée · {p.pressure.join(" / ")}</small>
            {!p.plans.length && <small>État non restauré.</small>}
            {p.plans.map((s, i) => (
              <div key={i} className="lc-detail">
                <span>
                  {describe(s)}
                  {s.cost ? " · " + s.cost + " graines" : ""} ·{" "}
                  {outcomes[s.outcome]}
                </span>
                {i === p.timed && (
                  <small>
                    {p.delays
                      .map(
                        (o, j) =>
                          "+" + (j + 1) * delayStep + " s · " + outcomes[o],
                      )
                      .join(" / ")}
                  </small>
                )}
              </div>
            ))}
          </details>
        ))}
        <small>
          La note augmente quand il faut intervenir, choisir entre plusieurs
          réponses et changer de plan. Une réponse commune aux menaces comparées
          plafonne la note à 2/5. Les simulations ne prédisent pas la réussite
          humaine.
        </small>
      </details>
    </section>
  );
}
