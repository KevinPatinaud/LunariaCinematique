import React, { useLayoutEffect, useRef, useState } from "react";
import { campaignOf } from "../../shared/game/campaign.js";
import { cardChoices, type CutEdit, type FilmStep } from "../../shared/game/cinematicSegments.js";
import { stepTitle } from "../../shared/game/levelManagement.js";
import type { GameProject } from "../../shared/game/types.js";
import type { Cinematic } from "../../shared/model.js";
import { shotCaption } from "../../shared/storyboard.js";

type Props = {
  project: GameProject;
  doc: Cinematic;
  placements: FilmStep[];
  initial: {id: string; after: string};
  close: () => void;
  apply: (edit: CutEdit) => void;
};

function range(start: number, end: number) {
  return start === end ? "Plan " + start : "Plans " + start + " à " + end;
}

export function SplitDialog({project, doc, placements, initial, close, apply}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [stepId, setStepId] = useState(initial.id);
  const [after, setAfter] = useState(initial.after);
  const [plantId, setPlant] = useState("");
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const {steps} = campaignOf(project);
  const first = placements.find(s => s.id === stepId)!;
  const previous = first.splitAfterShotId;
  const between = previous ? steps.slice(steps.indexOf(first) + 1,
    steps.findIndex(s => s.kind === "cinematic" && s.continuationOf === first.id)) : [];
  const index = doc.shots.findIndex(s => s.id === after);
  const limit = !previous && steps.length + (plantId ? 2 : 1) > 1000;
  const plants = cardChoices(project);
  return (
    <dialog ref={dialog} className="split-dialog" aria-labelledby="split-title" onCancel={close}>
      <form onSubmit={e => { e.preventDefault(); apply({stepId, after, plantId: previous ? undefined : plantId}); }}>
        <h2 id="split-title">{previous ? "Modifier la coupure" : "Scinder la cinématique"}</h2>
        <p>{doc.title}</p>
        {placements.length > 1 && <label>Emplacement dans la campagne
          <select value={stepId} onChange={e => setStepId(e.target.value)}>
            {placements.map(s => <option key={s.id} value={s.id}>
              Étape {steps.indexOf(s) + 1}{s.splitAfterShotId ? " · Déjà scindée" : ""}
            </option>)}
          </select>
        </label>}
        <label>Couper après le plan
          <select value={after} title={index >= 0 ? shotCaption(doc.shots[index]) : undefined}
            onChange={e => setAfter(e.target.value)}>
            {doc.shots.slice(0, -1).map((shot, i) =>
              <option key={shot.id} value={shot.id}>{i + 1} · {shotCaption(shot)}</option>)}
          </select>
        </label>
        <div className="split-parts">
          <div>Première partie<strong>{range(1, index + 1)}</strong></div>
          <span aria-hidden="true">✂</span>
          <div>Deuxième partie<strong>{range(index + 2, doc.shots.length)}</strong></div>
        </div>
        {previous ? <>
          <p>Entre les deux parties · {between.map(s => stepTitle(project, s)).join(" → ") || "Aucune étape"}</p>
          <p>Tu peux modifier les étapes dans Campagne. Réunir les parties les laisse après le film.</p>
        </> : <>
          <label>Intercaler une étape
            <select value={plantId} onChange={e => setPlant(e.target.value)}>
              <option value="">Aucune étape</option>
              {plants.map(p => <option value={p.id} key={p.id}>Fiche de {p.name}</option>)}
            </select>
          </label>
          <p>{plantId ? "Cette fiche remplace la présentation automatique avant le combat."
            : "Tu pourras intercaler une étape dans Campagne. Le film reste entier dans le storyboard."}</p>
        </>}
        {limit && <p role="alert">Le parcours est limité à 1 000 étapes.</p>}
        <footer>
          {previous && <button className="link-button" type="button" onClick={() => apply({stepId, after: ""})}>Réunir les parties</button>}
          <button type="button" className="button subtle" onClick={close}>Annuler</button>
          <button type="submit" className="button primary" disabled={limit || index < 0 || previous === after}>
            {previous ? "Déplacer la coupure" : "Scinder"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
