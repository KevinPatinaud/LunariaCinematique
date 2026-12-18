import {
  isConquest,
  type GameProject,
  type LevelDefinition,
} from "./types.js";
import { coreProfiles, roster, tiers, type Preferences, type Trial } from "./calibration.js";
import { analyzeTactics, goalDistance } from "./tacticalAnalysis.js";

export type Notice = { tone: "warning" | "info"; text: string };
const clamp = (x: number) => Math.min(5, Math.max(1, Math.round(x)));
const avg = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const won = (r: Trial) => r.outcome === "won";
const rate = (rs: Trial[]) => rs.filter(won).length / Math.max(1, rs.length);
const percent = (x: number) => Math.round(x * 100) + " %";
const seconds = (x: number) => Math.round(x) + " s";

// Describe scheduled arrivals only. A difficulty tier requires actual trials.
export function previewDifficulty(p: GameProject, l: LevelDefinition) {
  const notices: Notice[] = [];
  const warn = (text: string) => notices.push({ tone: "warning", text });
  const plants = p.balance.plants.filter((c) => l.allowedPlants.includes(c.id));
  const cheapest = Math.min(...plants.map((c) => c.cost));
  if (!plants.length || cheapest > l.startingEnergy)
    warn(
      "Aucune plantation possible au départ. Vérifie les graines initiales.",
    );
  let early = 0, peak = 0, peakWave = 0, peakLane = 0;
  const type = l.objective.type;
  for (const [j, w] of l.waves.entries()) {
    const lanes = [0, 0, 0, 0, 0];
    const slots = new Map<string, number>();
    let count = 0;
    for (const g of w.groups) {
      const n =
        g.start > 20
          ? 0
          : g.interval > 0
            ? Math.min(g.count, 1 + Math.floor((20 - g.start) / g.interval))
            : g.count;
      if (g.lane >= 0) lanes[g.lane] += n;
      if (g.placement) {
        const pos = g.placement;
        if (
          pos.rowMax === pos.rowMin &&
          pos.colMin === pos.colMax &&
          g.start === 0
        ) {
          const key = pos.rowMin + 1 + " / " + (pos.colMin + 1);
          slots.set(
            key,
            (slots.get(key) ?? 0) + (g.interval === 0 ? g.count : 1),
          );
        }
      }
      count += n;
    }
    if (j === 0) early = count;
    for (const [cell, n] of slots)
      if (n > 1)
        warn(
          "Vague " +
            (j + 1) +
            " · " +
            n +
            " ennemis sur la même case (allée / colonne " +
            cell +
            "). Écarte leurs positions.",
        );
    const highest = Math.max(...lanes);
    if (highest > peak) {
      peak = highest;
      peakLane = lanes.indexOf(peak) + 1;
      peakWave = j + 1;
    }
    if (highest >= 4 && type !== "occupied_board")
      warn(
        "Vague " +
          (j + 1) +
          " · " +
          highest +
          " arrivées imposées sur l’allée " +
          (lanes.indexOf(highest) + 1) +
          " en 20 s. Vérifie la marge de réaction.",
      );
  }
  if (isConquest(type))
    notices.push({
      tone: "info",
      text:
        "Les captures peuvent annuler une partie des arrivées prévues.",
    });
  if (
    l.waves.some((w) =>
      w.groups.some((g) => g.start + (g.count - 1) * g.interval > 600),
    ) &&
    !isConquest(type)
  )
    warn("Des arrivées dépassent la limite d’essai de 10 minutes.");
  return { notices, early, peak, peakLane, peakWave };
}

function summarize(l: LevelDefinition, all: Trial[], pref: Preferences) {
  const notices: Notice[] = [];
  const warn = (text: string) => notices.push({ tone: "warning", text });
  const info = (text: string) => notices.push({ tone: "info", text });
  const done = all.filter((r) => r.outcome !== "timeout");
  const by = (id: Trial["profile"]) => done.filter((r) => r.profile === id);
  const fixed = by("fixed"),
    prepared = by("prepared"),
    rookie = by("rookie"),
    reactive = by("reactive"),
    expert = by("expert");
  const main = all.filter((r) => coreProfiles.includes(r.profile));
  const core = main.filter((r) => r.outcome !== "timeout");
  const groups = new Map<number, Trial[]>();
  for (const row of main) {
    const group = groups.get(row.seed) ?? [];
    group.push(row);
    groups.set(row.seed, group);
  }
  const complete = groups.size > 0 && [...groups.values()].every(
    (group) => group.length === coreProfiles.length &&
      new Set(group.map((r) => r.profile)).size === coreProfiles.length,
  );
  if (!complete) warn("Échantillon incomplet ou dupliqué. Relance l’analyse.");
  const wins = core.filter(won),
    secondsMean = avg(wins.map((r) => r.seconds));
  const metrics: string[] = [];
  const type = l.objective.type;
  const lost = core.filter((r) => !won(r));
  const pressure = core.reduce<Trial | undefined>(
    (a, r) => (!a || a.peak < r.peak ? r : a),
    undefined,
  );
  const best = Math.max(
    rate(expert),
    rate(reactive),
    rate(prepared),
    rate(rookie),
    rate(fixed),
  );
  // Weight failed rescues more heavily than failed passive openings.
  const available = [fixed, prepared, rookie, reactive, expert];
  const weights = [0.6, 0.6, 0.9, 1.3, 1.6];
  const weight = available.reduce(
    (s, a, i) => s + (a.length ? weights[i] : 0),
    0,
  );
  let score =
    1 +
    (4 *
      available.reduce(
        (s, a, i) => s + (a.length ? (1 - rate(a)) * weights[i] : 0),
        0,
      )) /
      Math.max(1, weight);
  const captures = core.flatMap((r) => r.captures.filter((t) => t >= 0));
  const damage = core.filter((r) => r.targetHealth < 1).length;
  const meanLoss = avg(wins.map((r) => r.lost));
  switch (core.length ? type : null) {
    case "escort":
      metrics.push(
        "Pousses blessées dans " + damage + "/" + core.length + " essais",
        "Sans allié devant au moins une pousse · " +
          seconds(avg(core.map((r) => r.exposure))),
      );
      score +=
        (0.7 * damage) / Math.max(1, core.length) +
        0.4 * avg(core.map((r) => r.exposure / Math.max(1, r.seconds)));
      if (lost.some((r) => r.cause === "target"))
        warn(
          "Défaites par perte d’une pousse · " +
            lost.filter((r) => r.cause === "target").length +
            ". Espace les arrivées avant la première capture.",
        );
      if (!damage && core.length)
        info(
          "Toutes les pousses restent indemnes. Vérifie que cette marge correspond à ton intention.",
        );
      break;
    case "advance":
      score += 0.7 * (1 - captures.length / Math.max(1, 5 * core.length));
      metrics.push(
        "Allées conquises " + captures.length + " / " + 5 * core.length,
      );
      break;
    case "protect_cell": {
      const health = avg(core.map((r) => r.targetHealth));
      score += 1 - health;
      metrics.push("PV minimaux moyens de la cible " + percent(health));
      if (health < 0.5)
        warn(
          "Cible en danger. Réduis la pression sur l’allée " +
            ((l.protectedCell?.row ?? 0) + 1) +
            ".",
        );
      break;
    }
    case "invasive_foci": {
      const first = core.filter((r) => r.firstFocus >= 0);
      score += 0.7 * (1 - first.length / Math.max(1, core.length));
      metrics.push(
        "Premier foyer détruit " +
          (first.length
            ? "vers " + seconds(avg(first.map((r) => r.firstFocus)))
            : "jamais"),
      );
      if (first.length < core.length)
        warn(
          "Certains essais ne détruisent aucun foyer. Vérifie l’accès aux cases et le délai des renforts.",
        );
      break;
    }
    case "occupied_board":
      metrics.push(
        "Éliminations moyennes " + Math.round(avg(core.map((r) => r.kills))),
        "Pertes moyennes " +
          avg(core.map((r) => r.lost)).toFixed(1).replace(".", ","),
      );
      score += Math.min(1, meanLoss / 4);
      break;
    case "repel_boss":
      metrics.push(
        "Poussées interrompues en moyenne " +
          avg(core.map((r) => r.stops)).toFixed(1),
      );
      score += 0.7 * avg(core.map((r) => (r.stops === 0 ? 1 : 0)));
      if (core.some((r) => r.stops === 0))
        warn(
          "Aucune poussée interrompue dans certains essais. Vérifie les graines disponibles pour répondre au boss.",
        );
      break;
    case "defend": {
      const breaches = lost.filter((r) => r.cause === "breach");
      metrics.push("Brèches " + breaches.length + "/" + core.length);
      if (wins.length)
        metrics.push("Pertes moyennes en victoire " + meanLoss.toFixed(1).replace(".", ","));
      score += Math.min(0.8, meanLoss / 5);
      if (breaches.length) {
        const first = breaches.reduce((a, b) => a.seconds <= b.seconds ? a : b);
        const counts = new Map<number, number>();
        for (const r of breaches)
          counts.set(r.wave, (counts.get(r.wave) ?? 0) + 1);
        metrics.push(
          "Brèches par vague · " +
            [...counts].sort(([a], [b]) => a - b)
              .map(([wave, n]) => "V" + wave + " × " + n).join(" · "),
        );
        warn(
          "Brèche la plus précoce à " + seconds(first.seconds) +
            " en vague " + first.wave +
            (first.breachLane ? ", allée " + first.breachLane : "") +
            ". Vérifie la marge de réaction sur ce passage.",
        );
      }
    }
  }
  if (core.length && isConquest(type)) {
    const first = core
      .map((r) => Math.min(...r.captures.filter((t) => t >= 0)))
      .filter(Number.isFinite);
    metrics.push(
      "Première capture " +
        (first.length ? "vers " + seconds(avg(first)) : "absente"),
    );
  }
  if (pressure)
    metrics.push(
      "Pic de " +
        pressure.peak +
        " sur une allée" +
        (pressure.peak
          ? " · vague " + pressure.peakWave + ", allée " + pressure.peakLane
          : ""),
    );
  if (all.length > done.length)
    warn(
      all.length -
        done.length +
        " essais interrompus à 10 min. Ils sont exclus du calcul.",
    );
  const reversals = expert.filter((r) =>
    !won(r) && wins.some((w) => w.seed === r.seed),
  );
  if (reversals.length)
    warn(
      "Le profil expérimenté échoue alors qu’une autre stratégie gagne sur " +
      reversals.length + "/" + groups.size +
      " tirages. Compare les choix de plantation et le moment des actions.",
    );
  if (core.length && !wins.length)
    warn(
      "Aucune victoire des profils principaux. Vérifie la mission en jeu avant de la durcir.",
    );
  const easy = [...fixed, ...prepared].filter(
    (r) => won(r) && r.lastAction <= 5,
  );
  if (easy.length) {
    const text =
      "Victoires sans nouvelle action après 5 s · " +
      easy.length +
      "/" + (fixed.length + prepared.length) + " ouvertures simples ou préparées. " +
      (pref.intent === "reaction"
        ? "Décale une menace vers une autre allée."
        : "Une bonne ouverture peut suffire.");
    if (
      pref.intent === "reaction" ||
      (pref.intent === "free" && pref.target >= 3)
    )
      warn(text);
    else info(text);
  }
  const missing = roster(l).filter(
    (id) => !all.some((r) => r.kinds.includes(id)),
  );
  if (missing.length)
    warn(
      missing.length +
        " espèce(s) programmée(s) jamais observée(s). Avance leur apparition.",
    );
  const withPlant = by("specialist"),
    without = by("without");
  if (
    pref.intent === "anticipation" &&
    prepared.length &&
    rate(prepared) < rate(reactive)
  )
    warn(
      "La préparation seule réussit moins souvent que la réaction. Annonce plus tôt la menace principale.",
    );
  if (pref.intent === "respite" && rookie.some((r) => !won(r) || r.lost > 1))
    warn(
      "Le débutant subit des pertes importantes ou échoue. Espace les assauts pour offrir un répit.",
    );
  if (pref.intent === "discovery" && !withPlant.length)
    info(
      "Lance « Analyser » pour comparer la plante choisie avec une stratégie sans elle.",
    );
  const cleanRate = (rs: Trial[]) =>
    rs.filter((r) => won(r) && !r.lost).length / Math.max(1, rs.length);
  const paired = withPlant.length === groups.size &&
    without.length === groups.size &&
    [...groups.keys()].every((seed) =>
      withPlant.some((r) => r.seed === seed) &&
      without.some((r) => r.seed === seed),
    );
  const discoveryBenefit =
    paired &&
    withPlant.some((r) => r.used.includes(pref.focus)) &&
    (rate(withPlant) > rate(without) ||
      cleanRate(withPlant) > cleanRate(without));
  if (pref.intent === "discovery" && withPlant.length) {
    if (!withPlant.some((r) => r.used.includes(pref.focus)))
      warn("La plante à découvrir n’a pas pu être posée. Vérifie son coût.");
    else if (!discoveryBenefit)
      warn(
        "Avantage de la plante encore incertain. Compare les victoires sans perte avec et sans elle.",
      );
  }
  if (
    pref.duration &&
    wins.length &&
    Math.abs(secondsMean - pref.duration * 60) > pref.duration * 15
  )
    warn(
      "Durée des victoires éloignée de la cible de " +
        pref.duration +
        " min. Ajuste le rythme.",
    );
  const tier =
    complete && wins.length && main.length === core.length
      ? clamp(score)
      : null;
  const intentPenalty = {
    free: 0,
    anticipation: Math.max(0, 1 - rate(prepared) + rate(fixed) * 0.4),
    reaction: Math.max(
      0,
      1 - rate(reactive) + Math.max(rate(prepared), rate(fixed)),
    ),
    respite: 1 - rate(rookie) + meanLoss / 5,
    discovery: withPlant.length
      ? 1 -
        rate(withPlant) +
        rate(without) * 0.5 +
        avg(withPlant.map((r) => r.lost)) / 10
      : 1,
  }[pref.intent];
  const tactics = analyzeTactics(all, l.allowedPlants);
  const difficultyGap = tier === null ? 100 : Math.abs(tier - pref.target);
  const penalty =
    (tier === null ? 100 : Math.abs(tier - pref.target) * 3) +
    intentPenalty +
    (pref.intent === "discovery" && !discoveryBenefit ? 1 : 0) +
    missing.length +
    (pref.duration
      ? Math.abs(secondsMean - pref.duration * 60) / (pref.duration * 60)
      : 0) +
    (1 - best) +
    goalDistance(tactics, pref);
  return {
    groups,
    tactics,
    difficultyGap,
    tier,
    discoveryBenefit,
    penalty,
    metrics,
    notices,
    wins: wins.length,
    total: core.length,
    seconds: Math.round(secondsMean),
  };
}

// Compare seeds with identical strategies and the same objective-specific score.
export function assess(l: LevelDefinition, all: Trial[], pref: Preferences) {
  const { groups, ...report } = summarize(l, all, pref);
  const bySeed = [...groups].sort(([a], [b]) => a - b).map(([seed, rows]) => ({
    seed,
    tier: groups.size === 1 ? report.tier : summarize(l, rows, pref).tier,
  }));
  const stability = report.tier === null
    ? "unknown"
    : bySeed.length < 3
      ? "limited"
      : bySeed.every((s) => s.tier === report.tier)
        ? "stable"
        : "variable";
  // Different seeds can produce identical observations on scripted waves.
  const distinct = new Set([...groups.values()].map((rows) =>
    JSON.stringify(coreProfiles.map((id) => {
      const row = rows.find((r) => r.profile === id);
      if (!row) return null;
      const { seed, probes, ...observed } = row;
      return observed;
    })),
  )).size;
  if (bySeed.length > 1 && distinct === 1)
    report.notices.unshift({
      tone: "info",
      text: "Tous les tirages donnent les mêmes mesures. Teste d’autres choix en jeu.",
    });
  if (stability === "variable") {
    const labels = bySeed.map(({ tier }) => tier ? tiers[tier - 1] : "sans victoire");
    report.notices.unshift({
      tone: "warning",
      text: "Le palier varie selon les tirages (" +
        [...new Set(labels)].join(", ") +
        "). Vérifie les stratégies en difficulté avant de modifier le combat.",
    });
  }
  return { ...report, bySeed, stability, distinct };
}
