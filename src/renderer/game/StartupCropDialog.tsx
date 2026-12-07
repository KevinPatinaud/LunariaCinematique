import React, { useEffect, useRef, useState } from 'react';
import type { CoreRect, ImageSize } from '../../shared/backgroundCorrection.js';
import { cleanIpcErrorMessage } from '../../shared/errorMessage.js';
import type { Asset, AssetRef } from '../../shared/model.js';
import { fitStartupCrop, MAX_CROP_STRAIGHTEN, startupCropFits, startupCropLayout, type StartupCropOrientation } from '../../shared/startupCrop.js';
import { api } from '../browserBridge.js';
import { Icon } from '../components/Icon.js';
import { StudioDialog } from '../components/StudioDialog.js';
import './startupCrop.css';

type Point = { x: number; y: number };
type CropEdit = StartupCropOrientation & { rect: CoreRect };
type CropHistory = { previous: CropEdit[]; current: CropEdit; next: CropEdit[] };
type CropGesture = {
  pointer: number;
  start: Point;
  handle: Point;
  edit: CropEdit;
  latest: CropEdit;
};

const handles = [
  { x: -1, y: -1, cursor: 'nwse-resize' }, { x: 0, y: -1, cursor: 'ns-resize' },
  { x: 1, y: -1, cursor: 'nesw-resize' }, { x: 1, y: 0, cursor: 'ew-resize' },
  { x: 1, y: 1, cursor: 'nwse-resize' }, { x: 0, y: 1, cursor: 'ns-resize' },
  { x: -1, y: 1, cursor: 'nesw-resize' }, { x: -1, y: 0, cursor: 'ew-resize' },
];
const arrowOffsets: Record<string, Point> = {
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

function frameCenter({ x, y, width, height }: CoreRect): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

function initialEdit(size: ImageSize): CropEdit {
  const orientation = { turns: 0, straighten: 0 };
  const layout = startupCropLayout(size, orientation);
  return { ...orientation, rect: fitStartupCrop(layout, layout.maxUnits) };
}

function CropNumber({ label, value, min, max, step = 1, commit }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  commit: (value: number) => void;
}) {
  const [text, setText] = useState<string>();
  return <label className="startup-crop-number">
    <span>{label}</span>
    <input type="number" value={text ?? value} min={min} max={max} step={step}
      onChange={event => setText(event.currentTarget.value)}
      onBlur={event => {
        const next = event.currentTarget.valueAsNumber;
        if (Number.isFinite(next)) commit(Math.max(min, Math.min(max, next)));
        setText(undefined);
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
        if (event.key === 'Escape' && text !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          setText(undefined);
        }
      }} />
  </label>;
}

export function StartupCropDialog({ asset, size, libraryRoot, onBack, onCreated }: {
  asset: Asset;
  size: ImageSize;
  libraryRoot: string;
  onBack: () => void;
  onCreated: (variant: AssetRef) => void;
}) {
  const [history, setHistory] = useState<CropHistory>(() => ({ previous: [], current: initialEdit(size), next: [] }));
  const [temporary, setTemporary] = useState<CropEdit>();
  const [zoom, setZoom] = useState(100);
  const [grid, setGrid] = useState(true);
  const [stageWidth, setStageWidth] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const gesture = useRef<CropGesture>(null);
  const slider = useRef<{ latest?: CropEdit } | undefined>(undefined);
  const request = useRef(false);
  const stage = useRef<SVGSVGElement>(null);
  const edit = temporary ?? history.current;
  const layout = startupCropLayout(size, edit);
  const { rect } = edit;
  const { width, height } = layout.viewport;
  const canCrop = startupCropFits(layout, rect);
  const radius = 5 * width / (stageWidth || width);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setStageWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function commit(next: CropEdit) {
    setTemporary(undefined);
    setError('');
    setHistory(current => JSON.stringify(current.current) === JSON.stringify(next) ? current : {
      previous: [...current.previous.slice(-49), current.current], current: next, next: [],
    });
  }

  function moveHistory(direction: 'previous' | 'next') {
    setError('');
    setHistory(({ previous, current, next }) => {
      if (direction === 'previous' && previous.length) {
        return { previous: previous.slice(0, -1), current: previous.at(-1)!, next: [current, ...next] };
      }
      if (direction === 'next' && next.length) {
        return { previous: [...previous, current], current: next[0], next: next.slice(1) };
      }
      return { previous, current, next };
    });
  }

  function orient(turns: number, straighten: number, base = history.current): CropEdit {
    const orientation = { turns: (turns + 4) % 4, straighten };
    const from = startupCropLayout(size, base);
    const to = startupCropLayout(size, orientation);
    const center = frameCenter(base.rect);
    // Keep the frame centered on the same point of the source after a rotation.
    const delta = (to.angle - from.angle) * Math.PI / 180;
    const dx = center.x - from.viewport.width / 2;
    const dy = center.y - from.viewport.height / 2;
    return { ...orientation, rect: fitStartupCrop(to, base.rect.width / 20, {
      x: to.viewport.width / 2 + dx * Math.cos(delta) - dy * Math.sin(delta),
      y: to.viewport.height / 2 + dx * Math.sin(delta) + dy * Math.cos(delta),
    }) };
  }

  function point(event: React.PointerEvent): Point | undefined {
    const transform = stage.current?.getScreenCTM();
    return transform ? new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse()) : undefined;
  }

  function startGesture(event: React.PointerEvent<SVGElement>, handle: Point) {
    if (saving || gesture.current || event.button !== 0) return;
    const start = point(event);
    if (!start) return;
    stage.current?.focus();
    stage.current?.setPointerCapture(event.pointerId);
    gesture.current = { pointer: event.pointerId, start, handle, edit, latest: edit };
    event.preventDefault();
  }

  function moveGesture(event: React.PointerEvent<SVGSVGElement>) {
    const active = gesture.current;
    if (!active || active.pointer !== event.pointerId) return;
    const cursor = point(event);
    if (!cursor) return;
    const original = active.edit.rect;
    const center = frameCenter(original);
    const dx = cursor.x - active.start.x;
    const dy = cursor.y - active.start.y;
    const { x, y } = active.handle;
    const ratio = { x: x * 20, y: y * 9 };
    let units = original.width / 20;
    if (x || y) {
      const difference = (dx * ratio.x + dy * ratio.y) / (ratio.x ** 2 + ratio.y ** 2);
      units = Math.max(1, Math.min(layout.maxUnits, Math.round(units + difference)));
      center.x += x * (units * 20 - original.width) / 2;
      center.y += y * (units * 9 - original.height) / 2;
    } else {
      center.x += dx;
      center.y += dy;
    }
    active.latest = { ...active.edit, rect: fitStartupCrop(layout, units, center) };
    setTemporary(active.latest);
  }

  function finishGesture(event: React.PointerEvent, save: boolean) {
    const active = gesture.current;
    if (!active || active.pointer !== event.pointerId) return;
    gesture.current = null;
    if (save) commit(active.latest);
    else setTemporary(undefined);
  }

  function moveWithKeys(event: React.KeyboardEvent) {
    const offset = arrowOffsets[event.key];
    if (!offset || saving || !canCrop) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const center = frameCenter(rect);
    let units = rect.width / 20;
    if (event.altKey) units += step * (offset.x - offset.y);
    else {
      center.x += step * offset.x;
      center.y += step * offset.y;
    }
    commit({ ...edit, rect: fitStartupCrop(layout, units, center) });
  }

  function changeStraighten(value: number) {
    const next = orient(history.current.turns, value);
    if (slider.current) {
      slider.current.latest = next;
      setTemporary(next);
    } else commit(next);
  }

  function finishStraighten() {
    const latest = slider.current?.latest;
    slider.current = undefined;
    if (latest) commit(latest);
  }

  async function createCopy() {
    if (!canCrop || request.current) return;
    request.current = true;
    setSaving(true);
    setError('');
    try {
      const variant = await api.createStartupCrop({
        ref: asset.ref, modified: asset.modified, libraryRoot, source: size,
        rect, turns: edit.turns, straighten: edit.straighten,
      });
      onCreated(variant);
    } catch (reason) {
      setError(cleanIpcErrorMessage(reason));
    } finally {
      request.current = false;
      setSaving(false);
    }
  }

  const sourceImage = <image href={asset.url} width={size.width} height={size.height}
    transform={`translate(${width / 2} ${height / 2}) rotate(${layout.angle}) translate(${-size.width / 2} ${-size.height / 2})`}
    preserveAspectRatio="none" />;
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;

  return <StudioDialog title="Recadrer en 20:9" wide disabled={saving} onClose={onBack}
    onKeyDown={event => {
      if (saving || gesture.current || slider.current || !(event.ctrlKey || event.metaKey)
        || event.target instanceof HTMLInputElement) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      moveHistory(key === 'y' || event.shiftKey ? 'next' : 'previous');
    }}>
    <div className="startup-crop">
      <fieldset disabled={saving} className="startup-crop-fieldset">
        <div className="startup-crop-workspace">
          <section aria-labelledby="startup-crop-source">
            <header><h3 id="startup-crop-source">Image source</h3><span>{size.width} × {size.height} px</span></header>
            <div className="startup-crop-viewport">
              <div className="startup-crop-sheet" style={{ width: `min(${zoom}%, ${42 * width / height * zoom / 100}vh)` }}>
                <svg ref={stage} className="startup-crop-stage" viewBox={`0 0 ${width} ${height}`} tabIndex={0}
                  role="group" aria-label="Cadre de recadrage" aria-describedby="startup-crop-help"
                  onKeyDown={moveWithKeys} onPointerMove={moveGesture}
                  onPointerUp={event => finishGesture(event, true)}
                  onPointerCancel={event => finishGesture(event, false)}
                  onLostPointerCapture={event => finishGesture(event, false)}>
                  {sourceImage}
                  {canCrop && <>
                    <path className="startup-crop-mask" fillRule="evenodd"
                      d={`M0 0H${width}V${height}H0Z M${rect.x} ${rect.y}H${right}V${bottom}H${rect.x}Z`} />
                    <rect className="startup-crop-outline" {...rect}
                      onPointerDown={event => startGesture(event, { x: 0, y: 0 })} />
                    {grid && [1 / 3, 2 / 3].map(part => <path key={part} className="startup-crop-guide"
                      d={`M${rect.x + rect.width * part} ${rect.y}V${bottom} M${rect.x} ${rect.y + rect.height * part}H${right}`} />)}
                    {handles.map(handle => <circle key={`${handle.x},${handle.y}`} r={radius}
                      cx={rect.x + rect.width * (handle.x + 1) / 2}
                      cy={rect.y + rect.height * (handle.y + 1) / 2}
                      className="startup-crop-handle" style={{ cursor: handle.cursor }}
                      onPointerDown={event => startGesture(event, handle)} />)}
                  </>}
                </svg>
              </div>
            </div>
            <p id="startup-crop-help">Flèches pour déplacer, Maj pour un pas de 10 px et Alt + flèches pour redimensionner.</p>
            <div className="startup-crop-tools">
              <label className="startup-crop-range">
                <span>Zoom de la vue · {zoom} %</span>
                <input type="range" min="100" max="300" step="5" value={zoom}
                  onChange={event => setZoom(event.currentTarget.valueAsNumber)} />
              </label>
              <button className="button subtle" type="button" onClick={() => setZoom(100)}>Ajuster la vue</button>
              <label className="startup-crop-check">
                <input type="checkbox" checked={grid} onChange={event => setGrid(event.currentTarget.checked)} />
                Grille des tiers
              </label>
            </div>
          </section>
          <section aria-labelledby="startup-crop-preview">
            <header><h3 id="startup-crop-preview">Résultat 20:9</h3>
              {canCrop && <output aria-label="Dimensions de la copie">{rect.width} × {rect.height} px</output>}
            </header>
            {canCrop
              ? <svg className="startup-crop-result" role="img" aria-label="Aperçu de la copie recadrée"
                  viewBox={`${rect.x} ${rect.y} ${rect.width} ${rect.height}`}>{sourceImage}</svg>
              : <p className="startup-crop-error">L’image est trop petite pour ce cadrage. Ajuste le redressement ou choisis une image plus grande.</p>}
            <div className="startup-crop-coordinates">
              <CropNumber label="X (px)" value={rect.x} min={0} max={width - rect.width}
                commit={x => commit({ ...edit, rect: fitStartupCrop(layout, rect.width / 20, frameCenter({ ...rect, x })) })} />
              <CropNumber label="Y (px)" value={rect.y} min={0} max={height - rect.height}
                commit={y => commit({ ...edit, rect: fitStartupCrop(layout, rect.width / 20, frameCenter({ ...rect, y })) })} />
              <CropNumber label="Largeur (px)" value={rect.width} min={layout.maxUnits ? 20 : 0} max={layout.maxUnits * 20} step={20}
                commit={pixels => commit({ ...edit, rect: fitStartupCrop(layout, pixels / 20, frameCenter(rect)) })} />
              <CropNumber label="Hauteur (px)" value={rect.height} min={layout.maxUnits ? 9 : 0} max={layout.maxUnits * 9} step={9}
                commit={pixels => commit({ ...edit, rect: fitStartupCrop(layout, pixels / 9, frameCenter(rect)) })} />
            </div>
            <div className="startup-crop-tools">
              <button type="button" className="button subtle" disabled={!canCrop}
                onClick={() => commit({ ...edit, rect: fitStartupCrop(layout, rect.width / 20) })}>Centrer</button>
              <button type="button" className="button subtle" disabled={!canCrop}
                onClick={() => commit({ ...edit, rect: fitStartupCrop(layout, layout.maxUnits) })}>Cadre maximal</button>
            </div>
          </section>
        </div>
        <div className="startup-crop-adjustments">
          <div className="startup-crop-tools">
            <button type="button" className="button subtle" onClick={() => commit(orient(edit.turns - 1, edit.straighten))}>
              <Icon name="undo" size={15} /> Pivoter à gauche
            </button>
            <button type="button" className="button subtle" onClick={() => commit(orient(edit.turns + 1, edit.straighten))}>
              <Icon name="redo" size={15} /> Pivoter à droite
            </button>
          </div>
          <div className="startup-crop-straighten">
            <label className="startup-crop-range">
              <span>Redresser</span>
              <input type="range" min={-MAX_CROP_STRAIGHTEN} max={MAX_CROP_STRAIGHTEN} step=".1" value={edit.straighten}
                onPointerDown={event => {
                  slider.current = {};
                  event.currentTarget.setPointerCapture(event.pointerId);
                }} onPointerUp={finishStraighten} onLostPointerCapture={finishStraighten}
                onChange={event => changeStraighten(event.currentTarget.valueAsNumber)} />
            </label>
            <CropNumber label="Angle (°)" value={edit.straighten} min={-MAX_CROP_STRAIGHTEN} max={MAX_CROP_STRAIGHTEN} step={.1}
              commit={value => commit(orient(edit.turns, Math.round(value * 10) / 10))} />
          </div>
        </div>
      </fieldset>
      {error && <p className="startup-crop-error" role="alert">{error}</p>}
      <footer>
        <div className="startup-crop-tools">
          <button type="button" className="button subtle" disabled={saving || !history.previous.length}
            onClick={() => moveHistory('previous')}><Icon name="undo" size={15} /> Annuler le réglage</button>
          <button type="button" className="button subtle" disabled={saving || !history.next.length}
            onClick={() => moveHistory('next')}><Icon name="redo" size={15} /> Rétablir</button>
          <button type="button" className="button subtle" disabled={saving}
            onClick={() => { commit(initialEdit(size)); setZoom(100); }}>Réinitialiser</button>
        </div>
        <div className="startup-crop-tools">
          <button type="button" className="button subtle" disabled={saving} onClick={onBack}>Retour</button>
          <button type="button" className="gd-primary" disabled={saving || !canCrop} onClick={() => void createCopy()}>
            {saving ? 'Création de la copie…' : 'Créer et utiliser la copie'}
          </button>
        </div>
      </footer>
    </div>
  </StudioDialog>;
}
