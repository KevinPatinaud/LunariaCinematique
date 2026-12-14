import React from 'react';
import type { Actor, MotionPreset, MovementMode, ObjectMovement, Pivot } from '../../shared/model.js';
import { motionLabels, newMotion, newMovement, entryEnd, isArrivalMovement } from '../../shared/motion.js';
import { NumberInput } from './NumberInput.js';
import { Icon } from './Icon.js';
const motionDescriptions: Partial<Record<MotionPreset, string>> = {
  orbit: 'Décrit une ellipse et revient à sa position de départ à chaque cycle.',
  figure8: 'Dessine un huit horizontal, comme un petit vol autour de sa position.',
  zigzag: 'Se déplace de côté en côté avec de petits bonds.',
  tumble: 'Roule sur le côté, puis revient à sa place.',
  surprise: 'Sursaute en grandissant légèrement et en s’inclinant.',
  jelly: 'Oscille en rotation et en taille, puis retrouve sa forme au repos.',
};
const pivotMotions: MotionPreset[] = ['sway', 'spin', 'pulse', 'nod', 'heartbeat', 'recoil', 'flutter', 'tumble', 'surprise', 'jelly'];
function Field({label, children}: {label: string; children: React.ReactNode}) {
  return <label className="field"><span>{label}</span>{children}</label>;
}
export function MotionInspector({actor, change, preview, walkControl}: {
  actor: Actor; change: (patch: Partial<Actor>, key?: string) => void; preview: () => void;
  walkControl?: {
    options: Array<{ value: string; label: string }>;
    value: string;
    onSelect: (value: string) => void;
    onGenerateWalk?: () => void;
    onWalkHistory?: () => void;
    onEditWalk?: () => void;
  };
}) {
  const movement = actor.movement ?? newMovement(actor), effect = actor.motion ?? newMotion('none');
  const arrive = isArrivalMovement(movement);
  const mode: MovementMode = arrive ? 'arrive' : 'depart';
  const arriveWithFade = arrive && actor.entry.preset === 'fade';
  const walkBinding = walkControl?.value ? actor.animation : undefined;
  const travel = (patch: Partial<ObjectMovement>, key = '') => {
    const next: ObjectMovement = { ...movement, ...patch };
    if (next.mode === 'depart') delete next.mode;
    change({ movement: next }, key);
  };
  const switchMode = (nextMode: MovementMode) => {
    if (nextMode === mode) return;
    travel({ mode: nextMode, ...(movement.bend ? { bend: -movement.bend } : {}) });
  };
  const usesPivot = pivotMotions.includes(effect.preset)
    || ['pop', 'zoom', 'spiral', 'rise'].includes(actor.entry.preset)
    || ['shrink', 'spiral'].includes(actor.exit?.preset ?? 'none') || !!actor.rotation;
  return <section className="motion-inspector" aria-label="Mouvements de l’élément">
    <div className="section-label"><Icon name="motion" size={15}/> MOUVEMENTS</div>
    <label className="check-field"><input type="checkbox" aria-label="Activer le déplacement A vers B" checked={!!actor.movement?.enabled}
      onChange={e => travel({enabled: e.target.checked})}/> Déplacement A → B</label>
    {actor.movement?.enabled && <div className="motion-group">
      <Field label="Sens"><select aria-label="Sens du déplacement" value={mode} onChange={e => switchMode(e.target.value as MovementMode)}>
        <option value="depart">Depuis la position actuelle → B</option>
        <option value="arrive">Depuis A → vers la position actuelle</option>
      </select></Field>
      <p className="field-hint">{arrive
        ? <>Glisse <b>A</b> pour placer le point de départ ou le losange pour incurver le trajet. La position visible reste le point d’arrivée <b>B</b>.</>
        : <>Glisse <b>B</b> pour placer l’arrivée ou le losange pour incurver le trajet.</>}</p>
      {arriveWithFade && <p className="field-hint">Avec l’entrée <b>Fondu</b>, le trajet démarre en même temps que le fondu (délai d’apparition + délai du trajet).</p>}
      {arrive && actor.entry.preset === 'none' && <p className="field-hint">Astuce : choisis <b>Fondu</b> dans <b>Apparition</b> pour combiner un fondu d’entrée avec cette trajectoire.</p>}
      <div className="field-row"><Field label="Durée du trajet (s)"><NumberInput label="Durée du déplacement" min={0.1} max={300} value={movement.duration} onCommit={duration => travel({duration}, 'movement-duration')}/></Field>
        <Field label="Délai (s)"><NumberInput label="Délai du déplacement" min={0} max={300} value={movement.delay} onCommit={delay => travel({delay}, 'movement-delay')}/></Field></div>
      <Field label="Parcours"><select aria-label="Répétition du déplacement" value={movement.repeat} onChange={e => travel({repeat: e.target.value as ObjectMovement['repeat']})}>
        <option value="once">{arrive ? 'Aller simple · arrive et reste ici' : 'Aller simple · reste à l’arrivée'}</option><option value="pingpong">Aller-retour en boucle</option></select></Field>
      <Field label="Vitesse"><select aria-label="Progression du déplacement" value={movement.easing} onChange={e => travel({easing: e.target.value as ObjectMovement['easing']})}>
        <option value="smooth">Départ et arrêt en douceur</option><option value="linear">Vitesse constante</option></select></Field>
      {walkControl && (
        <div className="walk-shortcut-box">
          {walkControl.options.length > 0 && (
            <Field label="Animation de marche">
              <select
                aria-label="Animation de marche"
                value={walkControl.value}
                onChange={e => walkControl.onSelect(e.target.value)}
              >
                <option value="">Image fixe glissée</option>
                {walkControl.options.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </Field>
          )}
          {walkBinding && (
            <Field label="Cadence des pas">
              <div className="unit-input">
                <NumberInput label="Cadence des pas" min={0.05} max={10} value={walkBinding.speed}
                  onCommit={speed => change({ animation: { ...walkBinding, speed } }, 'walk-speed')}/>
                <span>×</span>
              </div>
              <small>1 = cadence normale · 2 = deux fois plus vite. La durée du trajet est réglée séparément.</small>
            </Field>
          )}
          {walkControl.onEditWalk && (
            <button type="button" className="button subtle full" onClick={walkControl.onEditWalk}>
              Modifier le cycle de marche
            </button>
          )}
          {walkControl.onWalkHistory && (
            <button type="button" className="button subtle full" onClick={walkControl.onWalkHistory}>
              Historique des marches
            </button>
          )}
          {walkControl.onGenerateWalk && (
            <button type="button" className="button subtle full" onClick={walkControl.onGenerateWalk}>
              <Icon name="wand" size={15}/> Produire une marche par l’IA
            </button>
          )}
        </div>
      )}
      <details className="motion-precision"><summary>Ajuster la trajectoire</summary><div className="field-row">
        <Field label={arrive ? 'Décalage départ X (%)' : 'Décalage X (%)'}><NumberInput label="Décalage horizontal" min={-300} max={300} value={Math.round(movement.dx * 10000) / 100} onCommit={n => travel({dx: n / 100}, 'movement-x')}/></Field>
        <Field label={arrive ? 'Décalage départ Y (%)' : 'Décalage Y (%)'}><NumberInput label="Décalage vertical" min={-300} max={300} value={Math.round(movement.dy * 10000) / 100} onCommit={n => travel({dy: n / 100}, 'movement-y')}/></Field></div>
        <Field label="Courbure (% de la hauteur du plan)"><NumberInput label="Courbure de la trajectoire" min={-100} max={100}
          value={Math.round((movement.bend ?? 0) * 10000) / 100} onCommit={n => travel({bend: n / 100}, 'movement-bend')}/></Field>
        {!!movement.bend && <button type="button" className="link-button" onClick={() => travel({bend: 0})}>Rétablir la ligne droite</button>}
        <button className="link-button" onClick={() => travel({dx: 0, dy: 0})}>{arrive ? 'Ramener A à la position actuelle' : 'Ramener B au point de départ'}</button></details>
    </div>}
    <Field label="Effet d’animation"><select aria-label="Effet de mouvement" value={effect.preset} onChange={e => {
      const preset = e.target.value as MotionPreset;
      change({motion: newMotion(preset), ...(preset === 'sway' && !actor.pivot ? {pivot: actor.role === 'prop' ? 'top' as const : 'bottom' as const} : {})});
    }}>{Object.entries(motionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
    {effect.preset !== 'none' && <div className="motion-group">
      {motionDescriptions[effect.preset] && <p className="field-hint">{motionDescriptions[effect.preset]}</p>}
      {effect.preset !== 'spin' && <Field label="Amplitude"><input type="range" aria-label="Amplitude du mouvement" min={0} max={1} step={0.05} value={effect.intensity}
        onChange={e => change({motion: {...effect, intensity: +e.target.value}}, 'motion-intensity')}/><div className="range-labels"><span>Discret</span><span>Marqué</span></div></Field>}
      <div className="field-row"><Field label="Un cycle (s)"><NumberInput label="Durée du cycle" min={0.2} max={60} value={effect.period} onCommit={period => change({motion: {...effect, period}}, 'motion-period')}/></Field>
        <Field label="Délai (s)"><NumberInput label="Délai de l’effet" min={0} max={300} value={effect.delay} onCommit={delay => change({motion: {...effect, delay}}, 'motion-delay')}/></Field></div>
      <label className="check-field"><input type="checkbox" aria-label="Répéter l’effet" checked={effect.loop} onChange={e => change({motion: {...effect, loop: e.target.checked}})}/> Répéter en boucle</label>
      {effect.preset !== 'bounce' && <label className="check-field"><input type="checkbox" aria-label="Inverser l’effet" checked={effect.reverse} onChange={e => change({motion: {...effect, reverse: e.target.checked}})}/> Inverser le sens</label>}
    </div>}
    {usesPivot && <Field label="Point d’appui"><select aria-label="Point d’appui" value={actor.pivot ?? 'center'} onChange={e => change({pivot: e.target.value as Pivot})}>
      <option value="center">Centre</option><option value="top">Haut · suspendu</option><option value="bottom">Bas · posé au sol</option></select></Field>}
    {(actor.movement?.enabled || effect.preset !== 'none') && <>
      <p className="field-hint">{actor.movement?.enabled && arriveWithFade
        ? `Le trajet démarre avec le fondu d’apparition (${actor.entry.delay.toFixed(1)} s), puis son délai.${effect.preset !== 'none' ? ` L’effet démarre après l’entrée (${entryEnd(actor).toFixed(1)} s).` : ''}`
        : entryEnd(actor) > 0 ? `Démarre après l’entrée (${entryEnd(actor).toFixed(1)} s), puis le délai choisi.` : 'Les délais sont comptés depuis le début du plan.'} Le trajet et l’effet se combinent.</p>
      <button className="button primary full" onClick={preview}><Icon name="play" size={14}/> Tester les mouvements</button>
    </>}
  </section>;
}
