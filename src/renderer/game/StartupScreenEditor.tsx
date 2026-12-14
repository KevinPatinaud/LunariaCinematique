import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Asset, AssetRef } from '../../shared/model.js';
import {
  analyzeStartupPeriodOverlaps, annualDate, clonePeriodBound, comparePeriodsByStartDate, DEFAULT_STARTUP_IMAGE,
  formatPeriodBoundResolvedDate, isFullDate, isSeasonBound, isoWeekCount, isoWeekDateRangeLabel, isoWeekInfo,
  isoWeekMonday, isUniqueStartupPeriod, MAX_STARTUP_PERIODS, MAX_STARTUP_WEEKS, nearestYearWithIsoWeek,
  periodBoundsEqual, periodToAnnualBounds, periodToUniqueBounds, resolvePeriodBoundMonthDay, resolveStartupScreen,
  seasonForDate, STARTUP_MONTH_LENGTHS, STARTUP_MONTH_NAMES, STARTUP_SEASON_EDGE_LABELS, STARTUP_SEASON_EDGES,
  STARTUP_SEASON_LABELS, STARTUP_SEASONS, startupPeriodLabel, startupScreenIssues, startupWeekLabel,
  startupWeekPeriodCoverage, uniquePeriodYearsLabel, type StartupPeriodBound, type StartupScreen,
  type StartupScreenDraft, type StartupSeason, type StartupSeasonBoundEdge, type StartupWeek,
} from '../../shared/game/startupScreen.js';
import { ImagePicker, type ImagePickerHandle } from '../presentation/ImagePicker.js';
import { isStartupPanorama, type ImageSize, type StartupImageTarget } from '../../shared/backgroundCorrection.js';
import { cleanIpcErrorMessage } from '../../shared/errorMessage.js';
import { api } from '../browserBridge.js';
import { Icon } from '../components/Icon.js';
import { StudioDialog } from '../components/StudioDialog.js';
import { useImageTasks } from '../images/ImageTasksContext.js';
import { useProjectSession } from '../project/ProjectSessionContext.js';
import { StartupCropDialog } from './StartupCropDialog.js';
import './startupScreen.css';

type StartupView = 'overview' | 'weeks';
type WeekFilter = 'all' | 'missing' | 'defined';
type WeekQuarter = 'all' | 1 | 2 | 3 | 4;

const WEEK_NUMBERS = Array.from({ length: MAX_STARTUP_WEEKS }, (_, index) => index + 1);
const QUARTER_BOUNDS: Record<Exclude<WeekQuarter, 'all'>, [number, number]> = {
  1: [1, 13],
  2: [14, 26],
  3: [27, 39],
  4: [40, 53],
};

function BoundFields({ label, value, defaultEdge, referenceYear, change, primaryRef }: {
  label: string;
  value: StartupPeriodBound;
  defaultEdge: StartupSeasonBoundEdge;
  referenceYear: number;
  change: (bound: StartupPeriodBound) => void;
  primaryRef?: React.Ref<HTMLSelectElement>;
}) {
  const seasonal = isSeasonBound(value);
  const resolvedHint = seasonal ? formatPeriodBoundResolvedDate(value, referenceYear) : undefined;
  const [month, day] = seasonal ? [1, 1] : value.split('-').map(Number);

  const switchType = (nextType: 'date' | 'season') => {
    if (nextType === 'season' && !seasonal) {
      const safeMonthDay = value === '02-29' ? '02-28' : value;
      const fullDate = `${String(referenceYear).padStart(4, '0')}-${safeMonthDay}`;
      change({ kind: 'season', season: seasonForDate(fullDate), bound: defaultEdge });
    } else if (nextType === 'date' && seasonal) {
      change(resolvePeriodBoundMonthDay(value, referenceYear) ?? '01-01');
    }
  };

  return <fieldset className="gd-startup-date">
    <legend className="gd-startup-date-legend">
      <span>{label}</span>
      {resolvedHint && <span className="gd-startup-resolved-date"
        title="Date calculée selon le fuseau horaire local de l’appareil">→ {resolvedHint}</span>}
    </legend>
    <div className={`gd-startup-date-controls ${seasonal ? 'is-season' : 'is-exact'}`}>
      <select aria-label={`Type · ${label}`} value={seasonal ? 'season' : 'date'}
        onChange={event => switchType(event.currentTarget.value as 'date' | 'season')}>
        <option value="date">Date exacte</option>
        <option value="season">Saison</option>
      </select>
      {seasonal ? <>
        <select ref={primaryRef} aria-label={`Repère · ${label}`} value={value.bound}
          onChange={event => change({
            kind: 'season',
            season: value.season,
            bound: event.currentTarget.value as StartupSeasonBoundEdge,
          })}>
          {STARTUP_SEASON_EDGES.map(edge =>
            <option key={edge} value={edge}>{STARTUP_SEASON_EDGE_LABELS[edge]}</option>)}
        </select>
        <select aria-label={`Saison · ${label}`} value={value.season}
          onChange={event => change({
            kind: 'season',
            season: event.currentTarget.value as StartupSeason,
            bound: value.bound,
          })}>
          {STARTUP_SEASONS.map(season =>
            <option key={season} value={season}>{STARTUP_SEASON_LABELS[season]}</option>)}
        </select>
      </> : <>
        <select ref={primaryRef} aria-label={`Jour · ${label}`} value={day}
          onChange={event => change(annualDate(month, Number(event.currentTarget.value)))}>
          {Array.from({ length: STARTUP_MONTH_LENGTHS[month - 1] }, (_, index) =>
            <option key={index + 1} value={index + 1}>{index + 1}</option>)}
        </select>
        <select aria-label={`Mois · ${label}`} value={month} onChange={event => {
          const nextMonth = Number(event.currentTarget.value);
          change(annualDate(nextMonth, Math.min(day, STARTUP_MONTH_LENGTHS[nextMonth - 1])));
        }}>
          {STARTUP_MONTH_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </select>
      </>}
    </div>
  </fieldset>;
}

function localDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${annualDate(now.getMonth() + 1, now.getDate())}`;
}

function yearFromIsoDate(date: string): number {
  const year = Number(date.slice(0, 4));
  return Number.isInteger(year) && year >= 1970 && year <= 9999 ? year : new Date().getFullYear();
}

function normalizeDraft(screen: StartupScreen | undefined): StartupScreenDraft {
  const weeks = screen?.weeks?.length
    ? [...screen.weeks].sort((a, b) => a.week - b.week)
    : undefined;
  return {
    ...(screen?.image ? { image: screen.image } : {}),
    ...(weeks ? { weeks } : {}),
    periods: screen?.periods ?? [],
  };
}

function periodSlot(index: number): string {
  return `period:${index}`;
}

function weekSlot(week: number): string {
  return `week:${week}`;
}

export interface StartupScreenEditorHandle {
  flushDraft(): void;
  hasImageTarget(target: StartupImageTarget): boolean;
  useImageVariant(target: StartupImageTarget, ref: AssetRef): boolean;
}

function periodTargetIndex(draft: StartupScreenDraft, target: StartupImageTarget, slot?: string): number | undefined {
  if (!target.period) return undefined;
  const expectedIndex = slot?.startsWith('period:') ? Number(slot.slice('period:'.length)) : undefined;
  const matches = draft.periods.flatMap((item, index) => (
    (expectedIndex === undefined || index === expectedIndex)
    && periodBoundsEqual(item.start, target.period!.start)
    && periodBoundsEqual(item.end, target.period!.end)
    && item.image === target.previous
      ? [index] : []
  ));
  return matches.length === 1 ? matches[0] : undefined;
}

function hasMatchingTarget(draft: StartupScreenDraft, target: StartupImageTarget, slot?: string): boolean {
  if (target.week !== undefined) {
    if (slot !== undefined && slot !== weekSlot(target.week)) return false;
    const existing = draft.weeks?.find(entry => entry.week === target.week)?.image;
    return existing === target.previous;
  }
  if (!target.period) {
    if (slot !== undefined && slot !== 'default') return false;
    return draft.image === target.previous;
  }
  return periodTargetIndex(draft, target, slot) !== undefined;
}

function setWeekImage(draft: StartupScreenDraft, week: number, ref: AssetRef | undefined): StartupScreenDraft {
  const others = (draft.weeks ?? []).filter(entry => entry.week !== week);
  const nextWeeks = ref ? [...others, { week, image: ref }].sort((a, b) => a.week - b.week) : others;
  if (nextWeeks.length === 0) {
    const { weeks: _removed, ...rest } = draft;
    return rest;
  }
  return { ...draft, weeks: nextWeeks };
}

function setTargetImage(
  draft: StartupScreenDraft,
  target: StartupImageTarget,
  ref: AssetRef,
  slot?: string,
): StartupScreenDraft {
  if (!hasMatchingTarget(draft, target, slot)) return draft;
  if (target.week !== undefined) return setWeekImage(draft, target.week, ref);
  if (!target.period) return { ...draft, image: ref === DEFAULT_STARTUP_IMAGE ? undefined : ref };
  const index = periodTargetIndex(draft, target, slot);
  if (index === undefined) return draft;
  return {
    ...draft,
    periods: draft.periods.map((period, position) => position === index ? { ...period, image: ref } : period),
  };
}

interface ImageSelection {
  asset: Asset;
  size: ImageSize;
  slot: string;
  target: StartupImageTarget;
}

interface StartupScreenEditorProps {
  screen?: StartupScreen;
  assets: Asset[];
  libraryRoot?: string;
  visible: boolean;
  apply: (next: StartupScreen | undefined) => void;
}

export const StartupScreenEditor = forwardRef<StartupScreenEditorHandle, StartupScreenEditorProps>(
function StartupScreenEditor(props, ref) {
  const [previewDate, setPreviewDate] = useState(localDate);
  const [activeView, setActiveView] = useState<StartupView>('overview');
  const [weekFilter, setWeekFilter] = useState<WeekFilter>('all');
  const [weekQuarter, setWeekQuarter] = useState<WeekQuarter>('all');
  const [referenceYear, setReferenceYear] = useState<number>(() => yearFromIsoDate(localDate()));
  return <StartupScreenDraftEditor key={JSON.stringify(props.screen)} {...props} ref={ref}
    previewDate={previewDate} setPreviewDate={setPreviewDate}
    activeView={activeView} setActiveView={setActiveView}
    weekFilter={weekFilter} setWeekFilter={setWeekFilter}
    weekQuarter={weekQuarter} setWeekQuarter={setWeekQuarter}
    referenceYear={referenceYear} setReferenceYear={setReferenceYear} />;
});

const StartupScreenDraftEditor = forwardRef<StartupScreenEditorHandle, StartupScreenEditorProps & {
  previewDate: string;
  setPreviewDate: (date: string) => void;
  activeView: StartupView;
  setActiveView: (view: StartupView) => void;
  weekFilter: WeekFilter;
  setWeekFilter: (filter: WeekFilter) => void;
  weekQuarter: WeekQuarter;
  setWeekQuarter: (quarter: WeekQuarter) => void;
  referenceYear: number;
  setReferenceYear: (year: number) => void;
}>(function StartupScreenDraftEditor({
  screen, assets, libraryRoot, visible, apply, previewDate, setPreviewDate,
  activeView, setActiveView, weekFilter, setWeekFilter, weekQuarter, setWeekQuarter,
  referenceYear, setReferenceYear,
}, ref) {
  const baseline = useMemo(() => normalizeDraft(screen), [screen]);
  const [draft, setDraft] = useState<StartupScreenDraft>(() => baseline);
  const [selection, setSelection] = useState<ImageSelection>();
  const [cropping, setCropping] = useState(false);
  const [imageError, setImageError] = useState<{ slot: string; message: string }>();
  const [checkingSlot, setCheckingSlot] = useState<string>();
  const [generating, setGenerating] = useState(false);
  const pickerHandles = useRef(new Map<string, ImagePickerHandle>());
  const lastPeriodStart = useRef<HTMLSelectElement>(null);
  const focusNewPeriod = useRef(false);
  const addPeriodButton = useRef<HTMLButtonElement>(null);
  const imageCheck = useRef(0);
  const { session, project, path, epoch } = useProjectSession();
  const { openTask, refresh, rememberUnsavedProjectOrigin } = useImageTasks();
  const assetsByRef = useMemo(() => new Map(assets.map(asset => [asset.ref, asset])), [assets]);

  useEffect(() => () => { imageCheck.current++; }, []);
  useEffect(() => {
    if (!focusNewPeriod.current) return;
    focusNewPeriod.current = false;
    lastPeriodStart.current?.focus();
  }, [draft.periods.length]);

  const setPicker = (slot: string) => (handle: ImagePickerHandle | null) => {
    if (handle) pickerHandles.current.set(slot, handle);
    else pickerHandles.current.delete(slot);
  };

  async function checkImage(asset: Asset | undefined, slot: string, target: StartupImageTarget) {
    setImageError(undefined);
    if (!asset) {
      setImageError({ slot, message: 'Cette image est indisponible dans la bibliothèque.' });
      return;
    }
    const version = ++imageCheck.current;
    setCheckingSlot(slot);
    const image = new Image();
    image.src = asset.url;
    try {
      await image.decode();
      if (version !== imageCheck.current) return;
      const size = { width: image.naturalWidth, height: image.naturalHeight };
      if (!size.width || !size.height) throw new Error('Empty image');
      if (isStartupPanorama(size)) setDraft(previous => setTargetImage(previous, target, asset.ref, slot));
      else setSelection({ asset, size, slot, target });
    } catch {
      if (version === imageCheck.current) {
        setImageError({ slot, message: 'Cette image est illisible. Choisis une autre illustration.' });
      }
    } finally {
      if (version === imageCheck.current) setCheckingSlot(undefined);
    }
  }

  async function generateVariant() {
    if (!selection || generating) return;
    const { asset, target, slot } = selection;
    const version = imageCheck.current;
    setGenerating(true);
    setImageError(undefined);
    const taskTitle = target.period
      ? `Démarrage · ${startupPeriodLabel(target.period)}`
      : target.week !== undefined
        ? `Démarrage · ${startupWeekLabel(target.week)}`
        : 'Démarrage · Image par défaut';
    try {
      const job = await api.startBackgroundCorrection({
        ref: asset.ref,
        mode: 'extend',
        useOriginal: false,
        instructions: '',
        cropPosition: .5,
        outputWidth: 'native',
        startupTarget: target,
        context: {
          projectId: project.id,
          projectPath: path,
          title: taskTitle,
        },
      });
      if (!path) rememberUnsavedProjectOrigin(job.id, epoch);
      if (version !== imageCheck.current) return;
      setSelection(undefined);
      openTask(job.id);
      void refresh();
    } catch (reason) {
      if (version === imageCheck.current) setImageError({ slot, message: cleanIpcErrorMessage(reason) });
    } finally {
      if (version === imageCheck.current) setGenerating(false);
    }
  }

  const issues = startupScreenIssues(draft);
  const weeksByNumber = useMemo(() => {
    const map = new Map<number, { index: number; image?: AssetRef }>();
    for (const [index, entry] of (draft.weeks ?? []).entries()) {
      map.set(entry.week, { index, image: entry.image });
    }
    return map;
  }, [draft.weeks]);
  const definedWeeksCount = useMemo(
    () => (draft.weeks ?? []).filter(entry => Boolean(entry.image)).length,
    [draft.weeks],
  );
  const weekIssuesCount = issues.filter(issue => issue.path.startsWith('startupScreen.weeks')).length;

  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  useLayoutEffect(() => {
    session.setPendingDraft(dirty);
    return () => session.setPendingDraft(false);
  }, [session, dirty]);

  const showingAppliedScreen = issues.length > 0;
  const previewScreen = showingAppliedScreen ? baseline : draft;
  const effectivePreviewDate = previewDate || localDate();
  const previewYear = yearFromIsoDate(effectivePreviewDate);
  const periodOverlaps = useMemo(
    () => analyzeStartupPeriodOverlaps(draft.periods, previewYear, undefined, ref => assetsByRef.has(ref)),
    [assetsByRef, draft.periods, previewYear],
  );
  const previewIso = isoWeekInfo(effectivePreviewDate);
  const previewWeek = previewIso?.week;
  const previewIsoYear = previewIso?.year ?? previewYear;
  const resolution = resolveStartupScreen(
    previewScreen,
    effectivePreviewDate,
    ref => assetsByRef.has(ref),
  );
  const preview = assetsByRef.get(resolution.image);
  const previewWeekRange = previewIso ? isoWeekDateRangeLabel(previewIso.year, previewIso.week) : undefined;
  const checking = checkingSlot !== undefined;

  const issuesAt = (issuePath: string) => issues.filter(issue =>
    issue.path === issuePath || issue.path === `${issuePath}.image`).map(issue => issue.message);

  const updatePeriod = (index: number, patch: Partial<StartupScreenDraft['periods'][number]>) => {
    setDraft(previous => ({
      ...previous,
      periods: previous.periods.map((period, position) => position === index ? { ...period, ...patch } : period),
    }));
  };

  const movePeriod = (from: number, to: number) => {
    if (from === to || to < 0 || to >= draft.periods.length) return;
    setDraft(previous => {
      const next = [...previous.periods];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...previous, periods: next };
    });
    if (imageError?.slot.startsWith('period:')) setImageError(undefined);
  };

  const sortPeriodsByDate = () => {
    setDraft(previous => ({
      ...previous,
      periods: [...previous.periods].sort((a, b) => comparePeriodsByStartDate(a, b, previewYear)),
    }));
    if (imageError?.slot.startsWith('period:')) setImageError(undefined);
  };

  const clearWeek = (week: number) => {
    setDraft(previous => setWeekImage(previous, week, undefined));
    if (imageError?.slot === weekSlot(week)) setImageError(undefined);
  };

  const previewWeekInOverview = (week: number) => {
    const targetYear = nearestYearWithIsoWeek(referenceYear, week);
    const monday = isoWeekMonday(targetYear, week);
    if (monday) setPreviewDate(monday);
    setActiveView('overview');
  };

  const save = () => {
    if (issues.length || checking) return;
    const periods = draft.periods.flatMap(period => period.image ? [{
      start: clonePeriodBound(period.start),
      end: clonePeriodBound(period.end),
      image: period.image,
    }] : []);
    const weeks = (draft.weeks ?? [])
      .filter((entry): entry is StartupWeek => Boolean(entry.image))
      .sort((a, b) => a.week - b.week);
    const next: StartupScreen = {
      ...(draft.image ? { image: draft.image } : {}),
      ...(weeks.length ? { weeks } : {}),
      periods,
    };
    if (next.image || next.weeks?.length || next.periods.length) apply(next);
    else apply(undefined);
  };

  useImperativeHandle(ref, () => ({
    hasImageTarget: target => hasMatchingTarget(draft, target),
    useImageVariant: (target, variant) => {
      if (!hasMatchingTarget(draft, target)) return false;
      setDraft(previous => setTargetImage(previous, target, variant));
      return true;
    },
    flushDraft: () => {
      if (checking) throw Error('La vérification de l’image de démarrage est en cours. Réessaie dans un instant.');
      if (!dirty) return;
      if (issues.length > 0) {
        throw Error('Corrige ou annule les modifications de l’écran de démarrage avant de continuer.');
      }
      save();
    },
  }));

  if (!visible) return null;

  const pickerField = (
    slot: string,
    value: AssetRef | undefined,
    label: string,
    buttonLabel: string,
    emptyLabel: string,
    target: StartupImageTarget,
  ) => {
    const asset = value ? assetsByRef.get(value) : undefined;
    const builtIn = value === DEFAULT_STARTUP_IMAGE;
    return <ImagePicker ref={setPicker(slot)} label={label} category="environment" assets={assets}
      value={value ? [value] : []} buttonLabel={buttonLabel}
      change={(_, [selected]) => void checkImage(selected, slot, target)}
      renderField={trigger => <div className="gd-startup-image-field">
        <div className="gd-startup-thumbnail" aria-hidden="true">
          {asset ? <img src={asset.thumbnail || asset.url} alt="" loading="lazy" decoding="async" /> : <Icon name="image" size={24} />}
        </div>
        <span className="gd-startup-image-name" title={asset?.path ?? value}>
          {builtIn ? 'Illustration Lunaria intégrée' : asset?.name ?? (value ? 'Image indisponible' : emptyLabel)}
        </span>
        {trigger}
      </div>} />;
  };

  const fieldMessages = (slot: string, issuePath?: string) => {
    const messages = issuePath ? issuesAt(issuePath) : [];
    return <div className="gd-startup-field-messages" aria-live="polite">
      {checkingSlot === slot && <p>Vérification des dimensions…</p>}
      {imageError?.slot === slot && !selection && <p className="gd-startup-error">{imageError.message}</p>}
      {messages.map(message => <p key={message} className="gd-startup-error">{message}</p>)}
    </div>;
  };

  const activeSourceMeta = resolution.source === 'period'
    ? {
      tier: '1',
      badge: 'Priorité 1',
      label: `Période #${(resolution.periodIndex ?? 0) + 1} · ${startupPeriodLabel(resolution.period!)}`,
    }
    : resolution.source === 'week'
      ? {
        tier: '2',
        badge: 'Priorité 2',
        label: `Semaine ${resolution.week}`,
      }
      : resolution.source === 'default'
        ? {
          tier: '3',
          badge: 'Priorité 3',
          label: 'Image par défaut',
        }
        : {
          tier: '3',
          badge: 'Priorité 3',
          label: 'Illustration Lunaria intégrée',
        };

  const previewWeekEntry = previewWeek !== undefined ? weeksByNumber.get(previewWeek) : undefined;
  const referenceYearWeeks = isoWeekCount(referenceYear);
  const filteredWeeks = WEEK_NUMBERS.filter(week => {
    const hasImage = Boolean(weeksByNumber.get(week)?.image);
    if (weekFilter === 'defined' && !hasImage) return false;
    if (weekFilter === 'missing' && hasImage) return false;
    if (weekQuarter !== 'all') {
      const [start, end] = QUARTER_BOUNDS[weekQuarter];
      if (week < start || week > end) return false;
    }
    return true;
  });

  return <section className="gd-startup" aria-labelledby="startup-screen-heading">
    <div className="gd-startup-page">
      <header className="gd-startup-header">
        <div>
          <h1 id="startup-screen-heading">Écran de démarrage</h1>
          <p>Ordre de priorité au lancement : périodes et événements, puis semaines de l’année, puis image par défaut.</p>
        </div>
        <div className="gd-startup-actions">
          <button type="button" className="gd-startup-quiet" disabled={!dirty || checking}
            onClick={() => { setDraft(baseline); setImageError(undefined); }}>Annuler les modifications</button>
          <button type="button" className="gd-primary" disabled={!dirty || issues.length > 0 || checking}
            onClick={save}><Icon name="check" size={16} /> Appliquer au projet</button>
        </div>
      </header>

      <div className="gd-startup-bar">
        <div className="gd-startup-tabs" role="tablist" aria-label="Vues de l’écran de démarrage">
          <button type="button" role="tab" aria-selected={activeView === 'overview'}
            className={activeView === 'overview' ? 'gd-startup-tab active' : 'gd-startup-tab'}
            onClick={() => setActiveView('overview')}>
            <Icon name="layers" size={15} />
            <span>Aperçu et hiérarchie</span>
          </button>
          <button type="button" role="tab" aria-selected={activeView === 'weeks'}
            className={activeView === 'weeks' ? 'gd-startup-tab active' : 'gd-startup-tab'}
            onClick={() => setActiveView('weeks')}>
            <Icon name="grid" size={15} />
            <span>Semaines de l’année</span>
            <span className="gd-startup-tab-count">{definedWeeksCount}/{MAX_STARTUP_WEEKS}</span>
            {weekIssuesCount > 0 && <span className="gd-startup-tab-alert" title={`${weekIssuesCount} erreur(s)`}>!</span>}
          </button>
        </div>
        <ol className="gd-startup-ladder" aria-label="Hiérarchie de sélection">
          <li><span className="gd-startup-priority gd-startup-priority-1">1</span> Périodes et événements</li>
          <li aria-hidden="true" className="gd-startup-ladder-sep">→</li>
          <li><span className="gd-startup-priority gd-startup-priority-2">2</span> Semaines (S1–S53)</li>
          <li aria-hidden="true" className="gd-startup-ladder-sep">→</li>
          <li><span className="gd-startup-priority gd-startup-priority-3">3</span> Image par défaut</li>
        </ol>
      </div>

      {activeView === 'overview' ? <div className="gd-startup-layout">
        <aside className="gd-startup-panel gd-startup-preview" aria-labelledby="startup-preview-heading">
          <div className="gd-startup-preview-header">
            <h2 id="startup-preview-heading">Aperçu</h2>
            <div className="gd-startup-preview-controls">
              <label htmlFor="startup-preview-date">Date de l’aperçu</label>
              <input id="startup-preview-date" type="date" value={previewDate}
                onChange={event => {
                  const nextDate = event.target.value;
                  setPreviewDate(nextDate);
                  if (nextDate) setReferenceYear(yearFromIsoDate(nextDate));
                }}
                onBlur={() => { if (!previewDate) setPreviewDate(localDate()); }} />
              <button type="button" className="gd-startup-quiet" onClick={() => {
                const today = localDate();
                setPreviewDate(today);
                setReferenceYear(yearFromIsoDate(today));
              }}>Aujourd’hui</button>
            </div>
          </div>
          <div className="gd-startup-preview-source" aria-live="polite">
            <div className="gd-startup-preview-active">
              <span className={`gd-startup-priority gd-startup-priority-${activeSourceMeta.tier}`}>
                {activeSourceMeta.badge}
              </span>
              <span className="gd-startup-preview-rule">{activeSourceMeta.label}</span>
            </div>
            {previewWeek !== undefined && <span className="gd-startup-week-pill">
              Semaine {previewWeek}{previewWeekRange ? ` · ${previewWeekRange}` : ''}
            </span>}
          </div>
          <figure>
            {preview ? <img className="gd-startup-frame" src={preview.url} alt={preview.name} />
              : <div className="gd-startup-frame gd-startup-placeholder"><Icon name="image" size={32} /></div>}
            <figcaption className="gd-startup-preview-caption">
              <span title={preview?.path}>
                {resolution.image === DEFAULT_STARTUP_IMAGE ? 'Illustration Lunaria intégrée' : preview?.name}
              </span>
              <span>20:9</span>
            </figcaption>
          </figure>
          {showingAppliedScreen && <p className="gd-startup-preview-note" role="status">
            Aperçu du calendrier appliqué pendant la correction du brouillon.
          </p>}
        </aside>

        <fieldset className="gd-startup-settings" disabled={checking} aria-label="Réglages de l’écran de démarrage">
          <section className="gd-startup-panel gd-startup-calendar" aria-labelledby="startup-calendar-heading">
            <div className="gd-startup-calendar-header">
              <div className="gd-startup-section-heading">
                <div className="gd-startup-heading-row">
                  <span className="gd-startup-priority gd-startup-priority-1">Priorité 1</span>
                  <h2 id="startup-calendar-heading">Périodes et événements</h2>
                </div>
                <p>Les périodes et événements passent avant les semaines. En cas de chevauchement, la période la plus courte l’emporte. À durée égale, la première dans la liste est prioritaire.</p>
              </div>
              <div className="gd-startup-calendar-actions">
                {draft.periods.length > 1 && <button type="button" className="gd-startup-quiet"
                  title={`Trier par date de début (${previewYear})`}
                  onClick={sortPeriodsByDate}>
                  <Icon name="list" size={14} /> Trier par date
                </button>}
                <button ref={addPeriodButton} type="button" className="gd-startup-add"
                  disabled={draft.periods.length >= MAX_STARTUP_PERIODS} onClick={() => {
                    const date = effectivePreviewDate.slice(-5);
                    focusNewPeriod.current = true;
                    setDraft(previous => ({ ...previous, periods: [...previous.periods, { start: date, end: date }] }));
                  }}><Icon name="plus" size={16} /> Ajouter une période</button>
              </div>
            </div>
            {draft.periods.length === 0 && <p className="gd-startup-empty">Aucune période saisonnière.</p>}
            {issuesAt('startupScreen.periods').map(message => <p key={message} className="gd-startup-error gd-startup-section-error">{message}</p>)}
            {draft.periods.map((period, index) => {
              const label = startupPeriodLabel(period);
              const slot = periodSlot(index);
              const isUnique = isUniqueStartupPeriod(period);
              const uniqueYears = isUnique ? uniquePeriodYearsLabel(period) : undefined;
              const overlap = periodOverlaps[index];
              const isInactiveUnique = isUnique && overlap.totalDays === 0;
              const isShadowed = overlap.coveredBy.length > 0 && overlap.visibleDays === 0;
              const isCovered = overlap.coveredBy.length > 0 && overlap.visibleDays > 0;
              const hasOverrides = overlap.overrides.length > 0;
              const formatPeriodRef = (otherIndex: number) =>
                `#${otherIndex + 1} « ${startupPeriodLabel(draft.periods[otherIndex])} »`;
              const isPreviewedPeriod = !showingAppliedScreen && resolution.source === 'period' && resolution.periodIndex === index;
              const startDateString = isUnique ? period.start as string : '';
              const endDateString = isUnique ? period.end as string : '';
              return <section key={index} className={`gd-startup-period${isPreviewedPeriod ? ' is-previewed' : ''}`}
                aria-labelledby={`startup-period-${index}`}>
                <div className="gd-startup-period-heading">
                  <div className="gd-startup-period-title">
                    <span className="gd-startup-period-rank" title={`Position ${index + 1} dans la liste`}>
                      #{index + 1}
                    </span>
                    <h3 id={`startup-period-${index}`}>{label}</h3>
                  </div>
                  <div className="gd-startup-period-actions">
                    {draft.periods.length > 1 && <>
                      <button type="button" className="gd-startup-quiet gd-startup-reorder"
                        disabled={index === 0}
                        aria-label={`Monter la période « ${label} » dans la liste`}
                        title="Monter dans la liste"
                        onClick={() => movePeriod(index, index - 1)}>
                        <Icon name="up" size={14} />
                      </button>
                      <button type="button" className="gd-startup-quiet gd-startup-reorder"
                        disabled={index === draft.periods.length - 1}
                        aria-label={`Descendre la période « ${label} » dans la liste`}
                        title="Descendre dans la liste"
                        onClick={() => movePeriod(index, index + 1)}>
                        <Icon name="down" size={14} />
                      </button>
                    </>}
                    <button type="button" className="gd-startup-quiet gd-startup-delete"
                      aria-label={`Supprimer la période « ${label} »`} onClick={() => {
                        setDraft(previous => ({
                          ...previous, periods: previous.periods.filter((_, position) => position !== index),
                        }));
                        if (imageError?.slot.startsWith('period:')) setImageError(undefined);
                        addPeriodButton.current?.focus();
                      }}><Icon name="trash" size={15} /> Supprimer</button>
                  </div>
                </div>
                <div className="gd-startup-recurrence-row">
                  <div className="gd-startup-recurrence-toggle" role="group" aria-label="Fréquence de la période">
                    <button type="button"
                      className={!isUnique ? 'gd-startup-recurrence-btn active' : 'gd-startup-recurrence-btn'}
                      aria-pressed={!isUnique}
                      onClick={() => {
                        if (isUnique) updatePeriod(index, periodToAnnualBounds(period));
                      }}>Chaque année</button>
                    <button type="button"
                      className={isUnique ? 'gd-startup-recurrence-btn active' : 'gd-startup-recurrence-btn'}
                      aria-pressed={isUnique}
                      onClick={() => {
                        if (!isUnique) updatePeriod(index, periodToUniqueBounds(period, previewYear));
                      }}>Événement unique</button>
                  </div>
                  {uniqueYears && <span className="gd-startup-unique-badge"
                    title="Ne se répète pas les autres années">Unique · {uniqueYears}</span>}
                </div>
                {isUnique ? <div className="gd-startup-unique-dates">
                  <div className="gd-startup-unique-field">
                    <label htmlFor={`startup-period-start-${index}`}>Début</label>
                    <input id={`startup-period-start-${index}`} type="date" aria-label="Date de début"
                      value={startDateString}
                      onChange={event => {
                        const nextStart = event.currentTarget.value;
                        if (!isFullDate(nextStart)) return;
                        updatePeriod(index, nextStart > endDateString
                          ? { start: nextStart, end: nextStart }
                          : { start: nextStart });
                      }} />
                  </div>
                  <div className="gd-startup-unique-field">
                    <label htmlFor={`startup-period-end-${index}`}>Fin</label>
                    <input id={`startup-period-end-${index}`} type="date" aria-label="Date de fin"
                      min={startDateString} value={endDateString}
                      onChange={event => {
                        const nextEnd = event.currentTarget.value;
                        if (!isFullDate(nextEnd)) return;
                        updatePeriod(index, { end: nextEnd });
                      }} />
                  </div>
                </div> : <div className="gd-startup-dates">
                  <BoundFields label="Début" value={period.start} defaultEdge="start" referenceYear={previewYear}
                    change={start => updatePeriod(index, { start })}
                    primaryRef={index === draft.periods.length - 1 ? lastPeriodStart : undefined} />
                  <BoundFields label="Fin" value={period.end} defaultEdge="end" referenceYear={previewYear}
                    change={end => updatePeriod(index, { end })} />
                </div>}
                {isInactiveUnique && uniqueYears && <div className="gd-startup-overlap-note is-inactive">
                  <span>Inactive en {previewYear} (active uniquement en {uniqueYears}).</span>
                  <button type="button" className="gd-startup-quiet gd-startup-promote"
                    onClick={() => {
                      setPreviewDate(startDateString);
                      setReferenceYear(yearFromIsoDate(startDateString));
                    }}>
                    <Icon name="eye" size={13} /> Aperçu
                  </button>
                </div>}
                {isShadowed && <div className="gd-startup-overlap-note is-shadowed" role="status">
                  <span>
                    Entièrement masquée en {previewYear} par {overlap.coveredBy.map(item => formatPeriodRef(item.index)).join(', ')}.
                  </span>
                </div>}
                {isCovered && <div className="gd-startup-overlap-note is-covered">
                  <span>
                    Recouverte {overlap.totalDays - overlap.visibleDays} j en {previewYear} par {overlap.coveredBy.map(item => formatPeriodRef(item.index)).join(', ')}.
                  </span>
                </div>}
                {hasOverrides && <div className="gd-startup-overlap-note is-priority">
                  <span>
                    Prioritaire en {previewYear} sur {overlap.overrides.map(item => `${formatPeriodRef(item.index)} (${item.days} j)`).join(', ')}.
                  </span>
                </div>}
                {pickerField(slot, period.image, `Image de la période « ${label} »`, 'Choisir l’image de la période',
                  'Aucune image choisie', { period: { start: period.start, end: period.end }, previous: period.image })}
                {fieldMessages(slot, `startupScreen.periods[${index}]`)}
              </section>;
            })}
          </section>

          <section className="gd-startup-panel gd-startup-weekly-summary" aria-labelledby="startup-weeks-summary-heading">
            <div className="gd-startup-calendar-header">
              <div className="gd-startup-section-heading">
                <div className="gd-startup-heading-row">
                  <span className="gd-startup-priority gd-startup-priority-2">Priorité 2</span>
                  <h2 id="startup-weeks-summary-heading">Semaines de l’année</h2>
                </div>
                <p>Affichées hors périodes annuelles selon la semaine ISO (du lundi au dimanche).</p>
              </div>
              <button type="button" className="gd-startup-add" onClick={() => setActiveView('weeks')}>
                <Icon name="grid" size={15} /> Gérer les 53 semaines
              </button>
            </div>
            <div className="gd-startup-weekly-summary-body">
              <div className="gd-startup-progress-row">
                <span><strong>{definedWeeksCount}</strong> / {MAX_STARTUP_WEEKS} semaines définies</span>
                <div className="gd-startup-progress-track" aria-hidden="true">
                  <div className="gd-startup-progress-fill"
                    style={{ width: `${(definedWeeksCount / MAX_STARTUP_WEEKS) * 100}%` }} />
                </div>
              </div>
              {issuesAt('startupScreen.weeks').map(message =>
                <p key={message} className="gd-startup-error">{message}</p>)}
              {weekIssuesCount > 0 && <p className="gd-startup-error">
                {weekIssuesCount} semaine(s) contiennent une erreur. Ouvre la vue des 53 semaines pour les corriger.
              </p>}
              {previewWeek !== undefined && <div className="gd-startup-preview-week-box">
                <div className="gd-startup-period-heading">
                  <h3>Semaine de l’aperçu · Semaine {previewWeek}</h3>
                  {previewWeekEntry?.image && <button type="button" className="gd-startup-quiet gd-startup-delete"
                    aria-label={`Retirer l’image de la semaine ${previewWeek}`}
                    onClick={() => clearWeek(previewWeek)}>
                    <Icon name="trash" size={15} /> Retirer
                  </button>}
                </div>
                {previewWeekRange && <p>Du lundi au dimanche : {previewWeekRange} ({previewIsoYear}).</p>}
                {pickerField(
                  weekSlot(previewWeek),
                  previewWeekEntry?.image,
                  `Image de la semaine ${previewWeek}`,
                  previewWeekEntry?.image ? 'Changer l’image de la semaine' : 'Choisir l’image de la semaine',
                  'Aucune image définie pour cette semaine',
                  { week: previewWeek, previous: previewWeekEntry?.image },
                )}
                {fieldMessages(
                  weekSlot(previewWeek),
                  previewWeekEntry ? `startupScreen.weeks[${previewWeekEntry.index}]` : undefined,
                )}
                {resolution.source === 'period' && previewWeekEntry?.image && <p className="gd-startup-override-note">
                  À cette date, la période « {startupPeriodLabel(resolution.period!)} » reste prioritaire.
                </p>}
              </div>}
            </div>
          </section>

          <section className="gd-startup-panel gd-startup-default" aria-labelledby="startup-default-heading">
            <div className="gd-startup-section-heading">
              <div className="gd-startup-heading-row">
                <span className="gd-startup-priority gd-startup-priority-3">Priorité 3</span>
                <h2 id="startup-default-heading">Image par défaut</h2>
              </div>
              <p>Affichée lorsqu’aucune période annuelle ni semaine de l’année n’est définie.</p>
            </div>
            {pickerField('default', draft.image ?? DEFAULT_STARTUP_IMAGE, 'Image par défaut', 'Choisir l’image par défaut',
              'Aucune image choisie', { previous: draft.image })}
            {fieldMessages('default', 'startupScreen.image')}
            {draft.image && <button type="button" className="gd-startup-quiet gd-startup-reset" onClick={() => {
              setDraft(previous => ({ ...previous, image: undefined }));
              if (imageError?.slot === 'default') setImageError(undefined);
            }}><Icon name="history" size={15} /> Rétablir l’illustration Lunaria</button>}
          </section>
        </fieldset>
      </div> : <fieldset className="gd-startup-weeks-workspace" disabled={checking} aria-label="Calendrier des 53 semaines">
        <section className="gd-startup-panel gd-startup-weeks-toolbar" aria-labelledby="startup-weeks-heading">
          <div className="gd-startup-weeks-toolbar-top">
            <div className="gd-startup-section-heading">
              <div className="gd-startup-heading-row">
                <span className="gd-startup-priority gd-startup-priority-2">Priorité 2</span>
                <h2 id="startup-weeks-heading">Semaines de l’année (S1 à S53)</h2>
              </div>
              <p>Semaines ISO 8601 commençant le lundi. Chaque semaine est utilisée hors périodes annuelles.</p>
            </div>
            <div className="gd-startup-year-stepper" role="group" aria-label="Année repère des dates">
              <span className="gd-startup-year-label">Repère dates</span>
              <button type="button" className="gd-startup-quiet" aria-label="Année précédente"
                onClick={() => setReferenceYear(Math.max(1970, referenceYear - 1))}>−</button>
              <span className="gd-startup-year-value">{referenceYear} ({referenceYearWeeks} sem.)</span>
              <button type="button" className="gd-startup-quiet" aria-label="Année suivante"
                onClick={() => setReferenceYear(Math.min(9999, referenceYear + 1))}>+</button>
            </div>
          </div>

          <div className="gd-startup-progress-row">
            <span><strong>{definedWeeksCount}</strong> / {MAX_STARTUP_WEEKS} semaines définies</span>
            <div className="gd-startup-progress-track" aria-hidden="true">
              <div className="gd-startup-progress-fill"
                style={{ width: `${(definedWeeksCount / MAX_STARTUP_WEEKS) * 100}%` }} />
            </div>
          </div>

          <div className="gd-startup-weeks-filters">
            <div className="gd-startup-filter-group" role="group" aria-label="Filtrer par état">
              <button type="button" className={weekFilter === 'all' ? 'gd-startup-chip active' : 'gd-startup-chip'}
                aria-pressed={weekFilter === 'all'} onClick={() => setWeekFilter('all')}>
                Toutes ({MAX_STARTUP_WEEKS})
              </button>
              <button type="button" className={weekFilter === 'missing' ? 'gd-startup-chip active' : 'gd-startup-chip'}
                aria-pressed={weekFilter === 'missing'} onClick={() => setWeekFilter('missing')}>
                À définir ({MAX_STARTUP_WEEKS - definedWeeksCount})
              </button>
              <button type="button" className={weekFilter === 'defined' ? 'gd-startup-chip active' : 'gd-startup-chip'}
                aria-pressed={weekFilter === 'defined'} onClick={() => setWeekFilter('defined')}>
                Définies ({definedWeeksCount})
              </button>
            </div>
            <div className="gd-startup-filter-group" role="group" aria-label="Filtrer par trimestre">
              <button type="button" className={weekQuarter === 'all' ? 'gd-startup-chip active' : 'gd-startup-chip'}
                aria-pressed={weekQuarter === 'all'} onClick={() => setWeekQuarter('all')}>
                Année complète
              </button>
              {([1, 2, 3, 4] as const).map(quarter => {
                const [start, end] = QUARTER_BOUNDS[quarter];
                return <button key={quarter} type="button"
                  className={weekQuarter === quarter ? 'gd-startup-chip active' : 'gd-startup-chip'}
                  aria-pressed={weekQuarter === quarter} onClick={() => setWeekQuarter(quarter)}>
                  T{quarter} · S{start}–{end}
                </button>;
              })}
            </div>
          </div>
          {issuesAt('startupScreen.weeks').map(message =>
            <p key={message} className="gd-startup-error">{message}</p>)}
        </section>

        {filteredWeeks.length === 0 ? <div className="gd-startup-panel gd-startup-weeks-empty">
          <p>{weekFilter === 'missing'
            ? 'Toutes les semaines de ce filtre ont déjà une illustration.'
            : 'Aucune semaine définie dans ce filtre.'}</p>
        </div> : <div className="gd-startup-weeks-grid">
          {filteredWeeks.map(week => {
            const entry = weeksByNumber.get(week);
            const asset = entry?.image ? assetsByRef.get(entry.image) : undefined;
            const slot = weekSlot(week);
            const rangeLabel = isoWeekDateRangeLabel(referenceYear, week);
            const fallback53Year = rangeLabel ? undefined : nearestYearWithIsoWeek(referenceYear, week);
            const coverage = startupWeekPeriodCoverage(draft.periods, referenceYear, week);
            const isPreviewed = week === previewWeek;
            const cardClasses = [
              'gd-startup-panel',
              'gd-startup-week-card',
              entry?.image ? 'is-defined' : 'is-empty',
              isPreviewed ? 'is-previewed' : '',
            ].filter(Boolean).join(' ');
            const coverageTitle = coverage.periods.map(period => startupPeriodLabel(period)).join(', ');
            return <section key={week} className={cardClasses} aria-labelledby={`startup-week-${week}`}>
              <div className="gd-startup-week-card-header">
                <div className="gd-startup-week-title">
                  <span className="gd-startup-week-code">S{String(week).padStart(2, '0')}</span>
                  <h3 id={`startup-week-${week}`}>{startupWeekLabel(week)}</h3>
                </div>
                <span className="gd-startup-week-dates" title={fallback53Year
                  ? `La semaine 53 existe uniquement les années à 53 semaines (ex. ${fallback53Year}).`
                  : `Lundi au dimanche (${referenceYear})`}>
                  {rangeLabel ?? `Années à 53 sem. (${fallback53Year})`}
                </span>
              </div>

              {(isPreviewed || coverage.coveredDays > 0) && <div className="gd-startup-week-badges">
                {isPreviewed && <span className="gd-startup-week-badge is-preview">Semaine d’aperçu</span>}
                {coverage.coveredDays === 7 && <span className="gd-startup-week-badge is-override" title={coverageTitle}>
                  Période prioritaire (7 j/7)
                </span>}
                {coverage.coveredDays > 0 && coverage.coveredDays < 7 && (
                  <span className="gd-startup-week-badge is-override" title={coverageTitle}>
                    Période sur {coverage.coveredDays} j/7
                  </span>
                )}
              </div>}

              <div className="gd-startup-week-thumb" aria-hidden="true">
                {asset ? <img src={asset.thumbnail || asset.url} alt="" loading="lazy" decoding="async" />
                  : <div className="gd-startup-week-thumb-empty">
                    <Icon name={entry?.image ? 'warning' : 'image'} size={22} />
                    <span>{entry?.image ? 'Image indisponible' : 'Aucune illustration'}</span>
                  </div>}
              </div>

              <span className="gd-startup-image-name gd-startup-week-filename" title={asset?.path ?? entry?.image}>
                {asset?.name ?? (entry?.image ? 'Image indisponible' : 'Image par défaut utilisée')}
              </span>

              <div className="gd-startup-week-actions">
                <ImagePicker ref={setPicker(slot)} label={`Image de la semaine ${week}`} category="environment"
                  assets={assets} value={entry?.image ? [entry.image] : []}
                  buttonLabel={entry?.image ? 'Changer' : 'Choisir une image'}
                  change={(_, [selected]) => void checkImage(selected, slot, { week, previous: entry?.image })}
                  renderField={trigger => trigger} />
                {entry?.image && <button type="button" className="gd-startup-quiet gd-startup-delete"
                  aria-label={`Retirer l’image de la semaine ${week}`}
                  onClick={() => clearWeek(week)}>
                  <Icon name="trash" size={14} /> Retirer
                </button>}
                <button type="button" className="gd-startup-quiet gd-startup-week-preview-btn"
                  aria-label={`Prévisualiser la semaine ${week}`}
                  title="Afficher cette semaine dans l’aperçu"
                  onClick={() => previewWeekInOverview(week)}>
                  <Icon name="eye" size={14} /> Aperçu
                </button>
              </div>

              {fieldMessages(slot, entry ? `startupScreen.weeks[${entry.index}]` : undefined)}
            </section>;
          })}
        </div>}
      </fieldset>}
    </div>

    {selection && cropping && libraryRoot && <StartupCropDialog asset={selection.asset} size={selection.size}
      libraryRoot={libraryRoot} onBack={() => setCropping(false)} onCreated={variant => {
        setDraft(previous => setTargetImage(previous, selection.target, variant, selection.slot));
        setCropping(false);
        setSelection(undefined);
      }} />}
    {selection && !cropping && <StudioDialog title="Adapter l’image de démarrage" disabled={generating}
      onClose={() => { setSelection(undefined); setImageError(undefined); }}>
      <div className="gd-startup-format">
        <p>Image de <strong>{selection.size.width} × {selection.size.height} px</strong>. L’écran de démarrage vise le format paysage <strong>20:9</strong>.</p>
        <img className="gd-startup-frame" src={selection.asset.url} alt="Image d’origine dans un cadre 20:9" />
        {imageError && <p className="gd-startup-error" role="alert">{imageError.message}</p>}
        <div className="gd-startup-actions">
          <button type="button" className="button primary" disabled={generating || !window.lunaria}
            onClick={() => void generateVariant()}>{generating ? 'Création de la tâche…' : 'Adapter en 20:9 avec l’IA'}</button>
          <button type="button" className="button subtle" disabled={generating || !libraryRoot || !window.lunaria} onClick={() => {
            setImageError(undefined);
            setCropping(true);
          }}>Recadrer en 20:9</button>
          <button type="button" className="button subtle" disabled={generating} onClick={() => {
            setSelection(undefined);
            setImageError(undefined);
            pickerHandles.current.get(selection.slot)?.open();
          }}>Choisir une autre image</button>
        </div>
      </div>
    </StudioDialog>}
  </section>;
});
