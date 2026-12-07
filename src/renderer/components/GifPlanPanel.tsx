import { useEffect, useRef, useState } from 'react';
import { isGif } from '../../shared/assets.js';
import { assetMatchesTab } from '../../shared/libraryBrowser.js';
import { isGifPanorama, type GifAdaptation } from '../../shared/gif.js';
import { cleanIpcErrorMessage } from '../../shared/errorMessage.js';
import type { Asset, LibrarySnapshot } from '../../shared/model.js';
import { api } from '../browserBridge.js';
import { openGif, type GifSource } from '../gifMedia.js';
import { Icon } from './Icon.js';
import './gifPlan.css';

interface GifPlanPanelProps {
  library: LibrarySnapshot | null;
  existing?: Asset | null;
  disabled: boolean;
  onConfirm: (asset: Asset, seconds: number, title: string) => void;
  onApplyPending: (pending: boolean) => void;
  onClose: () => void;
}

const secondsLabel = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function GifPlanPanel({ library, existing, disabled, onConfirm, onApplyPending, onClose }: GifPlanPanelProps) {
  const [asset, setAsset] = useState<Asset | null>(existing ?? null);
  const [media, setMedia] = useState<{ url: string; timing: GifSource['timing'] }>();
  const [job, setJob] = useState<GifAdaptation>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [brokenPreview, setBrokenPreview] = useState(false);
  const [brokenCandidate, setBrokenCandidate] = useState(false);
  const [replay, setReplay] = useState(0);
  const currentJob = useRef<string | undefined>(undefined);
  const mounted = useRef(false);
  const editing = existing !== undefined;
  const url = asset?.url;
  const timing = media?.url === url && !brokenPreview ? media?.timing : undefined;
  const duration = (timing?.ends.at(-1) ?? 0) / 1000;
  const matches = timing && isGifPanorama(timing.width, timing.height);
  const generating = job?.status === 'queued' || job?.status === 'generating';
  const locked = busy || disabled;
  const gifs = library?.assets.filter(item => isGif(item.ref) && assetMatchesTab(item, 'environment')) ?? [];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (currentJob.current) void api.discardGifAdaptation(currentJob.current).catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!url) return;
    let active = true;
    void openGif(url).then(({ timing }) => {
      if (active) setMedia({ url, timing });
    }).catch(() => {
      if (active) setError('Impossible de lire ce GIF. Choisis un fichier valide de 40 Mo maximum.');
    });
    return () => { active = false; };
  }, [url]);

  useEffect(() => {
    if (!generating || !job) return;
    const id = job.id;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    async function check() {
      try {
        const updated = await api.getGifAdaptation(id);
        if (!active || currentJob.current !== id) return;
        setJob(updated);
        if (updated.status === 'queued' || updated.status === 'generating') timer = setTimeout(check, 500);
      } catch (reason) {
        if (active && currentJob.current === id) {
          setJob(undefined);
          setError(cleanIpcErrorMessage(reason));
        }
      }
    }
    timer = setTimeout(check, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [generating, job?.id]);

  function discard() {
    const id = currentJob.current;
    currentJob.current = undefined;
    setJob(undefined);
    setBrokenCandidate(false);
    if (id) void api.discardGifAdaptation(id).catch(() => undefined);
  }

  function select(next: Asset | null) {
    if (next?.url === asset?.url) return;
    discard();
    setError('');
    setBrokenPreview(false);
    setAsset(next);
  }

  async function importGif() {
    setBusy(true);
    setError('');
    try {
      const result = await api.importImages('gif');
      if (result?.[0] && mounted.current) select(result[0]);
    } catch (reason) {
      if (mounted.current) setError(cleanIpcErrorMessage(reason));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function adapt() {
    if (!asset || !library) return;
    setBusy(true);
    discard();
    setError('');
    try {
      const started = await api.startGifAdaptation(asset.ref, library.rootPath);
      if (!mounted.current) {
        await api.discardGifAdaptation(started.id);
        return;
      }
      currentJob.current = started.id;
      setJob(started);
    } catch (reason) {
      if (mounted.current) setError(cleanIpcErrorMessage(reason));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function confirmAdapted() {
    if (!job || !asset) return;
    onApplyPending(true);
    setBusy(true);
    setError('');
    try {
      const adapted = await api.applyGifAdaptation(job.id);
      if (mounted.current) onConfirm(adapted, duration, asset.name);
    } catch (reason) {
      if (mounted.current) setError(cleanIpcErrorMessage(reason));
    } finally {
      onApplyPending(false);
      if (mounted.current) setBusy(false);
    }
  }

  function previewUrl(source: string) {
    if (!replay) return source;
    const variant = new URL(source, window.location.href);
    variant.searchParams.set('replay', String(replay));
    return variant.href;
  }

  return <section className="gif-plan" aria-label="GIF du plan">
    {!editing && <div className="gif-plan-source">
      <button type="button" className="button subtle" disabled={locked || !library || !window.lunaria} onClick={() => void importGif()}>
        <Icon name="plus" size={15}/> Importer un fichier GIF…
      </button>
      <label>GIF de la bibliothèque
        <select value={asset?.ref ?? ''} disabled={locked || !gifs.length} onChange={event => select(gifs.find(item => item.ref === event.target.value) ?? null)}>
          <option value="">{gifs.length ? 'Choisir un GIF…' : 'Aucun GIF de décor disponible'}</option>
          {asset && !gifs.some(item => item.ref === asset.ref) && <option value={asset.ref}>{asset.name}</option>}
          {gifs.map(item => <option key={item.ref} value={item.ref}>{item.name}{item.folder ? ` · ${item.folder}` : ''}</option>)}
        </select>
      </label>
    </div>}
    {!library && <p className="field-hint">Connecte une bibliothèque pour choisir un GIF.</p>}
    {editing && !asset && <p className="field-hint">Le GIF de ce plan est introuvable dans la bibliothèque.</p>}
    {!!asset && <div className="gif-plan-previews">
      <figure>
        <figcaption>{job?.candidateUrl ? 'Original' : asset.name}{timing && <> · {timing.width} × {timing.height} px · {secondsLabel.format(duration)} s par cycle</>}</figcaption>
        <img key={job?.candidateUrl ?? asset.url} src={previewUrl(asset.url)} alt="Aperçu du GIF original" onError={() => {
          setBrokenPreview(true);
          setError('Impossible d’afficher le GIF original.');
        }}/>
      </figure>
      {job?.candidateUrl && <figure>
        <figcaption>Version adaptée · {job.width} × {job.height} px</figcaption>
        <img src={previewUrl(job.candidateUrl)} alt="Aperçu du GIF adapté" onError={() => {
          setBrokenCandidate(true);
          setError('Impossible d’afficher le GIF adapté.');
        }}/>
      </figure>}
    </div>}
    {job?.candidateUrl && <button type="button" className="button subtle" disabled={locked} onClick={() => setReplay(count => count + 1)}>Rejouer les aperçus</button>}
    {timing && <p className={matches ? 'field-hint' : 'inline-warning'} role="status">
      {matches ? 'Le GIF est au format 20:9.' : 'Le GIF ne correspond pas au format téléphone 20:9. Les raccords de l’extension IA sont à vérifier pendant la lecture.'}
    </p>}
    {job && <p role={job.status === 'failed' ? 'alert' : 'status'} className={job.status === 'failed' ? 'inline-warning' : 'field-hint'}>{job.message}</p>}
    {error && <p role="alert" className="inline-warning">{error}</p>}
    <div className="modal-actions gif-plan-actions">
      <button type="button" className="button subtle" disabled={locked} onClick={onClose}>{editing ? 'Fermer' : 'Annuler'}</button>
      {generating && <button type="button" className="button subtle" disabled={locked} onClick={discard}>Arrêter l’adaptation</button>}
      {timing && !matches && !generating && !job?.candidateUrl && <button type="button" className="button subtle"
        disabled={locked || !library || !window.lunaria} onClick={() => void adapt()}><Icon name="wand" size={15}/> Adapter en 20:9 (IA)</button>}
      {!editing && <button type="button" className={job?.candidateUrl ? 'button subtle' : 'button primary'}
        disabled={locked || !timing || !asset || generating} onClick={() => asset && onConfirm(asset, duration, asset.name)}>
        {job?.candidateUrl ? 'Créer avec l’original' : 'Créer le plan'}
      </button>}
      {job?.candidateUrl && <button type="button" className="button primary"
        disabled={locked || brokenCandidate || !timing} onClick={() => void confirmAdapted()}>
        {editing ? 'Appliquer la version adaptée' : 'Créer avec le GIF adapté'}
      </button>}
    </div>
  </section>;
}
