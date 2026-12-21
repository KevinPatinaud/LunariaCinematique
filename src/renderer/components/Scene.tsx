import {CinematicCues} from '../presentation/PreviewCues.js';
import type {GameProject} from '../../shared/game/types.js';
import {CinematicSprite,cinematicSpriteGeometry} from '../presentation/CinematicSprite.js';
import { AnimatedElementSprite } from '../presentation/AnimatedElementSprite.js';
import { isElementClip } from '../../shared/presentation/animatedElements.js';
import { useImageSize } from '../presentation/AnimationPreview.js';
import { GifBackground, useGifBackground } from './GifBackground.js';
import { AnimatedBubbleText } from './AnimatedBubbleText.js';
import { bubbleEntryPose } from '../../shared/bubbleEntry.js';
import { isLibraryTab } from '../../shared/libraryBrowser.js';
import React, { useCallback, useEffect, useRef, useState, useId } from 'react';
import type { Actor, Asset, Box, Bubble, PlaybackMode, Shot } from '../../shared/model.js';
import { bubbleOpacity, textNeedsCompletion } from '../../shared/textAnimation.js';
import { ASSET_MIME, ASSET_KIND_MIME, isGif } from '../../shared/assets.js';
import { applyObjectChanges, moveObjects, selectionBounds, snapMove, objectBox, intersectionArea, type ObjectChange } from '../../shared/studio.js';
import { copy } from '../../shared/model.js';
import { restPose, actorTransform, actorAnchor, isArrivalMovement, movementCurve, setMovementBend, setMovementDestination } from '../../shared/motion.js';
import { resizeBox, resizeActor } from '../../shared/editing.js';
import type { LibraryTab } from '../../shared/libraryBrowser.js';
import { STAGE } from '../../shared/model.js';
import { isPanoramicBackground } from '../../shared/backgroundCorrection.js';
import { actorPose, bubbleLayout, bubbleTarget, cameraTransform, clamp, FRAME_SPECS, framePatches, tailPoints, thoughtTrail, type FrameStyle } from '../../shared/geometry.js';
import thoughtPaperUrl from '../../../godot/addons/lunaria_cinematics/ThoughtPaper.png?url';
export type Selection = { kind: 'shot' } | { kind: 'actor' | 'bubble'; id: string };
interface Props {
  viewportWidth?: number;
  exporting?: boolean;
  transitionLayer?: boolean; suppressEntryFade?: boolean;
  presentationProject?:GameProject;catalogMatches?:boolean;presentationRunning?:boolean;
  selectionIds?: readonly string[]; lockedIds?: ReadonlySet<string>; hiddenIds?: ReadonlySet<string>; snap?: boolean;
  onGroupSelect?: (ids: string[], additive?: boolean) => void; onBatchUpdate?: (changes: ObjectChange[], label: string) => void;
  motionTime?: number; previewBubbleId?: string; dialogueElapsed?: number; textCompleted?: boolean;
  disabled?: boolean; shot: Shot; assets: Asset[]; selection: Selection; onSelect: (s: Selection, additive?: boolean) => void;
  onUpdate: (kind: 'actor' | 'bubble', id: string, patch: Partial<Actor> | Partial<Bubble>) => void;
  playing: boolean; playbackMode?: PlaybackMode; elapsed: number; exitElapsed?: number; activeBubble: number; onAdvance: () => void;
  onDropAsset: (ref: string, as?: LibraryTab, position?: { x: number; y: number }) => void; guides: boolean;
}
interface Drag { kind: 'actor' | 'bubble' | 'marquee'; id: string; ids: string[]; mode: string; start: { x: number; y: number }; box: Box; changes: ObjectChange[]; additive?: boolean; moved?: boolean }
function Frame({ url, style, width, height }: { url: string; style: FrameStyle; width: number; height: number }) {
  const { imageWidth, imageHeight } = FRAME_SPECS[style];
  return <g pointerEvents="none" data-testid={style === 'thought' ? 'thought-paper' : undefined}>
    {framePatches(style, width, height).map((p, index) => {
      const paper = style === 'thought';
      // Overlap only the inner edges, continuing the same texture scale across the joint.
      const bleedX = paper ? (index % 3 < 2 ? 2 : 0) : 0.35;
      const bleedY = paper ? (index < 6 ? 2 : 0) : 0.35;
      const sourceWidth = paper ? p.sw * (1 + bleedX / p.width) : p.sw;
      const sourceHeight = paper ? p.sh * (1 + bleedY / p.height) : p.sh;
      return <svg key={index} x={p.x} y={p.y} width={p.width + bleedX} height={p.height + bleedY}
        viewBox={`${p.sx} ${p.sy} ${sourceWidth} ${sourceHeight}`} preserveAspectRatio="none" overflow="hidden">
        <image href={url} width={imageWidth} height={imageHeight}/>
      </svg>;
    })}
  </g>;
}
export function Scene(props: Props) {
  const { shot, assets, selection, onSelect, onUpdate, playing, playbackMode = 'auto', elapsed, activeBubble, onAdvance } = props;
  const [,setImageRevision]=useState(0);
  useEffect(()=>{const redraw=()=>setImageRevision(n=>n+1);window.addEventListener('lunaria-image-size',redraw);return()=>window.removeEventListener('lunaria-image-size',redraw);},[]);
  const animated = playing || props.motionTime !== undefined;
  const animationTime = playing ? elapsed : props.motionTime ?? 0;
  const elementClips = props.presentationProject?.presentation?.animations;
  const svg = useRef<SVGSVGElement>(null), drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<ObjectChange[] | null>(null);
  const [marquee, setMarquee] = useState<Box|null>(null), [snapLines, setSnapLines] = useState<{xLine:number|null;yLine:number|null}|null>(null);
  const chosen = props.selectionIds ?? (selection.kind==='shot'?[]:[selection.id]);
  const locked = props.lockedIds ?? new Set<string>(), hidden = props.hiddenIds ?? new Set<string>();
  const clearDraft = () => { drag.current=null; setDraft(null); setMarquee(null); setSnapLines(null); };
  const clipId = useId().replace(/:/g, '');
  const [failed, setFailed] = useState<Set<string>>(new Set());
  useEffect(() => { setFailed(new Set()); }, [assets]);
  useEffect(() => {
    const cancel = (e: KeyboardEvent) => { if (e.key === 'Escape' && drag.current) { e.preventDefault(); e.stopImmediatePropagation(); clearDraft(); } };
    window.addEventListener('keydown', cancel, true); return () => window.removeEventListener('keydown', cancel, true);
  }, []);
  useEffect(() => { if (playing || props.disabled) { clearDraft(); } }, [playing, props.disabled]);
  useEffect(() => { clearDraft(); }, [shot]);
  const asset = (ref: string | null) => assets.find(a => a.ref === ref);
  const effectiveShot = draft ? copy(shot) : shot;
  if (draft) applyObjectChanges(effectiveShot,draft);
  const camera = playing ? cameraTransform(shot, elapsed) : { x: 0, y: 0, zoom: 1 };
  const point = (event: React.PointerEvent<SVGElement>) => {
    const matrix = svg.current?.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : { x: 0, y: 0 };
  };
  function begin(event: React.PointerEvent<SVGElement>, kind: 'actor' | 'bubble', id: string, mode = 'move') {
    if (playing || props.disabled || event.button !== 0) return;
    event.stopPropagation();
    if (mode==='move' && (event.shiftKey||event.ctrlKey||event.metaKey)) {onSelect({kind,id},true); return;}
    const already = chosen.includes(id);
    if (!already || mode!=='move') onSelect({kind,id});
    if (locked.has(id) || hidden.has(id)) return;
    const object = kind==='actor'?effectiveShot.actors.find(a=>a.id===id):effectiveShot.bubbles.find(b=>b.id===id);
    if (!object) return;
    const ids = mode==='move' && already ? chosen.filter(id=>!locked.has(id)&&!hidden.has(id)) : [id];
    const box = mode==='move' ? selectionBounds(effectiveShot,ids)! : objectBox(object);
    drag.current={kind,id,ids,mode,start:point(event),box,changes:[]}; svg.current?.setPointerCapture(event.pointerId);
  }
  function beginMarquee(event:React.PointerEvent<SVGSVGElement>) {
    const p=point(event);
    drag.current={kind:'marquee',id:'',ids:[],mode:'marquee',start:p,box:{x:p.x/STAGE.width,y:p.y/STAGE.height,width:0,height:0},changes:[],additive:event.shiftKey||event.ctrlKey||event.metaKey};
    svg.current?.setPointerCapture(event.pointerId);
  }
  function move(event: React.PointerEvent<SVGSVGElement>) {
    const d=drag.current; if(!d||playing||props.disabled)return;
    const p=point(event); let dx=(p.x-d.start.x)/STAGE.width, dy=(p.y-d.start.y)/STAGE.height;
    d.moved=d.moved||Math.abs(p.x-d.start.x)+Math.abs(p.y-d.start.y)>4;
    if(d.kind==='marquee') {
      const box={x:Math.min(d.start.x,p.x)/STAGE.width,y:Math.min(d.start.y,p.y)/STAGE.height,width:Math.abs(p.x-d.start.x)/STAGE.width,height:Math.abs(p.y-d.start.y)/STAGE.height};
      d.box=box;setMarquee(box);return;
    }
    if(d.mode==='tail') d.changes=[{kind:'bubble',id:d.id,patch:{tail:{mode:'manual',x:clamp(p.x/STAGE.width,0,1),y:clamp(p.y/STAGE.height,0,1)}}}];
    else if(d.mode==='destination' || d.mode==='origin') {
      const a = shot.actors.find(a => a.id === d.id);
      if (a?.movement) d.changes = [{kind:'actor', id:a.id, patch:{movement:setMovementDestination(a, a.x+a.movement.dx+dx, a.y+a.movement.dy+dy)}}];
    }
    else if (d.mode === 'bend') {
      const a = shot.actors.find(actor => actor.id === d.id);
      if (a?.movement) {
        const movement = setMovementBend(a.movement, p.x - d.start.x, p.y - d.start.y);
        d.changes = [{ kind: 'actor', id: a.id, patch: { movement } }];
      }
    }
    else if(d.mode==='move') {
      if(props.snap&&!event.altKey) {
        const others=[...shot.actors,...shot.bubbles].filter(o=>!d.ids.includes(o.id)&&!hidden.has(o.id)).map(objectBox);
        const snapped=snapMove(d.box,dx,dy,others);dx=snapped.dx;dy=snapped.dy;setSnapLines(snapped);
      } else setSnapLines(null);
      d.changes=moveObjects(shot,d.ids,dx,dy);
    } else {
      const actor = d.kind === 'actor' ? shot.actors.find(a => a.id === d.id) : undefined;
      const box = actor ? resizeActor(actor,d.mode,dx,dy) : resizeBox(d.box,'bubble',d.mode,dx,dy);
      d.changes=[{kind:d.kind,id:d.id,patch:{...box,...(d.kind==='bubble'?{autoHeight:false}:{})}}];
    }
    setDraft(d.changes);
  }
  function end(event:React.PointerEvent<SVGSVGElement>,cancel=false) {
    const d=drag.current;if(!d)return;
    if(!cancel&&!playing&&!props.disabled) {
      if(d.kind==='marquee') {
        if(d.moved) {
          const ids=[...shot.actors,...shot.bubbles].filter(o=>!hidden.has(o.id)&&!locked.has(o.id)&&intersectionArea(objectBox(o),d.box)>0).map(o=>o.id);
          props.onGroupSelect?.(ids,d.additive);
        } else if(!d.additive)onSelect({kind:'shot'});
      } else if(d.moved&&d.changes.length) {
        if(props.onBatchUpdate)props.onBatchUpdate(d.changes,d.ids.length>1?'Déplacer la sélection':d.mode==='origin'?'Définir le point de départ':d.mode==='destination'?'Définir la destination':d.mode==='bend'?'Incurver la trajectoire':d.mode==='tail'?'Orienter la queue':d.mode==='move'?'Déplacer un élément':'Redimensionner un élément');
        else for(const c of d.changes)onUpdate(c.kind,c.id,c.patch);
      }
    }
    clearDraft();if(svg.current?.hasPointerCapture(event.pointerId))svg.current.releasePointerCapture(event.pointerId);
  }
  const bg = asset(shot.background.asset);
  const isGifBackdrop = !!bg && isGif(bg.path);
  const gifUrl = isGifBackdrop && !props.exporting ? bg.url : '';
  const gif = useGifBackground(gifUrl);
  const markGifFailed = useCallback(() => setFailed(previous => new Set(previous).add(gifUrl)), [gifUrl]);
  const viewportWidth = Math.max(STAGE.width, props.viewportWidth ?? STAGE.width);
  const viewportX = (STAGE.width - viewportWidth) / 2;
  const stillSize = useImageSize(gifUrl ? '' : bg?.url ?? '');
  const backgroundSize = gif?.source?.timing ?? stillSize;
  // Match Godot: the retained 16:9 core stays aligned with authored elements,
  // even on 16:9 previews/exports; wider viewports reveal the generated sides.
  const extended = !!bg && !!backgroundSize && (isPanoramicBackground(bg.ref, backgroundSize)
    || (isGifBackdrop && backgroundSize.width / backgroundSize.height >= 2));
  const backgroundScale = extended ? STAGE.width / (backgroundSize.height * 16 / 9) : 1;
  const imageWidth = extended ? backgroundSize.width * backgroundScale : STAGE.width;
  const imageHeight = extended ? backgroundSize.height * backgroundScale : STAGE.height;
  const frameWidth = extended ? Math.min(viewportWidth, imageWidth) : STAGE.width;
  const frameX = (STAGE.width - frameWidth) / 2;
  const selected = selection.kind === 'actor' ? effectiveShot.actors.find(a => a.id === selection.id)
    : selection.kind === 'bubble' ? effectiveShot.bubbles.find(b => b.id === selection.id) : undefined;
  const selectionBox = selected ? { x: selected.x * STAGE.width, y: selected.y * STAGE.height,
    width: selected.width * STAGE.width, height: selection.kind === 'bubble' ? bubbleLayout(selected as Bubble).height : selected.height * STAGE.height } : null;
  const missing = (name: string, width: number, height: number) => <g><rect data-background="true" width={width} height={height} fill="#223632" stroke="#c99254" strokeDasharray="10 8" strokeWidth="3"/><text x={width / 2} y={height / 2} textAnchor="middle" fill="#e4d9bd" fontSize="22">{name.slice(0, 30)}</text></g>;
  return <svg ref={svg} className={`scene-svg ${playing ? 'is-playing' : ''}`} data-testid={props.transitionLayer ? undefined : "scene"} viewBox={`${viewportX} 0 ${viewportWidth} 900`} role="img" aria-label={`Plan : ${shot.name}`}
    onPointerMove={move} onPointerUp={e => end(e)} onPointerCancel={e => end(e, true)} onLostPointerCapture={() => { clearDraft(); }}
    onPointerDown={e => { if (e.button !== 0 || props.disabled || playing) return; if (e.target === svg.current || (e.target as SVGElement).dataset.background) beginMarquee(e); }}
    onDragOver={e => { if (e.dataTransfer.types.includes(ASSET_MIME)) e.preventDefault(); }} onDrop={e => {
      e.preventDefault(); e.stopPropagation(); if (playing || props.disabled) return;
      const ref = e.dataTransfer.getData(ASSET_MIME), kind = e.dataTransfer.getData(ASSET_KIND_MIME);
      const p = svg.current?.getScreenCTM();
      const local = p ? new DOMPoint(e.clientX, e.clientY).matrixTransform(p.inverse()) : null;
      if (ref) props.onDropAsset(ref, isLibraryTab(kind) ? kind : undefined, local ? { x: local.x / STAGE.width, y: local.y / STAGE.height } : undefined);
    }}>
    <rect data-background="true" x={viewportX} width={viewportWidth} height="900" fill="black"/>
    <defs><clipPath id={clipId}><rect x={frameX} width={frameWidth} height="900"/></clipPath></defs>
    <g clipPath={`url(#${clipId})`}>
      <rect data-background="true" x={frameX} width={frameWidth} height="900" fill="#121a18"/>
      <g transform={`translate(${camera.x},${camera.y}) scale(${camera.zoom})`}>
        {gifUrl ? gif?.error || failed.has(gifUrl) ? missing('GIF illisible ou indisponible', 1600, 900)
          : gif?.source && <GifBackground source={gif.source} elapsed={animationTime} x={(STAGE.width - imageWidth) / 2} y={(STAGE.height - imageHeight) / 2}
            width={imageWidth} height={imageHeight} fit={shot.background.fit} onError={markGifFailed}/>
          : bg && !failed.has(bg.url) ? <image data-background="true" href={bg.url} x={(STAGE.width - imageWidth) / 2} y={(STAGE.height - imageHeight) / 2} width={imageWidth} height={imageHeight}
          preserveAspectRatio={shot.background.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
          onError={() => setFailed(prev => new Set(prev).add(bg.url))}/> : shot.background.asset ? missing('Décor à reconnecter', 1600, 900) : null}
        {effectiveShot.actors.filter(a=>playing||!hidden.has(a.id)).map(a => {
          const pose = animated ? actorPose(a, animationTime) : restPose(a);
          const image = asset(a.asset), w = a.width * STAGE.width, h = a.height * STAGE.height;
          const element = a.animation?.elementPlayback ? elementClips?.find(clip => clip.id === a.animation?.animationId) : undefined;
          return <g key={a.id} data-testid={`actor-${a.id}`} transform={actorTransform(pose)} opacity={pose.opacity}
            onPointerDown={e => begin(e, 'actor', a.id)} className={playing ? '' : locked.has(a.id) ? 'object-locked' : 'movable'}>
            <rect width={w} height={h} fill="transparent"/>
            <g transform={a.flipX ? `translate(${w},0) scale(-1,1)` : undefined} pointerEvents="none">
              {a.animation && props.presentationProject ? props.catalogMatches!==false
                ? isElementClip(element) ? <AnimatedElementSprite clip={element} assets={assets} width={w} height={h}
                    time={animationTime} binding={a.animation} editing={!animated}
                    showOrigin={element.element.preset === 'exhale' && chosen.includes(a.id) && !animated && !props.exporting}/>
                  : a.animation.elementPlayback ? missing('Élément animé introuvable',w,h)
                    : <CinematicSprite actor={a} project={props.presentationProject} assets={assets} elapsed={animationTime} exporting={props.exporting}/>
                : missing('Catalogue à relier',w,h)
                : image && !failed.has(image.url) ? <image href={image.url} width={w} height={h} preserveAspectRatio="none" onError={() => setFailed(prev => new Set(prev).add(image.url))}/> : missing(a.name, w, h)}
            </g>
          </g>;
        })}
      </g>
      {props.guides && !animated && !props.exporting && <g pointerEvents="none" stroke="white" strokeWidth="1" opacity="0.2" strokeDasharray="8 10"><path d="M533 0v900M1067 0v900M0 300h1600M0 600h1600"/><rect x="48" y="36" width="1504" height="828" fill="none"/></g>}
      <g transform={`translate(${camera.x},${camera.y}) scale(${camera.zoom})`}><CinematicCues project={props.catalogMatches===false?undefined:props.presentationProject} shot={shot} assets={assets} elapsed={elapsed} playing={playing} running={props.presentationRunning??playing}/></g>
      {effectiveShot.bubbles.map((b, i) => {
        if (!animated && hidden.has(b.id)) return null;
        if (!playing && props.previewBubbleId && b.id !== props.previewBubbleId) return null;
        if (playing && (i !== activeBubble || elapsed < shot.dialogueStart)) return null;
        const l = bubbleLayout(b), x = b.x * STAGE.width, y = b.y * STAGE.height;
        let target = bubbleTarget(b, effectiveShot, animationTime, animated, playing);
        const speaker=effectiveShot.actors.find(a=>a.id===b.speakerId);
        if(b.tail.mode==='auto'&&speaker?.animation&&props.presentationProject&&props.catalogMatches!==false){
          const geometry=cinematicSpriteGeometry(speaker,props.presentationProject,assets,animationTime);
          if(geometry){const local=geometry.point('head'),head=actorAnchor(speaker,animationTime,animated,local.x/geometry.w,local.y/geometry.h);target={x:head.x*camera.zoom+camera.x,y:head.y*camera.zoom+camera.y};}
        }
        const bounds = { x, y, width: l.width, height: l.height };
        const tail = b.kind === 'speech' && b.tail.mode !== 'none' ? tailPoints(bounds, target) : null;
        const dots = b.kind === 'thought' && b.tail.mode !== 'none' ? thoughtTrail(bounds, target) : [];
        const radius = b.kind === 'thought' ? 40 : b.kind === 'narration' ? 10 : 26;
        const innerRadius = b.kind === 'narration' ? 6 : 20;
        const paper = b.kind === 'thought' && b.style === 'parchment';
        const frameStyle = paper ? 'thought' : b.style === 'simple' || b.style === 'ornate' ? b.style : undefined;
        const frameUrl = paper ? thoughtPaperUrl : asset(b.frameAsset)?.url;
        const textured = !!frameStyle && !!frameUrl;
        const plain = b.style === 'plain';
        const fill = plain ? '#fffdf6' : '#f0e1bf', stroke = plain ? '#353b33' : '#ad8b4b';
        const bubbleTime = playing ? (props.dialogueElapsed ?? Math.max(0, elapsed - shot.dialogueStart)) : props.previewBubbleId === b.id ? props.motionTime : undefined;
        const entry = bubbleTime === undefined ? {dx: 0, dy: 0, scale: 1, rotation: 0, burst: 0} : bubbleEntryPose(b, bubbleTime, playing && props.textCompleted);
        const cx = x + l.width / 2, cy = y + l.height / 2;
        const entryTransform = `translate(${cx + entry.dx},${cy + entry.dy}) rotate(${entry.rotation}) scale(${entry.scale}) translate(${-cx},${-cy})`;
          const manualClickable = playing && playbackMode === 'manual' && !props.disabled && !textNeedsCompletion(b, bubbleTime ?? 0, props.textCompleted ? 0 : undefined);
          return <g key={b.id} data-testid={`bubble-${b.id}`} transform={entryTransform}
            opacity={bubbleTime === undefined || (playing && props.textCompleted) ? 1 : bubbleOpacity(b, bubbleTime, !playing || playbackMode !== 'manual')}>
          {entry.burst > 0 && <g data-testid={`bubble-burst-${b.id}`} pointerEvents="none" opacity={entry.burst}>
            {Array.from({length:8},(_,index)=>{
              const angle=-Math.PI/2+index*Math.PI/4, vx=Math.cos(angle), vy=Math.sin(angle);
              const edge=Math.min((l.width/2+12)/Math.max(0.0001,Math.abs(vx)),(l.height/2+12)/Math.max(0.0001,Math.abs(vy)));
              const x1=cx+vx*(edge+8), y1=cy+vy*(edge+8), x2=cx+vx*(edge+8+64*entry.burst), y2=cy+vy*(edge+8+64*entry.burst);
              return <g key={index} data-burst-ray="true"><line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#5f3926" strokeWidth="13" strokeLinecap="round"/><line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ffcf70" strokeWidth="7" strokeLinecap="round"/></g>;
            })}
          </g>}
          {tail && <polygon points={tail.join(' ')} fill={fill} stroke={stroke} strokeWidth="4" strokeLinejoin="round" pointerEvents="none"/>}
          {dots.length > 0 && <g data-testid="thought-trail" fill="#f5eedc" stroke="#b9914e" pointerEvents="none">
            {dots.map(dot => <circle key={dot.radius} cx={dot.x} cy={dot.y} r={dot.radius} strokeWidth={Math.min(1.5, dot.radius / 2)}/>)}
          </g>}
          <g transform={`translate(${x},${y})`}
            onPointerDown={e => {
              if (playing) {
                if (e.button === 0 && !props.disabled && playbackMode === 'manual') {
                  e.stopPropagation();
                  onAdvance();
                }
                return;
              }
              begin(e, 'bubble', b.id);
            }}
            className={playing ? (manualClickable ? 'bubble-clickable' : '') : locked.has(b.id) ? 'object-locked' : 'movable'}>
            <rect data-bubble-box="true" width={l.width} height={l.height} rx={radius} fill={textured ? "rgba(0,0,0,0)" : fill} pointerEvents="all" stroke={stroke} strokeWidth={textured ? 0 : 3}/>
            {textured ? <Frame url={frameUrl} style={frameStyle} width={l.width} height={l.height}/>
              : !plain && <rect x="7" y="7" width={l.width - 14} height={l.height - 14} rx={innerRadius} fill="none" stroke="#bba677" strokeWidth="1" pointerEvents="none"/>}
            <svg x={l.paddingX} y={l.paddingY} width={Math.max(1, l.width - l.paddingX * 2)} height={Math.max(1, l.height - l.paddingY * 2)} pointerEvents="none" overflow="hidden">
              <AnimatedBubbleText bubble={b} elapsed={bubbleTime} completed={playing && props.textCompleted}/>
            </svg>
          </g>
          {!animated && !props.exporting && <g pointerEvents="none"><circle cx={x + 12} cy={y - 12} r="15" fill={selection.kind === 'bubble' && selection.id === b.id ? '#b9d5a0' : '#2e4239'}/><text x={x + 12} y={y - 7} textAnchor="middle" fontSize="16" fill="#101b14">{i + 1}</text></g>}

        </g>;
      })}
      {!animated && selectionBox && selection.kind !== 'shot' && chosen.length<=1 && !hidden.has(selection.id) && <g transform={selection.kind === 'actor' && selected ? (() => {
        const pose = restPose(selected as Actor), x = pose.x + pose.pivotX, y = pose.y + pose.pivotY;
        return `translate(${x},${y}) rotate(${pose.rotation}) translate(${-x},${-y})`;
      })() : undefined}>
        <rect x={selectionBox.x} y={selectionBox.y} width={selectionBox.width} height={selectionBox.height} fill="none" stroke="#c5dea9" strokeWidth="2" strokeDasharray="8 5" pointerEvents="none"/>
        {!locked.has(selection.id) && (['nw', 'ne', 'sw', 'se'] as const).map(corner => <rect key={corner} data-testid={`resize-${corner}`}
          x={selectionBox.x + (corner.includes('e') ? selectionBox.width : 0) - 7}
          y={selectionBox.y + (corner.includes('s') ? selectionBox.height : 0) - 7}
          width="14" height="14" rx="3" fill="#d4e7bd" stroke="#344631" strokeWidth="2" className={`resize-${corner}`}
          onPointerDown={e => begin(e, selection.kind as 'actor' | 'bubble', selection.id, corner)}/>)}
      </g>}
      {!animated && selected && selection.kind === 'actor' && chosen.length === 1 && !hidden.has(selected.id) && !locked.has(selected.id) && (() => {
        const actor = selected as Actor, m = actor.movement;
        if (!m?.enabled) return null;
        const arrive = isArrivalMovement(m);
        const restCenter = actorAnchor(actor,0,false,0.5,0.5);
        const offsetPx = { x: m.dx * STAGE.width, y: m.dy * STAGE.height };
        const start = arrive ? { x: restCenter.x + offsetPx.x, y: restCenter.y + offsetPx.y } : restCenter;
        const end = arrive ? restCenter : { x: restCenter.x + offsetPx.x, y: restCenter.y + offsetPx.y };
        const { dx, dy, chord, bowX, bowY } = movementCurve(m);
        const mid = { x: start.x + dx * 0.5, y: start.y + dy * 0.5 };
        const control = { x: mid.x + 2 * bowX, y: mid.y + 2 * bowY };
        const handleX = clamp(mid.x + bowX, 18, STAGE.width - 18);
        const handleY = clamp(mid.y + bowY, 18, STAGE.height - 18);
        const ghost = restPose(actor); ghost.x += offsetPx.x; ghost.y += offsetPx.y;
        const source = asset(actor.asset), w=actor.width*1600, h=actor.height*900;
        const fixedPoint = arrive ? end : start;
        const fixedLabel = arrive ? 'B' : 'A';
        const draggablePoint = arrive ? start : end;
        const draggableLabel = arrive ? 'A' : 'B';
        const draggableTestId = arrive ? 'movement-origin' : 'movement-destination';
        const draggableMode = arrive ? 'origin' : 'destination';
        const draggableX = clamp(draggablePoint.x, 18, STAGE.width - 18);
        const draggableY = clamp(draggablePoint.y, 18, STAGE.height - 18);
        return <g data-testid="movement-path">
          <g pointerEvents="none" opacity="0.28" transform={actorTransform(ghost)}>
            <rect width={w} height={h} fill="none" stroke="#e5c989" strokeWidth="3" strokeDasharray="10 6"/>
            {source && <g transform={actor.flipX ? `translate(${w},0) scale(-1,1)` : undefined}><image href={source.url} width={w} height={h} preserveAspectRatio="none"/></g>}
          </g>
          <path data-testid="movement-curve-line" d={`M${start.x} ${start.y} Q${control.x} ${control.y} ${end.x} ${end.y}`}
            fill="none" stroke="#e5c989" strokeWidth="3" strokeDasharray="10 7" pointerEvents="none"/>
          <g pointerEvents="none"><circle cx={fixedPoint.x} cy={fixedPoint.y} r="14" fill="#c4dbaa"/><text className="motion-path-label" x={fixedPoint.x} y={fixedPoint.y+6} textAnchor="middle">{fixedLabel}</text></g>
          {chord >= 1e-3 && <g className="destination-handle" data-testid="movement-bend"
            aria-label="Poignée de courbure" transform={`translate(${handleX},${handleY})`}
            onPointerDown={event => begin(event, 'actor', actor.id, 'bend')}>
            <title>Glisser pour incurver la trajectoire</title>
            <circle r="19" fill="transparent"/>
            <rect x="-10" y="-10" width="20" height="20" rx="3" fill="#c4dbaa" stroke="#283723" strokeWidth="3" transform="rotate(45)"/>
          </g>}
          <g className="destination-handle" data-testid={draggableTestId} onPointerDown={e => begin(e,'actor',actor.id,draggableMode)}>
            <title>{arrive ? 'Glisser pour placer le point de départ A' : 'Glisser pour placer la destination B'}</title>
            <circle cx={draggableX} cy={draggableY} r="19" fill="#e5c989" stroke="#283723" strokeWidth="3"/>
            <text className="motion-path-label" x={draggableX} y={draggableY+6} textAnchor="middle">{draggableLabel}</text>
          </g>
        </g>;
      })()}
      {!animated && chosen.length===1 && selected && !locked.has(selected.id) && !hidden.has(selected.id) && selection.kind === 'bubble' && (selected as Bubble).kind !== 'narration' && (selected as Bubble).tail.mode !== 'none' && (() => {
        const target = bubbleTarget(selected as Bubble, effectiveShot, elapsed, false);
        return <circle data-testid="tail-handle" cx={target.x} cy={target.y} r="13" fill="#cde0b4" stroke="#24362e" strokeWidth="3" className="tail-handle" onPointerDown={e => begin(e, 'bubble', selected.id, 'tail')}/>;
      })()}
      {!animated && chosen.length>1 && <g pointerEvents="none">{[...effectiveShot.actors,...effectiveShot.bubbles].filter(o=>chosen.includes(o.id)&&!hidden.has(o.id)).map(o=>{const b=objectBox(o);return <rect key={o.id} x={b.x*1600} y={b.y*900} width={b.width*1600} height={b.height*900} fill="none" stroke="#c5dea9" strokeWidth="2" strokeDasharray="8 5"/>;})}</g>}
      {!animated && snapLines && <g pointerEvents="none" stroke="#e3c785" strokeWidth="2" strokeDasharray="6 4">{snapLines.xLine!==null&&<path d={`M${snapLines.xLine*1600} 0v900`}/>} {snapLines.yLine!==null&&<path d={`M0 ${snapLines.yLine*900}h1600`}/>}</g>}
      {!animated && marquee && <rect pointerEvents="none" data-testid="marquee" x={marquee.x*1600} y={marquee.y*900} width={marquee.width*1600} height={marquee.height*900} fill="#b9d5a022" stroke="#c5dea9" strokeWidth="2"/>}
      {playing && !props.suppressEntryFade && shot.transition.type === 'fade' && elapsed < shot.transition.duration && <rect x={frameX} width={frameWidth} height="900" fill="black" opacity={1 - elapsed / Math.max(0.01, shot.transition.duration)} pointerEvents="none"/>}
      {playing && props.exitElapsed !== undefined && shot.exitTransition?.type === 'fade' && <rect x={frameX} width={frameWidth} height="900" fill="black" opacity={Math.min(1, props.exitElapsed / shot.exitTransition.duration)} pointerEvents="none"/>}
    </g>
  </svg>;
}
