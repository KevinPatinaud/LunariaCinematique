import React from 'react';
import { shotCaption } from '../../shared/storyboard.js';
import type { PlaybackDuration } from '../../shared/playback.js';
import { durationLabel, timingReason, timingHint, PlaybackTiming } from './PlaybackTiming.js';
import type {GameProject} from '../../shared/game/types.js';
import type {CatalogLink} from '../../shared/presentation/types.js';
import {ActorBindingFields} from '../presentation/PresentationFields.js';
import {cinematicWalkOptionsForActor, inferActorSpecies} from '../../shared/presentation/cinematicMotion.js';
import {resolveAnimation} from '../../shared/presentation/runtime.js';
import type { Actor, Asset, Bubble, Cinematic, EntryPreset, Shot } from '../../shared/model.js';
import { BUBBLE_KINDS, STAGE, recommendedBubbleSeconds } from '../../shared/model.js';
import { TextAnimationInspector } from './TextAnimationInspector.js';
import { ExitInspector } from './ExitInspector.js';
import { MotionInspector } from './MotionInspector.js';
import { NumberInput } from './NumberInput.js';
import { centeredObject, proportionalSize } from '../../shared/editing.js';
import { bubbleLayout, clamp } from '../../shared/geometry.js';
import { actorAnchor, isArrivalMovement } from '../../shared/motion.js';
import { isWriting, lastBreathPreset } from '../../shared/textAnimation.js';
import { bubbleEntryLabels, effectiveBubbleEntry } from '../../shared/bubbleEntry.js';
import type { Selection } from './Scene.js';
import { Icon } from './Icon.js';
export const cameraLabels = { fixed: 'Fixe', zoom_in: 'Zoom lent avant', zoom_out: 'Zoom lent arrière', pan_left: 'Travelling vers la gauche', pan_right: 'Travelling vers la droite', pan_up: 'Montée lente', pan_down: 'Descente lente' };
const entryLabels: Record<EntryPreset, string> = { none: 'Déjà présent', fade: 'Fondu', left: 'Depuis la gauche', right: 'Depuis la droite', bottom: 'Depuis le bas', top: 'Depuis le haut', pop: 'Pop · apparition rebondie', zoom: 'Grandissement doux', drop: 'Chute rebondie', spiral: 'Tourbillon', rise: 'Éclosion' };
const entryDescriptions: Partial<Record<EntryPreset, string>> = {
  drop: 'Arrive depuis le haut du cadre et rebondit avant de se poser.',
  spiral: 'Apparaît en tournant et en grandissant jusqu’à sa taille normale.',
  rise: 'Émerge légèrement d’en bas en grandissant et en devenant visible.',
};
const bubbleKindLabels: Record<Bubble['kind'], string> = { speech: 'Dialogue', thought: 'Pensée', narration: 'Narration' };
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
interface Props {
  timing: PlaybackDuration;
  generatePose?: () => void;
  openAnimationWorkshop?: (speciesId?: string, animationId?: string) => void;
  generateAnimation?: (speciesId?: string, historyOnly?: boolean) => void;
  editAudio: (options?: { tab?: 'music' | 'sounds'; linkActorId?: string }) => void;
  presentationProject:GameProject;setCatalog:(value:CatalogLink)=>void;
  previewMotion: () => void; previewText: (id: string) => void;
  children?: React.ReactNode; multiCount?: number; objectLocked?: boolean; autoPlace?: () => void;
  copiedKind?: 'actor' | 'bubble'; copiedName?: string; copySelection: () => void; pasteSelection: () => void;
  doc: Cinematic; shot: Shot; selection: Selection; assets: Asset[]; disabled: boolean;
  updateShot: (patch: Partial<Shot>, key?: string) => void;
  updateObject: (kind: 'actor' | 'bubble', id: string, patch: Partial<Actor> | Partial<Bubble>, key?: string) => void;
  select: (s: Selection) => void; remove: () => void; duplicate: () => void;
  layer: (direction: number) => void; moveBubble: (id: string, direction: number) => void;
}
function ExitTransitionFields({ doc, shot, updateShot }: Pick<Props, 'doc' | 'shot' | 'updateShot'>) {
  const exit = shot.exitTransition;
  const type = exit?.type ?? 'cut';
  const hasNext = doc.shots.findIndex(item => item.id === shot.id) < doc.shots.length - 1;
  const options = [
    { type: 'cut', label: 'Coupe' },
    { type: 'fade', label: 'Vers le noir' },
    { type: 'crossfade', label: 'Fondu enchaîné' },
  ] as const;
  return <>
    <div className="segmented" role="group" aria-label="Transition de sortie">
      {options.map(option => <button key={option.type}
        aria-pressed={type === option.type}
        disabled={option.type === 'crossfade' && !hasNext}
        title={option.type === 'crossfade' && !hasNext ? 'Ajoute un plan suivant pour utiliser ce fondu.' : undefined}
        className={type === option.type ? 'active' : ''}
        onClick={() => {
          if (type !== option.type) updateShot({ exitTransition: { type: option.type, duration: option.type === 'cut' ? 0 : 0.6 } });
        }}
      >{option.label}</button>)}
    </div>
    {exit && (type === 'fade' || (type === 'crossfade' && hasNext)) &&
      <Field label={type === 'crossfade' ? 'Durée du fondu enchaîné' : 'Durée du fondu de sortie'}
        hint={type === 'crossfade' ? 'Le plan suivant apparaît progressivement à la fin de ce plan.' : 'Le fondu commence automatiquement après la durée minimale et toutes les répliques.'}>
        <div className="unit-input">
          <NumberInput label={type === 'crossfade' ? 'Durée du fondu enchaîné' : 'Durée du fondu de sortie'}
            min={0.1} max={3} value={exit.duration}
            onCommit={duration => updateShot({ exitTransition: { type, duration } }, 'exit-fade-duration')}/>
          <span>s</span>
        </div>
      </Field>}
  </>;
}

export function Inspector(p: Props) {
  const scrollArea = React.useRef<HTMLFieldSetElement>(null);
  const pendingAnimationScroll = React.useRef<number | null>(null);
  const manualDurationIds = React.useRef<Set<string>>(new Set());
  const selectedId = p.selection.kind === 'shot' ? null : p.selection.id;
  const actor = (p.multiCount??0)<=1 && p.selection.kind === 'actor' ? p.shot.actors.find(a => a.id === selectedId) : undefined;
  const elementAnimation = actor?.animation?.elementPlayback ? actor.animation : undefined;
  const elementPlayback = elementAnimation?.elementPlayback;
  const exhale = p.presentationProject.presentation?.animations.find(clip =>
    clip.id === elementAnimation?.animationId && clip.element?.preset === 'exhale')?.element;
  const bubble = (p.multiCount??0)<=1 && p.selection.kind === 'bubble' ? p.shot.bubbles.find(b => b.id === selectedId) : undefined;
  const isThought = bubble?.kind === 'thought';
  const formKey = `${p.doc.id}:${p.shot.id}:${actor ? `actor:${actor.id}` : bubble ? `bubble:${bubble.id}` : (p.multiCount??0)>1 ? 'group' : 'shot'}`;
  React.useLayoutEffect(() => {
    if (pendingAnimationScroll.current !== null && scrollArea.current) {
      scrollArea.current.scrollTop = pendingAnimationScroll.current;
      pendingAnimationScroll.current = null;
    }
  }, [actor?.entry.preset, actor?.motion?.preset, actor?.exit?.preset, actor?.movement?.enabled, actor?.movement?.mode]);
  const changeActor = (patch: Partial<Actor>, key = '') => {
    if (!actor) return;
    if ((patch.entry && patch.entry.preset !== actor.entry.preset)
      || (patch.motion && patch.motion.preset !== actor.motion?.preset)
      || (patch.exit && patch.exit.preset !== actor.exit?.preset)
      || (patch.movement && (patch.movement.enabled !== actor.movement?.enabled || patch.movement.mode !== actor.movement?.mode))) {
      pendingAnimationScroll.current = scrollArea.current?.scrollTop ?? null;
    }
    p.updateObject('actor', actor.id, patch, key);
  };
  const changeBubble = (patch: Partial<Bubble>, key = '') => bubble && p.updateObject('bubble', bubble.id, patch, key);
  function changeBubbleKind(kind: Bubble['kind']) {
    if (!bubble || bubble.kind === kind) return;
    const tail = { ...bubble.tail };
    if (kind === 'narration') tail.mode = 'none';
    else if (bubble.kind === 'narration') tail.mode = bubble.speakerId ? 'auto' : 'manual';
    const usesDefaultDialogueFrame = bubble.style === 'simple'
      && bubble.frameAsset?.split('/').at(-1) === 'dialogue_panel_simple_v01.png';
    if (kind === 'thought' && usesDefaultDialogueFrame) {
      changeBubble({ kind, tail, style: 'parchment', frameAsset: null });
    } else {
      changeBubble({ kind, tail });
    }
  }
  const orientActor = (patch: Partial<Actor>, key = '') => {
    if (!actor || !exhale) return changeActor(patch, key);
    const { x, y } = exhale.pivot;
    const before = actorAnchor(actor, 0, false, x, y);
    const after = actorAnchor({ ...actor, ...patch }, 0, false, x, y);
    changeActor({ ...patch, x: clamp(actor.x + (before.x - after.x) / STAGE.width, -1, 2),
      y: clamp(actor.y + (before.y - after.y) / STAGE.height, -1, 2) }, key);
  };
  function setStyle(style: Bubble['style']) {
    if (style === 'simple' || style === 'ornate') {
      const name = style === 'simple' ? 'dialogue_panel_simple_v01.png' : 'tooltip_ornate_v01.png';
      const asset = p.assets.find(a => a.path.endsWith(name));
      if (asset) changeBubble({ style, frameAsset: asset.ref });
    } else changeBubble({ style, frameAsset: null });
  }
  const textureExists = (s: string) => p.assets.some(a => a.path.endsWith(s));
  return <aside className="inspector panel" data-selection={actor ? 'actor' : bubble ? 'bubble' : 'shot'}>
    <div className="audio-summary"><small>{p.shot.sounds?.length??0} son(s) sur ce plan · {p.doc.musicTracks?.length??0} musique(s) dans le film</small><button className="button subtle" disabled={p.disabled} onClick={() => p.editAudio()}><Icon name="music" size={15}/> Configurer le son</button></div>
    <div className="panel-heading"><span>{actor ? elementPlayback ? 'ÉLÉMENT ANIMÉ' : actor.role === 'enemy' ? 'ENNEMI' : actor.role === 'prop' ? 'OBJET DE DÉCORATION' : 'PERSONNAGE' : isThought ? 'BULLE DE PENSÉE' : bubble ? bubble.kind === 'narration' ? 'NARRATION' : 'BULLE DE DIALOGUE' : 'MISE EN SCÈNE'}</span><Icon name={actor ? elementPlayback ? 'motion' : actor.role === 'enemy' ? 'enemy' : actor.role === 'prop' ? 'prop' : 'actor' : isThought ? 'thought' : bubble ? 'bubble' : 'camera'} size={16}/></div>
    {p.children}
    {p.objectLocked && <p className="locked-note"><Icon name="lock" size={13}/> Calque verrouillé. Déverrouille-le dans la liste pour le modifier.</p>}
    <fieldset ref={scrollArea} disabled={p.disabled || p.objectLocked} className="inspector-content">
      {/* Local drafts and expanded controls belong to one element, even when values match. */}
      <React.Fragment key={formKey}>
      <div className="inspector-title"><span className="overline">{actor ? 'DANS CE PLAN' : bubble ? `${isThought ? 'BULLE' : 'RÉPLIQUE'} ${p.shot.bubbles.indexOf(bubble) + 1}` : `PLAN ${String(p.doc.shots.indexOf(p.shot) + 1).padStart(2, '0')}`}</span><h2>{actor ? actor.name : bubble ? bubble.kind === 'speech' ? 'Une voix dans la scène' : bubbleKindLabels[bubble.kind] : shotCaption(p.shot)}</h2></div>
      {bubble && <div className="bubble-plan-timing">Durée du plan<PlaybackTiming value={p.timing} /></div>}
      {(p.multiCount??0)>1 && <div className="multi-selection-note"><h3>{p.multiCount} éléments sélectionnés</h3><p>Déplace le groupe directement dans la scène. Les commandes d’alignement sont au-dessus ; Dupliquer et Supprimer agissent sur toute la sélection.</p><small>Les calques verrouillés ne sont pas modifiés.</small></div>}
      {!actor && !bubble && (p.multiCount??0)<=1 && <>
        <Field label="Nom du plan"><input maxLength={180} value={p.shot.name} onChange={e => p.updateShot({ name: e.target.value }, 'shot-name')}/></Field>
        <div className="field-row"><Field label="Durée minimale"><div className="unit-input"><NumberInput label="Durée du plan" min={1} max={300} value={p.shot.duration} onCommit={n => p.updateShot({ duration: n, dialogueStart: Math.min(p.shot.dialogueStart, n), transition: { ...p.shot.transition, duration: Math.min(p.shot.transition.duration, n) } }, 'duration')}/><span>s</span></div></Field><Field label="Automatique"><div className="readonly-value timing-auto-value" title={timingHint(p.timing)}>{durationLabel(p.timing.automatic)}</div></Field></div>
        <p className="field-hint plan-timing-hint">
          {timingReason(p.timing) && <strong>{timingReason(p.timing)}</strong>}
          Hors chargements. En manuel, la durée dépend du joueur. Format 16 : 9.
        </p>
        <Field label="Début des dialogues (s)"><NumberInput label="Début des dialogues" min={0} max={p.shot.duration} value={p.shot.dialogueStart} onCommit={dialogueStart => p.updateShot({ dialogueStart }, 'dialogue-start')}/></Field>
        <div className="section-label"><Icon name="camera" size={15}/> CAMÉRA</div>
        <Field label="Mouvement"><select value={p.shot.camera.preset} onChange={e => p.updateShot({ camera: { ...p.shot.camera, preset: e.target.value as Shot['camera']['preset'] } })}>{Object.entries(cameraLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        {p.shot.camera.preset !== 'fixed' && <Field label="Intensité"><input aria-label="Intensité caméra" type="range" min="0" max="1" step="0.05" value={p.shot.camera.intensity} onChange={e => p.updateShot({ camera: { ...p.shot.camera, intensity: +e.target.value } }, 'camera-intensity')}/><div className="range-labels"><span>Discret</span><span>Marqué</span></div></Field>}
        <div className="section-label"><Icon name="layers" size={15}/> TRANSITION D’ENTRÉE</div>
        <div className="segmented"><button className={p.shot.transition.type === 'cut' ? 'active' : ''} onClick={() => p.updateShot({ transition: { type: 'cut', duration: 0 } })}>Coupe</button><button className={p.shot.transition.type === 'fade' ? 'active' : ''} onClick={() => p.updateShot({ transition: { type: 'fade', duration: Math.min(0.6, p.shot.duration) } })}>Depuis le noir</button></div>
        {p.shot.transition.type === 'fade' && <Field label="Durée du fondu"><div className="unit-input"><NumberInput min={0.1} max={Math.min(3, p.shot.duration)} value={p.shot.transition.duration} onCommit={duration => p.updateShot({ transition: { type: 'fade', duration } }, 'fade-duration')}/><span>s</span></div></Field>}
        <div className="section-label"><Icon name="layers" size={15}/> TRANSITION DE SORTIE</div>
        <ExitTransitionFields doc={p.doc} shot={p.shot} updateShot={p.updateShot}/>
        <div className="section-label"><Icon name="image" size={15}/> DÉCOR</div>
        <p className="asset-reference" title={p.shot.background.asset ?? ''}>{p.shot.background.asset?.split('/').pop() ?? 'Aucun décor sélectionné'}</p>
        <Field label="Cadrage"><select value={p.shot.background.fit} onChange={e => p.updateShot({ background: { ...p.shot.background, fit: e.target.value as 'cover' | 'contain' } })}><option value="cover">Remplir le cadre</option><option value="contain">Afficher l’image entière</option></select></Field>
        {!!p.shot.background.asset && <button className="link-button" onClick={() => p.updateShot({ background: { ...p.shot.background, asset: null } })}>Retirer le décor</button>}
        {p.shot.audio && <><div className="section-label"><Icon name="music" size={15}/> AUDIO DU PLAN</div><p className="asset-reference">{p.shot.audio.asset.split('/').pop()}</p><Field label="Volume"><input type="range" min="0" max="1" step="0.05" value={p.shot.audio.volume} onChange={e => p.updateShot({ audio: { ...p.shot.audio!, volume: +e.target.value } }, 'volume')}/></Field><label className="check-field"><input type="checkbox" checked={p.shot.audio.loop} onChange={e => p.updateShot({ audio: { ...p.shot.audio!, loop: e.target.checked } })}/> Lire en boucle</label><button className="link-button" onClick={() => p.updateShot({ audio: null })}>Retirer l’audio</button></>}
      </>}
      {actor && <>
        {(!actor.role || actor.role === 'character') && p.generatePose && <button className="button subtle full" disabled={p.disabled || p.objectLocked || !window.lunaria} onClick={p.generatePose}><Icon name="wand" size={15}/> Générer une pose avec Codex</button>}
        <Field label={actor.role === 'enemy' ? "Nom de l’ennemi" : actor.role === 'prop' ? "Nom de l’objet" : "Nom du personnage"}><input maxLength={180} value={actor.name} onChange={e => changeActor({ name: e.target.value }, 'actor-name')}/></Field>
        {!elementPlayback && <Field label="Type d’élément"><select aria-label="Type d’élément" value={actor.role ?? 'character'} onChange={e => changeActor({role: e.target.value as Actor['role']})}><option value="character">Personnage</option><option value="enemy">Ennemi</option><option value="prop">Objet de décoration</option></select></Field>}
        <button className="button subtle full" onClick={() => changeActor(centeredObject(actor))}>Recentrer dans le cadre</button><p className="field-hint">Déplace-le dans l’image. Les poignées conservent ses proportions.</p>
        <Field label="Taille"><input type="range" min="0.03" max="2" step="0.01" value={actor.height} onChange={e => { orientActor(proportionalSize(actor.width, actor.height, +e.target.value / actor.height), 'actor-size'); }}/></Field>
        <button className={`button subtle full ${actor.flipX ? 'toggled' : ''}`} onClick={() => orientActor({ flipX: !actor.flipX })}><Icon name="flip" size={16}/> {exhale ? 'Inverser le sens de la fumée' : 'Retourner horizontalement'}</button>
        {exhale && <p className="field-hint">Aligne le repère blanc sur la bouche. Ajuste la taille et la rotation pour orienter le souffle.</p>}
        <div className="field-row"><button className="button subtle" disabled={p.shot.actors.indexOf(actor) === 0} onClick={() => p.layer(-1)}>Derrière</button><button className="button subtle" disabled={p.shot.actors.indexOf(actor) === p.shot.actors.length - 1} onClick={() => p.layer(1)}>Devant</button></div>
        <details className="motion-precision"><summary>Orientation et transparence</summary>
          <Field label="Rotation (°)"><NumberInput label="Rotation de l’élément" min={-180} max={180} value={actor.rotation ?? 0} onCommit={rotation => orientActor({rotation}, 'actor-rotation')}/></Field>
          <Field label="Opacité"><input aria-label="Opacité de l’élément" type="range" min={0} max={1} step={0.05} value={actor.opacity} onChange={e => changeActor({opacity: +e.target.value}, 'actor-opacity')}/></Field>
        </details>
        {elementAnimation && elementPlayback && <>
          <div className="section-label"><Icon name="motion" size={15}/> LECTURE DE L’ÉLÉMENT</div>
          <div className="field-row">
            <Field label="Déclenchement (s)"><NumberInput min={0} max={300} value={elementPlayback.start}
              onCommit={start => changeActor({ animation: { ...elementAnimation, elementPlayback: { ...elementPlayback, start } } }, 'element-start')}/></Field>
            <Field label="Vitesse (×)"><NumberInput min={0.05} max={10} value={elementAnimation.speed}
              onCommit={speed => changeActor({ animation: { ...elementAnimation, speed } }, 'element-speed')}/></Field>
          </div>
          <Field label="Répétition"><select value={elementPlayback.loop ? 'loop' : 'once'}
            onChange={event => changeActor({ animation: { ...elementAnimation,
              elementPlayback: { ...elementPlayback, loop: event.target.value === 'loop' } } })}>
            <option value="loop">En boucle</option><option value="once">Une fois</option>
          </select></Field>
          <button className="button subtle full" onClick={p.previewMotion}><Icon name="play" size={15}/> Prévisualiser dans le plan</button>
        </>}
        <MotionInspector
          actor={actor}
          change={changeActor}
          preview={p.previewMotion}
          walkControl={(() => {
            if (actor.role === 'prop') return undefined;
            const matched = inferActorSpecies(actor, p.presentationProject);
            const speciesId = actor.animation?.speciesId || matched?.id || '';
            const catalog = p.presentationProject.presentation;
            const options: Array<{ value: string; label: string }> = cinematicWalkOptionsForActor(
              actor,
              p.presentationProject,
              speciesId || undefined,
            ).map(({ value, label }) => ({ value, label }));
            // If an existing shot already references a legacy binding, keep only that active choice visible without listing gameplay animations.
            const currentValue = !actor.animation?.syncWithMovement
              ? ''
              : actor.animation.mode === 'animation'
                ? `anim:${actor.animation.animationId}`
                : actor.animation.mode === 'species' && actor.animation.slot === 'move'
                  ? `species:${actor.animation.speciesId}:move`
                  : '';
            const currentCinematicClip = currentValue.startsWith('anim:')
              ? catalog?.animations.find(a => a.scope === 'cinematic' && a.id === actor.animation?.animationId)
              : undefined;
            if (currentValue && !options.some(opt => opt.value === currentValue)) {
              const activeClip = actor.animation?.mode === 'animation'
                ? catalog?.animations.find(a => a.id === actor.animation?.animationId)
                : matched
                  ? resolveAnimation(p.presentationProject, matched, actor.animation?.slot || 'move')
                  : undefined;
              if (activeClip) {
                options.push({ value: currentValue, label: `${activeClip.name} (héritage)` });
              }
            }
            return {
              options,
              value: currentValue,
              onSelect: (selectedValue: string) => {
                if (!selectedValue) {
                  changeActor({ animation: undefined });
                  return;
                }
                p.setCatalog({
                  projectId: p.presentationProject.id,
                  file: p.doc.presentationCatalog?.projectId === p.presentationProject.id ? p.doc.presentationCatalog.file : '',
                });
                if (selectedValue.startsWith('anim:')) {
                  const animationId = selectedValue.slice(5);
                  changeActor({
                    animation: {
                      mode: 'animation',
                      speciesId,
                      slot: 'move',
                      animationId,
                      speed: actor.animation?.syncWithMovement ? actor.animation.speed : 1,
                      syncWithMovement: true,
                      autoFlip: true,
                    },
                  });
                } else if (selectedValue.startsWith('species:')) {
                  const [, spId, slot] = selectedValue.split(':');
                  changeActor({
                    animation: {
                      mode: 'species',
                      speciesId: spId,
                      slot: slot || 'move',
                      animationId: '',
                      speed: actor.animation?.syncWithMovement ? actor.animation.speed : 1,
                      syncWithMovement: true,
                      autoFlip: true,
                    },
                  });
                }
              },
              onGenerateWalk: p.generateAnimation && window.lunaria
                ? () => p.generateAnimation?.(speciesId || undefined)
                : undefined,
              onWalkHistory: p.generateAnimation && window.lunaria
                ? () => p.generateAnimation?.(speciesId || undefined, true)
                : undefined,
              onEditWalk: currentCinematicClip && p.openAnimationWorkshop
                ? () => p.openAnimationWorkshop?.(speciesId || undefined, currentCinematicClip.id)
                : undefined,
            };
          })()}
        />
        <div className="section-label"><Icon name="actor" size={15}/> APPARITION</div>
        <Field label="Entrée"><select value={actor.entry.preset} onChange={e => changeActor({ entry: { ...actor.entry, preset: e.target.value as EntryPreset } })}>{Object.entries(entryLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {entryDescriptions[actor.entry.preset] && <p className="field-hint">{entryDescriptions[actor.entry.preset]}</p>}
        {actor.entry.preset !== 'none' && <div className="field-row"><Field label="Durée (s)"><NumberInput label="Durée de l’apparition" min={0.1} max={10} value={actor.entry.duration} onCommit={duration => changeActor({ entry: { ...actor.entry, duration } }, 'entry-duration')}/></Field><Field label="Délai d’apparition (s)"><NumberInput label="Délai d’apparition" min={0} max={300} value={actor.entry.delay} onCommit={delay => changeActor({ entry: { ...actor.entry, delay } }, 'entry-delay')}/></Field></div>}
        <p className="field-hint">{actor.entry.preset === 'none' ? '« Déjà présent » affiche cet élément dès le début du plan. Choisis une autre entrée pour régler un délai.' : 'Le délai commence au début du plan. La composition garde l’élément visible pour le placer ; teste les animations ou lis le plan pour voir son apparition réelle.'}</p>
        {actor.entry.preset === 'fade' && actor.movement?.enabled && isArrivalMovement(actor.movement) && <p className="field-hint">Le trajet d’arrivée A → B démarre en même temps que ce fondu. Fais coïncider leurs durées pour que l’élément devienne complètement visible à son arrivée.</p>}
        {(() => {
          const linkedTracks = (p.doc.musicTracks ?? []).filter(t =>
            t.startShotId === p.shot.id && (
              (t.startTrigger === 'actor_entry' && t.startTargetId === actor.id)
              || (t.startTrigger === 'first_enemy' && actor.role === 'enemy')
            ),
          );
          return linkedTracks.length > 0 ? (
            <>
              <p className="field-hint">Musique synchronisée : {linkedTracks.map(t => t.asset.split('/').pop()).join(', ')}</p>
              <button className="button subtle full" onClick={() => p.editAudio({ tab: 'music' })}><Icon name="music" size={15}/> Régler la musique liée</button>
            </>
          ) : (
            <button className="button subtle full" onClick={() => p.editAudio({ tab: 'music', linkActorId: actor.id })}><Icon name="music" size={15}/> Lier une musique à son apparition</button>
          );
        })()}
        <ExitInspector actor={actor} change={changeActor} duration={p.shot.duration} preview={p.previewMotion}/>
        <p className="field-hint">Les effets animent le PNG entier, pas une marche articulée. Ils fonctionnent aussi pour les ennemis et les objets.</p>
        {!elementPlayback && <ActorBindingFields
          actor={actor}
          doc={p.doc}
          project={p.presentationProject}
          change={changeActor}
          setCatalog={p.setCatalog}
        />}
        <div className="section-label">SOURCE PARTAGÉE</div><p className="asset-reference">{actor.asset}</p>
      </>}
      {bubble && <>
        <div className="segmented" role="group" aria-label="Type de bulle">
          {BUBBLE_KINDS.map(kind => <button key={kind} aria-pressed={bubble.kind === kind}
            className={bubble.kind === kind ? 'active' : ''} onClick={() => changeBubbleKind(kind)}>{bubbleKindLabels[kind]}</button>)}
        </div>
        {bubble.kind !== 'narration' && <Field label={isThought ? 'Qui pense ?' : 'Qui parle ?'}><select aria-label="Personnage de la bulle" value={bubble.speakerId ?? ''} onChange={e => changeBubble({ speakerId: e.target.value || null, tail: { ...bubble.tail, mode: e.target.value ? 'auto' : 'manual' } })}><option value="">Bulle libre</option>{p.shot.actors.map(a => <option key={a.id} value={a.id}>{a.name}{a.role === 'enemy' ? ' (ennemi)' : ''}</option>)}</select></Field>}
        <div className="section-label">MISE EN PAGE</div>
        <div className="segmented" role="group" aria-label="Mise en page de la bulle">
          <button type="button" className={bubble.layoutMode === 'auto' ? 'active' : ''} aria-pressed={bubble.layoutMode === 'auto'}
            onClick={p.autoPlace}>Automatique</button>
          <button type="button" className={bubble.layoutMode !== 'auto' ? 'active' : ''} aria-pressed={bubble.layoutMode !== 'auto'}
            onClick={() => changeBubble({layoutMode:'manual', autoHeight:false, height:bubbleLayout(bubble).height / 900})}>Manuel</button>
        </div>
        {bubble.layoutMode === 'auto'
          ? <p className="field-hint">{bubble.kind === 'narration' ? 'Le cadre reste centré en bas et grandit vers le haut si nécessaire.' : 'La bulle suit le texte. Redimensionne-la pour passer en manuel.'}</p>
          : <button className="button subtle full" onClick={() => changeBubble(centeredObject({ ...bubble, height: bubbleLayout(bubble).height / 900 }))}>Recentrer la bulle</button>}
        <Field label="Texte"><textarea aria-label="Texte de la bulle" value={bubble.text} maxLength={1500} rows={5} onChange={e => {
          const nextText = e.target.value;
          const autoTrack = !manualDurationIds.current.has(bubble.id)
            && Math.abs(bubble.advance.seconds - recommendedBubbleSeconds(bubble.text)) < 1e-6;
          if (autoTrack) {
            changeBubble({ text: nextText, advance: { mode: 'auto', seconds: recommendedBubbleSeconds(nextText) } }, 'bubble-text');
          } else {
            changeBubble({ text: nextText }, 'bubble-text');
          }
        }}/><small className="counter">{bubble.text.length} caractères</small></Field>
        <Field label="Apparence"><select aria-label="Style de la bulle" value={bubble.style} onChange={e => setStyle(e.target.value as Bubble['style'])}><option value="parchment">{isThought ? 'Lunaria · papier illustré' : 'Lunaria · parchemin'}</option><option value="plain">BD · fond clair</option><option value="simple" disabled={!textureExists('dialogue_panel_simple_v01.png')}>Ton cadre · organique</option><option value="ornate" disabled={!textureExists('tooltip_ornate_v01.png')}>Ton cadre · orné</option></select></Field>
        {bubbleLayout(bubble).splitRecommended && <p className="inline-warning"><Icon name="warning" size={15}/> Réplique longue. Répartis-la sur plusieurs bulles pour faciliter la lecture.</p>}
        {bubbleLayout(bubble).overflow && <p className="inline-warning"><Icon name="warning" size={15}/> Le texte dépasse : agrandis la bulle.</p>}
        {bubble.kind !== 'narration' && <Field label={isThought ? 'Pastilles de la pensée' : 'Queue de la bulle'}><select value={bubble.tail.mode} onChange={e => changeBubble({ tail: { ...bubble.tail, mode: e.target.value as Bubble['tail']['mode'] } })}><option value="auto" disabled={!bubble.speakerId}>{isThought ? 'Reliées au personnage' : 'Reliée à celui qui parle'}</option><option value="manual">Point libre, à déplacer</option><option value="none">{isThought ? 'Sans pastilles' : 'Sans queue'}</option></select><small>{isThought ? 'Déplace le point de la traînée pour orienter les pastilles.' : 'Déplace le point à l’extrémité de la queue pour l’orienter librement.'}</small></Field>}
        <div className="section-label"><Icon name="wand" size={15}/> ANIMATION DE LA BULLE</div>
        <Field label="Apparition"><select aria-label="Apparition de la bulle" value={effectiveBubbleEntry(bubble).preset} onChange={e => changeBubble(e.target.value === 'lastBreath' ? lastBreathPreset() : {bubbleEntry: {...effectiveBubbleEntry(bubble), preset: e.target.value as NonNullable<Bubble['bubbleEntry']>['preset']}})}>{Object.entries(bubbleEntryLabels).map(([preset,label]) => <option key={preset} value={preset}>{label}</option>)}</select></Field>
        {effectiveBubbleEntry(bubble).preset !== 'none' && <Field label="Durée de l’apparition (s)"><NumberInput label="Durée de l’animation de la bulle" min={0.1} max={3} value={effectiveBubbleEntry(bubble).duration} onCommit={duration => changeBubble({bubbleEntry: {...effectiveBubbleEntry(bubble), duration}}, 'bubble-entry-duration')}/></Field>}
        {bubble.bubbleEntry?.preset === 'lastBreath'
          ? <p className="field-hint">La bulle se pose doucement. Avec « Fondu du texte », les mots apparaissent par vagues, avec une pause à la ponctuation. En automatique, la bulle s’efface après la lecture.</p>
          : <p className="field-hint">Le cadre, la queue et le texte s’animent ensemble au début de chaque réplique. « Explosion de cri » ajoute des traits d’impact qui disparaissent avant la lecture.</p>}
        <TextAnimationInspector bubble={bubble} change={changeBubble} preview={() => p.previewText(bubble.id)}/>
        <div className="section-label"><Icon name="play" size={14}/> LECTURE</div>
        {(() => {
          const recommended = recommendedBubbleSeconds(bubble.text);
          const readingLabel = isWriting(bubble.textAnimation?.reveal) ? "Temps de lecture, écriture comprise (s)"
            : bubble.textAnimation ? "Temps en autoplay après l’animation (s)" : "Durée en autoplay (secondes)";
          const autoTracked = !manualDurationIds.current.has(bubble.id)
            && Math.abs(bubble.advance.seconds - recommended) < 1e-6;
          return <>
            <Field label={readingLabel}
              hint={autoTracked
                ? "Recalculée automatiquement selon le texte tant que tu ne la modifies pas. En mode Manuel, le joueur clique sur la bulle pour la fermer."
                : "Durée personnalisée pour le mode Autoplay. En mode Manuel, le joueur clique sur la bulle pour la fermer."}>
              <NumberInput label="Temps de lecture" min={0.5} max={120} value={bubble.advance.seconds} onCommit={seconds => {
                manualDurationIds.current.add(bubble.id);
                changeBubble({ advance: { mode: 'auto', seconds } }, 'dialogue-duration');
              }}/>
            </Field>
            {!autoTracked && <button type="button" className="link-button" onClick={() => {
              manualDurationIds.current.delete(bubble.id);
              changeBubble({ advance: { mode: 'auto', seconds: recommended } }, 'dialogue-duration');
            }}>Recalculer selon le texte ({recommended.toFixed(1).replace('.', ',')} s)</button>}
          </>;
        })()}
        <details className="advanced"><summary>Réglages du texte</summary><Field label="Taille du texte"><input type="range" min="18" max="72" step="1" value={bubble.fontSize} onChange={e => changeBubble({ fontSize: +e.target.value }, 'font-size')}/><small>{bubble.fontSize} px dans la scène de référence</small></Field></details>
      </>}
      </React.Fragment>
    </fieldset>
    {(actor || bubble || p.copiedKind) && <div className="inspector-clipboard-actions">
      {actor && <button className="button subtle" disabled={p.disabled} title="Copier ce calque pour le coller dans un autre plan (Ctrl+C)" onClick={p.copySelection}>{elementPlayback ? 'Copier l’élément' : 'Copier le personnage'}</button>}
      {bubble && <button className="button subtle" disabled={p.disabled} title="Copier cette bulle pour la coller dans un autre plan (Ctrl+C)" onClick={p.copySelection}>Copier la bulle</button>}
      {p.copiedKind && <button className="button subtle" disabled={p.disabled} title={p.copiedKind === 'actor' ? `Coller « ${p.copiedName} » ici, à sa position et à sa taille d’origine (Ctrl+V)` : 'Coller la bulle ici, à sa position et à sa taille d’origine (Ctrl+V)'} onClick={p.pasteSelection}>{p.copiedKind === 'bubble' ? 'Coller la bulle' : 'Coller ici'}</button>}
    </div>}
    <div className="inspector-actions"><button className="button subtle" onClick={p.duplicate} disabled={p.disabled || p.objectLocked}><Icon name="duplicate" size={15}/> Dupliquer</button><button className="icon-button danger" onClick={p.remove} disabled={p.disabled || p.objectLocked || ((p.multiCount??0)<=1 && !actor && !bubble && p.doc.shots.length === 1)} title="Supprimer la sélection" aria-label="Supprimer la sélection"><Icon name="trash"/></button></div>
  </aside>;
}
